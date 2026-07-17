# Staff Authentication and User Management Implementation Plan

> **For Hermes:** Use the `subagent-driven-development` skill to implement this plan task-by-task. Follow strict RED-GREEN-REFACTOR and verify each slice before continuing.

**Goal:** Add secure email/password authentication, eight-hour revocable sessions, `ADMIN`/`STAFF` authorization, and an admin-only user-management interface.

**Architecture:** Express owns authentication and authorization. Password hashes and hashed opaque session tokens live in PostgreSQL through Prisma; the browser receives only an `HttpOnly` cookie. React obtains the current user from `/api/auth/me`, protects routes through context-based guards, and never stores session credentials in JavaScript storage.

**Tech Stack:** TypeScript, Express, Prisma 5, PostgreSQL, React 18, React Router 6, Axios, TanStack Query, Tailwind CSS, Vitest, Supertest, Testing Library.

**Approved design:** `docs/superpowers/specs/2026-07-12-staff-authentication-design.md`

**Constraints:** Do not commit credentials. Do not refactor unrelated operational code. Preserve existing API response envelopes from `apps/api/src/lib/response.ts`. Do not commit or push unless the user explicitly asks.

---

## Task 1: Install authentication and test dependencies

**Objective:** Add only the packages required for password hashing, cookies, API integration tests, and frontend component tests.

**Files:**
- Modify: `apps/api/package.json`
- Modify: `apps/web/package.json`
- Modify: `pnpm-lock.yaml`
- Create: `apps/api/vitest.config.ts`
- Create: `apps/web/vitest.config.ts`
- Create: `apps/web/src/test/setup.ts`

**Step 1: Add a failing smoke test**

Create `apps/api/src/test/smoke.test.ts` importing Vitest and asserting `true`. Add `test` scripts to neither package yet.

**Step 2: Verify RED**

Run:

```bash
pnpm --filter api test
```

Expected: FAIL because the `test` script and Vitest are absent.

**Step 3: Add minimal tooling**

API dependencies:

```bash
pnpm --filter api add argon2 cookie-parser
pnpm --filter api add -D vitest supertest @types/supertest @types/cookie-parser
```

Web test dependencies:

```bash
pnpm --filter web add -D vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event
```

Add `"test": "vitest run"` to both package scripts. Configure API tests for Node and web tests for jsdom with `apps/web/src/test/setup.ts` importing `@testing-library/jest-dom/vitest`.

**Step 4: Verify GREEN**

Run:

```bash
pnpm --filter api test
pnpm --filter web test -- --passWithNoTests
```

Expected: API smoke test passes; web runner exits successfully.

**Step 5: Review**

Confirm no unrelated package versions changed and no production dependency was added to the root package.

---

## Task 2: Add the authentication data model

**Objective:** Model users, roles, and revocable sessions in Prisma with exact database mappings.

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/<timestamp>_staff_authentication/migration.sql`
- Test: `apps/api/src/modules/auth/auth-model.test.ts`

**Step 1: Write the failing schema test**

Test Prisma metadata or execute a database-backed check asserting that `UserRole`, `User`, and `Session` are available and that a user can own a session. Use an isolated test database URL; never point destructive test setup at the developer database.

**Step 2: Verify RED**

Run:

```bash
pnpm --filter api test -- auth-model.test.ts
```

Expected: FAIL because the models do not exist.

**Step 3: Add the minimal Prisma schema**

Add:

```prisma
enum UserRole {
  ADMIN
  STAFF
}

model User {
  id           String     @id @default(uuid())
  name         String
  email        String     @unique
  passwordHash String     @map("password_hash")
  role         UserRole
  active       Boolean    @default(true)
  sessions     Session[]
  createdAt    DateTime   @default(now()) @map("created_at")
  updatedAt    DateTime   @updatedAt @map("updated_at")

  @@map("users")
}

