# AI Company
Launch **AI Company.exe** in this folder. The Windows desktop app owns its projects, employees, departments, credentials policies, work records and 3D hall. It runs with Project OS closed.

**Start:** Create a company, create a project inside it, open Departments to create a team, then use People to hire the first employee. Activate an employee after probation, grant the appropriate report permission, and assign a brief in Work desk. The 3D hall opens the same saved employee profiles.

**Storage:** The application identifier is studio.spideyy.aicompany. Its database is %LOCALAPPDATA%\studio.spideyy.aicompany\company.sqlite. It never opens or imports the Project OS database at startup. The root executable is a local debug build, not a signed installer. It requires Windows and WebView2. On-device model drafting is optional and requires an installed Ollama model.

**Develop and test:** npm ci, npm run tauri -- dev, npm test, cargo test --offline --manifest-path src-tauri/Cargo.toml. Build with npm run tauri -- build --debug --no-bundle. Run node e2e/standalone.mjs for a desktop test with its own temporary database. Prior embedded-version documentation in docs/agentic-palace is historical; the standalone entry point, project creation and storage are described here.


## Department hall and connections
Company reception opens onto a continuous walkable corridor. Use W A S D to walk, drag to look, or choose a destination. Department doors, employee monitors and the review counter show saved company records. The director’s desk opens delegation and the review room opens deliveries and approvals.

In AI connections, verify a Claude (Anthropic), Gemini (Google) or OpenAI API key to discover model IDs. Keys are kept in process memory for that company. In People, select a model in the employee operating policy and enable report permission. On a brief awaiting review, use the explicit external-provider action to send its snapshot and instructions. A listed model can still reject a drafting request because of pricing, capabilities or provider permissions. Keys, generation and paid API use were not tested with personal accounts. Local Ollama drafting remains available. The Windows Codex option checks an existing official desktop CLI sign-in; it does not run coding tasks or sign in on behalf of a user.
