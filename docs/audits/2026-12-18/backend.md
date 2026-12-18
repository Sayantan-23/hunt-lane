# Backend audit — 2026-12-18

Read-only audit of `backend-express`, run as two separate passes: **security & tenancy** and **logic, queries & reliability**. Nothing was executed (host `node_modules` empty). Headline: no cross-user data leaks; every query is scoped by `userId`; SSRF protection on the scraper is solid.

**Overlaps between the passes, one fix each:**
- AI rate limit is bypassable (security M1 = logic M7).
- Malformed JSON or an oversized body returns 500 (security L1 = logic H1).
- Email is case-sensitive, and the register race returns 500 (security L3 = logic M10).
- ILIKE search does not escape `%` and `_` (security L6 = logic L5).

## Fix order

1. **Deployment safety:** `JWT_SECRET` compose default + hardwired `NODE_ENV` (security M3) · `npm audit` criticals and multer limits (security M5) · bind the backend port to 127.0.0.1 and key the login limiter on IP + email (security M4).
2. **Correctness that users hit:** body-parser errors → 400/413 · rescheduled reminders never fire again (logic M2) · duplicate notifications from the sweeps (logic M1) · kanban order on a status PATCH (logic M3) · résumé title over 200 chars (logic M6) · email casing and the register race.
3. **Cost and scale:** AI usage reserved up front from `ai_usage_events` only · dashboard/kanban and ghost sweep loading full rows (logic H2, H3) · unbounded lists (logic M9) · stable pagination tiebreaker (logic M5) · missing composite indexes (logic L6).
4. **Hardening:** access token checked against `user_sessions`, socket re-verify (security M2) · extension dedup race (logic M12) · graceful shutdown (logic M8) · LOW items.
5. **Product decision needed:** should REJECTED/OFFER jobs raise ghost alerts (logic M4)? Should delete cascades be made consistent (logic M13)?

---

## Backend security and tenancy audit (backend-express), read-only

Paths are relative to backend-express/src unless noted.
No repo file was edited. No HIGH finding was confirmed. Tenancy and SSRF are solid.

### HIGH
None confirmed.

### MEDIUM

M1. AI hourly budget is bypassable by deleting rows, and by concurrency
- ai/ai-usage.repository.ts:11-30 derives usage from COUNT(*) over generated_resumes and cover_letters, which users can delete (resumes.repository.ts:45 `remove`, cover-letters.repository.ts:44 `remove`).
- ai/ai.rate-limit.ts:5-12 is check-then-act. The usage record or row is written only after the model call succeeds (cover-letters.service.ts:96-103, answers.service.ts:93-101, personas.service.ts:80-99).
- Scenario 1: generate a letter, DELETE it, repeat. The count never reaches AI_RATE_LIMIT_PER_HOUR (10), so there is unlimited spend on the instance GEMINI_API_KEY.
- Scenario 2: fire 50 concurrent POSTs. All 50 read count=0 and all call the model.
- Fix: write the usage event before the call, in the same statement as the count (insert-then-count, or an advisory lock per user). Never derive usage from deletable rows; use ai_usage_events only.

M2. Access JWT is never checked against user_sessions, so logout and reuse-detection revocation lag up to 15 min
- middleware/auth.middleware.ts:19-21 only runs `verifyToken`, though the token carries `sid`.
- auth.service.ts:logout / refresh reuse path delete the session row, but the access token stays valid until it expires (JWT_ACCESS_EXPIRY, 15m). Every authed route, including API-key and MCP-token minting (api-keys.router.ts:22) and AI connect, still works.
- Scenario: a stolen access token survives the victim's logout and the "reuse detected" session kill for up to 15 minutes.
- The same gap applies to socket.io. socket.ts:27-45 verifies only at handshake, so a connected socket keeps receiving notifications after logout or expiry until it disconnects.
- Fix: for requests with `sid`, check the session still exists (cheap PK lookup, can be cached ~30s). In the socket layer, disconnect on a timer or re-verify on an interval.