model Session {
  id         String   @id @default(uuid())
  userId     String   @map("user_id")
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  tokenHash  String   @unique @map("token_hash")
  expiresAt  DateTime @map("expires_at")
  createdAt  DateTime @default(now()) @map("created_at")
  lastSeenAt DateTime? @map("last_seen_at")

  @@index([userId])
  @@index([expiresAt])
  @@map("sessions")
}
```

Generate a migration without resetting existing data. Inspect the SQL before applying it.

**Step 4: Verify GREEN**

Run:

```bash
pnpm --filter api prisma validate
pnpm --filter api prisma generate
pnpm --filter api test -- auth-model.test.ts
```

Expected: schema validates, client generation succeeds, and the model test passes.

**Step 5: Verify migration safety**

Apply the migration to a disposable/clean PostgreSQL database, then inspect `users` and `sessions`. Do not drop or reset the current developer database.

---

## Task 3: Implement password and session primitives

**Objective:** Create small, independently tested functions for normalization, password hashing, token generation, token hashing, and fixed expiry.

**Files:**
- Create: `apps/api/src/modules/auth/auth.security.ts`
- Create: `apps/api/src/modules/auth/auth.security.test.ts`

**Step 1: Write failing unit tests**

Cover:

- Email is trimmed and lowercased.
- A password hash differs from plaintext and verifies correctly.
- A wrong password does not verify.
- Two generated session tokens differ.
- Stored token hash is deterministic SHA-256 and differs from the raw token.
- Expiry is exactly eight hours from the supplied clock value.

**Step 2: Verify RED**

Run:

```bash
pnpm --filter api test -- auth.security.test.ts
```

Expected: FAIL because the security functions do not exist.

**Step 3: Implement minimally**

Use Argon2 for password hashing and Node `crypto.randomBytes` plus SHA-256 for sessions. Export a single `SESSION_DURATION_MS` constant equal to eight hours. Accept an optional current time in expiry calculation so tests do not rely on wall-clock timing.

**Step 4: Verify GREEN**

Run:

```bash
pnpm --filter api test -- auth.security.test.ts
```

Expected: all security tests pass with no plaintext/token logging.

---

## Task 4: Add authentication request types and middleware

**Objective:** Resolve `fakebook_session` cookies into an authenticated user and enforce roles.

**Files:**
- Create: `apps/api/src/types/express.d.ts`
- Create: `apps/api/src/modules/auth/auth.middleware.ts`
- Create: `apps/api/src/modules/auth/auth.middleware.test.ts`
- Modify: `apps/api/src/index.ts`

**Step 1: Write failing middleware tests**

Cover:

- Missing cookie returns `401 UNAUTHENTICATED`.
- Unknown token returns `401`.
- Expired token returns `401` and is deleted opportunistically.
- Inactive user returns `401`.
- Valid token attaches only safe user fields.
- `requireRole('ADMIN')` lets an admin through and returns `403 FORBIDDEN` for staff.

**Step 2: Verify RED**

Run:

```bash
pnpm --filter api test -- auth.middleware.test.ts
```

Expected: FAIL because middleware is absent.

**Step 3: Implement middleware**

Add `cookie-parser` before routes. Extend `Express.Request` with `authUser` containing `id`, `name`, `email`, `role`, and `active`. Hash the raw cookie before querying `Session`; include `user` in the query and reject invalid state through the existing `fail()` envelope.

**Step 4: Verify GREEN**

Run the middleware test and then API tests:

```bash
pnpm --filter api test -- auth.middleware.test.ts
pnpm --filter api test
```

Expected: all pass.

---

## Task 5: Provision the initial administrator

**Objective:** Create the first administrator exactly once from environment configuration.

**Files:**
- Modify: `apps/api/src/config/env.ts`
- Modify: `.env.example`
- Create: `apps/api/src/modules/auth/auth.bootstrap.ts`
- Create: `apps/api/src/modules/auth/auth.bootstrap.test.ts`
- Modify: `apps/api/src/index.ts`

**Step 1: Write failing tests**

Cover:

- No existing admin plus valid `ADMIN_EMAIL` and `ADMIN_PASSWORD` creates an active admin.
- Name defaults to `Administrator`.
- Existing admin is not overwritten.
- Existing staff-only database still requires bootstrap admin values.
- Password shorter than 12 characters is rejected.

Inject configuration into the bootstrap function rather than mutating global environment state in each test.

**Step 2: Verify RED**

Run:

```bash
pnpm --filter api test -- auth.bootstrap.test.ts
```

Expected: FAIL because provisioning is absent.

**Step 3: Implement minimally**

Add optional `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_NAME` parsing to `env.ts`. During API bootstrap, call provisioning after schema availability and before `app.listen()`. If no admin exists and required values are missing/invalid, throw a clear startup error without printing the password.

Document placeholders in `.env.example`, not real credentials.

**Step 4: Verify GREEN**

Run:

```bash
pnpm --filter api test -- auth.bootstrap.test.ts
pnpm --filter api build
```

Expected: tests pass and TypeScript compiles.

---

## Task 6: Add login, logout, and current-user endpoints

**Objective:** Expose the public authentication contract and secure cookie behavior.

**Files:**
- Create: `apps/api/src/modules/auth/auth.service.ts`
- Create: `apps/api/src/modules/auth/auth.routes.ts`
- Create: `apps/api/src/modules/auth/auth.routes.test.ts`
- Modify: `apps/api/src/index.ts`

**Step 1: Write failing endpoint tests**

Using Supertest, cover:

- Valid credentials return the safe user and set `fakebook_session` with `HttpOnly`, `SameSite=Lax`, `Path=/`, and eight-hour max age.
- Production mode adds `Secure`.
- Wrong password, unknown email, and inactive user all return the same `401 INVALID_CREDENTIALS` response.
- Password hashes and tokens never appear in JSON.
- `/me` returns the safe user for a valid cookie and `401` otherwise.
- Logout deletes the current session, clears the cookie, and safely returns `204` for absent/stale cookies.

Export an app factory from the API entry path so tests do not bind a real port or start Pancake polling.

**Step 2: Verify RED**

Run:

```bash
pnpm --filter api test -- auth.routes.test.ts
```

Expected: FAIL because routes are absent.

**Step 3: Implement endpoints**

Mount `authRouter` at `/api/auth`. Keep login public, make `/me` use `requireAuth`, and let logout remove a session when a cookie resolves. Set/clear cookie attributes through one shared helper to avoid drift.

**Step 4: Verify GREEN**

Run:

```bash
pnpm --filter api test -- auth.routes.test.ts
pnpm --filter api test
```

Expected: all authentication and API tests pass.

---

## Task 7: Protect operational API routes

**Objective:** Require authentication for products, conversations, chat, logs, orders, and Pancake APIs while leaving health and authentication public.

**Files:**
- Modify: `apps/api/src/index.ts`
- Create: `apps/api/src/modules/auth/protected-routes.test.ts`

**Step 1: Write failing integration tests**

For one representative harmless GET from every mounted operational router, assert unauthenticated requests return `401`. Assert a valid staff session reaches the underlying route rather than returning `401/403`. Assert `/api/health` remains public.

**Step 2: Verify RED**

Run:

```bash
pnpm --filter api test -- protected-routes.test.ts
```

Expected: unauthenticated operational requests currently reach their routes.

**Step 3: Add the route boundary**

Apply `requireAuth` when mounting each operational router. Do not put the health route or `/api/auth` behind it. Static product images remain public unless current product rendering proves authenticated image requests can supply cookies consistently; document that deliberate choice.

**Step 4: Verify GREEN**

Run the focused and complete API suites.

---

## Task 8: Add admin user-management API

**Objective:** Let administrators list and manage accounts while enforcing self-protection and session revocation.

**Files:**
- Create: `apps/api/src/modules/users/users.service.ts`
- Create: `apps/api/src/modules/users/users.routes.ts`
- Create: `apps/api/src/modules/users/users.routes.test.ts`
- Modify: `apps/api/src/index.ts`

**Step 1: Write failing tests for listing and creation**

Cover safe list output, creation of `ADMIN`/`STAFF`, normalization, minimum 12-character passwords, invalid role, and `409 EMAIL_ALREADY_EXISTS`.

**Step 2: Verify RED, implement, verify GREEN**

Mount `/api/users` behind `requireAuth` and `requireRole('ADMIN')`. Return existing response envelopes and never select/serialize password hashes.

**Step 3: Write failing tests for status changes**

Cover activate, deactivate, atomic session deletion, nonexistent user, and `409 CANNOT_DEACTIVATE_SELF`.

**Step 4: Implement status changes transactionally**

Use `prisma.$transaction` for deactivation plus session deletion. Activation does not create a session.

**Step 5: Write failing tests for password replacement**

Cover minimum length, new hash verification, old password rejection, and revocation of every target-user session.

**Step 6: Implement password replacement transactionally**

Hash before entering the transaction, then update the password hash and delete target sessions atomically.

**Step 7: Verify all API behavior**

Run:

```bash
pnpm --filter api test -- users.routes.test.ts
pnpm --filter api test
pnpm --filter api build
```

Expected: all pass.

---

## Task 9: Configure credentialed frontend API access

**Objective:** Make browser requests carry the `HttpOnly` cookie and preserve stable error handling.

**Files:**
- Modify: `apps/web/src/lib/api.ts`
- Create: `apps/web/src/lib/api.test.ts`

**Step 1: Write a failing test**

Assert the Axios instance has `withCredentials: true` and preserves the current normalized error envelope.

**Step 2: Verify RED**

Run:

```bash
pnpm --filter web test -- api.test.ts
```

Expected: FAIL because credentials are disabled.

**Step 3: Implement and verify**

Add `withCredentials: true` without changing base URL behavior. Run the focused test and web build.

---

## Task 10: Add frontend authentication state

**Objective:** Centralize `/me`, login, logout, and session-expiry state without storing credentials locally.

**Files:**
- Create: `apps/web/src/auth/auth.types.ts`
- Create: `apps/web/src/auth/AuthContext.tsx`
- Create: `apps/web/src/auth/AuthContext.test.tsx`
- Modify: `apps/web/src/App.tsx`

**Step 1: Write failing provider tests**

Cover initial loading, successful `/me`, unauthenticated `/me`, successful login, failed login, and logout. Assert no cookie/token is read from or written to local/session storage.

**Step 2: Verify RED**

Run the focused test; expect missing provider behavior.

**Step 3: Implement minimally**

Expose `user`, `loading`, `login`, `logout`, and `refreshUser`. Keep the API error object available to forms. Wrap routing with `AuthProvider` inside `QueryClientProvider`.

**Step 4: Verify GREEN**

Run provider tests and `pnpm --filter web build`.

---

## Task 11: Add route guards and redirect behavior

**Objective:** Keep public login separate from the authenticated shell and enforce admin navigation.

**Files:**
- Create: `apps/web/src/auth/RequireAuth.tsx`
- Create: `apps/web/src/auth/RequireAdmin.tsx`
- Create: `apps/web/src/auth/PublicOnlyRoute.tsx`
- Create: `apps/web/src/auth/route-guards.test.tsx`
- Modify: `apps/web/src/App.tsx`

**Step 1: Write failing route tests**

Cover:

- Loading state does not flash protected content.
- Anonymous visitor is redirected to `/login` with original destination.
- Login success restores the original destination.
- Authenticated visitor to `/login` returns to `/products`.
- Staff cannot render `/users` and returns to `/products`.
- Admin can render `/users`.

**Step 2: Verify RED**

Run the focused route tests.

**Step 3: Restructure routes minimally**

Render `/login` outside `AppShell`. Place operational routes inside `RequireAuth` and `AppShell`. Place `/users` behind `RequireAdmin`. Keep wildcard behavior explicit for public versus authenticated state.

**Step 4: Verify GREEN**

Run route tests and the web suite.

---

## Task 12: Build and visually verify the login page

**Objective:** Deliver a responsive, accessible login screen using the existing Fakebook design tokens.

**Files:**
- Create: `apps/web/src/pages/LoginPage.tsx`
- Create: `apps/web/src/pages/LoginPage.test.tsx`
- Modify only if necessary: `apps/web/src/styles/tokens.css`
- Modify: `apps/web/src/App.tsx`

**Step 1: Write failing UI tests**

Cover visible labels, email/password validation, 12-character password requirement only where appropriate for account creation (login must not reject valid legacy passwords client-side beyond required input), show/hide password, keyboard submission, loading state, generic authentication error, and successful redirect.

**Step 2: Verify RED**

Run:

```bash
pnpm --filter web test -- LoginPage.test.tsx
```

**Step 3: Implement the page**

Use a desktop split layout and mobile single-card layout. Reuse `--fb-*` tokens, Lucide icons, and Tailwind. Do not add registration/forgot-password links. Ensure visible focus, `aria-live` for form errors, labeled visibility toggle, and at least 44px touch targets.

**Step 4: Verify GREEN**

Run focused tests and web build.

**Step 5: Browser verification**

Start `pnpm dev:all`, open `http://localhost:5173/login`, and inspect:

