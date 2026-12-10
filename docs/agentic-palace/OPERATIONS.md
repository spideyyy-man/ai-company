# OPERATIONS

Use the repository's npm run tauri dev for normal development. For acceptance, launch a separately built binary with PROJECT_OS_DATA_DIR and CLAUDE_CONFIG_DIR pointing at disposable directories and PROJECT_OS_AUTOMATIC=0. db::open snapshots an older database before the transactional migration. Back up with the host's database backup mechanism. Restore with the app closed and a matching app version. Never substitute the live database for the fixture.

## Running the two acceptance suites

1. Build the app with `npm run tauri -- build --debug --no-bundle`. The debug executable embeds the new frontend. A previously installed release may show an older UI.
2. From the repository root, run `node e2e/palace-worlds.mjs`. To include actual inference, set PALACE_E2E_MODEL to the exact installed Ollama text model tag for this process. Without the variable the fixture exercises snapshots only.
3. For the separate original Project OS desktop suite, set E2E_EXE to the absolute debug binary and run e2e/run.mjs with a disposable working directory. Its DevTools port 9333 must be free.
4. The Palace fixture produces a temporary database, WebView profile and a hall screenshot. Use its final PASS line for acceptance. Existence of the DB or image does not prove restart and restore passed.

The local inference queue reserves one device slot. A stale reservation can be recovered by a subsequent run after six minutes. The service is never installed by Palace. To continue without it, use the project snapshot and review that artifact. Database backups include Palace employees, work history and artifact text; they do not include local model weights or the Blender source.
