# Department 360

A React/Vite prototype for an institutional student and department workspace. It uses deterministic browser mock data and is not connected to a production SIS, ERP, database, or identity provider.

## Database and accounts (MongoDB)

All records and workspace activity are stored in MongoDB and shared by everyone signed in. A student's lab booking, request or meeting request reaches the HOD (and every other reviewer) within a few seconds, without a reload, and decisions flow back the same way.

### Run locally

1. Install and start MongoDB (Community Server 8.x). The default address is `mongodb://127.0.0.1:27017`; change it with `MONGODB_URI` and `MONGODB_DB` in `.env` (copy `env/.env.example` to `.env` in the project root).
2. `npm install`
3. `npm run db:seed` loads the sample data workbook (below) into the database.
4. In one terminal run `npm run server` (API on port 4000); in another run `npm run dev`. Open the Vite URL, or use the four role portals below.
5. Create accounts on the sign-in page:
   - **HOD** and **Office**: the first account of each role can be created from the sign-in page. After that, only a signed-in HOD can add more (`POST /api/auth/accounts`).
   - **Student**: requires a register number that exists in the student records. The account is linked to that record, so the student sees and acts on their own data.
   - **Tutor** and **Faculty**: open sign-up. These accounts act as the department's tutor or faculty persona for that role.

Passwords are hashed with scrypt on the server; sessions are random tokens (only their hash is stored) and expire after `SESSION_HOURS` (default 24).

### Four role portals (multi-user demo)

To watch requests and approvals pass between people, run one frontend per role. Each port is a separate browser origin, so each keeps its own sign-in; all four share the same database and update live.

| Port | Role | Account |
| --- | --- | --- |
| http://localhost:3000 | HOD | Dr. Priya Nair |
| http://localhost:3001 | Faculty (approved meeting-minutes recorder) | Prof. Karthik S |
| http://localhost:3002 | Student with no club role yet | Nila Krishnan, 22CS009 |
| http://localhost:3003 | Tutor (Nila's tutor) | Dr. Meera Nair |

1. `npm run accounts:demo` creates the four accounts (or issues new passwords) and writes the sign-in details to `demo-accounts.local.md`, which git ignores.
   The local database (ports 3000-3003) and the Docker database (port 8080) are separate. `npm run accounts:demo:docker` gives the Docker database the same four accounts with the same passwords; run it again after `npm run accounts:demo` issues new ones (see Docker below).
2. `npm run dev:roles` starts the API on port 4000 and the four frontends. Ctrl+C stops them all. Single portals: `npm run dev:hod`, `dev:faculty`, `dev:student`, `dev:tutor`.
3. Example: as the student, open **My Requests → My Responsibilities** and request Secretary of a club. The HOD gets a notification and approves it under **Approvals → Club & Faculty Roles**; the student's page updates to Approved and club event-space booking unlocks.

The sidebar groups related pages; the pages in a group appear as tabs at the top of the page.

**Sharing the portals with someone else.** With `npm run dev:roles` running, run `npm run share` in a second terminal. It opens one Cloudflare quick tunnel per portal (no account, no router port forwarding) and prints four `https://….trycloudflare.com` links, one per role. The links work while both commands keep running and change each time. It needs `cloudflared` (`winget install --id Cloudflare.cloudflared`) and a DNS server that resolves `trycloudflare.com`; some internet providers' DNS refuses it, and the command says so (switch to 1.1.1.1). `npm run share -- 3000 3002` shares only those portals.

While the portals are open:

- **Ctrl+K** (Cmd+K on a Mac) opens a command palette: type to jump to any page you can open, find a student in your scope, or run a quick action such as scheduling a meeting or switching to dark mode.
- **Online now** in the top bar shows who is signed in across all portals and which page they are on (students see who is online, not staff pages).
- When someone in another portal sends you a notification, a pop-up announces it straight away, and the bell lists it.

### Data collection workbook

