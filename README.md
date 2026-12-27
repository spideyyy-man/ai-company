# AI Company
Launch **AI Company.exe** in this folder. The Windows desktop app owns its projects, employees, departments, credentials policies, work records and 3D hall. It runs with Project OS closed.

**Start:** Create a company, create a project inside it, open Departments to create a team, then use People to hire the first employee. Activate an employee after probation, grant the appropriate report permission, and assign a brief in Work desk. The 3D hall opens the same saved employee profiles.

**Storage:** The application identifier is studio.spideyy.aicompany. Its database is %LOCALAPPDATA%\studio.spideyy.aicompany\company.sqlite. It never opens or imports the Project OS database at startup. The root executable is a local debug build, not a signed installer. It requires Windows and WebView2. On-device model drafting is optional and requires an installed Ollama model.

**Owner mode:** sign in once at Reception › Your AI, or under AI connections (Claude, ChatGPT or Google; no API key needed). Work you give starts by itself, comes back for review, and you accept it or send it back with a note. While it runs you see the time and, with Claude, the latest step, and you can Stop it. Starting work lets that employee write in the project folder and submit results. `node e2e/owner-mode.mjs` checks the whole loop with a stand-in AI.

**Develop and test:** npm ci, npm run tauri -- dev, npm test, cargo test --offline --manifest-path src-tauri/Cargo.toml. Build with npm run tauri -- build --debug --no-bundle. Run node e2e/standalone.mjs for a desktop test with its own temporary database. Prior embedded-version documentation in docs/agentic-palace is historical; the standalone entry point, project creation and storage are described here.


## Department hall and connections
The app opens as one full-window 3D world; People, Departments, Work, Runs, AI connections and Company settings open as sheets over it. Company reception opens onto a continuous walkable corridor. Use W A S D or the scroll wheel to walk, drag to look, or choose a destination. Department doors, employee monitors and the review counter show saved company records. The director’s desk opens delegation and the review room opens deliveries and approvals.

In AI connections, the Connectivity directory supports named API accounts for OpenAI, Anthropic, Google Gemini, OpenRouter, Groq, DeepSeek, Mistral and xAI. API credentials are encrypted for the current Windows user. Validate an account to discover models, choose which models are enabled, and send an explicit Director prompt. A listed model can still reject generation because of capabilities or provider permissions.

Create separate Claude Code or Codex profiles in the same directory, complete their official sign-in, then check the profile. In People, activate an employee and grant a connected account, optionally making it the default. Director-curated memory can be saved for an employee, project or assigned work, and archived when no longer relevant.

In Work desk, select an active employee, ready assignment, authorised CLI account, working directory and permission mode. Run assigned task uses that exact account and includes the employee's role, instructions and relevant memory. Output appears when the process finishes; Execution history retains the account, employee, work, permission mode, output and errors. Streaming and cancellation are not implemented.

The expandable legacy session-key workflow remains available for project-report drafts. Those legacy keys stay in process memory. Device terminal clients open interactive setup or check installed clients separately from tracked employee runs. Local Ollama drafting also remains available. Real provider validation, signed-in execution and paid API use require personal credentials and have not been verified by the offline acceptance tests.

Run `node e2e/connectivity-directory.mjs` after building to check named profiles, rejected credentials, employee access prerequisites, scoped memory, execution prerequisites and restart persistence in an isolated temporary company.

## Where the project stands (26 December 2026)
Work happens on the `owner-mode` branch; `main` is older. The root **AI Company.exe** is the release build of that branch (`npx tauri build --no-bundle`, then copy `src-tauri/target/release/ai-company.exe` over it).

**Walking:** movement lives in `src/components/OfficeWalk.tsx`; the walkable area, routes and limits live in `src/scene/officeLayout.ts`. One scroll can queue at most 8 m and carries you at most 9 m/s; every move is taken in short hops, so no input can pass through a wall or leave the grounds. Guided travel has a tested route between every pair of places. `E2E_WEBGL=1 node e2e/walk-physics.mjs` checks this in the real app.

**Checked on the final build:** `npm test`, `cargo test`, and these desktop suites, each run as `node e2e/<name>.mjs` after a debug build (`npm run build`, then `cargo build --features tauri/custom-protocol` in `src-tauri`): assignment-contract, company-settings (its default isolated mode; `--desktop` was not run), connectivity-directory, database-recovery, director-acceptance, director-configuration, give-work, library-skills, owner-mode (with `E2E_WEBGL=1`), project-files, run-review, shared-project, skills-acceptance, standalone, walk-physics, work-runs. standalone and owner-mode each failed once in a first step under machine load and passed when run again.

**Not verified:**
- No real sign-in has been run from the app for Claude, ChatGPT or Google, and no real AI has done an assignment; the suites use a stand-in.
- Google sign-in needs Google's Gemini CLI (`npm install -g @google/gemini-cli`, tested against 0.74.1). The app finds it, starts it with the Google sign-in selected and looks for the saved sign-in in the profile's `.gemini/oauth_creds.json`; a newer Gemini CLI may change any of that. Gemini employees edit files but never run commands.
- `e2e/realism-shots.mjs` only takes screenshots for judging the 3D views by eye. Old evidence screenshots, the multi-session hand-off log and two obsolete screenshot scripts were removed on 27 December 2026; they remain in git history.

**Known limits:**
- Database version 17 added Gemini. An older AI Company.exe refuses a database this version has opened.
- Below 800 px wide the app falls back to the older scrolling page; the window's minimum is 860 px.
- Forms are flat panels over the world, not objects in it. The World directory and the new-company form are still a page.
- Walking into a bollard or bench head-on stops you; step sideways to pass.
- The executable is unsigned and has no installer or auto-update.
