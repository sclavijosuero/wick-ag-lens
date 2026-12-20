# Routing details: scouting, logins and the MCP-only routes

Read this only when the default CLI route in SKILL.md is not enough: the page or its login is unknown, or there is
no terminal.

## Tier 2: scout first, then audit with the CLI
1. **Check for `agent-browser`:** `npx --no-install agent-browser --version`. If it works, run every command as
   `npx --no-install agent-browser <command>` (`--no-install` never downloads a copy). Only if this fails is it
   missing.
   - If it is missing but Playwright MCP is available, scout with Playwright MCP instead (about 1.4x the cost).
     Sign in, then export the session with `browser_storage_state(filename: "./auth-state.json")`, which needs
     `--caps=storage`.
2. **Scout and sign in:** `open <url>`, `snapshot -i`, `click @e1`, `fill @e2 "..."`. You can also use
   `auth login <profile>` or `--auto-connect`.
3. **Hand off:** `agent-browser state save ./auth-state.json`, then run the CLI route with `-a ./auth-state.json`
   in place of the login flags.
4. **`@e` refs are not selectors.** They exist only inside the agent-browser session. Turn each snapshot line into
   a Playwright selector from its role and name:
   - `button "Sign in"` becomes `role=button[name="Sign in"]` or `text=Sign in`.
   - `textbox "Email"` becomes `role=textbox[name="Email"]`.
5. **Names that change with state:** a cart button may be named by its item count. Prefer a stable CSS id: run one
   baseline audit with no `--step` and copy the ids from its summary.
6. **Blind spot:** if agent-browser cannot see an element because it has no role or name, run one baseline audit
   on that URL. Its summary lists the element's selector.

## Tier 1 without a terminal: the WICK MCP tools
1. Call `wick-ag-lens:audit_baseline` with these arguments:
   - `url`
   - `wcagVersions: ["2.0","2.1"]` and `wcagLevels: ["A","AA"]`
   - no other flag: the reply is the short text view. Do not pass `full: true`.
   - for a login: `loginUrl` + `authSteps`, `user`/`pass`, `authScript`, or an `authState` file. Add
     `saveAuthState: "<file>"` to log in only once.
2. Chain `wick-ag-lens:interact_and_diff` (`click`, `fill`, `select`, `press`, `hover`, `wait`) with
   no `full` flag. Each reply lists the step's new findings with all selectors.
3. When the steps are done, call `get_audit_trail` twice:
   - with `outputFile: "./wick-report.json"` to keep the report;
   - with `auditId: "<id>,<id>,..."` for the snippets and fixes of the audits you report.

   `get_audit_trail` with no option gives the short view of the whole journey. Pass `full: true` only when you really
   need the raw JSON in the conversation: a long journey is 100K tokens or more.
4. Use the MCP route when a terminal exists only if you must read each step's findings before choosing the next
   action.

## Tier 3: no terminal, page unknown
1. Use Playwright MCP (`--caps=core,storage`) minimally to find the selectors.
2. Sign in, then call `browser_storage_state(filename: "state.json")` and pass the file as `authState`.
3. Audit with the MCP route above. This is the most expensive route (about 2.5x).

## Cost multiples
These are rough, with agent-browser + CLI = 1x:

| Route | Cost |
| --- | --- |
| CLI with known selectors | 0.6x |
| Playwright MCP scouting + CLI | 1.4x |
| WICK MCP only | 1.7x |
| WICK MCP with a terminal | 2.1x |
| Playwright MCP + WICK MCP | 2.5x |

Source: the cost table in the CLI README ("How the skill routes tasks").
