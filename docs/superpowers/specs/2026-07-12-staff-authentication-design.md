# Staff Authentication and User Management Design

Date: 2026-07-12
Status: Approved design, awaiting implementation

## Purpose

Add production-oriented authentication to the Fakebook operations application. Staff accounts are created and controlled by administrators; there is no public registration.

## Scope

### Included

- Email and password login.
- Logout.
- Eight-hour server-side sessions.
- `ADMIN` and `STAFF` roles.
- Route and API protection.
- Initial administrator provisioning from environment variables.
- Admin-only account listing, creation, activation, deactivation, and temporary password replacement.
- Immediate session revocation when an account is deactivated or its password is replaced.
- Responsive login and user-management interfaces.

### Excluded

- Public registration.
- Email verification.
- Email-based password recovery.
- Multi-factor authentication.
- Permanent account deletion.
- Custom roles or permissions.
- Audit-log UI.
- External identity providers.

## Existing System Context

- The frontend is React 18 with React Router, TanStack Query, Axios, Tailwind CSS, Lucide icons, and Zustand under `apps/web`.
- The API is Express with Prisma and PostgreSQL under `apps/api`.
- The API currently mounts operational routes under `/api` without authentication middleware.
- Prisma currently models products, Pancake configuration, conversations, messages, AI logs, and order drafts.
- The root development command starts PostgreSQL, synchronizes the Prisma schema, and then starts the API, web application, and Python AI service.

## Selected Approach

Use opaque, random session tokens stored in PostgreSQL. The browser receives the raw token only in an `HttpOnly` cookie; the database stores only a cryptographic hash of that token.

This approach was selected over stateless JWTs because administrators must be able to revoke active sessions immediately. It was selected over an external identity provider because the requested first version is a small, internal account system and should remain within the existing Express and PostgreSQL stack.

## Data Model

### Role

Prisma enum with two values:

- `ADMIN`
- `STAFF`

### User

Fields:

- `id`: UUID primary key.
- `name`: required display name.
- `email`: required, unique, normalized to lowercase before persistence.
- `passwordHash`: salted password hash.
- `role`: `ADMIN` or `STAFF`.
- `active`: boolean, default `true`.
- `createdAt`: creation timestamp.
- `updatedAt`: update timestamp.
- `sessions`: relation to sessions.

Table name: `users`.

### Session

Fields:

- `id`: UUID primary key.
- `userId`: owning user.
- `tokenHash`: unique hash of the opaque cookie token.
- `expiresAt`: fixed expiration timestamp, eight hours after creation.
- `createdAt`: creation timestamp.
- `lastSeenAt`: optional timestamp for operational visibility; it does not extend expiry.

Table name: `sessions`.

Deleting a user is not exposed in v1. At the database level, sessions use cascade deletion so no orphan sessions remain if a user is removed through maintenance tooling.

## Password and Session Security

- Passwords are hashed with a well-maintained password-hashing library using its secure default cost settings.
- Passwords and session tokens are never logged or returned by API responses.
- Login failures use one generic message regardless of whether the email exists, password is wrong, or account is inactive.
- A successful login creates a cryptographically random token with sufficient entropy.
- Only a SHA-256 hash of the token is stored in PostgreSQL.
- Cookie name: `fakebook_session`.
- Cookie attributes: `HttpOnly`, `SameSite=Lax`, path `/`, maximum age eight hours, and `Secure` in production.
- Sessions have a fixed eight-hour lifetime and are not silently extended.
- Logout removes the current session row and clears the cookie.
- Password replacement revokes all sessions belonging to that user.
- Deactivation revokes all sessions belonging to that user in the same database transaction.
- Expired sessions are rejected and may be deleted opportunistically during authentication.
- Authentication-changing endpoints are same-origin and protected by `SameSite=Lax`; production CORS must use an explicit trusted frontend origin with credentials enabled rather than unrestricted CORS.

## Initial Administrator Provisioning

