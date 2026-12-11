# Agent instructions

Shared propose-first, Graphify, and session-ledger rules live globally in
`~/.gemini/config/rules/`. Mobile PWA/Android checks live in
[`.agents/rules/mobile-pwa.md`](.agents/rules/mobile-pwa.md) and load
automatically when editing `mobile/**`.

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

## Conventions

- Do not change DSP maths, the row/playlist model, or the `.hfc` format as part
  of UI work.
- Prefer small, reviewable changes that leave the app working.

## Graphify (Repo Override)

- `graphify-out/graph.json` is committed in this repository and rewritten whole on rebuilds, so large diffs to it are expected; do not flag it as churn or skip rebuilds/hooks.

## Open problems and unfinished tasks

None.