M3. Compose ships a known-default JWT secret and hardwires development mode
- docker-compose.yml:40 `JWT_SECRET: ${JWT_SECRET:-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa}`. It passes the env.ts min(32) check (config/env.ts:10), so an unset secret does not fail loudly. CLAUDE.md says secrets have no `:-` default.
- .env.example:32 holds a public placeholder (`change-me-to-a-32-char-dev-secret`, 38 chars) that `make setup` copies verbatim and that also passes validation.
- docker-compose.yml:36 and :83 hardcode `NODE_ENV: development`. In production that means cookies are not `secure` (auth.cookies.ts:12) and 500 responses return raw `err.message` (error.middleware.ts:48-52).
- Scenario: a deployment that reuses compose or the example env lets anyone forge a JWT for any user UUID.
- Fix: drop the `:-` default. Reject the placeholder and the all-"a" value in env.ts when NODE_ENV=production. Use a production override with NODE_ENV=production.

M4. Rate limiting depends on a correct client IP, and a direct backend port is exposed
- app.ts:19 `trust proxy 1` and auth.router.ts:11 (20/15min per IP, shared by register, login and refresh).
- docker-compose.yml:29-30 publishes backend :3100 on all interfaces. A direct client can send a spoofed `X-Forwarded-For` and get a fresh limiter bucket per request, which defeats the login brute-force control.
- npm audit flags proxy-addr (critical, IPv4-mapped IPv6 spoofing in trust subnets).
- Conversely, unverified: if Next's rewrite does not forward the real client IP, all web users share one bucket. Then 20 logins or refreshes per 15 min for the whole site, and a global 1000/15min cap.
- Fix: bind the backend port to 127.0.0.1 or to the internal network only. Key the auth limiter on IP + email for login. Verify the XFF chain through Next.

M5. Dependency vulnerabilities (npm audit --omit=dev: 20 total, 9 high, 2 critical)
- Direct: multer <=2.4.0 (DoS via crafted field names; used by personas.router.ts:13 with only a fileSize limit, no `fields`/`parts` caps), zod <4.6.6 (memory exhaustion), drizzle-orm <0.45.2 (identifier-escaping SQL injection).
- The drizzle issue is not exploitable here: grep finds no `sql.raw` and no user-controlled `sql.identifier`.
- Transitive: body-parser 2.0-2.3.0, engine.io, socket.io-parser, ws (all DoS), undici 7.x (SOCKS5/header issues; the scraper uses an undici Agent with no proxy, so unreachable), cross-spawn (Windows only).
- Fix: `npm audit fix`, bump multer, zod, drizzle-orm. Add multer `limits: { fields, parts, files: 1 }`.

### LOW

L1. Malformed JSON and oversized bodies return 500
- middleware/error.middleware.ts:43-53 ignores `err.status`/`err.type`. body-parser errors (400 invalid JSON, 413 too large) fall to the "unhandled error" branch: 500 and an error-level log. Not a leak in production (generic message), but wrong status and log noise.
- Fix: map `err.status` 400-499 from body-parser.

L2. User and account enumeration plus a login timing oracle
- auth.service.ts:register returns CONFLICT "Email already registered".
- auth.service.ts:login returns immediately when the user is missing (no bcrypt), so response time reveals whether an account exists. The "uses Google login" message also leaks account type.
- Fix: do a dummy bcrypt compare on the missing-user path.

L3. Email is case-sensitive
- auth.schema.ts:6/12 do not lowercase, and db/schema/users.ts:13 is `unique()` on the raw text. `A@x.com` and `a@x.com` become two accounts, and the login is case-sensitive. Unverified whether the frontend lowercases.
- Fix: `.toLowerCase()` in the Zod schemas.

L4. Per-route throttling gaps
- extension.router.ts:21-22 runs apiKeyMiddleware before extensionLimiter, so unauthenticated key guesses are limited only by the global 1000/15min (the key has 192 bits of entropy, so this is not a practical risk).
- jobs.router.ts:15 `POST /jobs/scrape` has no dedicated limit, so an authed user can drive 1000 outbound fetches or Jina renders per 15 min per IP. SSRF guards hold (see Refuted).
- api-keys.service.ts:56-62 runs bcrypt(12) on every extension call. Fix: use SHA-256 for these high-entropy keys, as for refresh tokens.

