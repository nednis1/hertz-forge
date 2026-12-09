# Agent instructions

## Propose before modifying

Before any file change, present the plan and your recommendations to the user and wait
for explicit approval. Do not edit, commit, push, migrate, rewrite history, or delete
anything until the user says go.

- State what you propose to change and why, and name the affected files.
- Offer alternatives when the choice is not obvious, with a recommendation.
- Ask for a clear go-ahead; silence, an unanswered question, or a cancelled prompt is
  not approval.
- Read-only inspection (reading files, git status, git log) is always allowed.
- Once approved, execute only what was agreed; if the scope changes, stop and ask again.

## Commit and push after every change

Every modification in this repository must end with a **commit and a push** —
never leave work uncommitted or unpushed at the end of a task or a step.

1. Make the change.
2. Verify it (syntax check, build, or the relevant manual/browser check).
3. `git add` only the files that belong to the change (never build output or
   anything under a gitignored path).
4. Commit with a descriptive message (e.g. `feat(mobile): ...`, `fix: ...`,
   `docs: ...`, `chore: ...`).
5. `git push origin <current-branch>`.

If the push is rejected, run `git pull --rebase`, resolve, re-verify, and push
again. Do **not** force-push.

When a task naturally splits into independent modifications, commit and push
each one separately rather than batching them into a single final commit.

## Repository layout

- Repo root: desktop Python app (`hertz_forge/`, `playlist_forge/`, `run*.py`).
- `mobile/`: everything phone-related.
  - `mobile/app/` — the PWA (plain HTML/CSS/JS, no build step, no dependencies).
  - `mobile/android/` — APK wrapper and `build.sh`.
  - `mobile/dist/` — generated hosting bundle (gitignored).
  - `mobile/build/` — generated APK output (gitignored).
  - `mobile/ERGONOMICS_PLAN.md` — phone UX plan and phase status.
- `.android-sdk/` is toolchain state and must stay untracked.

## Before committing

- Mobile JS: `node --check mobile/app/js/<file>.js`.
- Mobile UI: serve `mobile/app/` and check the change in Chrome device emulation
  (320, 360, 393, 412px), including no horizontal overflow.
- If UI behaviour changed, update `mobile/README.md` and the relevant phase note
  in `mobile/ERGONOMICS_PLAN.md`.
- Bump the `CACHE` name in `mobile/app/sw.js` whenever cached mobile assets
  change.
- APK: `bash mobile/android/build.sh` (requires `platforms/android-34` and
  `build-tools/35.0.0`; set `HF_SDK` to a space-free SDK path if needed).

## Conventions

- Keep the mobile app dependency-free vanilla HTML/CSS/JS unless explicitly
  agreed otherwise.
- Do not change DSP maths, the row/playlist model, or the `.hfc` format as part
  of UI work.
- Prefer small, reviewable changes that leave the app working.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- When graphify-out/graph.json exists, use the graph before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. For a precise structural lookup, run a terse `file:line` command — `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (add `--depth 3` for callers of callers), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, or `graphify outline FILE`; `callers` already cross-checks with rg, so do not grep again to confirm. Use `graphify query "<question>"` for a broad question about how a feature spans files. Read raw files only for the lines these commands point to. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

## Open problems and unfinished tasks

This is the hand-off ledger between sessions: anything a session leaves open is written
here, and the next session sees it immediately.

- Add an entry when you leave a problem open, a question unanswered or a task unfinished:
  `- [ ] YYYY-MM-DD <area>: <what is wrong or missing> - <what remains>`.
- Delete an entry when it is answered or finished, and name the resolution in the commit
  message. Never delete an entry you did not resolve; there is no resolved archive.
- Record only observed, real items. No wishlists, no speculative refactors, and nothing
  already covered by the rules above.
- At the end of every session, list the remaining entries in the reply, with the count.

- [ ] 2026-12-09 tests: No automated test suite exists for Python/JS DSP parity, `.hfc` serialization, or mobile viewport/`sw.js` checks - add Python/JS parity tests and a Playwright viewport/precache smoke test.
- [ ] 2026-12-09 mobile: `mobile/app/js/ui.js` is 1,694 lines (90 symbols, graph cohesion 0.07) combining rendering, bottom sheets, dock/queue, and I/O - split into focused vanilla JS modules while staying dependency-free.
- [ ] 2026-12-09 dsp/model: `normChannel()`/`normRow()` are duplicated in `mobile/app/js/dsp-core.js` and `mobile/app/js/model.js`, and `_osc()` is duplicated in `hertz_forge/audio.py` and `playlist_forge/engine.py` - consolidate or lock parity with tests.
- [ ] 2026-12-09 mobile: PWA has no Media Session lock-screen/headphone controls, no starter `.hfc` presets, and touch drag-to-reorder remains deferred (`mobile/ERGONOMICS_PLAN.md` §5.5) - implement and verify across 320–412px.
- [ ] 2026-12-09 repo: Git remote, `install.ps1`, and `README.MD` still reference `IdanTheMan/hertz-forge` instead of `nednis1/hertz-forge`, `README.MD` uses uppercase, leftover `compare.pyc`/`compare2.pyc` exist in root, and mobile check/`dist` staging is manual - update URLs/remote, clean root files, and add a check/stage script.
