# HuntLane

**Keep the posting. Track the application. Know when to follow up.**

HuntLane is a self-hosted job application tracker and AI assistant for managing
your own job search. Save job descriptions before they disappear, organize your
applications in one workspace, and prepare tailored résumés and cover letters
from a reusable profile.

Built for the part of job hunting that spreadsheets miss: expired listings,
silent recruiters, scattered referral conversations, and rewriting the same
application answers.

[Getting started](#getting-started) · [Features](#features) ·
[Development](#development) · [Chrome extension](#chrome-extension) ·
[Project structure](#project-structure)

## Features

- **Save job postings:** capture a role from its URL or the Chrome extension and
  keep a Markdown snapshot of the description after the original listing expires.
- **Manage your pipeline:** move applications through Wishlist, Applied,
  Interviewing, Offer, Rejected, and Archived in a drag-and-drop Kanban board, or
  use the searchable, filterable jobs list.
- **Spot stalled applications:** a ghost meter highlights employer silence using
  the time since the last activity.
- **Keep context together:** record notes, application events, contacts, referral
  outreach, and replies against each job, with a cross-job activity timeline.
- **Follow up on time:** set reminders and receive in-app notifications, with
  real-time updates through Socket.IO.
- **Reuse your experience:** maintain a master profile and role-specific personas,
  import résumé content, and generate tailored résumés and cover letters with
  a configured AI provider. Résumés can be exported as PDFs in the web app.
- **Build an answer library:** save reusable application answers and generate
  job-specific drafts.

The repository includes the web application, backend API, a Manifest V3 Chrome
extension, and a React Native / Expo mobile client. See the
[mobile README](mobile/README.md) for the mobile entry point.

## Tech stack

| Layer | Technologies |
| --- | --- |
| Web app | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4 |
| Client data and interaction | TanStack Query, dnd-kit, React Hook Form, Zod |
| API | Express 5, TypeScript, Zod, Socket.IO |
| Database | PostgreSQL 16, Drizzle ORM and migrations |
| AI | Gemini, OpenRouter, OpenAI, and Anthropic |
| Chrome extension | React, Vite, CRXJS, Chrome Manifest V3 |
| Mobile | React Native, Expo, Expo Router |
| Local environment | Docker Compose, GNU Make |
| Tests | Vitest, React Testing Library; Jest for mobile |

The browser calls the web app on the same origin. Next.js proxies `/api/*` and
`/socket.io/*` to Express, which handles authentication, application data,
scraping, and AI requests. PostgreSQL stores the application data and saved
posting snapshots.

## Getting started

### Requirements

- Git
- Docker with the Docker Compose v2 plugin
- GNU Make and Bash for the convenience commands

Docker installs the web and backend dependencies inside the containers; a host
Node.js installation is only needed when running tools or clients locally.

### 1. Configure the environment

Clone this repository and open its root directory, then run:

```bash
make setup
```

This creates a root `.env` from [`.env.example`](.env.example) without
overwriting an existing file. Edit `.env` before starting:

- Set `JWT_SECRET` to a random secret of at least 32 characters.
- Set `AI_CREDENTIAL_ENCRYPTION_KEY` with `openssl rand -hex 32` to enable personal provider keys in Settings.
- Optionally set `GEMINI_API_KEY` to make Gemini the server default.
- Adjust the database credentials and host ports if needed. When changing the
  database port or credentials, also update the host-facing `DATABASE_URL`.

The root `.env` is the configuration source for the Docker stack and backend
tools. The backend and frontend `.env.example` files document their respective
variables; you do not need to copy them into the app directories for this setup.
The mobile client has a separate environment file.

### 2. Start the application

```bash
make up
```

This builds and starts PostgreSQL, the API, and the web app in development mode.
The backend applies pending database migrations automatically on startup.

With the example configuration:

| Service | Address |
| --- | --- |
| Web app | [localhost:8080](http://localhost:8080) |
| API health check | [localhost:3100/api/health](http://localhost:3100/api/health) |
| AI configuration status | [localhost:3100/api/ai/status](http://localhost:3100/api/ai/status) |
| PostgreSQL | `localhost:5433`, database `huntlane` |

Open the web app and register an account. Run `make urls` to see the addresses
for your configured ports.

#### Move an existing local database to `huntlane`

If your local Docker database uses a prior name, verify that the running
PostgreSQL container's `POSTGRES_DB` points to it. Stop the backend and
disconnect any database tools before copying it. Keep PostgreSQL running.

```bash
docker compose stop backend-express
backup_dir=$(mktemp -d)
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc -d "$POSTGRES_DB"' > "$backup_dir/pre-cutover.dump"
docker compose exec -T postgres pg_restore --list < "$backup_dir/pre-cutover.dump"
```

Once the backup and archive listing succeed, create the new database:

```bash
docker compose exec -T postgres sh -c 'createdb -U "$POSTGRES_USER" --template="$POSTGRES_DB" huntlane'
```

Verify the tables and data in `huntlane`, then set
`DB_NAME=huntlane` and change the database path in `DATABASE_URL` to
`/huntlane` in the root `.env`. Start the stack with `docker compose up -d`
and check it with `make doctor`. The original database contains the data up to
the switch. Writes made afterward go to `huntlane`.

### 3. Explore with demo data (optional)

Once the backend is ready:

```bash
make seed
```

The example demo credentials are `demo@huntlane.test` / `demo1234`, configurable
through `SEED_EMAIL` and `SEED_PASSWORD` in `.env`.

**Seeding resets the configured demo account's password and replaces its jobs,
personas, profile, and related demo content.** Use a dedicated demo account.

### Without Make

Copy `.env.example` to `.env`, edit it as described above, then use Compose
directly:

```bash
docker compose up -d --build
# Optional: populate the demo account after the API is ready.
docker compose exec backend-express npm run db:seed
```

## Configuration

See [`.env.example`](.env.example) for the full configuration and defaults.

| Variable | Purpose |
| --- | --- |
| `FRONTEND_PORT` / `BACKEND_PORT` | Exposed web and API ports; examples use `8080` / `3100` |
| `SUPPORT_EMAIL` | Optional email address shown on the web contact page |
| `DB_PORT_EXTERNAL` | Host PostgreSQL port; example uses `5433` |
| `DB_USER` / `DB_PASSWORD` / `DB_NAME` | PostgreSQL credentials and database name |
| `DATABASE_URL` | Database connection for backend tools running on the host; Compose supplies the internal connection |
| `JWT_SECRET` | Signing secret, at least 32 characters |
| `CORS_ORIGINS` | Allowed browser origins; match your web app's address |
| `AI_CREDENTIAL_ENCRYPTION_KEY` | Optional 32-byte hex key for encrypting personal provider credentials |
| `GEMINI_API_KEY` | Optional server default for résumé import and AI generation |
| `GEMINI_MODEL` / `GEMINI_FALLBACK_MODEL` | Primary and optional fallback AI model |
| `SCRAPER_RENDER_ENABLED` / `JINA_API_KEY` | Render fallback for job pages; the Jina key is optional |
| `ENABLE_SCHEDULER` | Enables scheduled reminder processing |
| `ENABLE_REALTIME` | Enables Socket.IO updates |

Keep secrets in the ignored `.env` file. In **Settings → AI provider**, connect
Gemini, OpenRouter, OpenAI, or Anthropic using that provider's API key. HuntLane
uses a default model unless you change it after connecting. Prompts and source
content are sent to the selected provider. Test requests use a small amount of
the provider's quota. Failed personal requests and disconnects never switch
billing to the server default. Keep a secure backup of the credential encryption
key. If it changes, existing keys must be reconnected. The enabled scraper render
fallback can send job URLs to Jina Reader.

For Claude Code and Codex CLI, see [Local MCP setup](docs/local-mcp.md).
Google OAuth and Cloudinary variables in the template are reserved for deferred
integrations.

## Development

Run `make` to list all available commands. The web and backend services use
mounted source directories and development servers for live reload.

| Command | What it does |
| --- | --- |
| `make up` | Build and start the stack |
| `make down` | Stop the stack while keeping the database volume |
| `make ps` | Show container status |
| `make logs` | Follow logs from all services |
| `make logs s=backend-express` | Follow API logs |
| `make doctor` | Check configuration, containers, API health, and AI status |
| `make rebuild` | Rebuild services and refresh dependency volumes after dependency changes |
| `make migrate` | Apply pending database migrations |
| `make generate` | Generate a Drizzle migration after a schema change |
| `make psql` | Open a database shell |
| `make test` | Run backend and web tests |
| `make typecheck` | Type-check backend and web |
| `make lint` | Lint backend and web |
| `make build-web` | Check the production web build |
| `make gates` | Run type-checking, lint, tests, and the production web build |

Run these checks with the stack running; backend tests need PostgreSQL.
`make clean` and `make reset-db` remove database data and prompt before proceeding.
Use `make down` when you only want to stop the application.

This Compose setup is a development environment. A public deployment needs its
own production configuration, HTTPS, secure credentials, and database backups.

## Chrome extension

With the web app running, install and build the extension locally:

```bash
cd extension
npm ci
npm run build
```

In Chrome, open `chrome://extensions`, enable **Developer mode**, select
**Load unpacked**, and choose `extension/dist` from this repository. Open the
extension, select **Connect with HuntLane**, then use **Save to HuntLane** on a
job posting. The default web app address is `http://localhost:8080`; change it in
the extension settings if needed.

The extension uses a revocable API key to connect to your account. See the
[extension guide](extension/README.md) for connection details, extension ID
pinning, and release limitations. Chrome Web Store packaging is deferred.

## Project structure

```text
./
├── backend-express/    Express API, database schema, migrations, and tests
├── frontend-next/     Next.js web application and client-side PDF generation
├── extension/         Chrome extension source and build configuration
├── mobile/            React Native / Expo client
├── docs/              Engineering guides, design specs, and implementation plans
├── .blink/            Project milestones, tasks, decisions, and risks
├── .env.example       Root environment template
├── docker-compose.yml Local development services
└── Makefile           Setup, development, database, and quality commands
```

Each application has its own `package.json` and lockfile. Run npm commands in
the relevant application directory.

## Further reading and contributing

- [Backend guide](backend-express/README.md)
- [Web app guide](frontend-next/README.md)
- [Mobile guide](mobile/README.md)
- [Express practices](docs/best-practices/express.md),
  [Next.js practices](docs/best-practices/nextjs.md), and
  [TypeScript practices](docs/best-practices/typescript.md)
- [Project tracker](.blink/project.md) and [tracking schema](.blink/SCHEMA.md)
- [Development history](progress.md)

For contributions, keep changes focused, follow the relevant engineering guide,
and run the checks for the components you change. Include setup changes and
validation results in your pull request. Work is tracked in `.blink/`; keep the
associated task up to date and run `blink validate` after tracker edits.