L5. Push-token takeover
- push.repository.ts:6-16 upsert re-points an existing token to the caller. A user who knows another user's Expo token can steal that device's notifications, and can send attacker-influenced reminder text to it. Expo tokens are unguessable, so exploitation is unverified. Fix: reject the conflict when the token belongs to a different user (or require it to be re-registered after logout).

L6. ILIKE patterns not escaped on list and board search
- jobs.repository.ts:76, dashboard.repository.ts:14, mcp/mcp-tools.ts:57 interpolate `%${search}%` unescaped. This is parameterized, so there is no injection; `%` and `_` act as wildcards over the user's own rows only. search.repository.ts:substringMatch escapes correctly. Fix: reuse that escaping.

L7. Misc hardening
- auth.tokens.ts:verifyToken does not pin `algorithms: ['HS256']`. jsonwebtoken 9 already rejects `none` for string secrets, so this is defense in depth only.
- The Jina render path (render.ts:47) sends the full job URL, including any query-string tokens, to the third-party r.jina.ai, and logs it (render.ts:63).
- AI provider keys use a single AES-256-GCM key with no version or rotation (ai-provider.crypto.ts).
- Several `/:id` routes do not validate UUID params. A bad id reaches Postgres as a 22P02 error and becomes a 500.

### Verified clean (checked, no defect found)

- Tenancy: every repository query for jobs, contacts, reminders, notifications, cover letters, resumes, personas, answers, profile, api-keys, ai connection, sessions and device tokens filters by userId. `timelineRepository.findByJob(jobId)` is unscoped, but its only caller (`timeline.service.ts:list`) runs `assertJobOwned` first. Create paths for contacts, reminders, cover letters, resumes, answers and MCP drafts verify job and persona ownership via `findById(userId, ...)` before insert (mcp-drafts.service.ts:63-68). Internal-only unscoped helpers: reminders `findDue`/`markCompleted`, push `removeTokens` (scheduler use).
- Search UNION ALL (search.repository.ts:185): `where source.userId = ${userId}` on all 5 branches, parameterized. No `sql.raw` anywhere in src. ts_headline uses \x02/\x03 sentinels and strips them from the source. The prefix tsquery is built from `\p{L}\p{N}` words only, so there is no tsquery syntax injection.
- Token separation: access and refresh carry `typ`, and `verifyToken(token, typ)` is enforced in auth.middleware.ts:19, auth.service.ts (refresh) and socket.ts. Refresh tokens are stored as SHA-256 and compared with timingSafeEqual. Rotation is an atomic UPDATE (compare-and-swap) with a 15s one-token grace, and a replay deletes only that session. Logout revokes the named session (or all sessions if `sid` is absent). The refresh body-token path cannot be driven from the HttpOnly cookie by XSS.
- API keys and MCP tokens: `jv_` and `hl_mcp_` prefixes plus the `mcpAccess` null/non-null filter keep the two kinds non-interchangeable. Keys are bcrypt-hashed, revocation is checked in SQL, and revoke is userId-scoped. No timing-unsafe compares.
- AI provider keys: AES-256-GCM with a random IV and AAD `userId:provider`. `connectionState` never returns the key. Provider URLs are hard-coded (no user base URL), `redirect: 'error'` and a 60s timeout apply, and `mapProviderError` drops the response bodies. No logger call includes keys or tokens, and pino-http serializes only id/method/url.
- Scraper SSRF: scheme allowlist, `.localhost/.internal/.local`, ipaddr.js `unicast`-only check (mapped, NAT64 and 6to4 handled), per-hop redirect re-validation with manual redirects (max 5), a connect-time DNS validator closing rebinding, a 15s timeout and a 5MB streaming cap (url-guard.ts, safe-fetch.ts, scraper.ts:175-192).
- Cookies: HttpOnly, SameSite=Lax, Secure in production, path `/`. CORS is an explicit origin list with credentials. CSRF is not practically exploitable: Lax blocks cross-site POST cookies, JSON-only parsing needs a preflight, and multipart parse-resume is a POST (not sent cross-site under Lax). The body-token transport cannot be induced from the browser.
- Error handler: production returns generic 500 text. AppError messages are curated and Zod details are issue messages only. Stack traces are never returned.
- MCP listener (mcp/mcp-listener.ts): the Host must equal `127.0.0.1:PORT` or `localhost:PORT` (DNS-rebinding guard), a present Origin must be same-origin, bearer MCP token only, 128kb body limit, 120/min limiter, `Cache-Control: no-store`. Compose publishes only `127.0.0.1:3101` (docker-compose.yml:30). `MCP_BIND_HOST=0.0.0.0` inside the container is therefore loopback-published. The write tools are registered only when the token is read-write.
- Password change / reset: no such endpoints exist, so nothing to revoke. Login `password` has no max length, but bcrypt truncates at 72 bytes and the body cap is 1MB.