The API reads:

- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `ADMIN_NAME` (optional; defaults to `Administrator`)

At startup, if no administrator exists, all required initial-admin values must be present. The API creates the first active administrator using the same password-hashing path as normal account creation.

After at least one administrator exists, startup does not overwrite user details or reset passwords. Missing bootstrap credentials no longer prevent startup. Example values are documented in `.env.example`; real credentials remain only in ignored environment files.

## API Design

All JSON errors use a stable shape:

```json
{
  "error": {
    "code": "MACHINE_READABLE_CODE",
    "message": "Human-readable message"
  }
}
```

### Authentication endpoints

#### `POST /api/auth/login`

Request:

```json
{
  "email": "admin@example.com",
  "password": "user-supplied password"
}
```

Behavior:

- Validate required fields.
- Normalize email.
- Verify active user and password.
- Create an eight-hour session.
- Set the session cookie.
- Return the safe user representation.
- Return `401 INVALID_CREDENTIALS` for every authentication failure.

#### `POST /api/auth/logout`

- Requires no role, but safely succeeds if the cookie is absent or stale.
- Deletes the matching session when present.
- Clears the cookie.
- Returns `204`.

#### `GET /api/auth/me`

- Returns the current safe user representation.
- Returns `401 UNAUTHENTICATED` when no valid session exists.

Safe user representation:

```json
{
  "id": "uuid",
  "name": "Display Name",
  "email": "admin@example.com",
  "role": "ADMIN",
  "active": true
}
```

### Admin user endpoints

All `/api/users` endpoints require an authenticated `ADMIN`.

#### `GET /api/users`

Returns users sorted by creation time, excluding password hashes and session tokens.

#### `POST /api/users`

Creates an active `ADMIN` or `STAFF` account from `name`, `email`, `password`, and `role`. Duplicate normalized emails return `409 EMAIL_ALREADY_EXISTS`.

#### `PATCH /api/users/:id/status`

Request contains `active: boolean`.

- Deactivation and session revocation occur atomically.
- The current administrator cannot deactivate their own account.
- Attempts to do so return `409 CANNOT_DEACTIVATE_SELF`.

#### `PATCH /api/users/:id/password`

Accepts a new temporary password, replaces the hash, and revokes all sessions for the target user atomically. The plaintext password is never returned after submission.

## Authorization Architecture

API middleware is split into two responsibilities:

1. `requireAuth`
   - Reads the cookie.
   - Hashes the token and resolves its session and user.
   - Rejects missing, expired, or revoked sessions.
   - Rejects inactive users.
   - Attaches the safe authenticated identity to the request.

2. `requireRole('ADMIN')`
   - Runs after `requireAuth`.
   - Returns `403 FORBIDDEN` if the authenticated user lacks the required role.

Authentication endpoints remain public. Operational API routes for products, conversations, chat, logs, orders, and Pancake configuration require authentication. User-management routes additionally require `ADMIN`.

The health endpoint may remain public so local orchestration and deployment health checks continue to work.

## Frontend Architecture

### Authentication state

An `AuthProvider` owns the current-user state and exposes:

- `user`
- `loading`
- `login(email, password)`
- `logout()`
- `refreshUser()`

On application startup it calls `/api/auth/me`. Axios is configured with `withCredentials: true`. A `401` clears local authentication state; the frontend does not persist sensitive session material.

### Route guards

- `RequireAuth` waits for the initial `/me` request, then either renders protected content or redirects to `/login`.
- `RequireAdmin` renders only for `ADMIN`; authenticated staff are redirected to the main operational page.
- The original destination is retained during an authentication redirect and restored after successful login.
- An authenticated user navigating to `/login` is redirected to the main application.

### Routes

- `/login`: public login page.
- Existing operational routes: authenticated `ADMIN` and `STAFF`.
- `/users`: authenticated `ADMIN` only.

### Navigation

