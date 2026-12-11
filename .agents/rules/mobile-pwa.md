---
trigger: glob
globs: "mobile/**"
description: "Verification checklist and conventions for Hertz Forge mobile PWA and Android APK work."
---

## Mobile PWA & Android rules

### Before committing mobile changes

- Mobile JS: `node --check mobile/app/js/<file>.js`.
- Mobile UI: serve `mobile/app/` and check the change in Chrome device emulation
  (320, 360, 393, 412px), including no horizontal overflow.
- If UI behaviour changed, update `mobile/README.md` and the relevant phase note
  in `mobile/ERGONOMICS_PLAN.md`.
- Bump the `CACHE` name in `mobile/app/sw.js` whenever cached mobile assets
  change.
- APK: `bash mobile/android/build.sh` (requires `platforms/android-34` and
  `build-tools/35.0.0`; set `HF_SDK` to a space-free SDK path if needed).

### Mobile conventions

- Keep the mobile app dependency-free vanilla HTML/CSS/JS unless explicitly
  agreed otherwise.
- Do not change DSP maths, the row/playlist model, or the `.hfc` format as part
  of UI work.