### Not verified
- Production deployment topology (reverse proxy, TLS, whether Next forwards X-Forwarded-For). Affects M3 and M4.
- Mobile client behavior. Only the server transport was reviewed.
- scrape-fallback prompt-injection handling: out of scope here (AI output integrity, not tenancy).

---

## Backend logic / queries / reliability audit (backend-express), 2026-12-18
Read-only. Paths relative to backend-express/src. Security/auth/tenancy deliberately skipped. Nothing was executed (host node_modules empty), so items needing runtime proof are marked "unverified".

### HIGH

H1. Malformed / oversized JSON bodies return 500 INTERNAL_ERROR
- middleware/error.middleware.ts (errorHandler handles only AppError + ZodError); app.ts:27 `express.json({limit:'1mb'})`.
- body-parser throws errors with `status` 400 (`entity.parse.failed`) / 413 (`entity.too.large`). They fall through to the generic branch: logged as `unhandled error` at error level, returned as 500 (dev: raw parser message leaks). A client sending bad JSON, or a >1mb snapshotMarkdown (schema allows 200k chars so a 1mb body is reachable), gets a 500 not 400/413; mobile/extension error handling keyed on 4xx breaks.
- Fix: in errorHandler, map `err.status/statusCode` 4xx from body-parser (`http-errors`) to the envelope with VALIDATION_ERROR/413.

H2. Kanban board and stats load every job row INCLUDING snapshot_markdown, unbounded
- modules/dashboard/dashboard.repository.ts:19 `select().from(jobs)` (no limit, all columns); used by getKanban and getStats (dashboard.service.ts:61,69). snapshot_markdown is up to 200k chars/row (jobs.schema.ts:9; scraper caps 100k).
- 500 jobs with scraped descriptions = tens of MB read from PG, parsed and discarded on every board load / every invalidation (useUpdateJob invalidates kanban + stats). getStats additionally re-loads the full table just to count. Ghost filter is applied in JS after the full load (dashboard.service.ts:62-64) though jobs.repository already has the SQL equivalent.
- Fix: select only card columns (id,title,company,location,status,kanbanOrder,lastActivityAt,createdAt); compute stats with one grouped COUNT query; push ghostFilter to SQL (reuse ghostCondition).

H3. Ghost sweep loads all users' jobs with full columns, one UPDATE per job, and one failure aborts the whole run
- scheduler/scheduler.repository.ts:11 `select().from(jobs).where(ne(status,'ARCHIVED'))` (all users, incl. snapshot_markdown); scheduler/ghost-sweep.ts:21-48 sequential loop, `notificationsService.create` and `setJobGhostDays` awaited per job with no per-job try/catch.
- Failure scenario: one notification insert error (or a transient DB blip) throws out of the loop at job k; jobs k+1..N are not processed or anchored that day; scheduler.ts:25 only logs. Because order is unspecified but stable, a persistently failing row starves everything after it every night. Memory/time grow linearly with total jobs of all users.
- Fix: select only id,userId,title,company,ghostDays,lastActivityAt,createdAt; try/catch per job; batch anchor updates (single UPDATE ... FROM VALUES, or compute in SQL).

### MEDIUM