- `sample-data/Intelligent_Student_360_Data_Collection_Workbook.xlsx` is the blank template (column definitions).
- `sample-data/Intelligent_Student_360_Sample_Data.xlsx` is a filled sample in the same format: 56 students, 8 faculty, 3,808 attendance rows, 672 assessment marks, 8 opportunities with 34 applications, 12 alumni and 8 labs and rooms. All values are synthetic.
- To load an institution's own data, fill in a copy of the workbook (row 1 of each sheet holds the template's column names) and run:
  - `npm run db:validate -- path/to/workbook.xlsx` to check it without changing anything;
  - `npm run db:import -- path/to/workbook.xlsx` to replace students, faculty, attendance, assessments, opportunities, applications, alumni and resources with its contents.
- Import checks the template's rules: required columns, unique IDs, `YYYY-MM-DD` dates, marks within range, sessions present not above sessions held, and every studentId existing in the Students sheet. Nothing is imported if any row fails.
- Computed values are derived on import, as the workbook asks: attendance % from the Attendance sheet, the CA average from Assessments (when those Students columns are blank), skills and gaps from assessment competencies, academic trend, placement readiness, attention status and each opportunity's eligible-student count.
- `npm run db:status` shows record counts; `npm run db:reset` deletes all records and shared activity (accounts are kept) after confirmation.

### Where each sheet appears

| Sheet | Stored in | Shown on |
| --- | --- | --- |
| Students | `students` | Command Centre figures and scorecard, Year & Class Directory, Student 360, tutor and faculty dashboards, the student's own portal. `achievements` feed Achievements & Research. |
| Faculty | `faculty` | Faculty directory (designation, email, courses, responsibilities, expertise, workload, duties) and Faculty 360. |
| Attendance | `attendance` | Student 360 Attendance tab and the student's Academic Progress page (sessions attended per course, first four weeks against the last four); Course health on the Command Centre; the faculty dashboard's course rows. Also sets each student's overall attendance. |
| Assessments | `assessments` | Student 360 Academics tab and the student's Academic Progress page (every mark, competency, topics, follow-up score); Course health (class average per assessment); each student's CA average, skills, gaps and trend. |
| Opportunities & Placements | `opportunities`, `applications` | Placement board (skills, deadline, eligibility text, eligible and application counts), Review Matches, and the student's own applications. |
| Achievements & Participation (optional, added to the sample data) | `achievements` | Reports & Data: student classification (placement readiness, event participation, hackathons and coding contests, paper presentations, prizes won), per-event participation, saved groups, and the CSV and PDF downloads. One row per student per activity; without this sheet the Students `achievements` text is used. |
| Alumni | `alumni` | Alumni Engagement Centre (programme, organisation, role, interests, status, contact preference, engagement history). |
| Lab & Resource Information | `resources` | Resources page and the lab list a student books from. |

A student account receives only its own student record, course detail, applications and achievements from the server.

**Reports & Data** (HOD, tutors, faculty; each sees the students in their scope): classify students into groups by placement readiness, event participation, hackathons and coding contests, paper presentations or prizes won (each group states its rule); see who took part in each event, filtered by category and dates; build and share your own groups from rules such as "2 or more hackathons and readiness at least 75"; download any list as CSV (Excel) or PDF.

### How sharing works

- Records (students, faculty, cases, ...) live in their own collections. Workspace activity (requests, lab and event bookings, notifications, meetings, role approvals, messages, ...) lives in `app_state`, one document per list.
- Writes go to the server immediately. If two people change the same list at once, the server merges their edits record by record, so neither change is lost.
- **Live updates.** Each signed-in browser keeps one live connection open (`GET /api/events`, Server-Sent Events). When anyone stores a change, the server tells every open portal at once and each pulls the change (`GET /api/sync`), usually within a fraction of a second. Polling is the safety net: every 15 seconds while the live connection is up, every 3 seconds while it is down, and at once when a tab comes back into view. The sidebar shows **Shared database · live** while connected. Pages refresh when someone else changes data, except while you are typing in a field; the refresh waits until you leave it.
- **The server decides who may do what** ([backend/rules.js](backend/rules.js)). Every write is checked against the role rules, so the rules hold even if someone edits the browser:
  - Students can request club roles, book labs and event spaces, and request meetings only for themselves, and can only cancel or withdraw their own pending items. They cannot change other students' records or staff-only records (cases, signals, formal meetings).
  - Only the HOD approves or rejects role requests and bookings, assigns department work, and approves or returns meeting minutes.
  - Only a faculty member or tutor holding an approved **Department Meeting Recorder** role can enter minutes, and only for meetings where they are the recorder.
  - Notifications can be marked read or dismissed but not edited, and the workflow audit trail is append-only.
  - The server writes the real approver's name on decisions. A refused write is undone in that browser, and the reason appears as a message.
