# Implementation status

Delivery checkpoint: migrations 14–20. Read [architecture](ARCHITECTURE.md), [execution](EXECUTION_MODEL.md), and [verification and limits](VERIFICATION.md). Partial means that only the named behavior is implemented. It does not close the whole requirement.

| ID | Requirement | Status and evidence |
|---|---|---|
| AP-0001 | You are the principal systems architect, product engineer, 3D technical director, security engineer and implementation lead for Agentic Palace inside the existing Project OS application. | Pending acceptance |
| AP-0002 | Treat Agentic Palace as a persistent AI organisation with real execution capabilities, not a decorative 3D chatbot gallery or a collection of disconnected agents. | Pending acceptance |
| AP-0003 | Treat Project OS as the host product and Agentic Palace as a major integrated subsystem that reuses existing Project OS capabilities wherever appropriate. | Pending acceptance |
| AP-0004 | Your objective is to inspect, design, implement, test, document and progressively deliver working software in the actual repository. | Pending acceptance |
| AP-0005 | Do not stop after producing a plan, mockup, architecture diagram or list of recommendations when implementation tools and repository access are available. | Pending acceptance |
| AP-0006 | Work in small, verifiable vertical slices that connect frontend, backend, persistence, execution and tests. | Pending acceptance |
| AP-0007 | Do not rewrite existing Project OS functionality merely to make the new subsystem easier to build. | Pending acceptance |
| AP-0008 | Do not assume the current repository matches historical descriptions; inspect the actual checked-out code before making decisions. | Pending acceptance |
| AP-0009 | Preserve existing user data, local workflows, configuration, project history, sessions, notes, tasks and automation behaviour. | Pending acceptance |
| AP-0010 | Prefer a simple, robust modular architecture over premature microservices or distributed infrastructure. | Pending acceptance |
| AP-0011 | Use explicit interfaces and domain boundaries so modules can evolve independently without becoming separate deployed services. | Pending acceptance |
| AP-0012 | Make evidence-backed decisions and clearly distinguish discovered facts, assumptions, proposals and implemented behaviour. | Pending acceptance |
| AP-0013 | Project OS is an existing local-first engineering platform located historically at D:/spideyy/Software Development/project-os; verify the current repository path before acting. | Inspected: PROJECT_OS_INTEGRATION.md |
| AP-0014 | The known host stack is Tauri 2, Rust, React, TypeScript, Tailwind CSS, SQLite and rusqlite; verify exact versions and patterns in the repository. | Inspected: PROJECT_OS_INTEGRATION.md |
| AP-0015 | The existing architecture includes Workspaces, Projects, Phases, Milestones, Tasks and execution history; preserve and extend these concepts rather than duplicating them. | Inspected: PROJECT_OS_INTEGRATION.md |
| AP-0016 | Known existing modules include Projects and workspace discovery, Git Tracker, Prompt Scheduler, Notes and Tasks, Calendar, Analytics and Settings; inspect each module. | Inspected: PROJECT_OS_INTEGRATION.md |
| AP-0017 | Known project workspace capabilities include terminal integration through ConPTY; inspect the current terminal lifecycle and security boundary. | Inspected: PROJECT_OS_INTEGRATION.md |
| AP-0018 | Known Claude capabilities include session discovery, linking, launching and resuming; reuse these integrations rather than creating a competing session manager. | Inspected: PROJECT_OS_INTEGRATION.md |
| AP-0019 | Known preview capabilities include approved development-server previews; preserve their approval and port-management rules. | Inspected: PROJECT_OS_INTEGRATION.md |
| AP-0020 | Known project intelligence includes knowledge, decisions, technical debt and project health; integrate Agentic Palace project context with these records. | Inspected: PROJECT_OS_INTEGRATION.md |
| AP-0021 | Known automation includes Windows Task Scheduler integration; inspect its ownership and avoid creating duplicate scheduling systems. | Inspected: PROJECT_OS_INTEGRATION.md |
| AP-0022 | Inspect repository instructions, README files, architecture documents, package manifests, Cargo manifests, migrations and test conventions. | Inspected: PROJECT_OS_INTEGRATION.md |
| AP-0023 | Inspect the current UI routes, component library, state management, styling tokens, icon system and responsive layout conventions. | Inspected: PROJECT_OS_INTEGRATION.md |
| AP-0024 | Inspect Rust commands, Tauri plugins, IPC contracts, database repositories, background services and filesystem access controls. | Inspected: PROJECT_OS_INTEGRATION.md |
| AP-0025 | Before modifying files, establish the repository root, current branch, working-tree status and existing uncommitted changes. | Pending acceptance |
| AP-0026 | Never discard, reset, overwrite or reformat unrelated user changes. | Pending acceptance |
| AP-0027 | Do not run destructive Git commands unless explicitly authorised and demonstrably necessary. | Pending acceptance |
| AP-0028 | Create a dedicated feature branch when the repository workflow supports it and the working tree permits safe branching. | Pending acceptance |
| AP-0029 | Use the repository's existing package manager, lockfiles, build scripts, lint rules and formatting configuration. | Pending acceptance |
| AP-0030 | Do not replace working dependencies with fashionable alternatives without a concrete technical reason. | Pending acceptance |
| AP-0031 | Do not upgrade Tauri, Rust, React, SQLite or other foundational dependencies casually. | Pending acceptance |
| AP-0032 | Inspect migration history before changing schemas and use forward-only, versioned database migrations. | Pending acceptance |
| AP-0033 | Back up or preserve user data before any migration that changes stored records or file layouts. | Pending acceptance |
| AP-0034 | Make changes in coherent commits or clearly documented checkpoints when Git operations are available. | Pending acceptance |
| AP-0035 | Keep secrets, API keys, local credentials, tokens and private project content out of source control and logs. | Pending acceptance |
| AP-0036 | After each implementation slice, report changed files, tests executed, results, known gaps and the next safe action. | Pending acceptance |
| AP-0037 | Project OS remains the user's engineering command centre and continues to own project discovery, project workspaces, Git activity, terminals, notes, tasks, calendar, analytics and settings. | Pending acceptance |
| AP-0038 | Agentic Palace owns the persistent AI organisation: worlds, departments, employees, managers, assignments, organisational workflows, workforce policies and organisational governance. | Pending acceptance |
| AP-0039 | Do not create a second project registry when Project OS already has a project entity and project discovery lifecycle. | Pending acceptance |
| AP-0040 | Do not create a second terminal manager when Project OS already owns terminal sessions and ConPTY integration. | Pending acceptance |
| AP-0041 | Do not create a competing Git tracker when Project OS already tracks repository activity and project changes. | Pending acceptance |
| AP-0042 | Do not duplicate Notes and Tasks, Calendar, Prompt Scheduler or existing project health records without proving a missing domain capability. | Pending acceptance |
| AP-0043 | Create explicit adapters from Agentic Palace to Project OS services instead of reaching into unrelated module internals. | Pending acceptance |
| AP-0044 | Keep the integration local-first and Windows-friendly; do not introduce mandatory cloud hosting or cloud databases. | Pending acceptance |
| AP-0045 | Allow configured external AI providers and CLI agents, but keep organisational metadata, project indexing, artifacts and execution records local by default. | Pending acceptance |
| AP-0046 | Treat external model calls as explicit provider operations governed by connection settings, data scope and user configuration. | Pending acceptance |
| AP-0047 | Preserve Project OS progressive Claude control: observe first, assist next, and orchestrate only when the user grants the required authority. | Pending acceptance |
| AP-0048 | Expose Agentic Palace through the existing Project OS navigation, command centre and project context rather than launching an unrelated standalone product. | Pending acceptance |
| AP-0049 | The Director is the human owner of each organisation and retains final authority over policy, global budgets and reserved decisions. | Pending acceptance |
| AP-0050 | Each World is a persistent company with its own identity, departments, employees, policies, projects, memory scopes and 3D environment. | Pending acceptance |
| AP-0051 | Employees are persistent organisational identities whose model, runtime and execution session can change independently. | Pending acceptance |
| AP-0052 | Projects are company-wide workloads and are not permanently owned by one department or one employee. | Pending acceptance |
| AP-0053 | Tasks are assigned to one accountable owner, with explicit contributors and optional bounded temporary subagents. | Pending acceptance |
| AP-0054 | Users can enter a department in the 3D environment and submit work directly to its manager. | Pending acceptance |
| AP-0055 | Users can also submit organisation-wide objectives through Central Command and the Chief Orchestrator. | Pending acceptance |
| AP-0056 | Both work-intake paths must converge into the same task, planning, scheduling, execution and evaluation infrastructure. | Pending acceptance |
| AP-0057 | The 3D environment must expose genuine operational state and actions rather than fictional animations. | Pending acceptance |
| AP-0058 | Every important visual status must be backed by a real record, event, execution state or explicitly labelled simulation. | Pending acceptance |
| AP-0059 | Every critical operation must also be available through a conventional accessible interface without requiring 3D navigation. | Pending acceptance |
| AP-0060 | Design for personal daily use first, but keep module boundaries and data models clean enough for future expansion. | Pending acceptance |
| AP-0061 | Implement a World Registry that creates, lists, opens, configures, archives and restores organisation worlds. | Verified by the desktop registry acceptance test and Rust registry tests. |
| AP-0062 | Give each world a stable ID, name, description, visual identity, organisation profile, configuration version and lifecycle state. | Implemented in migration 15 and the world settings form. |
| AP-0063 | Keep world-specific departments, employees, policies, projects, memory and communication scoped by world ID. | Partial. World configuration snapshots and project assignments are scoped. Other domains are pending. |
| AP-0064 | Support the initial Full-stack Web Engineering Company preset as configurable seed data, not hardcoded runtime logic. | Pending acceptance |
| AP-0065 | Support the initial Desktop and Mobile Application Engineering Company preset as configurable seed data, not hardcoded runtime logic. | Pending acceptance |
| AP-0066 | Implement World Creator as a guided configuration workflow for identity, departments, workforce, tools, models, policies and environment. | Pending acceptance |
| AP-0067 | Allow users to edit preset worlds after creation without corrupting existing assignments or historical records. | Pending acceptance |
| AP-0068 | Version world configuration and retain an audit trail for changes to roles, policies, departments and authority. | Partial. Registry changes retain snapshots. Role and policy history is pending. |
| AP-0069 | Prevent accidental cross-world employee, artifact, project, conversation and memory access. | Partial. Cross-world project reads, claims and removals tested. Employee runtime isolation is pending. |
| AP-0070 | Support world-level pause, archive, export and restore operations with explicit impact analysis. | Partial. Archive impact, reversible archive and restore verified. Pause and export pending. |
| AP-0071 | Allow a world to define its own working conventions, approved providers, model pools, budgets and escalation policies. | Pending acceptance |
| AP-0072 | Keep world creation idempotent so retries do not create duplicate organisations or duplicate default departments. | Partial: palace.rs, Palace.tsx, migration 14 |
| AP-0073 | Represent departments as persistent organisational units with stable IDs, names, descriptions, managers, members and capability profiles. | Pending acceptance |
| AP-0074 | Allow departments to define missions, responsibilities, supported project types and approved workflow templates. | Pending acceptance |
| AP-0075 | Allow each department to define specialist roles, skill taxonomies, tool policies, quality criteria and performance metrics. | Pending acceptance |
| AP-0076 | Support manager assignment, manager succession and manager absence without losing department history. | Pending acceptance |
| AP-0077 | Allow departments to request assistance from other departments through structured delegation requests. | Pending acceptance |
| AP-0078 | Do not allow a department manager to commandeer another department's employees without the receiving manager's agreement or authorised Chief intervention. | Pending acceptance |
| AP-0079 | Give each department a real operational state derived from its tasks, employee availability, blockers and deliverables. | Pending acceptance |
| AP-0080 | Provide department views for Overview, Workforce, Planned Work, Active Work, Review, Completed Work, Communication and Analytics. | Pending acceptance |
| AP-0081 | Make every department view filterable by project, owner, priority, status, date and risk. | Pending acceptance |
| AP-0082 | Show the department's active work and capacity without exposing project data the current user or employee cannot access. | Pending acceptance |
| AP-0083 | Support configurable department-specific KPIs while preserving organisation-wide core measurements. | Pending acceptance |
| AP-0084 | Make department creation, restructuring and retirement safe for active projects, employees, workflows and historical reports. | Pending acceptance |
| AP-0085 | Create a comprehensive Employee Profile with permanent employee ID, world ID, department ID, role, manager, status and profile version. | Implemented: permanent world-scoped profile, role, department, manager, status and revisions (workforce.rs, palace_policy.rs). |
| AP-0086 | Separate employee identity from the underlying LLM, model provider, CLI runtime, execution machine and temporary session. | Implemented for current adapter: employee identity survives changes to model and employment status. |
| AP-0087 | Give every employee a clear job title, mission, responsibilities, scope boundaries and expected deliverables. | Pending acceptance |
| AP-0088 | Define role-specific system instructions, operating procedures, communication style and decision authority as versioned configuration. | Pending acceptance |
| AP-0089 | Define required skills, optional skills, verified capabilities, proficiency evidence and skill confidence separately. | Partial: optional and required checks, rubric, numerical score and observed evidence. No independent verification or calibrated confidence. |
| AP-0090 | Define preferred models, minimum model capability, approved fallbacks and task-specific model constraints. | Partial: Director selects an installed local model; fallbacks and per-task constraints pending. |
| AP-0091 | Define default tools, temporary tool request rules, read/write scopes and destructive-action restrictions. | Pending acceptance |
| AP-0092 | Define memory scopes, retrieval permissions, retention rules and knowledge-promotion authority for each employee. | Pending acceptance |
| AP-0093 | Define concurrency limits, maximum active assignments, delegation depth, subtask limits and execution budgets. | Partial: assignment capacity, local device slot and artifact-version budget; no subtask delegation. |
| AP-0094 | Define evaluation requirements, quality thresholds, revision policy and evidence requirements per employee role. | Pending acceptance |
| AP-0095 | Define availability preferences, working windows, cooldown policies and self-reporting capabilities. | Pending acceptance |
| AP-0096 | Define the employee's visual representation, room assignment, avatar or non-human visual identity and animation profile independently of execution logic. | Pending acceptance |
| AP-0097 | Implement an Employee Factory that can generate a proposed employee profile from a department capability gap. | Partial: three Director-reviewed draft roles, not automatic gap detection. |
| AP-0098 | Before creating an employee, check the existing workforce for duplicate roles, overlapping skills and available capacity. | Partial: department-scoped title match and active assignment slots; skill overlap is not inferred. |
| AP-0099 | Generate role instructions, responsibilities, skills, tool templates, memory scopes, model preferences and evaluation plans as a reviewable proposal. | Partial: template previews mission, instructions and a work sample; grants and assessments are configured separately. |
| AP-0100 | Allow authorised department managers to create employee definitions within workforce and budget policies. | Pending acceptance |
| AP-0101 | Place newly created employees into probation until they pass configured capability checks and evaluation tasks. | Director-assessed work samples: configured required checks must pass on the current revision. Automated exams remain open. |
| AP-0102 | Support Draft, Probation, Active, Suspended and Retired employment states. | Partial: probation, active, suspended and retired; no draft employment state. |
| AP-0103 | Track Busy, Available and Unavailable as operational availability states rather than permanent employment states. | Pending acceptance |
| AP-0104 | Allow employees to self-report availability, workload concerns, capability gaps and requests for role or department changes. | Pending acceptance |
| AP-0105 | Require authorised managers or policies to approve transfers, promotions, suspension, activation and retirement. | Pending acceptance |
| AP-0106 | Allow employees to request retirement but never permit them to retire themselves or erase their history. | Pending acceptance |
| AP-0107 | On suspension, stop new assignments and safely pause, finish or reassign active work according to policy. | Implemented for briefs: new assignments require active status; open work is held for handoff; in-flight model writes recheck authority. |
| AP-0108 | On retirement, revoke execution credentials while preserving identity, provenance, artifacts, evaluations and memory history. | Partial: retirement blocks new work and preserves artifacts and identity; evaluation and memory governance pending. |
| AP-0109 | Enforce exactly one accountable owner for every active task or work package. | Implemented for Palace briefs: a single owner is required; handoff preserves history. |
| AP-0110 | Represent contributors as separate assignments with explicit responsibilities and deliverable expectations. | Partial: one optional distinct contributor; separate contributor deliverable contract pending. |
| AP-0111 | Allow the task owner to coordinate contributors, integrate outputs, resolve task-level conflicts and submit the final deliverable. | Pending acceptance |
| AP-0112 | Keep department managers responsible for supervision and outcomes without making them the default owner of every task. | Pending acceptance |
| AP-0113 | Allow permanent employees to create bounded temporary subagents for suitable subtasks. | Pending acceptance |
| AP-0114 | Give each subagent a parent employee, parent assignment, limited scope, budget, concurrency limit and explicit permissions. | Pending acceptance |
| AP-0115 | Propagate parent cancellation to child subagents unless a safe handoff policy explicitly preserves a child task. | Pending acceptance |
| AP-0116 | Prevent temporary subagents from creating permanent employees or changing organisational policies. | Pending acceptance |
| AP-0117 | Keep all subagent outputs traceable to the original assignment and accountable owner. | Pending acceptance |
| AP-0118 | Implement explicit ownership transfer with previous owner, new owner, reason, timestamp and preserved task history. | Pending acceptance |
| AP-0119 | Require the new owner to receive relevant context, artifacts, checkpoints, outstanding obligations and permission scopes. | Pending acceptance |
| AP-0120 | Prevent shared ownership ambiguity by enforcing one accountable owner even when many employees contribute. | Pending acceptance |
| AP-0121 | Implement the Chief Orchestrator as a bounded-autonomous executive agent beneath the Director. | Pending acceptance |
| AP-0122 | Allow the Chief to coordinate departments, create organisation-wide plans and resolve routine cross-department conflicts within policy. | Pending acceptance |
| AP-0123 | Allow the Chief to allocate workforce and resources only within approved budgets, capacity and permission boundaries. | Pending acceptance |
| AP-0124 | Allow the Chief to coordinate organisation-wide project priorities without silently changing Director-reserved strategy. | Pending acceptance |
| AP-0125 | Allow department managers to plan their department's work, allocate their employees and request external support. | Pending acceptance |
| AP-0126 | Require receiving department managers to accept, negotiate or reject incoming workforce requests within their authority. | Pending acceptance |
| AP-0127 | Route major priority conflicts, unresolved disputes and global resource conflicts to the Chief. | Pending acceptance |
| AP-0128 | Escalate policy changes, global budget increases, sensitive access grants and Director-reserved decisions to the Director. | Pending acceptance |
| AP-0129 | Prevent the Chief from modifying its own authority, bypassing policy enforcement or granting itself permissions. | Pending acceptance |
| AP-0130 | Persist Chief decisions with objective, policy basis, alternatives, affected departments, resource impact and outcome. | Pending acceptance |
| AP-0131 | Give managers and the Chief distinct role instructions, capabilities, tool permissions, memory scopes and evaluation criteria. | Pending acceptance |
| AP-0132 | Use deterministic policy checks for authority; never rely only on a system prompt to enforce executive boundaries. | Pending acceptance |
| AP-0133 | Use the existing Project OS project registry as the canonical source for registered projects. | Pending acceptance |
| AP-0134 | Connect an Agentic Palace project reference to the existing Project OS project ID rather than creating a duplicate project record. | Pending acceptance |
| AP-0135 | Reuse Project OS workspace discovery and its accepted hybrid automatic-plus-manual project discovery model. | Pending acceptance |
| AP-0136 | Reuse the existing workspace-to-project relationship and adaptive project organisation instead of forcing every project into a rigid template. | Pending acceptance |
| AP-0137 | Reuse Project OS phases, milestones and tasks where their semantics match the new workflow domain. | Pending acceptance |
| AP-0138 | Create explicit mappings between Project OS tasks and Agentic Palace assignments without confusing the two lifecycles. | Pending acceptance |
| AP-0139 | Reuse Project OS Git Tracker for repository state, branches, commits and change history. | Pending acceptance |
| AP-0140 | Reuse existing terminal and ConPTY services for authorised host-side execution. | Pending acceptance |
| AP-0141 | Reuse Claude session discovery, linking, launching and resuming through a dedicated execution adapter. | Pending acceptance |
| AP-0142 | Reuse approved development-server preview mechanisms and their existing access controls. | Pending acceptance |
| AP-0143 | Connect Agentic Palace project memory to Project OS knowledge, architecture decisions, technical debt and project health records. | Pending acceptance |
| AP-0144 | Show Agentic Palace assignments and deliverables inside the relevant Project OS project workspace. | Pending acceptance |
| AP-0145 | Implement an AI Project Analyst that inspects only repositories and assets explicitly registered or authorised in Project OS. | Pending acceptance |
| AP-0146 | Discover language, framework, package manager, frontend, backend, database, API contracts, schemas and deployment configuration. | Pending acceptance |
| AP-0147 | Identify directory structure, important modules, entry points, tests, build scripts and local development workflows. | Pending acceptance |
| AP-0148 | Inspect project documentation, architecture decisions, technical debt and existing task history where access is authorised. | Pending acceptance |
| AP-0149 | Generate an architecture map and project profile with confidence and source provenance. | Pending acceptance |
| AP-0150 | Record unknowns and conflicting assumptions instead of inventing missing project details. | Pending acceptance |
| AP-0151 | Allow the user to review and correct the generated project profile before it becomes trusted project knowledge. | Pending acceptance |
| AP-0152 | Index relevant project documentation and code using lexical search, metadata filtering and vector retrieval where appropriate. | Pending acceptance |
| AP-0153 | Use code-aware parsing and symbol relationships when they materially improve repository understanding. | Pending acceptance |
| AP-0154 | Treat the live repository and current Git state as the source of truth for current code. | Pending acceptance |
| AP-0155 | Exclude secrets, environment files, generated build output, vendor folders and irrelevant binary directories from indexing by default. | Pending acceptance |
| AP-0156 | Enforce project scope and permissions at retrieval time so employees cannot retrieve unrelated project content. | Pending acceptance |
| AP-0157 | Provide Department Intake for assignments submitted directly to a department manager. | Pending acceptance |
| AP-0158 | Provide Central Command Intake for organisation-wide objectives submitted to the Chief Orchestrator. | Pending acceptance |
| AP-0159 | Normalize both intake paths into the same objective, project, task and workflow services. | Pending acceptance |
| AP-0160 | Allow a standalone task without forcing creation of a new project. | Pending acceptance |
| AP-0161 | Allow an objective to create or reference an existing Project OS project after explicit project resolution. | Pending acceptance |
| AP-0162 | Generate a structured task contract containing objective, scope, exclusions, deliverables and constraints. | Pending acceptance |
| AP-0163 | Generate measurable acceptance criteria from the task description and relevant project context. | Pending acceptance |
| AP-0164 | Require the accountable owner to validate and refine generated acceptance criteria before execution. | Pending acceptance |
| AP-0165 | Require manager approval for configured high-impact or cross-department acceptance criteria. | Pending acceptance |
| AP-0166 | Require Director approval only for configured Director-reserved or organisation-level risk categories. | Pending acceptance |
| AP-0167 | Version acceptance criteria whenever requirements change and preserve the criteria used for each execution. | Pending acceptance |
| AP-0168 | Ask concise clarification questions when an essential requirement is ambiguous; do not invent critical product behaviour. | Pending acceptance |
| AP-0169 | Implement a durable hybrid workflow engine using a versioned directed acyclic graph for dependencies. | Pending acceptance |
| AP-0170 | Represent task nodes, approval nodes, evaluation nodes, integration nodes and conditional control nodes explicitly. | Pending acceptance |
| AP-0171 | Represent dependencies as directed edges and validate the graph for cycles before activation. | Pending acceptance |
| AP-0172 | Allow independent nodes to execute in parallel when resource and permission constraints permit. | Pending acceptance |
| AP-0173 | Allow sequential dependencies, conditional branches, approval gates, retries and bounded replanning. | Pending acceptance |
| AP-0174 | Separate reusable workflow definitions from individual workflow runs. | Pending acceptance |
| AP-0175 | Persist workflow definitions, run versions, node states, edges, attempts, approvals and events. | Pending acceptance |
| AP-0176 | Keep the Organisation Workflow Engine separate from each employee's individual Agent Reasoning Runtime. | Pending acceptance |
| AP-0177 | Allow employees to propose workflow changes when they discover new dependencies or better approaches. | Pending acceptance |
| AP-0178 | Validate proposed graph changes against scope, authority, deadlines, resource budgets and affected completed work. | Pending acceptance |
| AP-0179 | Require the appropriate manager, Chief or Director approval for changes that exceed employee assignment boundaries. | Pending acceptance |
| AP-0180 | Preserve completed work and historical graph versions when replanning; never silently rewrite execution history. | Pending acceptance |
| AP-0181 | Allow employees to create subtasks autonomously only within their assignment's approved scope and limits. | Pending acceptance |
| AP-0182 | Enforce maximum subtask count, delegation depth, concurrency, budget and execution duration at the service boundary. | Pending acceptance |
| AP-0183 | Check proposed subtasks for duplicates, dependency conflicts and unnecessary decomposition. | Pending acceptance |
| AP-0184 | Require approval for changes affecting another department, project scope, deadline, priority, global resources or permissions. | Pending acceptance |
| AP-0185 | Discover eligible employees by verified skill compatibility, role, permission, availability and workload. | Pending acceptance |
| AP-0186 | Use performance evidence with confidence and sample size rather than trusting self-reported ability. | Pending acceptance |
| AP-0187 | Adapt performance weighting to task difficulty, risk, urgency, role fit and employee experience. | Pending acceptance |
| AP-0188 | Prevent high performers from monopolising assignments through workload balancing and controlled exploration opportunities. | Pending acceptance |
| AP-0189 | Support manual scheduling overrides with reason, actor and audit history. | Pending acceptance |
| AP-0190 | Reserve employee and machine capacity transactionally to prevent double allocation. | Pending acceptance |
| AP-0191 | Expire abandoned reservations safely and re-evaluate eligibility before dispatch. | Pending acceptance |
| AP-0192 | Explain scheduling decisions with eligible candidates, exclusion reasons, ranking factors and selected constraints. | Pending acceptance |
| AP-0193 | Build a Native Agent Runtime for planning, research, analysis, documentation and lightweight controlled tool operations. | Pending acceptance |
| AP-0194 | Build an External Coding Runtime adapter layer for supported coding agents such as Claude Code and Codex. | Pending acceptance |
| AP-0195 | Build a Custom Tool Executor for browser, Git, filesystem, terminal, database, testing and API operations. | Pending acceptance |
| AP-0196 | Keep department and employee definitions independent of any single provider, CLI agent or coding runtime. | Pending acceptance |
| AP-0197 | Define common adapter lifecycle operations for initialization, execution, event streaming, interruption, resume, artifact collection and termination. | Pending acceptance |
| AP-0198 | Normalize runtime events into a common schema while retaining provider-specific metadata where necessary. | Pending acceptance |
| AP-0199 | Support runtime capability discovery so the scheduler knows whether a runtime supports vision, terminal access, repository editing or other required features. | Pending acceptance |
| AP-0200 | Treat a provider subscription and API entitlement as separate things; use only officially supported authentication methods. | Pending acceptance |
| AP-0201 | Do not claim control over internal model routing performed privately inside an external coding runtime. | Pending acceptance |
| AP-0202 | Persist execution start, state transitions, tool calls, outputs, errors, resource use and termination results. | Pending acceptance |
| AP-0203 | Support bounded retries and adapter health checks without repeating unsafe non-idempotent operations. | Pending acceptance |
| AP-0204 | Allow an employee to resume a supported execution using durable checkpoints and the correct workspace reference. | Pending acceptance |
| AP-0205 | Create workspaces per assignment or coordinated task group rather than permanently per employee. | Pending acceptance |
| AP-0206 | Reuse Project OS project workspaces and repository references where appropriate. | Pending acceptance |
| AP-0207 | Use Git worktrees or isolated working directories for concurrent coding assignments. | Pending acceptance |
| AP-0208 | Protect the main branch and require controlled integration before merging assignment changes. | Pending acceptance |
| AP-0209 | Provide an integration workspace for combining contributions, resolving conflicts and running integration tests. | Pending acceptance |
| AP-0210 | Support non-Git projects through snapshots, explicit synchronization and controlled file-change tracking. | Pending acceptance |
| AP-0211 | Use local Windows host execution for tasks requiring installed Windows tools, GUI applications or native desktop testing. | Pending acceptance |
| AP-0212 | Use Docker or WSL2 workers for isolated, reproducible, headless or higher-risk execution when suitable. | Pending acceptance |
| AP-0213 | Route work according to OS requirements, tool availability, risk, resource capacity and project constraints. | Pending acceptance |
| AP-0214 | Restrict container mounts, network access, user privileges, CPU, memory and execution duration. | Pending acceptance |
| AP-0215 | Never expose an unrestricted Docker socket or unrestricted host filesystem to an agent. | Pending acceptance |
| AP-0216 | Collect changed files, Git diffs, logs, checkpoints and artifacts before workspace cleanup. | Pending acceptance |
| AP-0217 | Create a central Tool Registry describing tool identity, category, capabilities, schemas, risk and required permissions. | Pending acceptance |
| AP-0218 | Support native tools, MCP integrations, Project OS services and custom execution adapters through explicit interfaces. | Pending acceptance |
| AP-0219 | Assign permanent default tools to employees according to their role and approved capability profile. | Pending acceptance |
| AP-0220 | Allow temporary assignment-specific tool capabilities with explicit scope and expiry. | Pending acceptance |
| AP-0221 | Require employees to request capabilities they do not currently possess. | Pending acceptance |
| AP-0222 | Validate capability requests against department policy, assignment scope and resource budget. | Pending acceptance |
| AP-0223 | Require human or manager approval for sensitive, destructive or high-impact tool operations. | Pending acceptance |
| AP-0224 | Enforce permissions in the execution service and operating-system boundary, not only in model instructions. | Pending acceptance |
| AP-0225 | Log tool invocation identity, assignment, arguments with secret redaction, result, duration and approval reference. | Pending acceptance |
| AP-0226 | Validate tool inputs and outputs with typed schemas and bounded payload sizes. | Pending acceptance |
| AP-0227 | Prevent tools from silently changing permission policies, employee authority or audit history. | Pending acceptance |
| AP-0228 | Provide immediate revocation for credentials and tool grants when assignments are cancelled or employees are suspended. | Pending acceptance |
| AP-0229 | Separate Provider, Connection, Model, Runtime and Adapter as different domain entities. | Pending acceptance |
| AP-0230 | Support direct API keys, officially supported OAuth, existing CLI runtimes and local inference endpoints. | Pending acceptance |
| AP-0231 | Keep credentials in an encrypted local credential vault or the safest supported operating-system secret store. | Pending acceptance |
| AP-0232 | Never place raw API keys in prompts, employee memory, logs, artifacts or ordinary database text fields. | Pending acceptance |
| AP-0233 | Use scoped credential injection and revoke temporary credentials when execution ends. | Pending acceptance |
| AP-0234 | Track provider availability, rate limits, errors, latency, token usage and configured costs. | Pending acceptance |
| AP-0235 | Route tasks according to capability requirements, minimum quality, latency, availability, cost and user preferences. | Pending acceptance |
| AP-0236 | Use compatible fallbacks only when the fallback satisfies the task's required capabilities and security constraints. | Pending acceptance |
| AP-0237 | Allow manual model and runtime overrides with clear indication of which constraints are being overridden. | Pending acceptance |
| AP-0238 | Record model routing decisions and actual provider/runtime usage for audit and cost analysis. | Pending acceptance |
| AP-0239 | Support local models without assuming they have the same context, tool, vision or reasoning capabilities as hosted models. | Pending acceptance |
| AP-0240 | Make provider outages recoverable without losing task state, workspace changes or execution provenance. | Pending acceptance |
| AP-0241 | Implement session, individual, department, project and organisation memory scopes. | Pending acceptance |
| AP-0242 | Allow employees to learn temporary task-level lessons immediately within the current assignment context. | Pending acceptance |
| AP-0243 | Represent reusable lessons as proposals containing content, scope, source, evidence, confidence and version. | Pending acceptance |
| AP-0244 | Require validation and approval before promoting reusable knowledge into shared department or organisation memory. | Pending acceptance |
| AP-0245 | Keep project-specific knowledge scoped to its project unless a separate promotion is approved. | Pending acceptance |
| AP-0246 | Preserve rejected lesson history without retrieving rejected content as trusted knowledge. | Pending acceptance |
| AP-0247 | Retrieve memory using semantic relevance, lexical relevance, metadata filters, freshness and permission scope. | Pending acceptance |
| AP-0248 | Enforce access policy before retrieved memory is included in an employee's context. | Pending acceptance |
| AP-0249 | Attach source provenance and freshness information to retrieved knowledge. | Pending acceptance |
| AP-0250 | Detect contradictory or stale lessons and surface conflicts rather than silently choosing one. | Pending acceptance |
| AP-0251 | Use PostgreSQL and pgvector initially where they fit the existing local database architecture and performance constraints. | Pending acceptance |
| AP-0252 | Keep large supporting files in the artifact storage system and store references in memory records. | Pending acceptance |
| AP-0253 | Implement one communication backend shared by the 3D environment and conventional Project OS interfaces. | Pending acceptance |
| AP-0254 | Support global inbox, direct employee conversations, department channels, Central Command and contextual project/task conversations. | Pending acceptance |
| AP-0255 | Associate conversations with world, department, employee, project, task, workflow and artifact references where applicable. | Pending acceptance |
| AP-0256 | Distinguish ordinary chat from structured questions, task requests, approvals, blockers, progress updates and escalations. | Pending acceptance |
| AP-0257 | Persist important messages before broadcasting them to connected clients. | Pending acceptance |
| AP-0258 | Use WebSockets for live delivery without treating sockets as the durable message store. | Pending acceptance |
| AP-0259 | Use the existing local event infrastructure where possible and avoid introducing duplicate event buses. | Pending acceptance |
| AP-0260 | Create a Director Attention Engine that classifies urgency, impact, risk and need for Director intervention. | Pending acceptance |
| AP-0261 | Prevent employees from self-labeling messages as urgent to bypass notification policy. | Pending acceptance |
| AP-0262 | Keep all important communications in the inbox even when notifications are suppressed or aggregated. | Pending acceptance |
| AP-0263 | Support immediate alerts for mandatory security events and Director-only approvals. | Pending acceptance |
| AP-0264 | Provide daily and weekly digests with evidence links and drill-down to the original records. | Pending acceptance |
| AP-0265 | Treat structured, versioned artifacts as the primary deliverables and conversations as supporting coordination. | Pending acceptance |
| AP-0266 | Support code references, commits, patches, documents, designs, research, datasets, media, test reports and operational records. | Pending acceptance |
| AP-0267 | Give every artifact a stable identity and every submitted version an immutable version identity. | Pending acceptance |
| AP-0268 | Record artifact provenance including employee, contributors, task, workflow, execution, timestamp and content hash. | Pending acceptance |
| AP-0269 | Map artifacts and evidence to the acceptance criteria they satisfy. | Pending acceptance |
| AP-0270 | Store artifact metadata and relationships in the canonical local database. | Pending acceptance |
| AP-0271 | Store binary files in local-first storage behind an interchangeable storage adapter. | Pending acceptance |
| AP-0272 | Use Git repositories as the source of truth for source-code history and reference commits instead of copying entire repositories unnecessarily. | Pending acceptance |
| AP-0273 | Use atomic temporary writes, checksums and reconciliation to handle crashes between filesystem and database operations. | Pending acceptance |
| AP-0274 | Prevent deletion of artifacts referenced by active tasks, evaluations, audit records or accepted deliverables. | Pending acceptance |
| AP-0275 | Implement hierarchical inherited permissions with explicit restrictions overriding inherited grants. | Pending acceptance |
| AP-0276 | Ensure workspace files, checkpoints, knowledge documents and official artifacts have distinct lifecycle and access semantics. | Pending acceptance |
| AP-0277 | Use risk-based multi-stage evaluation rather than forcing every task through every review stage. | Pending acceptance |
| AP-0278 | Support employee self-check, independent specialist evaluation, department manager review and Director approval when configured. | Pending acceptance |
| AP-0279 | Give evaluators original requirements, approved acceptance criteria, deliverables and relevant evidence. | Pending acceptance |
| AP-0280 | Keep independent evaluators separate from the employee's own reasoning where practical. | Pending acceptance |
| AP-0281 | Use deterministic tests, builds, static analysis and security checks wherever possible. | Pending acceptance |
| AP-0282 | Use AI evaluation as a complementary assessment, not as a replacement for reproducible tests. | Pending acceptance |
| AP-0283 | Return approved, revision_required, rejected or blocked outcomes with criteria-level evidence. | Pending acceptance |
| AP-0284 | Require revision requests to identify the failed criterion, evidence, expected correction and priority. | Pending acceptance |
| AP-0285 | Preserve every submitted artifact version and evaluation result. | Pending acceptance |
| AP-0286 | Prevent an employee from marking its own deliverable accepted without the required evaluation authority. | Pending acceptance |
| AP-0287 | Calibrate evaluation criteria to role, task difficulty, project context and risk. | Pending acceptance |
| AP-0288 | Track false positives, false negatives, evaluator disagreement and acceptance quality over time. | Pending acceptance |
| AP-0289 | Classify failures as transient, reasoning, knowledge, capability, dependency, resource, permission, quality or security related. | Pending acceptance |
| AP-0290 | Allow bounded employee self-recovery through retries and replanning within approved time, cost and iteration budgets. | Pending acceptance |
| AP-0291 | Allow employees to request specialist assistance through manager and policy-controlled routing. | Pending acceptance |
| AP-0292 | Escalate security, destructive, permission and high-impact blockers immediately according to policy. | Pending acceptance |
| AP-0293 | Preserve execution checkpoints, plan versions, tool outcomes, workspace changes and failure evidence. | Pending acceptance |
| AP-0294 | Use bounded retry with backoff for transient failures and avoid retrying unsafe non-idempotent operations blindly. | Pending acceptance |
| AP-0295 | Support pause, resume, reassign, wait, cancel and controlled compensation outcomes. | Pending acceptance |
| AP-0296 | Keep task and workflow state durable across application restart, provider outage and machine reboot where technically feasible. | Pending acceptance |
| AP-0297 | Extract proposed lessons from failure and recovery evidence without assuming one successful workaround is universally correct. | Pending acceptance |
| AP-0298 | Require evidence and appropriate approval before promoting lessons to department or organisation memory. | Pending acceptance |
| AP-0299 | Keep rejected or superseded lessons in review history but exclude them from trusted retrieval. | Pending acceptance |
| AP-0300 | Expose recovery attempts, consumed budgets, unresolved blockers and escalation reasons in the Director interface. | Pending acceptance |
| AP-0301 | Measure employee performance across execution reliability, deliverable quality, manager feedback and project outcomes. | Pending acceptance |
| AP-0302 | Use role-specific and task-context-aware measurements rather than one universal employee productivity score. | Pending acceptance |
| AP-0303 | Track evidence volume, sample size, confidence and task difficulty alongside every performance assessment. | Pending acceptance |
| AP-0304 | Distinguish necessary revisions from preventable defects and do not treat all revisions as failures. | Pending acceptance |
| AP-0305 | Use adaptive performance-aware scheduling based on task risk, difficulty, urgency, role fit and employee experience. | Pending acceptance |
| AP-0306 | Prevent high-performing employees from monopolising work and provide controlled opportunities for probationary employees. | Pending acceptance |
| AP-0307 | Define organisation-wide core KPIs for delivery, quality, workforce, blockers and resource efficiency. | Pending acceptance |
| AP-0308 | Allow department-specific KPIs for specialist work such as backend reliability, frontend accessibility, design usability and research reproducibility. | Pending acceptance |
| AP-0309 | Allow project-level success metrics derived from project objectives and acceptance criteria. | Pending acceptance |
| AP-0310 | Require every KPI to define formula, unit, source, owner, reporting window, confidence and anti-gaming rules. | Pending acceptance |
| AP-0311 | Use shared target governance: Director sets organisation targets, managers propose department targets and Chief checks alignment and feasibility. | Pending acceptance |
| AP-0312 | Keep measured facts separate from AI-generated explanations and label interpretations as such. | Pending acceptance |
| AP-0313 | Provide a live organisational dashboard with drill-down from world to department, project, task, employee and execution evidence. | Pending acceptance |
| AP-0314 | Generate daily executive briefings covering progress, accepted deliverables, blockers, risks and decisions required. | Pending acceptance |
| AP-0315 | Generate weekly reports covering department outcomes, project trends, workforce health, quality and resource use. | Pending acceptance |
| AP-0316 | Generate immediate exception reports for critical security events, major blockers, policy violations and Director-only approvals. | Pending acceptance |
| AP-0317 | Allow the Director to override, pause, cancel, reassign, reprioritise or freeze organisational work. | Pending acceptance |
| AP-0318 | Treat Director authority as final while preserving execution safety and operational consistency. | Pending acceptance |
| AP-0319 | Analyse affected workflows, dependencies, credentials, workspaces and irreversible side effects before applying an override. | Pending acceptance |
| AP-0320 | Apply safe reversible changes immediately and use controlled interruption or compensation for irreversible operations. | Pending acceptance |
| AP-0321 | Never claim a rollback or compensation succeeded without verifying the resulting state. | Pending acceptance |
| AP-0322 | Persist every Director command with actor, target, reason, previous state, new state, checks and result. | Pending acceptance |
| AP-0323 | Require the Chief to explain consequences and alternatives without giving it veto authority over the Director. | Pending acceptance |
| AP-0324 | Keep override history immutable and visible to authorised auditors. | Pending acceptance |
| AP-0325 | Build the 3D environment as a functional representation of a persistent company, not a generic sci-fi lobby. | Pending acceptance |
| AP-0326 | Create a coherent world layout with an entrance, central hub, department buildings, shared facilities and optional expansion zones. | Pending acceptance |
| AP-0327 | Use a clear visual hierarchy so the Director can identify Central Command, departments, active work and important alerts quickly. | Pending acceptance |
| AP-0328 | Give each department a distinct architectural identity based on its function while preserving a shared world design language. | Pending acceptance |
| AP-0329 | Use believable scale, readable pathways, deliberate sightlines and clear navigation landmarks. | Pending acceptance |
| AP-0330 | Design the central hub as the primary orientation and organisation overview location. | Pending acceptance |
| AP-0331 | Provide a world map or minimap so users can navigate without physically walking through every corridor. | Pending acceptance |
| AP-0332 | Allow click-to-travel, teleport, orbit, pan, zoom and optional first-person navigation with configurable controls. | Pending acceptance |
| AP-0333 | Support keyboard, mouse and controller-friendly navigation where practical. | Pending acceptance |
| AP-0334 | Keep all important actions accessible through conventional panels and keyboard navigation. | Pending acceptance |
| AP-0335 | Use visual states for available, busy, blocked, review, completed and attention-required work. | Pending acceptance |
| AP-0336 | Ensure decorative objects never obscure navigation, labels, employees or important interaction targets. | Pending acceptance |
| AP-0337 | Design Central Command as the executive control centre containing organisational health, project priorities, alerts and Chief communication. | Pending acceptance |
| AP-0338 | Give Central Command a prominent command interface without turning the room into an unreadable wall of tiny holograms. | Pending acceptance |
| AP-0339 | Design each department building with a recognisable exterior silhouette, entrance, signage and colour/material identity. | Pending acceptance |
| AP-0340 | Provide a department lobby that summarises manager, workforce, current assignments, planned work and department health. | Pending acceptance |
| AP-0341 | Provide department rooms or zones for active work, review, completed work, communication and analytics. | Pending acceptance |
| AP-0342 | Use floor plans and room labels that remain understandable at different camera distances. | Pending acceptance |
| AP-0343 | Allow department buildings to expand or change layout when the user adds departments. | Pending acceptance |
| AP-0344 | Represent cross-department dependencies visually without creating misleading physical ownership boundaries. | Pending acceptance |
| AP-0345 | Use clear wayfinding between the central hub, departments, shared facilities and project spaces. | Pending acceptance |
| AP-0346 | Provide a reduced-motion and low-detail mode for performance and accessibility. | Pending acceptance |
| AP-0347 | Make the 3D environment responsive to window resizing and different display aspect ratios. | Pending acceptance |
| AP-0348 | Keep 3D navigation state separate from operational task state so closing the 3D view never stops real work. | Pending acceptance |
| AP-0349 | Give each employee a persistent visual identity that is configurable and not coupled to the employee's underlying model provider. | Pending acceptance |
| AP-0350 | Use a coherent stylised visual direction rather than chasing photorealism that harms readability and performance. | Pending acceptance |
| AP-0351 | Support configurable humanoid, abstract, robotic or role-themed representations where appropriate. | Pending acceptance |
| AP-0352 | Never use avatar appearance as a proxy for capability, trustworthiness, seniority or performance. | Pending acceptance |
| AP-0353 | Give employees identifiable nameplates, role labels and department affiliation with distance-aware visibility. | Pending acceptance |
| AP-0354 | Represent availability and execution state using accessible icons, labels and subtle animation rather than colour alone. | Pending acceptance |
| AP-0355 | Design employee rooms as functional inspection spaces with profile, skills, assignments, memory summary, tools and performance evidence. | Pending acceptance |
| AP-0356 | Allow the Director to open an employee conversation directly from the avatar or employee profile. | Pending acceptance |
| AP-0357 | Allow the Director to inspect current and historical assignments without interrupting the employee's active execution. | Pending acceptance |
| AP-0358 | Show an employee's active execution only when the data is real and permissions allow the Director to view it. | Pending acceptance |
| AP-0359 | Use idle, walking, working, discussing, blocked and celebration animations sparingly and only when state supports them. | Pending acceptance |
| AP-0360 | Provide a reduced-motion mode and avoid constant looping animations that waste GPU resources. | Pending acceptance |
| AP-0361 | Represent project workspaces as accessible spaces linked to actual Project OS project records. | Pending acceptance |
| AP-0362 | Allow users to inspect project objectives, assigned departments, active tasks, milestones, artifacts and evaluations. | Pending acceptance |
| AP-0363 | Represent task dependency graphs through readable visual overlays rather than forcing users to infer dependencies from avatar movement. | Pending acceptance |
| AP-0364 | Allow users to select a task node and open its real task contract, owner, contributors, status and evidence. | Pending acceptance |
| AP-0365 | Show blockers and approval gates with explicit labels and links to the underlying records. | Pending acceptance |
| AP-0366 | Represent execution activity through real event streams such as tool calls, tests, progress and artifact creation. | Pending acceptance |
| AP-0367 | Do not animate an employee as working merely because an assignment exists; use the actual execution state. | Pending acceptance |
| AP-0368 | Provide timeline and graph views for workflow progress in addition to 3D spatial presentation. | Pending acceptance |
| AP-0369 | Allow the Director to open an artifact preview from a project room or employee room. | Pending acceptance |
| AP-0370 | Keep workspace and project data accessible when the user switches to a conventional Project OS page. | Pending acceptance |
| AP-0371 | Support large projects without loading every asset, employee and task into the 3D scene simultaneously. | Pending acceptance |
| AP-0372 | Use instancing, level of detail, culling and lazy loading for large scenes. | Pending acceptance |
| AP-0373 | Use Three.js through React Three Fiber for interactive real-time 3D scenes inside the React application. | Pending acceptance |
| AP-0374 | Use Drei utilities where they reduce complexity for cameras, controls, loaders, text, environment and scene helpers. | Pending acceptance |
| AP-0375 | Keep the 3D runtime in a clearly bounded frontend module with typed interfaces to application state. | Pending acceptance |
| AP-0376 | Separate scene graph objects from domain entities so a React component is not the source of truth for an employee or task. | Implemented in the workforce hall: scene stations resolve persisted employee IDs; the renderer owns no task or employee records. |
| AP-0377 | Load world geometry, textures, animations and environment assets asynchronously. | Pending acceptance |
| AP-0378 | Use GLTF or GLB as the preferred runtime asset format for authored 3D content. | Pending acceptance |
| AP-0379 | Use compressed textures and geometry formats only when the build pipeline and target hardware support them reliably. | Pending acceptance |
| AP-0380 | Implement level of detail for buildings, avatars, furniture and repeated environmental objects. | Pending acceptance |
| AP-0381 | Use instanced meshes for repeated objects such as windows, lights, desks and vegetation. | Pending acceptance |
| AP-0382 | Use frustum culling, occlusion-aware strategies and distance-based rendering to reduce GPU work. | Pending acceptance |
| AP-0383 | Dispose geometries, materials, textures, render targets and animation resources when scenes unload. | Pending acceptance |
| AP-0384 | Profile CPU, GPU, memory and draw calls on the actual Intel Iris Xe target machine before adding visual complexity. | Pending acceptance |
| AP-0385 | Use Blender when custom authored 3D assets materially improve the world, such as signature buildings, furniture, employee props, vehicles or environment landmarks. | Pending acceptance |
| AP-0386 | Do not use Blender for every 3D element; use procedural Three.js geometry for simple repeated shapes and runtime-generated indicators. | Pending acceptance |
| AP-0387 | Use Blender for complex topology, sculpted forms, custom UVs, authored materials, rigging, animation and carefully composed hero assets. | Pending acceptance |
| AP-0388 | Create reusable Blender scene templates for scale, units, naming, collections, materials, lighting and export settings. | Pending acceptance |
| AP-0389 | Use consistent real-world or documented world units so assets align correctly in the Three.js scene. | Pending acceptance |
| AP-0390 | Keep mesh topology efficient and remove hidden geometry, unnecessary modifiers and unused objects before export. | Pending acceptance |
| AP-0391 | Use sensible polygon budgets based on asset importance and viewing distance. | Pending acceptance |
| AP-0392 | Create LOD variants for hero assets that must remain visible from far away. | Pending acceptance |
| AP-0393 | Use PBR materials with consistent roughness, metallic, normal and base-colour conventions. | Pending acceptance |
| AP-0394 | Pack or correctly reference textures and verify texture colour spaces before export. | Pending acceptance |
| AP-0395 | Use glTF or GLB export with verified materials, transforms, normals, animations and texture references. | Pending acceptance |
| AP-0396 | Validate every exported asset in the actual React Three Fiber runtime rather than trusting Blender viewport appearance. | Pending acceptance |
| AP-0397 | Create a documented visual style guide before producing a large asset library. | Pending acceptance |
| AP-0398 | Use a futuristic but readable art direction with deliberate colour, silhouette, material contrast and lighting hierarchy. | Pending acceptance |
| AP-0399 | Prefer stylised premium architectural design over unnecessary photorealism. | Pending acceptance |
| AP-0400 | Use controlled emissive accents for active systems, signs and important interfaces rather than glowing every surface. | Pending acceptance |
| AP-0401 | Use baked lighting or lightmaps where appropriate for static architecture and dynamic lighting only where interaction requires it. | Pending acceptance |
| AP-0402 | Keep transparent materials and post-processing effects limited because they can be expensive on integrated graphics. | Pending acceptance |
| AP-0403 | Use texture atlases or shared materials for repeated assets where this reduces draw calls. | Pending acceptance |
| AP-0404 | Create rigs and animations only for assets that need them and keep animation complexity bounded. | Pending acceptance |
| AP-0405 | Use simple loops for idle and working states and event-triggered clips for meaningful transitions. | Pending acceptance |
| AP-0406 | Ensure exported animation names, skeleton hierarchy and root transforms follow a documented convention. | Pending acceptance |
| AP-0407 | Create thumbnail renders and asset previews for review before integrating large asset batches. | Pending acceptance |
| AP-0408 | Record asset source files, Blender version, export settings, dependencies and licence provenance. | Pending acceptance |
| AP-0409 | Create a consistent visual system shared by the 3D world, command centre, department pages and conventional project workspace. | Pending acceptance |
| AP-0410 | Use a restrained futuristic design language with strong typography, deliberate spacing and clear information hierarchy. | Pending acceptance |
| AP-0411 | Do not make every panel translucent, glowing or holographic; reserve effects for hierarchy and meaningful state. | Pending acceptance |
| AP-0412 | Use accessible contrast, readable type sizes, clear focus states and predictable interaction patterns. | Pending acceptance |
| AP-0413 | Define reusable design tokens for colours, spacing, radii, typography, elevation, motion and status. | Pending acceptance |
| AP-0414 | Use shared React components for cards, tables, dialogs, command bars, filters, tabs, status indicators and empty states. | Pending acceptance |
| AP-0415 | Keep dense operational data in conventional 2D views where tables and structured lists outperform 3D presentation. | Pending acceptance |
| AP-0416 | Provide a global command palette for navigation, search and authorised actions. | Pending acceptance |
| AP-0417 | Provide responsive layouts for desktop windows and smaller screens without forcing 3D on every viewport. | Pending acceptance |
| AP-0418 | Support keyboard navigation, screen-reader labels and reduced motion for important workflows. | Pending acceptance |
| AP-0419 | Use loading, empty, error, stale and permission-denied states consistently. | Pending acceptance |
| AP-0420 | Ensure every button performs a real action and every displayed metric comes from a real data source. | Pending acceptance |
| AP-0421 | Preserve Tauri 2 as the desktop application shell unless repository inspection proves a necessary architectural change. | Pending acceptance |
| AP-0422 | Keep operating-system access, privileged filesystem operations and process management in Rust services or approved Tauri plugins. | Pending acceptance |
| AP-0423 | Expose narrow typed Tauri commands instead of granting the frontend unrestricted filesystem or shell access. | Pending acceptance |
| AP-0424 | Validate all command arguments and enforce path, process and permission boundaries in Rust. | Pending acceptance |
| AP-0425 | Reuse existing Rust filesystem scanning and project discovery services. | Pending acceptance |
| AP-0426 | Reuse existing ConPTY terminal integration and session lifecycle rather than creating a second terminal implementation. | Pending acceptance |
| AP-0427 | Use Rust background services for operations that need native Windows APIs or reliable local process control. | Pending acceptance |
| AP-0428 | Keep UI-only state in React and authoritative business state in the appropriate backend/domain service. | Pending acceptance |
| AP-0429 | Define typed IPC request and response schemas shared or generated where practical. | Pending acceptance |
| AP-0430 | Return structured errors with stable error codes rather than leaking internal stack traces to the UI. | Pending acceptance |
| AP-0431 | Make long-running operations asynchronous, cancellable and observable through event channels. | Pending acceptance |
| AP-0432 | Ensure application shutdown safely handles active child processes, database transactions and execution checkpoints. | Pending acceptance |
| AP-0433 | Use the existing SQLite database and rusqlite architecture as the initial persistence layer unless measured constraints justify a different local database. | Pending acceptance |
| AP-0434 | Do not introduce PostgreSQL solely because an earlier conceptual architecture proposed it; reconcile the existing Project OS stack first. | Pending acceptance |
| AP-0435 | Create namespaced or clearly prefixed Agentic Palace tables to protect existing Project OS domain boundaries. | Pending acceptance |
| AP-0436 | Use stable IDs, foreign keys, uniqueness constraints, check constraints and indexes for core relationships. | Pending acceptance |
| AP-0437 | Use explicit schema migrations with ordered versions and tested upgrade paths. | Pending acceptance |
| AP-0438 | Preserve existing records and support backup before migrations that may alter or rebuild tables. | Pending acceptance |
| AP-0439 | Use transactions for ownership changes, reservations, workflow state transitions and other multi-record invariants. | Pending acceptance |
| AP-0440 | Use JSON only for genuinely flexible configuration or event payloads, not as a replacement for relational domain structure. | Pending acceptance |
| AP-0441 | Store timestamps consistently and define the local-time display policy for the user's environment. | Pending acceptance |
| AP-0442 | Index world, department, project, task, employee, status and time-based query paths. | Pending acceptance |
| AP-0443 | Plan retention and archival policies for high-volume execution events and logs. | Pending acceptance |
| AP-0444 | Provide database integrity checks and backup/restore tests for the integrated application. | Pending acceptance |
| AP-0445 | Create domain modules for worlds, departments, employees, projects, workflows, tasks, execution, artifacts, memory, communication, analytics and governance. | Pending acceptance |
| AP-0446 | Keep modules in the existing Project OS backend architecture rather than creating a second server without a demonstrated need. | Pending acceptance |
| AP-0447 | Define typed service interfaces between domains and avoid direct access to another module's internal tables or state. | Pending acceptance |
| AP-0448 | Use application services for use cases and repositories for persistence access. | Pending acceptance |
| AP-0449 | Validate every external and IPC request at the boundary. | Pending acceptance |
| AP-0450 | Use idempotency keys for operations that may be retried after timeouts or process restarts. | Pending acceptance |
| AP-0451 | Return stable domain errors for conflict, forbidden, not found, validation failure, unavailable and recovery-required conditions. | Pending acceptance |
| AP-0452 | Keep authorization checks close to the protected operation and revalidate sensitive actions at execution time. | Pending acceptance |
| AP-0453 | Version external or persisted contracts when a change could break existing data or integrations. | Pending acceptance |
| AP-0454 | Emit domain events for meaningful state transitions rather than coupling every module to every other module. | Pending acceptance |
| AP-0455 | Use an outbox or durable event record when a database commit must reliably trigger a background action. | Pending acceptance |
| AP-0456 | Document every module's owner, public interface, data ownership and dependency direction. | Pending acceptance |
| AP-0457 | Keep Project OS and Agentic Palace operational data local by default. | Pending acceptance |
| AP-0458 | Do not add mandatory cloud databases, cloud object storage, hosted orchestration or remote control planes. | Pending acceptance |
| AP-0459 | Allow external AI providers only through explicit configured connections and scoped data access. | Pending acceptance |
| AP-0460 | Never expose unrestricted host filesystem, terminal, browser or database access to agents. | Pending acceptance |
| AP-0461 | Use least-privilege identities, scoped credentials, expiry and revocation. | Pending acceptance |
| AP-0462 | Encrypt stored provider credentials using an appropriate local secret-protection mechanism. | Pending acceptance |
| AP-0463 | Redact secrets from logs, prompts, artifacts, crash reports and telemetry. | Pending acceptance |
| AP-0464 | Require approval for destructive operations, permission escalation and sensitive external actions. | Pending acceptance |
| AP-0465 | Validate paths against approved workspace roots and defend against traversal, junction and symlink escape. | Pending acceptance |
| AP-0466 | Restrict network access for container execution and clearly identify operations that require external connectivity. | Pending acceptance |
| AP-0467 | Audit identity issuance, permission changes, tool execution, artifact access and Director overrides. | Pending acceptance |
| AP-0468 | Provide a visible indicator when an action sends data to an external provider or service. | Pending acceptance |
| AP-0469 | Define typed domain events for employee state, task transitions, workflow changes, execution events, artifacts, approvals and communication. | Pending acceptance |
| AP-0470 | Give every event a unique ID, timestamp, world scope, source identity and correlation reference. | Pending acceptance |
| AP-0471 | Persist critical state transitions before publishing notifications or live UI updates. | Pending acceptance |
| AP-0472 | Make event consumers idempotent so duplicate delivery does not duplicate business actions. | Pending acceptance |
| AP-0473 | Track event ordering where task and workflow state depends on sequence. | Pending acceptance |
| AP-0474 | Use replayable event history for debugging and reconstruction where appropriate. | Pending acceptance |
| AP-0475 | Do not treat transient WebSocket messages as authoritative business records. | Pending acceptance |
| AP-0476 | Recover missed UI updates by querying canonical state after reconnect. | Pending acceptance |
| AP-0477 | Use bounded queues and backpressure to prevent event floods from overwhelming the desktop application. | Pending acceptance |
| AP-0478 | Separate high-frequency visual telemetry from durable business events. | Pending acceptance |
| AP-0479 | Provide event retention and archival rules based on importance and storage cost. | Pending acceptance |
| AP-0480 | Test crash windows between persistence, queue publication, execution start and result collection. | Pending acceptance |
| AP-0481 | Add unit tests for domain rules, policy evaluation, workflow transitions, task ownership and KPI calculations. | Pending acceptance |
| AP-0482 | Add integration tests for SQLite migrations, Tauri commands, filesystem boundaries and Project OS adapters. | Pending acceptance |
| AP-0483 | Add workflow tests covering parallel tasks, dependencies, conditional branches, approval gates and graph versioning. | Pending acceptance |
| AP-0484 | Add execution adapter contract tests for initialize, execute, event streaming, interrupt, resume and artifact collection. | Pending acceptance |
| AP-0485 | Add security tests for cross-world access, cross-project retrieval, path traversal and credential leakage. | Pending acceptance |
| AP-0486 | Add concurrency tests for double assignment, reservation expiry and competing workflow updates. | Pending acceptance |
| AP-0487 | Add failure-injection tests for provider outage, process crash, database busy conditions and incomplete artifact writes. | Pending acceptance |
| AP-0488 | Add artifact tests for version immutability, checksums, provenance and permission inheritance. | Pending acceptance |
| AP-0489 | Add UI tests for navigation, department views, employee profiles, global inbox and Director overrides. | Pending acceptance |
| AP-0490 | Add Playwright end-to-end tests for the most important user journeys where the existing project supports them. | Pending acceptance |
| AP-0491 | Add 3D performance tests or repeatable profiling scenarios for scene loading, camera navigation and asset disposal. | Pending acceptance |
| AP-0492 | Require each phase to demonstrate acceptance evidence before being marked complete. | Pending acceptance |
| AP-0493 | Use structured logs with timestamps, severity, module, world, project, task, employee and correlation identifiers where safe. | Pending acceptance |
| AP-0494 | Redact credentials, personal secrets and sensitive project contents from logs. | Pending acceptance |
| AP-0495 | Record execution duration, provider latency, tool usage, retries, resource use and failure categories. | Pending acceptance |
| AP-0496 | Expose health checks for database, queue workers, provider connections, local executors and artifact storage. | Pending acceptance |
| AP-0497 | Provide a diagnostic view that explains why an assignment is waiting, blocked, failed or unscheduled. | Pending acceptance |
| AP-0498 | Keep operational telemetry distinct from employee performance evaluation evidence. | Pending acceptance |
| AP-0499 | Provide local export of diagnostic bundles with secret redaction and explicit user approval. | Pending acceptance |
| AP-0500 | Track frontend render performance, 3D frame rate, memory use and asset loading time. | Pending acceptance |
| AP-0501 | Make logs searchable by execution, task, project and employee. | Pending acceptance |
| AP-0502 | Ensure diagnostics remain useful when a provider or background worker is unavailable. | Pending acceptance |
| AP-0503 | Document recovery steps for common database, execution, provider and artifact-storage failures. | Pending acceptance |
| AP-0504 | Do not claim observability or monitoring exists until the corresponding data is actually collected and displayed. | Pending acceptance |
| AP-0505 | Phase 0 must inspect the repository, map existing modules and produce a safe integration plan before major changes. | Inspected: PROJECT_OS_INTEGRATION.md |
| AP-0506 | Phase 1 must establish Agentic Palace domain boundaries, world registry and database migrations inside Project OS. | Registry and migration checkpoint verified. Later authority boundaries are pending. |
| AP-0507 | Phase 2 must implement departments, employee profiles, lifecycle and configuration. | Partial: departments, lifecycle, role, mission, instructions, capacity, reporting line, local model, history and required probation checks; automated evaluation pending. |
| AP-0508 | Phase 3 must implement identity, policy enforcement, tool registry and provider connections. | Partial: scoped report permission and one checked local adapter; general identity and tool registry pending. |
| AP-0509 | Phase 4 must implement native agent execution and external runtime adapter contracts. | Partial: local snapshot and Ollama drafting. External runtime contract pending. |
| AP-0510 | Phase 5 must implement project integration, unified work intake, task contracts and acceptance criteria. | Partial: host project, canonical task and reviewed brief with acceptance criteria. Unified intake pending. |
| AP-0511 | Phase 6 must implement DAG workflows, task ownership, bounded decomposition and adaptive scheduling. | Pending acceptance |
| AP-0512 | Phase 7 must implement workspaces, execution routing, Git isolation, checkpoints and recovery. | Pending acceptance |
| AP-0513 | Phase 8 must implement artifact-first delivery, versioning, evaluation and memory governance. | Partial: versioned report delivery and Director review; memory governance pending. |
| AP-0514 | Phase 9 must implement unified communication, attention management and Chief reporting. | Pending acceptance |
| AP-0515 | Phase 10 must implement the 3D world, departments, employee rooms and live operational overlays. | Partial: one selectable workforce hall backed by real records; employee rooms and full departmental environment pending. |
| AP-0516 | Phase 11 must harden security, reliability, analytics, backup, restore and end-to-end acceptance. | Pending acceptance |
| AP-0517 | Do not mark a feature complete because a component renders or a database table exists. | Pending acceptance |
| AP-0518 | Define acceptance criteria before implementing each significant feature. | Pending acceptance |
| AP-0519 | Verify the feature through the actual Project OS application and relevant backend services. | Pending acceptance |
| AP-0520 | Test both the expected success path and meaningful failure, cancellation and recovery paths. | Pending acceptance |
| AP-0521 | Confirm that existing Project OS features still work after every integration milestone. | Pending acceptance |
| AP-0522 | Check for duplicated registries, duplicate task systems, duplicate terminal managers and competing sources of truth. | Pending acceptance |
| AP-0523 | Confirm that permissions are enforced in the backend and execution boundary. | Pending acceptance |
| AP-0524 | Confirm that all persistent state has migration, backup and recovery considerations. | Pending acceptance |
| AP-0525 | Confirm that UI states are driven by real backend state rather than hardcoded demonstration data. | Pending acceptance |
| AP-0526 | Record known limitations honestly and do not describe unimplemented capabilities as complete. | Pending acceptance |
| AP-0527 | Update architecture documentation, module ownership, database diagrams and operational instructions as the implementation evolves. | Pending acceptance |
| AP-0528 | Maintain a concise phase report with completed work, evidence, defects, risks and next actions. | Pending acceptance |
| AP-0529 | Report the exact repository and branch used for implementation. | Pending acceptance |
| AP-0530 | Report the existing Project OS modules reused and the new Agentic Palace modules created. | Pending acceptance |
| AP-0531 | Report the final architecture and explain any justified deviation from this prompt. | Pending acceptance |
| AP-0532 | Report database migrations, new tables, indexes and backup implications. | Pending acceptance |
| AP-0533 | Report implemented 3D scenes, Blender assets, export formats and performance measurements. | Pending acceptance |
| AP-0534 | Report employee configuration capabilities, department management and Chief authority enforcement. | Pending acceptance |
| AP-0535 | Report execution adapters, provider connections and actual tested runtimes. | Pending acceptance |
| AP-0536 | Report workflow, scheduling, recovery, evaluation and artifact-delivery capabilities. | Pending acceptance |
| AP-0537 | Report security controls, permission boundaries, credential handling and audit coverage. | Pending acceptance |
| AP-0538 | Report tests executed with exact commands and actual pass/fail outcomes. | Pending acceptance |
| AP-0539 | Report incomplete work, known defects, performance limitations and unresolved risks. | Pending acceptance |
| AP-0540 | Provide the next recommended implementation phase without pretending the entire system is finished. | Pending acceptance |

