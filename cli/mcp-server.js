#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import fs from "fs";
import path from "path";
import { WICKScanner } from "./scanner.js";
import catalog from "./audit-catalog.cjs";
import summary from "./report-summary.cjs";

const SUMMARY_HINT = "Snippets, issue text and the fix for one audit: get_audit_trail with auditId.";
const summaryOnlySchema = z.boolean().optional().describe("If true, reply with a short text view of this step (every new finding with its audit id, severity, element count and all selectors; resolved findings by id) instead of the full JSON. The full data stays in the session: get it with get_audit_trail (outputFile, auditId or summary).");

// An id that does not exist would run nothing and report "no issues", which looks like a pass: reject it instead
function assertKnownAudits(ids) {
  const unknown = catalog.unknownIds(ids || []);
  if (unknown.length) throw new Error(catalog.unknownIdsMessage(unknown, "Call the list_audits tool to get the valid ids."));
}

const server = new McpServer({
  name: "wick-ag-lens-mcp",
  version: "3.1.0",
});

// Maintain a single active scanner instance for the AI's session
let activeScanner = null;

const stepSchema = z.object({
  action: z.enum(["click", "fill", "select", "press", "hover", "wait"]).describe("The interaction type to execute."),
  target: z.string().optional().describe("The CSS selector of the target element (or milliseconds if action is 'wait', or 'active' for global key presses)."),
  value: z.string().optional().describe("The text to fill, option value to select, or keyboard key to press (e.g., 'Enter', 'Tab', 'Escape').")
});

server.tool(
  "audit_baseline",
  "Authenticates if needed and runs a full accessibility baseline scan on a target URL.",
  {
    url: z.string().describe("The target URL to navigate to and audit."),
    // Authentication options
    loginUrl: z.string().optional().describe("Optional URL to navigate to for authentication before running the audit."),
    user: z.string().optional().describe("Optional shorthand username/email for standard 2-field login forms (requires loginUrl and pass)."),
    pass: z.string().optional().describe("Optional shorthand password for standard 2-field login forms (requires loginUrl and user)."),
    authSteps: z.array(stepSchema).optional().describe("Optional ordered list of pre-audit authentication steps (requires loginUrl)."),
    authScript: z.string().optional().describe("Optional path to a custom JavaScript module exporting an async default login function."),
    authState: z.string().optional().describe("Optional path to an existing Playwright storageState JSON file (cookies/localStorage) from agent-browser or Playwright. It is loaded, never written."),
    saveAuthState: z.string().optional().describe("Optional path to WRITE the session to after a successful login (requires a login method: authScript, loginUrl + authSteps, or loginUrl + user/pass). Reuse the file later through authState, with no login. The file holds live session cookies: keep it out of version control."),
    // Audit scope & WCAG filters
    requestedAudits: z.array(z.string()).optional().describe("Optional list of specific audit IDs to run (e.g., ['i-focus-order', 'v-heading-errors']). Get the valid ids from the list_audits tool; an unknown id is rejected."),
    wcagVersions: z.array(z.string()).optional().describe("Optional WCAG versions to filter by (e.g., ['2.0', '2.1', '2.2'])."),
    wcagLevels: z.array(z.string()).optional().describe("Optional WCAG levels to filter by (e.g., ['A', 'AA', 'AAA'])."),
    // Viewport, screenshots & SPA timing
    includeScreenshot: z.boolean().optional().describe("If true, includes a Base64 JPEG screenshot of the rendered page."),
    screenshotQuality: z.number().min(1).max(100).optional().describe("JPEG screenshot quality from 1 to 100 (defaults to 70)."),
    viewportWidth: z.number().optional().describe("Viewport width in pixels (defaults to 1280)."),
    viewportHeight: z.number().optional().describe("Viewport height in pixels (defaults to 800)."),
    waitMs: z.number().optional().describe("Optional pause duration in milliseconds after load for SPA hydration."),
    waitForSelector: z.string().optional().describe("Optional CSS selector to wait for before running the baseline audit."),
    summaryOnly: summaryOnlySchema
  },
  async (args) => {
    try {
      assertKnownAudits(args.requestedAudits);
      const hasLogin = Boolean(args.authScript) ||
        Boolean(args.loginUrl && ((args.authSteps && args.authSteps.length > 0) || (args.user && args.pass)));
      if (args.saveAuthState && !hasLogin) {
        throw new Error("saveAuthState needs a login to save: pass authScript, loginUrl + authSteps, or loginUrl + user + pass.");
      }

      if (activeScanner) {
        await activeScanner.close();
      }

      activeScanner = new WICKScanner();
      
      await activeScanner.init({ 
        headless: true,
        width: args.viewportWidth,
        height: args.viewportHeight,
        authState: args.authState
      });

      // 1. Pre-Audit Authentication Pipeline (mirrors CLI index.js)
      if (args.authScript) {
        await activeScanner.authenticateWithScript(args.authScript);
      } else if (args.loginUrl) {
        let stepsToRun = args.authSteps ? [...args.authSteps] : [];

        if (stepsToRun.length === 0 && args.user && args.pass) {
          stepsToRun = [
            { action: "fill", target: 'input[type="text"], input[type="email"], input[type="user"]', value: args.user },
            { action: "fill", target: 'input[type="password"]', value: args.pass },
            { action: "click", target: 'button[type="submit"], input[type="submit"]' }
          ];
        }

        if (stepsToRun.length > 0) {
          await activeScanner.authenticate(args.loginUrl, stepsToRun);
        }
      }
      
      // Headless save: persist the session created by the login above so later sessions can reuse it via authState
      let authStateResult = null;
      if (args.saveAuthState) {
        authStateResult = await activeScanner.saveAuthState(args.saveAuthState);
        if (!authStateResult.saved) {
          authStateResult.reason = "The login produced no cookies or localStorage, so nothing was written. Check the credentials/steps.";
        }
      }

      // 2. Scope Filters & Hydration Timing
      const filters = {
        requestedAudits: args.requestedAudits || [],
        wcagVersions: args.wcagVersions ? args.wcagVersions.map(v => v.toUpperCase()) : [],
        wcagLevels: args.wcagLevels ? args.wcagLevels.map(l => l.toUpperCase()) : []
      };

      const timingOpts = {
        waitMs: args.waitMs,
        waitForSelector: args.waitForSelector
      };

      // 3. Execute Baseline Audit
      await activeScanner.runBaseline(
        args.url, 
        filters, 
        args.includeScreenshot || false,
        timingOpts,
        args.screenshotQuality ?? 70
      );

      const trail = activeScanner.getAuditTrail();
      if (authStateResult) trail.auth_state = authStateResult; // additive: only present when saveAuthState was requested

      if (args.summaryOnly) {
        const lines = [summary.formatStep(trail.audit_trail[trail.audit_trail.length - 1]), "", SUMMARY_HINT];
        if (authStateResult) lines.unshift(`Auth state: ${JSON.stringify(authStateResult)}`);
        return { content: [{ type: "text", text: lines.join("\n") }] };
      }

      return {
        content: [{ type: "text", text: JSON.stringify(trail, null, 2) }],
      };
    } catch (error) {
      return {
        content: [{ type: "text", text: `Error executing audit_baseline: ${error.message}\n${error.stack}` }],
        isError: true,
      };
    }
  }
);