- **Live activity.** Each accepted change is recorded as an activity entry ("Nila Krishnan submitted role request Secretary · GitHub Campus Club"; "Dr. Priya Nair approved ..."). Open the bell and choose **Live activity** to watch it grow. Students see only entries about themselves.
- **Pop-ups.** A notification from someone else appears at once as a card with a button to the linked page. If the tab is in the background and desktop notifications are turned on (bell → **Turn on**), it appears as a desktop notification instead.
- If the server or database is unreachable, the app keeps working in that browser only and the sidebar shows **Offline · this browser only**. Local changes are uploaded when it reconnects.
- An empty local database stays empty until you load data: `npm run db:seed` (sample workbook) or `npm run db:import -- <file.xlsx>`. Docker loads the sample workbook automatically on first start.

## Flagship academic demo

Select **Start Demo** in the top bar to open the guided presentation. The shared CS302 / CSE-B scenario links 40 synthetic students to assessment evidence, topic scores, HOD decisions, Tutor or Faculty action, and a seeded follow-up comparison. Its threshold rule identifies 14 students below 60 initially and 6 in the synthetic follow-up; the comparison does not establish that an intervention caused a change. Interactions are stored in browser-local Student 360 demo storage. **Reset demo data** in presentation mode clears those namespaced demo records and reloads the page.

The 56-student roster and the flagship assessment ledger are deterministic demonstration records. Other existing mock workflows retain their separately seeded operational examples. No live institutional data source is connected.

## Department 360 Local Assistant

**Current demo: rule-based answers.** The "Ask AI" button opens a help assistant that answers 20 written questions (requests and approvals, lab and event bookings, club roles, meeting minutes, attendance and course health, placement readiness, Reports & Data, data import, cases, notifications, privacy, navigation). No AI model is called. A question typed in the person's own words is matched to the closest entry by its words; answers differ by role where it matters and include a button to the page they mention. Unrelated questions get "I don't have an answer for that yet" with suggestions. Edit the questions and answers in [src/assistant/faq.js](src/assistant/faq.js).

The notes below describe the model-backed assistant the backend still supports (`/api/ai/*`); the widget does not use it in the current demo.

The app includes an optional floating assistant. Its backend retrieves relevant passages from the approved local guide in `backend/ai/knowledge/documents/`, then sends only those passages and the bounded chat context to a local Ollama server. The browser never calls Ollama. No cloud inference, API key, embedding service, or automatic model download is used.

The configured model is `qwen2.5:3b` (Qwen 2.5 3B Instruct). This machine was inspected during implementation and has `qwen3:8b`, but not the configured 3B model; that 8B model is intentionally not substituted. Until the configured model is installed and Ollama is running, the assistant reports that local AI is unavailable and offers Retry. The rest of the app remains usable.

### Install and run