- Show the signed-in user name and role in the application shell.
- Provide a logout action.
- Show User Management navigation only to administrators.
- Hiding the navigation item is not treated as authorization; the API and route guard remain authoritative.

## Login Experience

### Desktop

Use a product-led split layout:

- A restrained brand/context panel communicating that this is the Fakebook customer-operations workspace.
- A focused sign-in card containing email, password, show/hide-password control, and primary submit action.
- Existing typography, colors, spacing, and component conventions are reused; no new UI framework is introduced.

### Mobile

Use a single-column, full-height layout with the sign-in card as the primary content. Inputs and actions meet touch-target requirements, and no operational bottom navigation is rendered on the login route.

### States and accessibility

- Labels remain visible and are not replaced by placeholders.
- The form supports keyboard submission.
- Focus indicators are visible.
- Invalid fields and authentication errors appear inline and are associated with the relevant form or error summary.
- The password visibility button has an accessible label.
- Submit is disabled while the request is in progress and shows a loading state.
- No registration or forgotten-password links are displayed in v1.

## User Management Experience

The admin-only page provides:

- A user list with name, email, role, status, and creation date.
- A create-user action opening a focused form or modal.
- Activate/deactivate controls with confirmation for deactivation.
- A password-replacement action with confirmation that existing sessions will end.
- Inline validation and API errors near the relevant control.
- A clear visual distinction between active and inactive accounts.
- The current admin's deactivate action disabled with explanatory text.

Mobile presentation uses cards rather than forcing a wide table.

## Validation and Error Handling

- API input validation is authoritative; frontend validation exists for immediate feedback only.
- Emails are trimmed, lowercased, and validated syntactically.
- Names are trimmed and required.
- Password policy for v1: minimum 12 characters. No composition rules are imposed.
- Unexpected server errors return a generic message and do not expose stack traces or database details.
- Network failures retain non-sensitive form input and provide a retryable inline message.
- A session expiring during use redirects to `/login` and explains that the session expired.

## Testing Strategy

### API tests

Cover:

- Initial administrator provisioning and non-overwrite behavior.
- Successful and failed login.
- Generic invalid-credential behavior.
- Cookie security attributes.
- `/me` with valid, absent, expired, and revoked sessions.
- Logout invalidation.
- Staff access to operational endpoints.
- `401` for unauthenticated operational requests.
- `403` for staff access to user administration.
- Admin user creation and duplicate-email handling.
- Self-deactivation prevention.
- Deactivation plus session revocation.
- Password replacement plus session revocation.

### Frontend tests

Cover:

- Login validation, loading, success, and API-error states.
- Authentication and administrator route guards.
- Correct navigation visibility by role.
- User creation and status-management interactions.

### Integrated verification

- Apply the Prisma schema to a clean PostgreSQL database.
- Run the relevant API and frontend test suites.
- Run `pnpm run build` from the repository root.
- Start the complete system and log in as the provisioned administrator.
- Create a staff account and verify its permissions.
- Deactivate the staff account and verify its active session is rejected.
- Visually inspect the login and user-management pages at desktop and mobile viewport sizes.
- Confirm browser console and network panels contain no unexpected errors.

## Success Criteria

- A provisioned administrator can sign in with email and password.
- Administrators can create, activate, deactivate, and replace passwords for staff accounts.
- Staff can use operational features but cannot access user management.
- Unauthenticated users cannot access protected frontend routes or operational APIs.
- Deactivated users cannot sign in and cannot continue an existing session.
- Password replacement invalidates existing sessions.
- Sessions expire after eight hours without sliding extension.
- Password hashes and session tokens never appear in client-visible responses or logs.
- Production build, automated tests, desktop browser verification, and mobile browser verification pass.

## Delivery Constraints

- Changes remain surgical and follow existing project conventions.
- No unrelated refactoring or visual redesign is included.
- Existing operational behavior remains unchanged after authentication succeeds.
- Database changes are represented in Prisma schema and migration files.
- No credentials are committed to Git.