server.tool(
  "interact_and_diff",
  "Performs an interaction (click, fill, select, press, hover, wait) on the current page, waits for the SPA to settle, and returns a delta log of new or resolved accessibility barriers.",
  {
    action: z.enum(["click", "fill", "select", "press", "hover", "wait"]).describe("The interaction type to execute."),
    target: z.string().optional().describe("The CSS selector of the target element (or milliseconds if action is 'wait', or 'active' for global key presses)."),
    value: z.string().optional().describe("The text to fill, option value to select, or keyboard key to press (e.g., 'Enter', 'Tab', 'Escape')."),
    requestedAudits: z.array(z.string()).optional().describe("Optional list of audit IDs to run (see list_audits); an unknown id is rejected."),
    wcagVersions: z.array(z.string()).optional(),
    wcagLevels: z.array(z.string()).optional(),
    includeScreenshot: z.boolean().optional(),
    screenshotQuality: z.number().min(1).max(100).optional().describe("JPEG screenshot quality from 1 to 100 (defaults to 70)."),
    summaryOnly: summaryOnlySchema
  },
  async (args) => {
    try {
      if (!activeScanner) {
        throw new Error("No active baseline found. Please run 'audit_baseline' first.");
      }
      assertKnownAudits(args.requestedAudits);

      const step = {
        action: args.action,
        target: args.target,
        value: args.value
      };

      const filters = {
        requestedAudits: args.requestedAudits || [],
        wcagVersions: args.wcagVersions ? args.wcagVersions.map(v => v.toUpperCase()) : [],
        wcagLevels: args.wcagLevels ? args.wcagLevels.map(l => l.toUpperCase()) : []
      };

      const diffLog = await activeScanner.interactAndAudit(
        step, 
        filters, 
        args.includeScreenshot || false,
        args.screenshotQuality ?? 70
      );

      if (args.summaryOnly) {
        return { content: [{ type: "text", text: [summary.formatStep(diffLog), "", SUMMARY_HINT].join("\n") }] };
      }

      return {
        content: [{ type: "text", text: JSON.stringify(diffLog, null, 2) }],
      };
    } catch (error) {
      return {
        content: [{ type: "text", text: `Error executing interact_and_diff: ${error.message}\n${error.stack}` }],
        isError: true,
      };
    }
  }
);