- Desktop at approximately 1440×900.
- Mobile at approximately 390×844.
- Empty submit, malformed email, wrong credentials, password visibility, loading, and successful login.
- Browser console and network failures.

Capture screenshots for comparison if available. Fix only issues directly related to the login flow.

---

## Task 13: Connect authenticated identity and logout to AppShell

**Objective:** Replace hard-coded admin identity and expose role-aware navigation and logout.

**Files:**
- Modify: `apps/web/src/components/common/AppShell.tsx`
- Create: `apps/web/src/components/common/AppShell.test.tsx`

**Step 1: Write failing tests**

Cover actual user name/initials, visible role, logout, `/users` navigation for admins only, and no `/users` item for staff.

**Step 2: Verify RED**

Run focused tests; expect hard-coded `Admin Shop` behavior to fail.

**Step 3: Implement minimally**

Read the authenticated user from context. Add an admin-only Users item and an accessible logout action. Preserve existing navigation styling and responsive behavior; do not redesign unrelated shell layout.

**Step 4: Verify GREEN**

Run shell tests and web build.

---

## Task 14: Build the user-management page

**Objective:** Provide the complete admin account workflow on desktop and mobile.

**Files:**
- Create: `apps/web/src/pages/UsersPage.tsx`
- Create: `apps/web/src/pages/UsersPage.test.tsx`
- Modify: `apps/web/src/App.tsx`