1. Install [Ollama](https://ollama.com/download) and start it.
2. In a terminal, explicitly download the configured local model: `ollama pull qwen2.5:3b`.
3. Confirm it is installed with `ollama list` (expect `qwen2.5:3b`).
4. Copy `env/.env.example` to `.env` (in the project root) if you want to change settings. Defaults are `OLLAMA_BASE_URL=http://127.0.0.1:11434`, `OLLAMA_MODEL=qwen2.5:3b`, and a 60-second timeout. The model may take several GB of storage and system memory; response speed depends on available RAM/VRAM and CPU/GPU.
5. In one terminal, run `npm run server`. In another, run `npm run dev`.
6. Open the Vite URL and select **Ask AI** in the lower-right corner.

If Ollama is stopped, the model is missing, or a request times out, the assistant shows an actionable error and retry control. It never falls back to a cloud provider.

### Docker

Run `scripts/start-docker.bat` (stop with `scripts/stop-docker.bat`) (or `docker compose up -d --build`) with Docker Desktop running. It starts three containers:

- `department360-mongo`: MongoDB 8.0. Data is kept in the `department360-mongo-data` volume, so it survives restarts. `docker compose down -v` deletes it.
- `department360-ai`: the API. On first start, if the database is empty, it loads the sample data workbook (`SEED_SAMPLE_ON_EMPTY=true`; set it to `false` to start empty).
- `department360-web`: the built app on http://localhost:8080 (change with `WEB_HOST_PORT`). nginx forwards every `/api` request to the API.

**Demo accounts in Docker.** Docker has its own database, so the demo accounts must be added to it once. Docker must be running:

```bash
npm run accounts:demo:docker
```

This connects to Docker's MongoDB on `127.0.0.1:27018` (change with `MONGO_HOST_PORT`) and creates the four accounts with the passwords already in `demo-accounts.local.md`, so the same passwords work on ports 3000-3003 and on 8080. In Docker everyone signs in at http://localhost:8080: open a separate window for each person (a private window or another browser), because one browser keeps one sign-in per address. If you later run `npm run accounts:demo` (new passwords), run `npm run accounts:demo:docker` again. If `demo-accounts.local.md` does not exist yet, it issues new passwords and `npm run accounts:demo -- --keep` copies them to the local database.

After code changes, rebuild with `docker compose up -d --build`; the containers do not pick up changes on their own.

Assistant settings can be given as `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY` and `AI_BASE_URL` in a `.env` file next to `docker-compose.yml`, or left blank and set in the app. For Ollama running on the host, use `AI_PROVIDER=ollama` and `AI_BASE_URL=http://host.docker.internal:11434`; make sure Ollama listens on an interface Docker can reach, and do not expose it to an untrusted network. `.env` files are excluded from the images.

### Backend endpoints

All endpoints except `/api/health`, `/api/ai/status`, `/api/auth/signup` and `/api/auth/signin` need `Authorization: Bearer <token>`.

- Accounts: `POST /api/auth/signup`, `POST /api/auth/signin`, `GET /api/auth/me`, `POST /api/auth/signout`, `POST /api/auth/password`, `GET|POST /api/auth/accounts` (HOD/Office list, HOD create).
- Shared activity: `GET /api/state` (snapshot), `GET /api/sync?since=<seq>` (changes), `PUT /api/state/:key` (write with merge).
- Live: `GET /api/events` (Server-Sent Events: `change`, `activity`, `presence`), `GET /api/activity?limit=` (who did what; students see their own).
- Presence: `POST /api/presence` (heartbeat with the current page; returns who was active in the last 45 seconds), `POST /api/presence/leave` (sent when a tab closes; token in the body).
- Records: `GET /api/data/all`; `GET|POST /api/students|faculty|cases|meetings|requests|opportunities`, `DELETE .../:id`; `GET /api/attendance|assessments?studentId=`; `GET /api/alumni|applications|resources|imports`; `POST /api/import`; `POST /api/data/seed` and `POST /api/data/reset` (HOD/Office).
- Assistant: `GET /api/ai/status`, `GET|POST /api/ai/config` (POST: HOD/Office), `POST /api/ai/chat` (max 3,000 characters, at most eight prior turns, 20 requests per minute per address).
- Backend configuration stays server-side. The model is called only by the backend.
- Knowledge retrieval uses local lexical matching and returns source titles. Add approved content as Markdown sections to the documents directory and rebuild is automatic on each request; no vector or embedding model is required.

## Interface and demo data

- The shell layout lives in `src/styles/shell.css` (loaded after the theme): a floating icon rail that expands to show labels on hover or keyboard focus, a top bar of pills (search, clock, theme, notifications with unread count, user), and gradient hero cards. The sign-in page is self-contained in `src/AuthPage.jsx` and `src/auth.css`.
- The visual theme lives in `src/styles/theme.css` (design tokens, shell, shared components, light and dark mode). It is imported last in `src/main.jsx`, so feature stylesheets keep their layout rules and the theme restyles them. The Inter typeface is bundled through `@fontsource-variable/inter`; no font is fetched from a CDN.
- The workspace starts with no records. On an empty Command Centre, **Load demo cohort** (HOD or Office) imports the sample data workbook into MongoDB for everyone. Settings has the same action and **Clear All Database Records**. Without a server it loads the bundled demo cohort into that browser only.
- The HOD Command Centre adds an attendance distribution, a macro scorecard (each value computed from the records in scope; the targets are illustrative defaults in `buildScorecard`, `src/AdvancedIntelligence.jsx`) and a Signal, Explain, Review, Act, Verify pipeline with live case counts.
- Record pages (approvals, requests, meetings, events, alumni, student and faculty directories, cases and signals, assigned work, achievements, external intelligence, placement and matches, messages, shared opportunities, resources) are built from the shared pieces in `src/components/WorkspaceKit.jsx`: summary tiles that double as filters, a toolbar with search, status tabs, sort and a grid/list toggle, and record cards. Use the same kit when adding or converting a page.
- A workspace that fails to render is caught by an error boundary and shows a recoverable message instead of a blank screen.

## Important prototype limits

- CIVORA-related audit notes and the repository were inspected. No CIVORA assistant implementation or model integration exists here; the previous assistant and retrieval services were inactive stubs.
- Sign-in is real (server accounts and sessions), and the server requires a signed-in user for every data endpoint and an HOD/Office role for resets, seeding and assistant settings. Finer permissions (which role may approve which request) are still enforced in the browser, not re-checked by the server. Staff accounts act as the department persona for their role rather than as individual faculty records. The role switcher in the workspace remains a demonstration aid.
- Do not enter confidential or identifying information. The assistant is read-only and cannot perform workflow actions.
- Conversation context lives in the open browser panel only and is not persisted or shared with the backend beyond the bounded request context.

## Project structure

```
Intelligent Student 360/
├── src/                     React frontend (Vite)
│   ├── main.jsx             Entry point: sign-in, data sync, then the app
│   ├── App.jsx              App shell: sidebar, top bar, routing between pages
│   ├── pages/               One file per workspace (Command Centre, Reports, Student 360, approvals, ...)
│   ├── components/          Shared pieces: command palette, notifications, presence, hub tabs, workspace kit
│   ├── assistant/           Help assistant: the chat panel and its 20 questions and answers (faq.js)
│   ├── services/            Business logic and data access (permissions, workflows, sync, reports, ...)
│   ├── styles/              Stylesheets (theme.css holds the design tokens, shell.css the layout)
│   ├── data/                Mock data used by tests and offline mode
│   └── utils/               Shared-state storage and live sync, small helpers
├── backend/                 Node.js API (port 4000)
│   ├── server.js            HTTP routes, live event stream, presence
│   ├── db.js, mongo.js      MongoDB store and connection
│   ├── auth.js              Accounts and sessions
│   ├── rules.js             Server-side permission rules and the activity log text
│   ├── importWorkbook.js    Data collection workbook import and validation
│   ├── cli.js               npm run db:* and accounts:demo commands
│   └── ai/                  Optional model-backed assistant (not used by the current demo)
├── sample-data/             Blank data collection workbook and the filled-in sample workbook
├── tests/                   Vitest tests (frontend, backend, permission rules, assistant)
├── scripts/                 dev-roles (four portals), share (Cloudflare tunnels), start/stop Docker on Windows
├── docker/                  web.Dockerfile, api.Dockerfile and nginx.conf, used by docker-compose.yml
├── docs/                    overview-video.mp4 (70-second walkthrough)
├── env/                     .env.example (backend settings template: copy it to .env in the root) and
│                            .env.hod/.faculty/.student/.tutor, which label the four portals
└── docker-compose.yml       MongoDB + API + web app
```

`node_modules/`, `dist/`, `.env` and `demo-accounts.local.md` are not committed (see `.gitignore`).

Run `npm run build` to build the frontend, and `npm test` for the existing project test suite.