server.tool(
  "list_audits",
  "Lists the audit ids this server can run (id, name, category, severity, WCAG level), so you can pass them as requestedAudits without guessing. Use ids to look up a few; details adds what each audit checks, why it matters and how to fix it.",
  {
    ids: z.array(z.string()).optional().describe("Only these audit ids. Omit for all of them."),
    details: z.boolean().optional().describe("Also return what, why and fix for each audit (larger reply).")
  },
  async (args) => {
    try {
      assertKnownAudits(args.ids);
      const audits = catalog.listAudits({ ids: args.ids || [], details: Boolean(args.details) });
      return {
        content: [{ type: "text", text: JSON.stringify({ count: audits.length, audits }, null, 2) }],
      };
    } catch (error) {
      return {
        content: [{ type: "text", text: `Error executing list_audits: ${error.message}` }],
        isError: true,
      };
    }
  }
);

server.tool(
  "get_audit_trail",
  "Returns the full chronological Action-State timeline log with global metadata, focus order state maps, and health scores. With outputFile, the full log is written to that file and the reply is only a short confirmation with the health scores: use it to keep the report without loading it into the conversation. With summary, the reply is a short text view of every step (all new findings with their selectors). With auditId, the reply is every element of that one audit (selector, HTML snippet, issue) and how to fix it.",
  {
    outputFile: z.string().optional().describe("Optional path to WRITE the full audit trail JSON to (parent folders are created, an existing file is replaced). The reply is then a short confirmation { output_file: { saved, path, bytes, steps }, global_summary } instead of the whole log, so the report costs no tokens. Read details later from the file."),
    summary: z.boolean().optional().describe("If true, reply with a short text view of the whole journey instead of the full JSON: per step, every new finding with its audit id, severity, element count and all selectors. Can be combined with outputFile."),
    auditId: z.string().optional().describe("One audit id, or several separated by commas. Reply with every element of these audits across the steps (selector, HTML snippet, issue text) plus what it means and how to fix it. Can be combined with outputFile.")
  },
  async (args) => {
    try {
      if (!activeScanner) {
        throw new Error("No active scan session found.");
      }

      const trail = activeScanner.getAuditTrail();
      const auditIds = args && args.auditId ? args.auditId.split(",").map((s) => s.trim()).filter(Boolean) : [];
      assertKnownAudits(auditIds);
      const textView = auditIds.length
        ? auditIds.map((id) => summary.formatAuditDetails(trail, id)).join("\n\n" + "-".repeat(60) + "\n\n")
        : (args && args.summary ? summary.formatSummary(trail, { hint: SUMMARY_HINT }) : null);
      if (args && args.outputFile) {
        const resolved = path.resolve(args.outputFile);
        const text = JSON.stringify(trail, null, 2);
        fs.mkdirSync(path.dirname(resolved), { recursive: true });
        fs.writeFileSync(resolved, text);
        const confirmation = {
          output_file: { saved: true, path: resolved, bytes: Buffer.byteLength(text), steps: (trail.audit_trail || []).length },
          global_summary: trail.global_summary,
        };
        const reply = JSON.stringify(confirmation, null, 2) + (textView ? "\n\n" + textView : "");
        return { content: [{ type: "text", text: reply }] };
      }

      if (textView) return { content: [{ type: "text", text: textView }] };

      return {
        content: [{ type: "text", text: JSON.stringify(trail, null, 2) }],
      };
    } catch (error) {
      return {
        content: [{ type: "text", text: `Error executing get_audit_trail: ${error.message}\n${error.stack}` }],
        isError: true,
      };
    }
  }
);

// Process cleanup
process.on('SIGINT', async () => {
  if (activeScanner) {
    await activeScanner.close();
  }
  process.exit(0);
});

// Start the stdio transport
async function run() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("WICK-AG-Lens MCP Server running on stdio");
}

run().catch(console.error);