**Step 1: Write failing list tests**

Cover loading, API failure, safe account rendering, role/status labels, desktop table semantics, and mobile card content.

**Step 2: Implement list and verify**

Use TanStack Query for server state. Query `/api/users` only while the admin route is mounted.

**Step 3: Write failing create-account tests**

Cover name, normalized email, role, minimum 12-character password, duplicate email, submit loading, and successful cache refresh.

**Step 4: Implement create workflow and verify**

Use a focused modal with the preferred frosted backdrop (`rgba(15,23,42,0.5)` and `blur(6px)`). Do not return/display the submitted password after success.

**Step 5: Write failing status-change tests**

Cover confirmation before deactivation, activation, self-deactivation disabled state, API errors, and cache refresh.

**Step 6: Implement status workflow and verify**

Keep actions in the focused modal/detail interaction rather than cluttering informational tooltips.

**Step 7: Write failing password-replacement tests**

Cover minimum length, confirmation that sessions will end, successful replacement, cleared form, and API errors.

**Step 8: Implement password workflow and verify**

Never cache or re-render plaintext after the request completes.

**Step 9: Run the complete page suite**

```bash
pnpm --filter web test -- UsersPage.test.tsx
pnpm --filter web test
pnpm --filter web build
```

---

## Task 15: Handle global session expiry cleanly

