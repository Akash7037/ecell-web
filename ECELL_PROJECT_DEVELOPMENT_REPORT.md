# E-Cell Project Development Report

**Repository:** `ecell-web`  
**Report file:** `ECELL_PROJECT_DEVELOPMENT_REPORT.md`  
**Prepared on:** 2026-12-30 (workspace date)  
**Branch observed:** `Blog-redesign` (tracking `origin/Blog-redesign`)

> Scope note: This report is based on repository source, configuration, SQL schemas, tests, docs (`README.md`, `MUST_READ_BEFORE_DEVELOPMENT.md`), `log.txt`, and Git history/status inspected on 2026-12-30. It does not claim runtime behavior beyond what code/config/tests support. No secrets are reproduced.

---

## 1. Project Overview

### E-Cell website purpose and objectives
- The repository identifies the product as the **VSB E-Cell Website / Entrepreneurship Cell website of VSB College of Engineering & Technical Campus** (`README.md`, `app/layout.tsx` metadata).
- Public-facing objective (metadata/content/routes): present E-Cell VSBCETC, promote entrepreneurship activities, publish events/team/about/blog content, collect contact/suggestions/subscriptions, and support operations such as certificate verification.
- Internal objective (`MUST_READ_BEFORE_DEVELOPMENT.md`): provide role-based team access for E-Cell operations (content/blog/event/document workflows) while keeping public pages accessible without login.

### Technology stack and frameworks
- **Framework:** Next.js 14 App Router (`next@^14.2.4`, `app/` pages + `app/api/*` route handlers).
- **Language/UI:** TypeScript (strict), React 18, Tailwind CSS, Framer Motion, GSAP, Lenis, Lucide icons.
- **3D/visual deps present:** `three`, `@react-three/fiber`, `@react-three/drei`.
- **Forms/validation:** React Hook Form, Zod (`lib/validators.ts`).
- **Auth/security:** `bcryptjs`, Node `crypto` (HMAC-signed tokens/cookies), cookie-based sessions.
- **Email:** Nodemailer Gmail SMTP transport (`lib/emailService.ts`).
- **AI:** `openai` SDK against NVIDIA Integrate OpenAI-compatible endpoint (`lib/blogAiService.ts`, `app/api/ai/blog/route.ts`).
- **Data clients:** `@supabase/supabase-js`, `pg`.
- **Testing/linting:** Jest + ts-jest (`tests/blogAiComparison.test.ts`), ESLint + `eslint-config-next`.

### Frontend and backend architecture
- **Frontend:** Next.js App Router pages for public site (`/`, `/about`, `/events`, `/team`, `/blog`, `/blog/[slug]`, `/contact`, `/scan`, `/unsubscribe`, etc.) and internal portals (`/admin`, `/admin/login`, `/rl-admin`, `/rl-admin/login`, `/blogger`).
- **Backend:** Route handlers under `app/api/**/route.ts` for auth, members, events, blogs, blog module, AI, uploads, subscriptions, notifications, settings, certificates, suggestions, gallery, brochures, contact.
- **Service/data layer:** `lib/dataStoreServer.ts` is the main Supabase + local JSON fallback abstraction. `lib/blogModuleStore.ts` handles blog-module-specific entities. `lib/db/index.ts` provides a legacy `pg` pool + fallback for older paths.
- **Auth model (coexisting):**
  - Legacy admin session cookie `session_token` via `/api/auth/*` + `lib/auth/index.ts`.
  - Role-member portal cookie `ecell_rl_session` via `/api/rl-auth` + `lib/dataStoreServer.ts`.
  - Blog module APIs authenticate via `ecell_rl_session` (`lib/blogModuleAuth.ts`).
  - `/blogger` uses a separate client-side password gate (`components/blogger/BloggerGate.tsx`, sessionStorage + `NEXT_PUBLIC_BLOGGER_*`).

### Database and storage technologies
- **Supabase Postgres (primary pattern):** used for app tables/settings and blog module tables (`events`, `members`, `subscribers`, `site_settings`, `blogs`, `blog_submissions`, `blog_comparison_meta`, `member_notifications`, etc.).
- **Supabase Storage:** `/api/upload` uploads images to `ecell-media` bucket when configured; fallback to local `public/uploads`.
- **PostgreSQL (`pg`):** `lib/db/index.ts` supports `DATABASE_URL`; also has in-memory/file fallback behavior.
- **Local JSON fallback stores (code-referenced):** `data/*-store.json` files for events/members/subscribers/blogs/settings/suggestions/certificates/blog module/notifications.
- **SQL in repo:** `supabase-schema.sql` (base schema) and `supabase/blog-module-schema.sql` (additive blog module migration).

