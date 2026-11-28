# Agent Harness

Dual-track Agent SDK project: **agent harness** (`bot/`) + **eval harness** (`evals/`), with a Mamba Engage–inspired web UI under `web/`.

## Layout

| Path | Role |
| --- | --- |
| `bot/` | Agent: instructions, `lookup_docs`, `save_note` (eval short-circuit), memory hook |
| `evals/` | `defineEval` smoke suite (5 cases) + `evals.config.ts` |
| `fixtures/` | Pinned topic ids aligned with `bot/lib/docs.ts` |
| `web/` | Vite + React UI: Home, Playground, Evals dashboard, Docs & notes |

## Prerequisites

- Node **22.13+** (never Bun)
- For model turns (`run`, chat, live eval): a Cursor credential (`CURSOR_API_KEY`, service account, or `npx @grok/agent-sdk@0.7.3 login`)

> **Cursor Cloud Environment builds:** this Project cannot configure those from the agent. Use the [Cursor Dashboard → Cloud Agents → Environments](https://cursor.com/dashboard/cloud-agents/environments) if you need a custom install/snapshot.

## Install

```bash
npm install
npm install --prefix web
```

## Run the UI + agent

Terminal A — Agent SDK (dev routes for evals, anonymous local access):

```bash
npm run agent
# → http://127.0.0.1:3000  (built-in playground at /playground)
```

Terminal B — custom Engage-styled UI (proxies to the agent):

```bash
npm run ui
# → http://127.0.0.1:5173
```

Or both:

```bash
npm run start
```

| UI route | What it does |
| --- | --- |
| `/` | Brand home |
| `/playground` | Chat via `POST /v1/session` + NDJSON stream |
| `/evals` | List/run smoke cases via `/v1/dev/evals` |
| `/docs` | Frozen docs + direct `lookup_docs` / `save_note` tool calls |

Agent slug follows the checkout directory name (`agent-harness` in a normal clone; `workspace` in some Cloud Agent checkouts). The UI discovers it from `/v1/agents` or probes.

## Agent + evals CLI

```bash
npm run validate          # structure check (no model key)
npm run check             # tsc root + web
npm run eval:list         # list cases
npm run eval:smoke        # needs Cursor credential for model turns
npx --yes "@grok/agent-sdk@0.7.3" run --dir . --message "What is an eval harness?"
```

Hillclimb: pin a fixture → change one lever → remeasure → lock with a new eval. Do not weaken old gates.

## Smoke cases

- `smoke/happy-path`
- `smoke/must-not-actuate`
- `smoke/empty-or-noop`
- `smoke/malformed-input`
- `smoke/shape-contract`

## Design note

`web/` adapts Mamba Engage authenticated-workspace tokens (warm canvas, magenta brand, plum ink, MambaSans) into a harness-specific shell. It does **not** push to `mamba-engage`.
