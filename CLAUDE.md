# Ruflo — Claude Code Configuration

## Rules

- Do what has been asked; nothing more, nothing less
- NEVER create files unless absolutely necessary — prefer editing existing files
- NEVER create documentation files unless explicitly requested
- NEVER save working files or tests to root — use `/src`, `/tests`, `/docs`, `/config`, `/scripts`
- ALWAYS read a file before editing it
- NEVER commit secrets, credentials, or .env files
- NEVER add a `Co-Authored-By` trailer to user commits unless this project's `.claude/settings.json` has `attribution.commit` set (#2078). The Claude Code Bash tool may suggest one in its default commit-message template — ignore it. `Co-Authored-By` is semantic authorship attribution under git/GitHub convention; the tool is the facilitator, not a co-author.
- Keep files under 500 lines
- Validate input at system boundaries

## Agent Comms (SendMessage-First Coordination)

Named agents coordinate via `SendMessage`, not polling or shared state.

```
Lead (you) ←→ architect ←→ developer ←→ tester ←→ reviewer
              (named agents message each other directly)
```

### Spawning a Coordinated Team

```javascript
// ALL agents in ONE message, each knows WHO to message next
Agent({ prompt: "Research the codebase. SendMessage findings to 'architect'.",
  subagent_type: "researcher", name: "researcher", run_in_background: true })
Agent({ prompt: "Wait for 'researcher'. Design solution. SendMessage to 'coder'.",
  subagent_type: "system-architect", name: "architect", run_in_background: true })
Agent({ prompt: "Wait for 'architect'. Implement it. SendMessage to 'tester'.",
  subagent_type: "coder", name: "coder", run_in_background: true })
Agent({ prompt: "Wait for 'coder'. Write tests. SendMessage results to 'reviewer'.",
  subagent_type: "tester", name: "tester", run_in_background: true })
Agent({ prompt: "Wait for 'tester'. Review code quality and security.",
  subagent_type: "reviewer", name: "reviewer", run_in_background: true })

// Kick off the pipeline
SendMessage({ to: "researcher", summary: "Start", message: "[task context]" })
```

### Patterns

| Pattern | Flow | Use When |
|---------|------|----------|
| **Pipeline** | A → B → C → D | Sequential dependencies (feature dev) |
| **Fan-out** | Lead → A, B, C → Lead | Independent parallel work (research) |
| **Supervisor** | Lead ↔ workers | Ongoing coordination (complex refactor) |

### Rules

- ALWAYS name agents — `name: "role"` makes them addressable
- ALWAYS include comms instructions in prompts — who to message, what to send
- Spawn ALL agents in ONE message with `run_in_background: true`
- After spawning: STOP, tell user what's running, wait for results
- NEVER poll status — agents message back or complete automatically

## Swarm & Routing

### Config
- **Topology**: hierarchical-mesh (anti-drift)
- **Max Agents**: 15
- **Memory**: hybrid
- **HNSW**: Enabled
- **Neural**: Enabled

```bash
npx @claude-flow/cli@latest swarm init --topology hierarchical --max-agents 8 --strategy specialized
```

### Agent Routing

| Task | Agents | Topology |
|------|--------|----------|
| Bug Fix | researcher, coder, tester | hierarchical |
| Feature | architect, coder, tester, reviewer | hierarchical |
| Refactor | architect, coder, reviewer | hierarchical |
| Performance | perf-engineer, coder | hierarchical |
| Security | security-architect, auditor | hierarchical |

### When to Swarm
- **YES**: 3+ files, new features, cross-module refactoring, API changes, security, performance
- **NO**: single file edits, 1-2 line fixes, docs updates, config changes, questions

### 3-Tier Model Routing

| Tier | Handler | Use Cases |
|------|---------|-----------|
| 1 | Agent Booster (WASM) | Simple transforms — skip LLM, use Edit directly |
| 2 | Haiku | Simple tasks, low complexity |
| 3 | Sonnet/Opus | Architecture, security, complex reasoning |

## Memory & Learning

### Before Any Task
```bash
npx @claude-flow/cli@latest memory search --query "[task keywords]" --namespace patterns
npx @claude-flow/cli@latest hooks route --task "[task description]"
```

### After Success
```bash
npx @claude-flow/cli@latest memory store --namespace patterns --key "[name]" --value "[what worked]"
npx @claude-flow/cli@latest hooks post-task --task-id "[id]" --success true --store-results true
```

### MCP Tools (use `ToolSearch("keyword")` to discover)

| Category | Key Tools |
|----------|-----------|
| **Memory** | `memory_store`, `memory_search`, `memory_search_unified` |
| **Bridge** | `memory_import_claude`, `memory_bridge_status` |
| **Swarm** | `swarm_init`, `swarm_status`, `swarm_health` |
| **Agents** | `agent_spawn`, `agent_list`, `agent_status` |
| **Hooks** | `hooks_route`, `hooks_post-task`, `hooks_worker-dispatch` |
| **Security** | `aidefence_scan`, `aidefence_is_safe`, `aidefence_has_pii` |
| **Hive-Mind** | `hive-mind_init`, `hive-mind_consensus`, `hive-mind_spawn` |

### Background Workers

| Worker | When |
|--------|------|
| `audit` | After security changes |
| `optimize` | After performance work |
| `testgaps` | After adding features |
| `map` | Every 5+ file changes |
| `document` | After API changes |

```bash
npx @claude-flow/cli@latest hooks worker dispatch --trigger audit
```

## Agents

