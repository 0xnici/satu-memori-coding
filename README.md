# Satu Memori Coding

Shared memory for every coding agent on the team, built for ContextCon
(theme 01, coding agents) on the Meko context layer.

![Satu Memori Coding pitch hero](evidence/pitch-deck-hero-frame.png)

The problem: multi-agent teams re-brief every new session. Rules learned
by one agent die with its context window, and a wrong memory, once
shared, spreads to every model.

## What it does

The dashboard is a Knowledge Codex in an editorial blueprint style:
warm cream paper, bottle green, serif display type, a collapsible
`~/memory/` tree on the left and the codex reader on the right.
Ctrl+K opens memory search without shifting the layout, sidebar rules
carry tooltips, and a COMMITTED to RETRIEVED bridge animation shows a
memory travelling from Agent A to Agent B.

- **Aturan Tim (team rules):** rules that apply to every agent, each with
  a mandatory "why" so any agent can ask why a rule exists.
- **Masalah vs Solusi (problem vs solution diff):** the re-briefing
  problem and the shared memory answer side by side, so judges see the
  before and after in one screen.
- **Panel Adu Model:** Agent A (one model) learns a new decision and
  stores it. Agent B (a different model, fresh session) receives only
  retrieved memory plus a task, never the original brief, and obeys.
  Live proof in `evidence/adu-model-live.json`: claude-haiku-5-5 stored
  the panel name, deepseek-v4.1-flash answered with it and kept the
  no-em-dash rule. All three checks passed. The showcase button
  "Jalankan Adu Live" replays that proven run deterministically from
  `static/mock-adu.json` (Agent A badge: GUARDED / FALLBACK MODE), so
  the pitch demo cannot fail on a network hiccup. It is a replay of
  the recorded live proof, not a fresh model call.
- **Jejak Keputusan (decision trail):** every rule is versioned with
  why, source, owner, and time. Rollback restores the previous version
  as a new version, so history is never lost. A wrong shared memory can
  be pulled back.
- **Meko Context Layer strip:** datapack "Satu Memori Coding". Spike
  proven 2026-12-21: Collective Memory 1, Shared Knowledge 1,
  vectorized, and a fresh agent session answered from it correctly.
  The Meko API key was created the same day (value only in a secure
  vault) and four generic rules were seeded into the datapack:
  Memories 0 to 4, Conversations 2 to 3. Those 4 Learnings were
  promoted on 2026-12-21: Learnings queue 4 to 0, Collective Memory
  1 to 5, Shared Knowledge 1 to 5. Local seed in `data/seed.json`
  matches those four rules exactly. No personal profile files ever
  enter the datapack.

## Run it

```bash
python3 app.py            # http://127.0.0.1:8765
python3 -m unittest discover -s tests -v
```

No dependencies beyond the Python 3 standard library.

## Model access

The Adu Model panel calls TurboRouter (OpenAI-compatible,
`https://turborouter.net/v1`). Credentials never live in code:

- `TURBOROUTER_API_KEY` environment variable for a standalone run, or
- `SMC_TURBO_HELPER` pointing at a local helper that attaches the
  credential itself.

Agent models are configurable with `SMC_AGENT_A_MODEL` and
`SMC_AGENT_B_MODEL`.

Showcase and pitch UI frozen 2026-12-21, Meko counts synced after
promotion on 2026-12-22: desktop split-screen codex, mobile 2x2 stats
with a clear CODEX VIEW section break, metric labels standardized
(4 SEED MEMORIES, 5 COLLECTIVE MEMORY, 5 SHARED KNOWLEDGE,
VECTORIZED), tests 10/10 passing. Screenshots in `evidence/`.

## Status and gates

- Meko API key: created 2026-12-21, value only in a secure vault,
  never in this repo. The 4 seeded Learnings were promoted to
  Collective Memory and Shared Knowledge on 2026-12-21 (both now 5).
  Next Meko gate is wiring live MCP retrieval into the dashboard.
- Public repo: https://github.com/0xnici/satu-memori-coding (MIT).
  The 78-second demo video with English captions is rendered at
  1920x1080, 60fps, freeze QC clean, and published in the
  `v1.0-contextcon` GitHub release. The ContextCon HackerEarth
  submission was published on 2026-12-22 under Challenge 1:
  One Memory, Every Coding Agent.
- Deadline: 18 Jan 2027, 14:59 WIB.
