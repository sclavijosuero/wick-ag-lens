# MCP reply sizes on the benchmark journey (2026-11-28)

How big is each reply of the wick-ag-lens MCP server, and what does `get_audit_trail` with `outputFile` save? Measured by calling the real server on the benchmark shop (login, then the 15 steps) with `tests/benchmark/tools/measure-mcp.js`. No model was involved, so no tokens were spent. Raw numbers: [`mcp-reply-sizes-2026-11-28.json`](mcp-reply-sizes-2026-11-28.json).

## What this shows, and what it does not
- **Shows (measured):** the byte size of every reply, the time per call, the size of the saved file, and the size of the confirmation that replaces the full trail.
- **Estimated, not measured:** token counts. They are bytes divided by 4 to 3 (a rule of thumb for JSON), so each is a range. The real count depends on the model's tokenizer.
- **Does not show:** what an agent decides (whether it picks Tier 1, which selectors it finds, how many calls it makes, whether it calls `get_audit_trail` at all), the cost of the model's own reasoning and answer, or how prompt caching changes the price of context that is re-read on later calls. Those need real agent runs.

## Conditions
Same shop and login as the benchmark. Two settings, both with the 15 steps of `tests/benchmark/journey.js` and no screenshots: **A** the benchmark's 30 audits and no WCAG filter; **B** what the skill passes in Tier 1 (every audit, WCAG 2.0 and 2.1, levels A and AA).

## Results (size in KB, estimated tokens in thousands)
| Call | A: 30 audits | B: skill defaults |
| :-- | :-- | :-- |
| `audit_baseline` | 103 KB, 26-34K | 99 KB, 25-33K |
| `interact_and_diff`, average of 15 | 19 KB, 4.9-6.5K | 18 KB, 4.6-6.1K |
| `interact_and_diff`, largest (step 5, search results) | 40 KB, 10-13K | 38 KB, 9.6-12.8K |
| All 15 steps together | 73-97K tokens | 69-91K tokens |
| **Baseline + all steps (what is in context before any `get_audit_trail`)** | **99-132K tokens** | **93-124K tokens** |
| `get_audit_trail` without `outputFile` | 431 KB, 108-144K | 409 KB, 102-136K |
| **`get_audit_trail` with `outputFile`** | **317 bytes, 79-106 tokens** | **312 bytes, 78-104 tokens** |
| File written to disk | 431 KB | 409 KB |
| Tool schemas (3 tools), every turn | 5.2 KB, 1.3-1.7K | 5.2 KB, 1.3-1.7K |

Time per call is about 2.5 s for each audit call (mostly the page settling) and a few milliseconds for `get_audit_trail`, with or without the file.

## Reading
- The per-call replies already carry the findings: baseline plus the 15 steps is about 100-130K tokens. The full trail repeats the same data, so calling `get_audit_trail` without `outputFile` about doubles the cost of the report in context.
- With `outputFile`, the report is kept on disk for about 80-105 tokens. That is the saving: roughly 100K-140K tokens of input that the model would not need to read a second time.
- This corrects an earlier estimate in the skill-eval report ("20-100K extra input tokens" for the MCP routes): measured, the replies themselves are about 100-130K on this journey. The CLI route avoids that, because the report goes to a file and the agent prints only a short summary of it.
- Both settings give almost the same sizes, so the skill's WCAG filter changes little on this page.