**Objective:** Redirect expired sessions to login with a clear explanation while avoiding redirect loops.

**Files:**
- Modify: `apps/web/src/lib/api.ts`
- Modify: `apps/web/src/auth/AuthContext.tsx`
- Create or modify: `apps/web/src/auth/session-expiry.test.tsx`
- Modify: `apps/web/src/pages/LoginPage.tsx`

**Step 1: Write failing integration tests**

Assert that a `401` from a protected request clears auth state, redirects to `/login`, preserves the intended destination, and displays a session-expired notice. A `401` returned by the login endpoint must remain a credential error and must not create a redirect loop.

**Step 2: Verify RED**

Run the focused test.

**Step 3: Implement one centralized signal**

Use an Axios response interceptor or explicit auth event callback with an exclusion for `/auth/login` and initial `/auth/me`. Keep routing decisions in React rather than assigning `window.location`.

**Step 4: Verify GREEN**

Run frontend tests and build.

---

## Task 16: Configure production CORS and document environment setup

**Objective:** Permit credentialed requests only from the configured frontend origin.

**Files:**
- Modify: `apps/api/src/config/env.ts`
- Modify: `apps/api/src/index.ts`
- Modify: `.env.example`
- Modify: `README.md`
- Create or modify: `apps/api/src/modules/auth/cors.test.ts`