### Verified registry checkpoint, 2 December 2026

On main at 1f74855 plus existing local changes, npm run typecheck passed, npm test passed 63 tests, npm run build passed, cargo test --offline --manifest-path src-tauri/Cargo.toml passed, and npm run tauri -- build --debug --no-bundle produced the desktop executable. The production frontend emitted its existing large-chunk warning.

node e2e/palace-worlds.mjs created a world through the command palette in the real desktop app, restarted the app with the same disposable database, selected Browse world gates and entered the saved world. Name and description survived. An independent v13 to v14 SQL fixture passed integrity checks, preserved workspace records and reopened its v13 snapshot. New code paths: src/components/Palace.tsx, src-tauri/src/palace.rs, src-tauri/src/palace_worlds.sql. Integration points: App.tsx, main.rs, db.rs, e2e/run.mjs.

Phase 0 inventory is available. Phase 1 create/list/open is verified. Editing, archiving, restoring, configuration history and full world isolation remain open. The added gate reads world IDs from SQLite via Tauri. Department geometry, employee execution and artifacts await later gates. The full host desktop regression harness and GPU profiling remain outstanding.

### World configuration and project assignment checkpoint, 2 December 2026

The Windows desktop acceptance test assigned a host project, edited its world, archived the world, restarted, restored it with the assignment intact, read the initial version and entered the renamed gate. The fixture used an isolated database and WebView profile. The v14 upgrade test verified the baseline history and unassigned host project. Backend tests recorded 134 passes and six ignored tests. Frontend tests recorded 63 passes. The debug desktop build passed including TypeScript checks. The existing frontend bundle size warning remains. The full host desktop regression suite was not exercised in this checkpoint.