M1. Reminder and ghost sweeps are not idempotent: duplicate notifications on crash or with 2 instances
- scheduler/reminder-sweep.ts:13-21 creates a notification per due reminder, then marks all completed at the end (reminders.repository.ts:68). A throw mid-loop (or process kill) leaves earlier reminders un-completed, so the next 5-min tick re-notifies them (notification + push + socket again). Two backend instances (or an overlapping tick if a sweep runs >5 min; scheduler.ts has no in-flight guard) both read the same due set and double-fire. Ghost sweep has the same prev-anchor race (ghost-sweep.ts:27-47 anchor written after the alerts).
- Fix: claim first: `UPDATE reminders SET is_completed=true WHERE id IN (...) AND is_completed=false RETURNING *` (or `FOR UPDATE SKIP LOCKED` in a tx), then notify the claimed rows; add an in-flight boolean to the cron callbacks.

M2. Rescheduling a fired reminder never re-arms it
- reminders.repository.ts:30-33 update sets only supplied fields; the sweep marks isCompleted=true after firing. PATCH {remindAt: future} on a fired reminder leaves isCompleted=true, so it never fires again (findDue filters isCompleted=false). Fix: in update, when remindAt is supplied and isCompleted is not, set isCompleted=false.

M3. Status changed from the job drawer keeps the old kanbanOrder
- frontend job-details.tsx:99 sends PATCH /api/jobs/:id {status}; jobs.service.ts:update -> jobs.repository.ts:update (113-128) changes status only, unlike create (nextKanbanOrder) and move. The card lands in the new column at its old numeric order: ties / arbitrary mid-column placement (e.g. order 3 lands between existing 2 and 4 in the target column; order 0..1 lands on top). Fix: when patch.status differs, assign `nextKanbanOrder(userId,newStatus)` in the service.

M4. Ghost alerts also fire for terminal statuses
- scheduler.repository.ts:11 excludes only ARCHIVED. REJECTED and OFFER jobs get "Ghost alert: ... no activity for N days" at 7/14 days, and dashboard stats `ghostAlerts` (dashboard.service.ts:47) and the SQL ghostFilter count them too. Docstring says "legacy parity", so product decision: confirm. Fix: exclude REJECTED/OFFER (and archived) in the sweep, stats and filter.

M5. Pagination is unstable: no unique tiebreaker in ORDER BY
- jobs.repository.ts:84-91 orders by a single column (createdAt/title/company/kanbanOrder, many ties: kanbanOrder defaults 0, company repeated) with LIMIT/OFFSET. Rows with equal keys can repeat or vanish across pages. Same in timeline.repository.ts:40 (createdAt only). Fix: append `, id` to every paginated ORDER BY.

M6. Résumé generation can fail AFTER spending an AI call: title overflows varchar(200)
- resumes.service.ts:42 `title = \`${job.title} — ${job.company}\`` (up to 255+3+255) vs generated_resumes.title varchar(200) (db/schema/generated-resumes.ts:20). Cover letters clamp (`.slice(0,200)`, cover-letters.service.ts:49) but résumés do not; PG error 22001 -> 500, the Gemini call is wasted, and (no usage event is written for résumés but the user gets nothing). Fix: `.slice(0,200)`.

M7. AI rate limit is check-then-act and also derived from deletable rows
- ai.rate-limit.ts:5-10 counts, then the (slow) generation runs, then the row/usage event is inserted afterwards (answers.service.ts:93-101, cover-letters.service.ts:73-101, resumes.service.ts:38-56, personas.service.ts:90-94). N parallel requests all see used<limit and all run (limit is only checked once per request, work is 5-60s long). Also usage is counted from generated_resumes/cover_letters rows (ai-usage.repository.ts:13-24) so deleting a generated letter refunds quota, and MCP draft saves (mcp-drafts.service.ts:87-92, no AI call) are counted as generations. Fix: write a pending ai_usage_events row up front (reserve), delete it on failure; stop counting entity tables.

M8. Server shutdown likely exits 1 and logs "server close failed" when realtime is on (unverified at runtime; node_modules not installed on host)
- index.ts:55-65: `io.close()` closes the underlying http.Server in socket.io 4.x, then `closeHttp(server)` calls `server.close()` again; Node passes ERR_SERVER_NOT_RUNNING to the callback, `err` is set, `process.exit(1)`. Also stopScheduler() (index.ts:48) does not wait for an in-flight sweep, so closeDb() may kill a running sweep's queries; repeated SIGTERM re-enters shutdown. Fix: await io.close(cb) as the server close, or ignore ERR_SERVER_NOT_RUNNING; track in-flight sweeps.

