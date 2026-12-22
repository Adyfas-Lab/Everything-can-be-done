# Baseline M0 (Before Generic Agent Overhaul)

- **Source**: Real completed pre-overhaul beta runs persisted in live Supabase `agent_runs` and `tool_traces` (2026-12-20, commit `1a5e3bb`).
- **Model**: `deepseek-chat` (`mode: "llm"`).
- **Streaming**: None (`model.invoke` non-streaming; `message_delta` emitted only after full run completion).
- **Hydration pattern**: `buildWorkspaceContextPrompt` called `loadWorkspaceData` + `getGuardContext` (2 full 14-query hydrations per LLM turn), plus `getGuardContext` per tool call and `loadWorkspaceData` on final result (`2 × llm_calls + tool_calls + 1` full hydrations/run).

## Summary (p50 / p95 over 7 completed runs)

| Metric | p50 | p95 |
|---|---:|---:|
| `wall_ms` | 45,840 | 616,462 |
| `prompt_tokens` | 32,417 | 98,735 |
| `completion_tokens` | 60 | 772 |
| `tool_calls` (recorded traces, n=3) | 2 | 4 |
| `tool_ms` (recorded traces, n=3) | 19,343 | 514,229 |
| `hydrate_count` (architectural min) | 3–12+ | 12–20+ |
| `llm_ttft_ms` (streaming) | N/A (non-streaming) | N/A (non-streaming) |

## Raw Completed Pre-Overhaul Beta Runs

| # | `run_id` | Started (UTC) | `wall_ms` | `tokens_in` | `tokens_out` | `tool_calls` | `tool_ms` |
|---|---|---|---:|---:|---:|---:|---:|
| 1 | `e9c835aa-c3eb-4d0f-a13b-0312c3bbebab` | 2026-12-20T17:53:12.747Z | 79,301 | 67,181 | 206 | 1 | 13,825 |
| 2 | `7f3fd648-f880-41b5-8496-6c1564720466` | 2026-12-20T17:48:35.273Z | 102,037 | 98,735 | 230 | 2 | 19,343 |
| 3 | `f501b322-5f86-4d82-96ea-0005188d4cda` | 2026-12-20T17:46:06.876Z | 35,556 | 32,417 | 60 | - | - |
| 4 | `5cc414ec-84f6-4716-a06a-a148cd2c49be` | 2026-12-20T17:13:39.241Z | 616,462 | 89,090 | 772 | 4 | 514,229 |
| 5 | `6f362522-12e9-40f7-a26f-3c3e5cb2409d` | 2026-12-20T17:01:06.494Z | 42,514 | 5,629 | 57 | - | - |
| 6 | `2bf5927d-f673-4df8-9b34-18850a76b922` | 2026-12-20T16:49:46.258Z | 45,840 | 5,627 | 53 | - | - |
| 7 | `693ff33e-b2bc-469e-894a-5180e42b931a` | 2026-12-20T16:48:44.211Z | 34,934 | 5,563 | 49 | - | - |

Note: Earlier runs had no `metrics` JSONB column or structured `workspace.hydrated` logger; `hydrate_count` and `llm_ttft_ms` were not directly logged prior to M0. The `wall_ms`, `tokens_in`, `tokens_out`, `tool_calls`, and `tool_ms` values above are real measurements from the live Supabase database prior to applying migrations `0005` and `0006`.