**Step 1: Write failing CORS tests**

Cover allowed origin with `Access-Control-Allow-Credentials: true`, rejected untrusted origin, and local development origin.

**Step 2: Implement configuration**

Add a specific frontend-origin variable such as `WEB_ORIGIN`, defaulting to `http://localhost:5173` for development. Replace unrestricted `cors()` with explicit origin and `credentials: true`.

**Step 3: Document setup**

Document required bootstrap variables and first-login workflow without including usable credentials. Mention that `pnpm dev:all` applies the Prisma schema before startup.

**Step 4: Verify**

Run CORS tests, API tests, and API build.

---

## Task 17: Full end-to-end verification

**Objective:** Prove the approved success criteria with real services and browser behavior.

**Files:**
- No planned production-file changes; fix only defects discovered by verification.

**Step 1: Static and automated checks**

Run:

```bash
pnpm --filter api test
pnpm --filter web test
pnpm run build
```

Expected: zero failing tests and build exit code 0.

**Step 2: Database verification**

Start PostgreSQL, apply schema/migration, and inspect the tables. Confirm the initial admin record contains an Argon2 hash, never plaintext. Do not print real credentials or raw session tokens.

**Step 3: Live API verification**

Verify with separate cookie jars:

1. Admin login succeeds.
2. Anonymous operational request returns `401`.
3. Admin creates staff.
4. Staff login succeeds and operational request reaches the route.
5. Staff user-management request returns `403`.
6. Admin deactivates staff.
7. Existing staff cookie returns `401`.
8. Reactivation allows a new login.
9. Password replacement invalidates existing sessions and old password.
10. Logout invalidates the current session.

**Step 4: Live browser verification**

Use the visual companion against the running app. Verify login and Users pages at desktop and mobile dimensions, keyboard operation, visible focus, modal overlay, inline errors, loading states, route redirects, role-aware navigation, and logout. Check browser console for exceptions and network panel for unexpected failures.

**Step 5: Repository review**

Run:

```bash
git diff --check
git status --short
git diff --stat
```

Confirm no `.env`, credentials, database dumps, generated `data/`, or unrelated files are staged or newly tracked. Do not commit or push without explicit user instruction.

## Final Acceptance Checklist

- [ ] Seeded administrator can sign in.
- [ ] Passwords are Argon2 hashes and never exposed.
- [ ] Raw session tokens exist only in secure browser cookies.
- [ ] Sessions expire after exactly eight hours without sliding renewal.
- [ ] Anonymous operational API access returns `401`.
- [ ] Staff can access operations but receives `403` for user administration.
- [ ] Admin can create, activate, deactivate, and replace passwords.
- [ ] Deactivation and password replacement revoke all target sessions.
- [ ] Current admin cannot deactivate themselves.
- [ ] Login and Users pages pass desktop/mobile visual checks.
- [ ] API tests, frontend tests, and root production build pass.
- [ ] No secrets or unrelated changes are included.