### Hosting and deployment configuration
- **Build/start:** `npm run build`, `npm start` (Next.js).
- **Vercel evidence:** default URLs/metadata use `https://ecell-vsbcetc.vercel.app`; no `vercel.json` found.
- **Next config:** remote image HTTPS wildcard pattern; security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`).
- **Deployment status:** not verifiable from local repo alone; working tree contains uncommitted blog-module changes.

---

## 2. Website Modules

| Module | Purpose | Implemented functionality (repo evidence) | Status |
|---|---|---|---|
| Public website pages | Public presence and information | Routes/components for home, about, team, events, contact, blog list/detail, unsubscribe, scan | Completed (core present) |
| Events management | Create/manage/display events | `/api/events` GET/POST/DELETE + reorder; admin/RL dashboard event UI; public event pages/components; suggestion flow | Completed (evolving access control) |
| Team/members management | Manage team profiles/roles | `/api/members` CRUD-like + reorder; team page; admin team manager; role tags/PIN records | Completed |
| Legacy admin portal (`/admin`) | Admin operations | `/admin/login`, `/api/auth/*`, `AdminGate`/`AdminDashboard` | Completed (legacy path) |
| RL member portal (`/rl-admin`) | Role-tagged internal portal | `/rl-admin/login`, `/api/rl-auth`, role->tab mapping, dynamic tabs, self PIN change | Completed (core) |
| Existing blog system | Public blog CMS/display | `/api/blogs` CRUD, blog pages, sitemap integration, admin/blogger editor flows | Completed |
| Blogger Studio (`/blogger`) | Password-gated blog authoring tool | `BloggerGate` + `BloggerDashboard`, `/api/ai/blog` format/generate integration, publish via `/api/blogs` | Completed (separate flow) |
| Blog Module (new workflow) | Member submission + verification + publish | Blog-module APIs/store/auth/UI/schema/tests for compare/submit/review/publish/notifications | In Progress (uncommitted working tree) |
| AI blog formatter/generator | AI-assisted drafting/formatting | `/api/ai/blog` (NVIDIA `openai/gpt-oss-20b`) for format/generate | Completed (code present) |
| Subscriber notifications | Subscription + event/welcome emails | `/api/subscribe`, `/unsubscribe`, `/notify`, `lib/emailService.ts` | Completed (env-dependent delivery) |
| Certificate validation (`cer-ver`, `/scan`) | Generate/verify certificates | `/api/certificates`, `CertificateVerifierManager`, `/scan` page/client | Completed |
| Event suggestions | Collect/review event ideas | `/api/event-suggestions`, suggest modal + admin manager | Completed |
| Gallery/Brochures/Uploads | Media support | `/api/gallery`, `/api/brochures`, `/api/upload` + UI integrations | Completed/Partial (mixed storage/backends) |
| Contact form backend | Public contact intake | `/api/contact` validates and logs; TODO for DB/email integration | Partial |
| Legacy DB layer (`lib/db`) | Older Postgres schema access | `lib/db/index.ts` + `lib/db/schema.sql`; used by some routes | Partial/legacy |

---

## 3. Blog Module Development

This section documents the **new Blog Module** visible in the current working tree (untracked/modified files) and its integration points.

### Member authentication and access
- Blog module APIs require `/rl-admin` member cookie `ecell_rl_session` (`lib/blogModuleAuth.ts`).
- `getAuthenticatedMember()` decodes base64url cookie payload (supports signed-token format by reading first segment) and resolves member profile via `blogModuleStore.getBlogMemberProfile()`.
- Role gating (`lib/roles.ts`):
  - Creator access: `super_admin`, `blog_creator`, `content_verifier`.
  - Verifier access: `super_admin`, `content_verifier`, `event_manager`, `document_verifier`.
- `/api/rl-auth` handles login/session lookup/logout/PIN change; default PIN fallback is `ecell@2026` until customized (`dataStoreServer.ts`).

### Individual blogger dashboard
- `components/admin/blog/BlogCreatorWorkspace.tsx` (used in Admin Dashboard "Blog Posts" tab) provides the blog-module creator UI.
- Features: loads authenticated profile (`/api/blog-module/me`) and own submissions (`/api/blog-module/submissions`), shows dashboard/my-blogs/compare/editor/submitted views, preview for approved/published posts, notification bell.
- `app/blogger/page.tsx` also exposes a separate Blogger Studio (`BloggerGate` + `BloggerDashboard`) for the older blog publishing flow.

### Blog creation and editing
- Creation flow: enter title + short description + auto blogger name -> run AI comparison -> write content in rich text/plain text editor -> upload/insert images -> save draft or submit.
- `POST /api/blog-module/submissions` supports updating an existing draft (`submissionId`) only when owned by the same authenticated author and status is `draft`.
- No dedicated blog-module endpoint for editing published public blog posts; public blog edits remain in existing blog/admin flows.

### Draft and submission workflow
- Statuses: `draft`, `pending_verification`, `approved`, `rejected`, `published`.
- `POST /api/blog-module/submissions` validates title/short description; for submission requires content and valid comparison token.
- On successful `pending_verification` submission, stores submission and creates author notification ("submitted for verification").
- Save/update and notification writes use Supabase with local JSON fallback patterns.

### AI-based duplicate detection
- `POST /api/blog-module/compare` (creator-only) compares candidate title/short description against approved/published comparison metadata.
- Uses `checkSemanticDuplicate()` in `lib/blogAiService.ts`.
- Duplicate result: returns match info and no token.
- Non-duplicate result: returns signed comparison token (required before submission).
- AI failure/unavailable: returns 502 fail-closed response (`isDuplicate: null`, no duplicate-free token).

### Verification team workflow
- Verification queue: `GET /api/blog-module/submissions?scope=verification` (verifier-only).
- `BlogVerificationPanel.tsx` supports filtering (pending/approved/published/rejected/all), full-content modal, approve/reject/publish actions.
- Review endpoint: `POST /api/blog-module/submissions/[id]/review` (verifier-only; pending submissions only).

### Approval and rejection processes
- **Approve:** sets `approved`, stores verifier/date, upserts comparison metadata (metadata only), notifies author.
- **Reject:** requires rejection reason, sets `rejected`, stores verifier/date/reason, notifies author with reason.
- Rejected reason is shown in creator dashboard.

### Separate public publishing workflow
- `POST /api/blog-module/submissions/[id]/publish` (verifier-only) publishes only `approved` submissions.
- Converts submission to public `StoredBlogPost`, generates unique slug, saves via existing blog store, marks submission `published` with `publishedAt`/`publishedSlug`.
- Revalidates `/`, `/blog`, `/blog/[slug]`, `/sitemap.xml` and notifies author.

### Public blog display
- Public list/detail pages (`app/blog/page.tsx`, `app/blog/[slug]/page.tsx`) read from stored blogs (`getStoredBlogs` / `getStoredBlogBySlug`).
- Published blog-module submissions appear through the same public blog data path.

### Notifications and status tracking
- APIs: `GET/PATCH /api/blog-module/notifications` (auth required; PATCH marks read).
- Store: `getMemberNotifications`, `createMemberNotification`, `markNotificationsRead` in `lib/blogModuleStore.ts`.
- UI: `NotificationBell.tsx` shows unread count and notification list.
- Status visibility: creator "My Blogs" and verifier panel display statuses and actions.

### Relevant database structures and API endpoints
**Database structures (`supabase/blog-module-schema.sql`):**
- `blog_submissions`: full submission content/images/status/review/publish fields (status check includes `draft`, `pending_verification`, `approved`, `rejected`, `published`).
- `blog_comparison_meta`: metadata only for approved comparisons (`blog_id`, `author_id`, `blog_title`, `short_description`, `verification_status`, `created_date`).
- `member_notifications`: per-member notification records.
- RLS enabled on all three tables with service-role-only policies.

**Blog module API endpoints:**
- `GET /api/blog-module/me`
- `POST /api/blog-module/compare`
- `GET/POST /api/blog-module/submissions`
- `GET /api/blog-module/submissions/[id]`
- `POST /api/blog-module/submissions/[id]/review`
- `POST /api/blog-module/submissions/[id]/publish`
- `GET/PATCH /api/blog-module/notifications`

---

## 4. AI Integration

### NVIDIA API integration
- **Duplicate comparison:** `lib/blogAiService.ts` uses OpenAI SDK with `baseURL = https://integrate.api.nvidia.com/v1`.
- **Blog formatter/generator:** `app/api/ai/blog/route.ts` uses same NVIDIA base URL with OpenAI SDK.

### Primary model: `nvidia/nemotron-3.5-lightning-30b-a3b`
- Confirmed as default primary model (`DEFAULT_NVIDIA_MODEL`) and in `.env.example` (`NVIDIA_DUPLICATE_MODEL`).

### Secondary model configuration and current status
- Fallback configured: `nvidia/llama-3.1-nemoguard-8b-topic-control` (`NVIDIA_DUPLICATE_FALLBACK_MODEL` / default constant).
- Current code status: fallback is implemented but **fail-closed for NeMoGuard topic-label outputs** (`on-topic`/`off-topic` are rejected as not semantic duplicate JSON). This means fallback may not produce a duplicate-free approval result unless it returns valid duplicate-schema JSON (tests cover label rejection).

### Shared NVIDIA API key configuration (never include actual credentials)
- Env var name: `NVIDIA_API_KEY` (used by both AI services).
- `.env.example` includes placeholder only.
- `.env` exists in workspace but was not inspected for values and no credentials are reproduced.
- **Security observation:** `app/api/ai/blog/route.ts` contains a hardcoded `nvapi-...` fallback key literal in source (redacted here). This should be removed and any exposed key rotated.

### API endpoint and request structure
- **Endpoint:** `https://integrate.api.nvidia.com/v1` chat completions (OpenAI-compatible).
- **Duplicate check primary (Nemotron):** `model`, `messages` (JSON-only system + user prompt), `temperature: 0`, `max_tokens: 2048`, `response_format: {type:"json_object"}`.
- **Fallback (NeMoGuard):** topic-control system prompt + user prompt, `temperature: 0`, `max_tokens: 16`, no `response_format`.
- **AI blog route:** model `openai/gpt-oss-20b`, actions `format`/`generate`, `max_tokens: 4096`, `stream: false`.

### Duplicate detection logic
- Input: candidate title/short description + existing approved/published metadata (max 30 included in prompt).
- Model must return JSON duplicate decision; parser extracts JSON candidates, validates schema, and maps matches to known entries.
- `/compare` issues signed comparison token only when AI result is successful and `isDuplicate === false`.
- `/submissions` requires a valid signed comparison token for `pending_verification` (token binds member + normalized title/description + 30-minute expiry).

### Fallback mechanism
- Try primary Nemotron first (unless rate-limit cooldown active).
- On primary failure: log redacted error, set 5-minute cooldown for rate limits, then try fallback.
- On fallback failure/invalid label response: return fail-closed `ok:false` with "not marked as duplicate-free" style error.

### Timeout and retry configurations
- `BLOG_AI_NVIDIA_TIMEOUT_MS` default `15000` (primary).
- `BLOG_AI_NVIDIA_FALLBACK_TIMEOUT_MS` default `20000` (fallback).
- OpenAI client `maxRetries: 0`.
- Service retries: primary `0`, fallback `1` (500ms base exponential backoff for transient errors).
- Transient detection covers 408/409/425/429/5xx/timeouts/network/fetch failures/common network codes.

### Previous errors, causes, and attempted solutions (evidence-based)
- **Malformed/non-JSON/truncated responses:** strict JSON extraction/schema validation and truncation checks; fail closed (tests cover).
- **NeMoGuard label mismatch:** explicit rejection of `on-topic`/`off-topic` as invalid semantic comparison output.
- **Timeout/transient provider errors:** timeout config, transient classification, limited fallback retry.
- **Rate limits:** cooldown + fallback path.
- **Key/auth formatting:** explicit missing/invalid `nvapi-` format checks and redacted error strings.
- **`log.txt` (2026-12-30):** notes compare reliability hardening and manual transient timeout/empty-response incidents during tests.

### Current unresolved NVIDIA timeout issue
- `log.txt` records that manual compare runs still had transient NVIDIA timeout/empty-response incidents and Vercel runtime verification was pending.
- Code includes mitigations, but no deployment/runtime logs in this workspace confirm resolution. Treat as **unverified / potentially unresolved in runtime**.

### Proposed `maxRetries: 0` correction and verification status
- **Code present:** OpenAI client uses `maxRetries: 0` in `lib/blogAiService.ts`.
- **Automated verification:** `tests/blogAiComparison.test.ts` passes (13/13) in this workspace, including timeout/rate-limit/fail-closed scenarios.
- **Runtime verification:** not confirmed for deployed Vercel environment.

---

## 5. Technical Implementation

### Important frontend components
- Public/layout: `components/layout/Navbar.tsx`, `Footer.tsx`, `components/sections/*`, `components/ui/*`, `components/skeletons/*`.
- Blog module/admin: `components/admin/AdminDashboard.tsx`, `components/admin/blog/BlogCreatorWorkspace.tsx`, `BlogVerificationPanel.tsx`, `NotificationBell.tsx`.
- Blogger studio: `components/blogger/BloggerGate.tsx`, `BloggerDashboard.tsx`.
- Certificates/scan: `components/admin/CertificateVerifierManager.tsx`, `app/scan/ScanClient.tsx`.

### Backend services
- `lib/blogAiService.ts` (NVIDIA duplicate comparison)
- `lib/blogModuleStore.ts` (submissions/meta/notifications/profile)
- `lib/blogModuleAuth.ts` (auth + comparison token sign/verify)
- `lib/dataStoreServer.ts` (main data store abstraction)
- `lib/emailService.ts` (SMTP/welcome/event emails)
- `lib/auth/index.ts` (legacy admin auth sessions)
- `lib/roles.ts`, `lib/slugUtils.ts`, `lib/siteSettings*.ts`, `lib/validators.ts`, `lib/eventUtils.ts`

### API routes
- Auth: `/api/auth/login`, `/logout`, `/me`, `/api/rl-auth`
- Core: `/api/events`, `/api/events/reorder`, `/api/members`, `/api/members/reorder`, `/api/blogs`, `/api/blogs/[id]`, `/api/settings`, `/api/upload`
- Blog module: `/api/blog-module/me`, `/compare`, `/submissions`, `/submissions/[id]`, `/submissions/[id]/review`, `/submissions/[id]/publish`, `/notifications`
- AI/ops: `/api/ai/blog`, `/api/subscribe`, `/api/unsubscribe`, `/api/notify`, `/api/contact`, `/api/event-suggestions`, `/api/certificates`, `/api/gallery`, `/api/brochures`, `/api/expo`

### Database models and data flow
- **Main app data:** events/members/subscribers/blogs/settings/certificates/suggestions handled via `dataStoreServer.ts` (Supabase primary, local JSON fallback in many paths; `site_settings` key-value used for roles/order/blog/cert registries).
- **Blog module flow:** creator auth -> compare title/desc against approved/published metadata -> receive signed token if not duplicate -> save draft/submit (token required) -> verifier approve/reject (notifications + metadata on approval) -> verifier publish approved submission to public blogs store -> public blog pages read stored blogs.
- **Legacy DB:** `lib/db/index.ts` + `lib/db/schema.sql` still present for older schema/routes.

### Environment variables (names and purposes only)
- `DATABASE_URL` (Postgres), `JWT_SECRET` (env placeholder), `SESSION_SECRET` (admin session signing), `BCRYPT_ROUNDS`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
- `NEXT_PUBLIC_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_SECRET_KEY`.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME`.
- `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- `NVIDIA_API_KEY`, `NVIDIA_DUPLICATE_MODEL`, `NVIDIA_DUPLICATE_FALLBACK_MODEL`, `BLOG_AI_NVIDIA_TIMEOUT_MS`, `BLOG_AI_NVIDIA_FALLBACK_TIMEOUT_MS`.
- `BLOG_COMPARISON_SECRET`.
- `NEXT_PUBLIC_BLOGGER_PASSWORD`, `NEXT_PUBLIC_BLOGGER_CREATOR_PASSWORD`, `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`.

### Authentication and authorization
- Legacy admin: signed `session_token` cookie via `/api/auth/*`.
- RL member: `ecell_rl_session` cookie via `/api/rl-auth` (PIN verification + member profile/role tags).
- Role-based tab access: `getAllowedTabsForRoles()` in `lib/roles.ts`; RL admin page renders allowed tabs only.
- Blog module APIs enforce server-side auth and role checks.
- Events API enforces auth for mutations and accepts RL/member + legacy admin session contexts.
- Blog module SQL enables RLS with service-role-only policies.

### File and image handling
- `/api/upload` validates image type/size (<=10MB), stores in Supabase Storage `ecell-media` or local `public/uploads` fallback.
- Blog module editor supports image upload/URL insertion and stores image URLs.
- Certificate manager parses CSV client-side, generates verification codes/URLs, stores records, and downloads enriched CSV.

### Error handling and validation
- JSON error responses with status codes across routes; try/catch logging.
- Zod validation used for contact/admin login/event schemas (`lib/validators.ts`).
- Blog module compare/submission routes return explicit auth/validation/AI-unavailable errors.
- Duplicate check is fail-closed (no duplicate-free token on uncertain/failed AI result).
- Email sender sends sequentially with per-recipient error capture.

---

## 6. Development History and Debugging

### Chronological record (evidence-based)
| Date (recorded) | Implemented / changed | Issue/bug | Root cause (if recorded) | Fix/change | Verification/status |
|---|---|---|---|---|---|
| 2026-12-24 | Role tags + dynamic `/rl-admin` portal | N/A | N/A | Added `lib/roles.ts`, member role/PIN support, rl-auth, dashboard tabs, rl-admin pages | Implemented (log/code) |
| 2026-12-24 | Temp PIN + self-service password change | N/A | N/A | Added default `ecell@2026` + PIN update flow | Implemented (log/code) |
| 2026-12-26 | Role persistence + member edit modal | Role/PIN persistence issues after refresh/deploy (implied) | Local-only persistence | Persist role map in Supabase `site_settings`; force-dynamic; modal UI | Implemented (log/code) |
| 2026-12-26 | Button text visibility fix | Invisible text on dark buttons | Invalid Tailwind class `text-paper-DEFAULT` | Replaced with `text-paper` | Implemented (log/code) |
| 2026-12-28 | Certificate validation (`cer-ver`) + `/scan` | N/A | N/A | Added cert store/API/UI/scan flow and URL format | Implemented (log/code) |
| 2026-12-28 | `/scan` UI redesign iterations | UI/contrast issues | UX feedback | Reworked ScanClient layout/styles | Typecheck passed (log) |
| 2026-12-28 | Team-based event ownership/access control | Cross-team access risk / missing ownership | Missing ownership fields & checks | Extended event/member models, API authz, role helpers, revalidation | Implementation recorded; testing/final security verification pending (log) |
| 2026-12-29 (`6af1753`) | Events 401 fix + scan polish | `POST/DELETE /api/events` 401; scan styling mismatch | Event API auth didn’t accept valid session contexts | Accept `ecell_rl_session`/legacy admin session; AdminGate cookie; scan UI fixes | Commit/log indicate fixed |
| 2026-12-30 | Blog AI compare reliability hardening | Timeouts/empty responses/transient failures/fallback mismatch | Provider latency/transient behavior; NeMoGuard label mismatch | Timeout envs, transient retry, fallback routing, strict parsing, fail-closed, UI invalidation | Jest test passed (log + this pass); manual transient timeout/empty responses still noted; Vercel runtime verification pending |
| 2026-12-30 (working tree) | Blog module files/routes/schema/tests added | N/A | N/A | Blog module creator/verifier/publish/notifications flow implemented in code | Typecheck and blog AI test passed this pass; work uncommitted |

### Relevant recent commits
- `6af1753` fix(events,scan): resolve 401 unauthorized on `/api/events` and polish `/scan` verification UI
- `be3f3de` Merge PR #3 fix-member-storage
- `777505a` Fix Vercel member role storage
- `590809b` Implement team-based event management and access control
- `3eb1ed3` feat(scan): redesign certificate verification page and include certificate flow
- `acd7ec6` feat(rl-admin): add multi-role tag system, dynamic `/rl-admin` portal, and member password change

### Unresolved issues
- NVIDIA compare runtime timeout/empty-response behavior remains unverified in deployment (possibly unresolved).
- Blog module implementation is uncommitted in current working tree.
- Hardcoded NVIDIA key fallback exists in `app/api/ai/blog/route.ts` (security risk; value redacted).
- Contact API is partial (validation/logging only; TODO for persistence/email).
- Mixed legacy/new storage and auth patterns increase maintenance risk.

---

## 7. Testing and Verification

### Tests and checks present
- Jest config: `jest.config.js` (ts-jest, node env, `tests/**/*.test.ts`).
- Test present: `tests/blogAiComparison.test.ts` (mocked OpenAI SDK; duplicate comparison fail-closed behavior).

### Actual execution / recorded results
- **Executed in this pass (2026-12-30):**
  - `npm run test -- --runInBand --runTestsByPath tests/blogAiComparison.test.ts` — **PASS** (1 suite, 13 tests). Console warnings/errors were expected mocked failure-path logs.
  - `npm run typecheck` — **PASS**.
- **Recorded in `log.txt`:**
  - 2026-12-28: `npm run typecheck` passed after `/scan` UI revisions.
  - 2026-12-30: `npx jest --runInBand tests/blogAiComparison.test.ts --runInBand` passed after AI compare reliability changes.

### Build verification
- `npm run build` script exists but was **not executed** in this documentation pass.

### Known pre-existing test failures
- No pre-existing failing test record found in inspected docs/logs. Full test suite was not run.

### Manual testing still required
- Blog module end-to-end flow (login, compare, draft/submit, review approve/reject, publish, public visibility, notifications).
- Live NVIDIA compare behavior on deployment (timeouts/rate limits/fallback outcomes).
- SMTP email delivery (welcome/notify/unsubscribe flows).
- Supabase migration/RLS/service-role behavior in target environment.
- Certificate generation/download and `/scan?code=` verification on deployed domain.
- Full role-permission audit across `/admin`, `/rl-admin`, `/blogger`, and APIs.

---

## 8. Git and Deployment

### Relevant branches
- Current: `Blog-redesign` tracking `origin/Blog-redesign`.
- Other local/remote branches observed: `main`, `remotes/origin/main`.

### Important commits and changes
- Recent history includes role-tag/RL-admin work, member storage fix, team-based event access control, certificate scan feature, and event API 401 fix (`6af1753`).
- Current working tree adds Blog Module code/schema/tests and modifies admin dashboard/roles/env example/member store.

### Current working-tree status (observed)
- Modified: `.env.example`, `components/admin/AdminDashboard.tsx`, `data/members-store.json`, `lib/roles.ts`
- Untracked: `app/api/blog-module/`, `components/admin/blog/`, `components/blogger/`, `data/blog-comparison-meta-store.json`, `data/blog-submissions-store.json`, `data/member-notifications-store.json`, `lib/blogAiService.ts`, `lib/blogModuleAuth.ts`, `lib/blogModuleStore.ts`, `supabase/blog-module-schema.sql`, `tests/blogAiComparison.test.ts`
- This report file is also newly created by this documentation task.

### Deployment platform and configuration
- Vercel-style deployment is indicated by URLs/docs; no `vercel.json` in repo.
- Next.js app with standard build/start commands and env-driven integrations (Supabase/SMTP/NVIDIA).

### Environment configuration requirements
- Set Supabase URL/keys and apply SQL schemas (`supabase-schema.sql`, `supabase/blog-module-schema.sql`) as needed.
- Set SMTP sender/auth env vars for mail features.
- Set admin/session/comparison secrets.
- Set NVIDIA API key/model/timeout env vars.
- Ensure `ecell-media` bucket exists for durable uploads (local upload fallback is not durable on serverless).

### Deployment status and pending steps
- Deployment status cannot be confirmed from repository alone.
- Pending: commit reviewed changes, apply DB migration, configure env vars/secrets, run build/full tests/CI, and verify live AI/email/blog-module flows.

---

## 9. Current Project Status

| Module / Feature | Status | Implemented Work | Pending Work |
|---|---|---|---|
| Public website (home/about/team/events/blog/contact) | Completed | App routes, UI components, metadata/sitemap/robots present | Ongoing content/UX QA |
| Events management | Completed | Event APIs, reorder, admin UI, public display, suggestion flow | Final permission/security QA across roles |
| Team/member management + roles | Completed | Member APIs/reorder, role tags/PIN, RL-admin integration | Production persistence/role audit |
| Legacy admin portal/auth | Completed | `/admin` login + session auth + dashboard | Harden production auth secret/env handling |
| RL member portal | Completed | `/rl-admin` auth/session/PIN change/dynamic tabs | Cross-route authorization audit |
| Existing blog CMS/public blog | Completed | `/api/blogs`, admin/blogger editors, public `/blog` pages | Decide coexistence strategy with blog module |
| Blogger Studio (`/blogger`) | Completed | Password gate + AI formatting/generation + publish flow | Replace client-side password gate if needed |
| Blog Module (new) | In Progress | Routes/store/auth/UI/schema/tests added in working tree | Commit, migrate DB, end-to-end QA, deploy verification |
| NVIDIA duplicate comparison | In Progress | Primary/fallback models, timeouts/retries/fail-closed, token gating | Verify runtime timeout behavior on deployment |
| NVIDIA blog formatter/generator | Completed | `/api/ai/blog` implemented and used by Blogger Studio | Remove hardcoded key fallback; rotate key if exposed |
| Subscriber/email notifications | Completed | Subscribe/unsubscribe/notify + SMTP templates | Validate deliverability in production |
| Certificate generation & scan verification | Completed | `cer-ver` UI/API/store and public `/scan` verification | Production operational verification |
| Event suggestions | Completed | Public submission + admin review/delete | Optional anti-spam/rate limiting |
| Contact backend integration | In Progress | Validation + API response/logging only | Persist/send contact messages (TODO) |
| Supabase blog-module migration application | Pending | Migration SQL exists in repo | Apply and verify in target Supabase project |
| Deployment verification (current tree) | Blocked | Scripts/checks exist; local typecheck + targeted test passed | Uncommitted changes; no runtime deployment evidence |

---

## 10. Pending Tasks and Recommendations

### Immediate priorities
1. Review and commit Blog Module changes as a coherent set (routes/store/UI/schema/tests/docs).
2. Apply `supabase/blog-module-schema.sql` to target Supabase and verify RLS/service-role access.
3. Run full QA for blog module workflow (creator -> compare -> submit -> review -> publish -> public blog).
4. Verify NVIDIA compare behavior in deployed environment with real env vars.

### Outstanding bugs / risks
- **Security:** remove hardcoded NVIDIA key fallback from `app/api/ai/blog/route.ts`; rotate any exposed key.
- **Reliability:** NVIDIA compare timeout/empty-response risk remains unverified at runtime.
- **Consistency:** mixed auth/storage patterns (`/admin`, `/rl-admin`, `/blogger`, Supabase store + legacy `pg` layer).
- **Durability:** local JSON/file upload fallbacks are not reliable for serverless production.

### Required testing
- Full `npm test` and `npm run build`.
- Integration tests for blog-module API auth/role/token/review/publish transitions.
- Manual role-permission and notification UX checks on mobile/desktop.

### Integration tasks
- Confirm Supabase storage bucket/policies (`ecell-media`).
- Confirm SMTP provider/sender/domain configuration.
- Confirm all deployment env vars match `.env.example` and secrets are set securely.

### Deployment tasks
- Apply migrations before deploying blog module.
- Deploy clean committed revision and smoke-test critical routes (`/`, `/blog`, `/rl-admin`, `/scan`, blog module APIs).
- Monitor AI and email logs/errors after deployment.

### Future improvements
- Consolidate to one server-side auth/authorization model.
- Add audit logs for moderation/publish actions.
- Add spam protection/rate limiting for public forms.
- Add observability for AI latency/timeouts/model outcomes (without logging secrets).
- Add CI pipeline for lint/typecheck/tests/build.

---

## Documentation Pass Verification (this session)
- Inspected: root structure, `README.md`, `MUST_READ_BEFORE_DEVELOPMENT.md`, `log.txt`, `package.json`, `next.config.js`, `.env.example`, SQL schemas, `app/` routes, `lib/` services, `components/` blog/admin/blogger/scan modules, `tests/blogAiComparison.test.ts`, git status/log/branches.
- Executed checks: `npm run test -- --runInBand --runTestsByPath tests/blogAiComparison.test.ts` (PASS, 13/13), `npm run typecheck` (PASS).
- Not executed: full test suite, production build, live deployment/runtime verification.