M9. Unbounded / heavy list endpoints
- resumes.repository.ts:15-19 and cover-letters.repository.ts:12-17 return every row with full `content` JSON / `bodyMarkdown`, no limit. timeline.repository.ts:findByJob (line 17-23), reminders listForJob, contacts listForJob, answers listForUser, notifications (cap 50 but no pagination/offset, so older ones are unreachable) are unbounded or uncapped. Fix: list projections (id,title,updatedAt,jobId) + limit/pagination for résumés/letters.

M10. Registration race and email case
- auth.service.ts:63-70 findByEmail then insert: two concurrent registrations hit users.email UNIQUE -> raw pg 23505 -> 500 (no 23505 mapping anywhere: grep). auth.schema.ts:9/15 `z.string().email()` has no `.trim().toLowerCase()` and users.email is a plain unique text column, so `A@x.com` and `a@x.com` are two accounts and login is case-sensitive. Fix: normalise email in schema; catch 23505 -> CONFLICT.

M11. Global search cost scales with the user's table size on every keystroke
- search/search.repository.ts:107-135. No GIN/trigram index (decision d-0c5wyy, deliberate), so each of 5 branches does an idx_user_id scan then evaluates `to_tsvector(concat_ws(title, company, snapshot_markdown))` up to 3x per row (WHERE, CASE, ts_rank) plus similarity() 2-3x and 2 ILIKEs. With ~hundreds of jobs x 10-100KB descriptions that is MBs of tsvector build per request. Bounded only by per-user data; the ILIKE '%q%' arm is not index-assisted. No query-level limit on q work beyond max(200). Acceptable now; revisit with a stored tsvector if a user gets large. Also the frontend debounce was not checked.

M12. Extension quick-create dedup is a check-then-create with no unique index
- extension.service.ts:46-59 + schema/jobs.ts (no unique on (user_id,source_url)). Double-click or two tabs saving the same posting create duplicate jobs. Fix: partial unique index on (user_id, source_url) WHERE source_url IS NOT NULL + ON CONFLICT, or serialise per user.

M13. Job-delete cascade is inconsistent across dependents
- schema/cover-letters.ts:23 jobId ON DELETE CASCADE (AI cover letters deleted with the job) vs generated-resumes.ts:19 SET NULL (résumés kept) vs notifications SET NULL vs timeline/reminders/contacts CASCADE. And personas delete cascades to generated_resumes (generated-resumes.ts:18) but SET NULLs cover letters. Deleting a job silently destroys its letters but not its résumés; deleting a persona destroys résumés. ConfirmDialog warns on the UI but the wording was not checked. Decide one rule (probably SET NULL for letters too; RESTRICT or SET NULL for résumé->persona).

### LOW

