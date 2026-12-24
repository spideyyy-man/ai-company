# AI Company
Launch **AI Company.exe** in this folder. The Windows desktop app owns its projects, employees, departments, credentials policies, work records and 3D hall. It runs with Project OS closed.

**Start:** Create a company, create a project inside it, open Departments to create a team, then use People to hire the first employee. Activate an employee after probation, grant the appropriate report permission, and assign a brief in Work desk. The 3D hall opens the same saved employee profiles.

**Storage:** The application identifier is studio.spideyy.aicompany. Its database is %LOCALAPPDATA%\studio.spideyy.aicompany\company.sqlite. It never opens or imports the Project OS database at startup. The root executable is a local debug build, not a signed installer. It requires Windows and WebView2. On-device model drafting is optional and requires an installed Ollama model.

**Owner mode:** sign in once under AI connections (Claude or ChatGPT). Work you give starts by itself, comes back for review, and you accept it or send it back with a note. While it runs you see the time and, with Claude, the latest step, and you can Stop it. Starting work lets that employee write in the project folder and submit results. `node e2e/owner-mode.mjs` checks the whole loop with a stand-in AI.

**Develop and test:** npm ci, npm run tauri -- dev, npm test, cargo test --offline --manifest-path src-tauri/Cargo.toml. Build with npm run tauri -- build --debug --no-bundle. Run node e2e/standalone.mjs for a desktop test with its own temporary database. Prior embedded-version documentation in docs/agentic-palace is historical; the standalone entry point, project creation and storage are described here.


## Department hall and connections
Company reception opens onto a continuous walkable corridor. Use W A S D to walk, drag to look, or choose a destination. Department doors, employee monitors and the review counter show saved company records. The director’s desk opens delegation and the review room opens deliveries and approvals.

In AI connections, the Connectivity directory supports named API accounts for OpenAI, Anthropic, Google Gemini, OpenRouter, Groq, DeepSeek, Mistral and xAI. API credentials are encrypted for the current Windows user. Validate an account to discover models, choose which models are enabled, and send an explicit Director prompt. A listed model can still reject generation because of capabilities or provider permissions.

Create separate Claude Code or Codex profiles in the same directory, complete their official sign-in, then check the profile. In People, activate an employee and grant a connected account, optionally making it the default. Director-curated memory can be saved for an employee, project or assigned work, and archived when no longer relevant.

In Work desk, select an active employee, ready assignment, authorised CLI account, working directory and permission mode. Run assigned task uses that exact account and includes the employee's role, instructions and relevant memory. Output appears when the process finishes; Execution history retains the account, employee, work, permission mode, output and errors. Streaming and cancellation are not implemented.

The expandable legacy session-key workflow remains available for project-report drafts. Those legacy keys stay in process memory. Device terminal clients open interactive setup or check installed clients separately from tracked employee runs. Local Ollama drafting also remains available. Real provider validation, signed-in execution and paid API use require personal credentials and have not been verified by the offline acceptance tests.

Run `node e2e/connectivity-directory.mjs` after building to check named profiles, rejected credentials, employee access prerequisites, scoped memory, execution prerequisites and restart persistence in an isolated temporary company.