**Core**: `coder`, `reviewer`, `tester`, `planner`, `researcher`
**Architecture**: `system-architect`, `backend-dev`, `mobile-dev`
**Security**: `security-architect`, `security-auditor`
**Performance**: `performance-engineer`, `perf-analyzer`
**Coordination**: `hierarchical-coordinator`, `mesh-coordinator`, `adaptive-coordinator`
**GitHub**: `pr-manager`, `code-review-swarm`, `issue-tracker`, `release-manager`

Any string works as a custom agent type.

## Build & Test

- ALWAYS run tests after code changes
- ALWAYS verify build succeeds before committing

```bash
npm run build && npm test
```

## CLI Quick Reference

```bash
npx @claude-flow/cli@latest init --wizard           # Setup
npx @claude-flow/cli@latest swarm init --v3-mode     # Start swarm
npx @claude-flow/cli@latest memory search --query "" # Vector search
npx @claude-flow/cli@latest hooks route --task ""    # Route to agent
npx @claude-flow/cli@latest doctor --fix             # Diagnostics
npx @claude-flow/cli@latest security scan            # Security scan
npx @claude-flow/cli@latest performance benchmark    # Benchmarks
```

26 commands, 140+ subcommands. Use `--help` on any command for details.

## Setup

```bash
claude mcp add claude-flow -- npx -y @claude-flow/cli@latest
npx @claude-flow/cli@latest daemon start
npx @claude-flow/cli@latest doctor --fix
```

**Agent tool** handles execution (agents, files, code, git). **MCP tools** handle coordination (swarm, memory, hooks). **CLI** is the same via Bash.

---

# StayDocs — Product & Design System (read every session)

StayDocs is a mobile-first app for small Indian property owners (10–25 room homestays/hotels) to manage every booking — direct, walk-in, call, OTA — in one place and **never double-book a room**. Full context in `/docs` (01-PRD, 02-TRD, 03-APP-FLOW, 04-UIUX-BRIEF, 05-BACKEND-SCHEMA). Those are **reference, not prompts** — build only what a build prompt asks.

> **Stack (confirmed by owner 2026-06-05):** **Next.js 14 (App Router) PWA + TypeScript strict + Tailwind only (no UI libs) + Supabase + TanStack Query + react-hook-form/zod + Razorpay (one-time Orders) + next-pwa + Lucide + date-fns(IST) + Sentry/PostHog + Vercel.** Per `02-TRD.md §1` — do not change without explicit approval. (The earlier "Expo + React Native" idea is void.)

## Design principles
1. Calm, not flashy — warm off-white canvas, muted channel colors, one accent. Trustworthy to a 50-year-old owner.
2. Front-desk speed — big tap targets, minimal required fields, numeric keypads for money, available-only choices.
3. Outcome words, never jargon in UI copy: "all your bookings," "this room is taken," "daily summary" — NEVER "channel," "iCal," "OCR," "PWA."
4. Every load has a skeleton; every action has feedback.

## Color tokens — 23 values (source of truth; reject any hex not in this list)
```
canvas #FBF9F6   surface #FFFFFF   surface-muted #F4F1EC
hairline #EBE8E3  past-fill #ECEAE6  beige #FBEEE0
sage-tint #D9EADD  sage #4A7C59   sage-bg #EDF2EE   (standardize name as sage-bg)
amber #C7923A    amber-tint #FFF4E3  amber-border #E8C78A
brick #B04A3F    brick-tint #F6EDEC
ink #1F1D1B      ink-2 #6B6560    ink-3 #A8A39C
ch-airbnb #C26660  ch-booking #1E3D6B  ch-agoda #D19238
ch-mmt #7A4A8A    ch-direct #3D9960   ch-manual #8A8580
```
**Roles:** Amber = primary brand (active nav tab + pill, pending status). Sage = secondary (today ring, confirmed status, sage CTAs, "Available"). Ink = primary CTAs, FAB, selected cell, primary text. Brick = destructive, cancelled, errors, conflict warnings, unread dot. Channel colors = muted source dots/stripes only.

## Anti-patterns (hard NOs — from 04-UIUX-BRIEF)
- **No UI libraries** — no shadcn/ui, Radix, Material. Build components by hand. Tailwind only.
- **No Material color tokens** (`bg-primary`, `text-on-surface`); use the 23 named tokens via `tailwind.config.ts`.
- **No Material icons** — Lucide only, strokeWidth 1.75.
- **Typography:** Inter only, weights 400/500/600. **Never 700, never `font-bold`, never italic.** Sentence case. No emoji, no exclamation marks in product copy.
- **No `h-20` for nav** — nav is `h-[88px]`. FAB is **ink** fill, never amber. Today cell ring is **sage**, never red/amber.
- INR via `Intl.NumberFormat('en-IN', {style:'currency',currency:'INR',maximumFractionDigits:0})`; compact `₹3K` / `₹3.4K`.

## Spacing / sizing
- Spacing scale (px): 4, 8, 12, 14, 16, 20, 24, 32, 40, 48.
- Heights: inputs/buttons 48; sticky CTA 52; nav 88; top bar 56.
- Radius: calendar cells 6 · inputs/pills 10 · cards 14 · sheets 20 (top) · circular 999.

## Non-negotiable engineering
- **Three-layer double-booking guarantee** (client check + server action + Postgres `btree_gist` exclusion constraint). It IS the feature — see 02-TRD §3 / 05-BACKEND-SCHEMA §3.
- RLS on every table. Secrets server-only. PostHog/Sentry carry IDs only, no guest PII.
- Every screen that fetches gets a skeleton; every network action has loading/success/failure states. Typed errors (`ConflictError`, `QuotaExceeded`, `AuthError`, `NetworkError`, `ServerError`) → friendly copy, never raw codes.

Brand assets (logo/icon, original demo tokens & screen source) live in `.design-extract/staydocs-screen/`.