L1. Concurrent `nextKanbanOrder` (jobs.repository.ts:33-39 max()+1, no lock/unique) gives two jobs the same order; kanban midpoint ordering (frontend lib/kanban.ts: first/2, (a+b)/2) never rebalances, so ~50 repeated insertions between the same neighbours exhaust double precision and produce equal orders.
L2. PATCH can't clear nullable job fields: UpdateJobSchema = CreateJobSchema.partial() (jobs.schema.ts:19) has no `.nullable()`; sourceUrl (must be a URL) and salaryRange/notes cannot be nulled ("" is accepted for strings but url() rejects ""), unlike contacts.schema.ts which allows null. Also every update, even a notes-only edit, resets lastActivityAt (jobs.repository.ts:113), so editing notes resets the ghost meter (design? flag).
L3. `z.coerce.date()` (reminders.schema.ts:4-12, contacts.schema.ts:6/13) turns `null` into 1970-01-01, a due reminder that fires on the next sweep; also accepts numbers. Use `z.string().datetime()`/preprocess.
L4. jobs.service update/move: findById then update, then timeline event (jobs.service.ts:77-117) are non-transactional; concurrent status changes can log duplicate/missing "Status changed" events; timeline write failure is swallowed (documented). contacts.service.update (lines 79-93) same pattern. Not worth a tx unless audit trail matters.
L5. ILIKE search with unescaped %/_ in jobs.repository.ts:70, dashboard.repository.ts:16, mcp-tools.ts:49 (search.repository escapes correctly). `%` as search matches everything; JobQuerySchema.search has no max length.
L6. Index gaps vs actual queries: jobs list/board `WHERE user_id ORDER BY kanban_order/created_at` only has single-column idx_jobs_user_id/status/title/company (no (user_id,status,kanban_order), (user_id,created_at)); idx_jobs_status/title/company are not usable by user-scoped queries (title/company ILIKE '%..%'). timeline global feed `WHERE user_id ORDER BY created_at DESC` has no (user_id,created_at). reminders findDue uses idx_reminders_remind_at then filters is_completed (a partial index WHERE NOT is_completed would be tighter). Fine at current scale.
L7. createdFrom/createdTo (jobs.repository.ts:76-77) are interpreted as UTC days, so a user in a non-UTC zone gets off-by-up-to-a-day boundaries. Ghost days themselves are pure elapsed-24h and tz-independent; SQL expr (jobs.repository.ts:19) and deriveGhostDays (shared/ghost.ts:10) agree (both floor; JS clamps at 0, SQL does not, irrelevant for <= comparisons). Cron `0 0 * * *` uses server-local tz (scheduler.ts:22), set explicitly if the host tz isn't UTC.
L8. Layering divergences: mcp/mcp-tools.ts and mcp/mcp-drafts.service.ts query Drizzle directly (service importing getDb; tools duplicate the jobs/personas/documents selects instead of repositories). No controller imports drizzle. ai-provider.repository / ai-provider.service use no req/res; grep hits for "res." in gemini/api-keys services were false positives.
L9. Scrape deadline (jobs.service.ts:140-168) rejects after 90s but the underlying scrape + AI fallback keeps running and spending the user's AI budget (comment acknowledges). Per-step timeouts: safe-fetch 15s, render, gemini 60s (gemini.service.ts:16), adapter 60s, push 10s: all bounded; `getClient()` caches a GoogleGenAI keyed on the first key (fine unless the key rotates at runtime).
L10. api-key verify does a bcrypt compare per extension/MCP request (api-keys.service.ts:52-60); cheap for one candidate, but CPU-bound on each popup call. Informational.

### Verified OK (no finding)
- MCP draft idempotency: claim insert + document insert in one tx, ON CONFLICT DO NOTHING on (user,kind,request), fingerprint compare; failed persona/job lookup rolls the claim back (mcp-drafts.service.ts:49-93).
- Session rotation: single atomic CAS UPDATE with grace arm (auth.sessions.repository.ts:rotate); only residual is the advisory list read, safe by design.
- Socket emit: room = userId joined from verified token; emitToUser never throws.
- answers.markUsed is a single UPDATE (no race); answers.update merge check is read-then-write but only affects one user's own row.
- Route ordering: literals declared before `/:id` in jobs, personas, resumes (/:id/tex before /:id).
- Contacts AUTO events: follow-on write, swallowed on failure (documented); NO_RESPONSE revert emits nothing; contact edits intentionally don't touch lastActivityAt.
- Reminders missed during downtime are caught up (findDue is lte now).
- Env validation is Zod at startup (index.ts:10 getEnv); pool has max 20 but no `connectionTimeoutMillis`/statement_timeout (low: a stuck query can hang a request indefinitely).

### Tests: weak or missing for risky paths
- scheduler sweeps: unit tests mock the repository/notification service (ghost-sweep.test.ts, reminder-sweep.test.ts); no test for partial failure, overlapping runs or double instance. scheduler.ts itself untested.
- AI rate limit: only a unit test; no concurrency test (M7).
- jobs.service: no test for PATCH-status ordering (M3) or concurrent status events.
- index.ts shutdown path (M8), error.middleware body-parser errors (H1), auth register race / email casing (M10): not covered.
- ai-provider.service/repository have only an integration test; push.service retry/dead-token pruning path has a test file but no controller tests. Controllers have no own tests (router tests cover them, matches repo convention).
- extension quick-create duplicate race, search performance (no large-data test): none.
