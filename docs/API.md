# EventMart admin console: API reference

Everything the admin console exposes over HTTP: the sign-in endpoints (Better Auth), the notification bell, and the
**server actions** its pages call for every change. Server actions are POST requests that Next.js wires up from the
UI; you call them from components, not with curl, but they are this app's write API, so their inputs, rules and
results are listed here. Keep this file in step when one changes.

Related: [customer app API](../../newEMApple/docs/API.md) · [vendor portal API](../../EventMartVendor/docs/API.md).

## Conventions

| | |
|---|---|
| **Base URL** | Dev: `http://localhost:3001` |
| **Auth** | Own admin login (Better Auth), no Clerk. Session cookie `em_admin.session_token`; sessions last 8 hours. Accounts are created by a super admin or `scripts/create-admin.mts`; there is no sign-up. Every admin must replace the temporary password and turn on two-step verification before using the console. |
| **Gate** | `proxy.ts` sends requests without a session cookie to `/sign-in` (except `/sign-in`, `/two-factor`, `/api/auth/*`). Every page and action then calls `requireAdmin()`, which checks the session, that the account is active and set up, and the role. |
| **Roles** | `support` (view only) < `admin` (also approve / reject / suspend businesses) < `super_admin` (also manage admins). |
| **Action results** | `{ ok: true, … }` or `{ ok: false, error }`. Show `error` as-is. |
| **Audit** | Every change writes an `audit_log` row (actor = admin id, `actor_type 'admin'`). |

## Index

| Kind | Name / path | Who | What it does |
|---|---|---|---|
| POST | [`/api/auth/sign-in/email`](#post-apiauthsign-inemail) | anyone | Sign in with email + password |
| POST | [`/api/auth/two-factor/verify-totp`](#post-apiauthtwo-factorverify-totp) | signing in | Second step: 6-digit code |
| POST | [`/api/auth/two-factor/verify-backup-code`](#post-apiauthtwo-factorverify-backup-code) | signing in | Second step: backup code |
| POST | [`/api/auth/two-factor/enable`](#post-apiauthtwo-factorenable) | signed in | Start two-step setup (QR + backup codes) |
| GET | [`/api/auth/get-session`](#get-apiauthget-session) | signed in | Current session |
| POST | [`/api/auth/sign-out`](#post-apiauthsign-out) | signed in | Sign out |
| GET | [`/api/notifications`](#get-apinotifications) | any role | My bell: latest 30 + unread count |
| POST | [`/api/notifications`](#post-apinotifications) | any role | Mark all read |
| GET | [`/notifications/<id>`](#get-notificationsid) | any role | Open one notification (mark read, redirect) |
| Action | [`changePassword`](#changepasswordinput) | signed in | Change my password (first login too) |
| Action | [`recordTwoFactorEnabled`](#recordtwofactorenabled) | signed in | Audit that 2-step was turned on |
| Action | [`setBusinessStatus`](#setbusinessstatusinput) | admin+ | Approve, reject, suspend or reactivate a business |
| Action | [`createAdmin`](#createadmininput) | super admin | Add an admin (temporary password) |
| Action | [`adminAction`](#adminactioninput) | super admin | Disable / enable / change role / reset password / reset 2-step |

Page URLs and their query parameters are listed [at the end](#page-urls).

---

## Sign-in (Better Auth)

Served by `app/api/auth/[...all]/route.ts`, configured in `lib/auth.ts`. The sign-in pages call these through
`lib/auth-client.ts`. Requests need an `Origin` header matching the console's URL. Rate limits per IP: 5 tries per
5 minutes for sign-in, code checks and password change; 60 per minute otherwise (`429` when exceeded).

### POST /api/auth/sign-in/email

```bash
curl -X POST http://localhost:3001/api/auth/sign-in/email -H "Origin: http://localhost:3001" \
  -H "Content-Type: application/json" -d '{"email":"you@example.com","password":"…"}'
```
- Two-step on (every set-up admin): `200 { "twoFactorRedirect": true }` with a short-lived cookie; the page then asks
  for the code at `/two-factor`.
- First sign-in (temporary password, no two-step yet): `200` with a session; the console sends you to
  `/account/password`, then `/account/two-factor`.
- Wrong email or password: `401 { "code": "INVALID_EMAIL_OR_PASSWORD" }` (same answer for unknown emails). Five
  failures on a real admin account within 15 minutes alert the super admins and the account's owner.

`POST /api/auth/sign-up/email` always answers `400 EMAIL_PASSWORD_SIGN_UP_DISABLED`.

### POST /api/auth/two-factor/verify-totp

Body: `{ "code": "123456", "trustDevice": false }`. Completes sign-in (or, during setup, turns two-step on).
`401` wrong code or expired sign-in.

### POST /api/auth/two-factor/verify-backup-code

Body: `{ "code": "xxxxx-xxxxx", "trustDevice": false }`. Each backup code works once.

### POST /api/auth/two-factor/enable

Body: `{ "password": "…" }`. Returns `{ "totpURI": "otpauth://totp/EventMart%20Admin:…", "backupCodes": ["…", …] }`.
Two-step is only on after the first code is verified with `verify-totp`.

### GET /api/auth/get-session

Current session and user (`role`, `status`, `mustChangePassword`, `twoFactorEnabled`), or `null`.

### POST /api/auth/sign-out

Ends the session and clears the cookie.

---

## Notification bell

### GET /api/notifications

My latest 30 notifications and unread count. The bell polls every 30 seconds and on tab focus; new ones also pop up as
toasts with an action link.

```json
{
  "unread": 1,
  "items": [
    { "id": "212", "kind": "business.submitted", "title": "New business to review: Sri Sai Catering",
      "body": "Ballari · submitted by owner@example.com.", "link": "/businesses?status=pending&q=27",
      "read": false, "at": "2026-11-21T09:30:00.000Z" }
  ]
}
```
`401 { "error": "Signed out" }` without a session.

| kind | Sent to | When |
|---|---|---|
| `business.submitted` | admin+ | A vendor created a business |
| `business.review_overdue` | admin+ | A business has waited over 48 h (checked when admins load pages) |
| `business.key_details_changed` | admin+ | A live business changed its name, phone or category |
| `business.suspended_with_bookings` | admin+ | A suspended business still has upcoming bookings |
| `booking.cancelled_by_vendor` | admin+ | A business cancelled a booking |
| `admin.create`, `admin.disable`, `admin.enable`, `admin.set_role`, `admin.reset_password`, `admin.reset_2fa` | super admins + the affected admin | Admin account changes |
| `admin.signin_failed` | super admins + the account | 5 wrong passwords within 15 minutes |
| `system.push_failed` | super admins | Customer push failing (at most once a day) |

### POST /api/notifications

Body `{ "action": "read_all" }` → `{ "ok": true }`. Anything else: `400`.

### GET /notifications/\<id\>

Marks one of my notifications read and redirects (`307`) to its link (or `/dashboard`).

---

## Server actions

### changePassword(input)

`app/account/actions.ts`. Changes my password, signs out my other sessions and clears the "must change password" flag.

`{ currentPassword, newPassword (14–128 chars, different from current), confirm }`

```ts
await changePassword({ currentPassword: "temp…", newPassword: "a long passphrase here", confirm: "a long passphrase here" });
// → { ok: true }
// → { ok: false, error: "Current password is incorrect, or the new one isn’t allowed." }
```

### recordTwoFactorEnabled()

Writes the "two-step enabled" audit row after the first code was verified. `{ ok: false }` if two-step isn't on yet.

### setBusinessStatus(input)

`app/(admin)/businesses/actions.ts`. **Admin or super admin.**

`{ id: number, from: current status, to: new status, reason?: string (≤500) }`

| From → to | Meaning | Reason |
|---|---|---|
| `pending` → `alive` | Approve | — |
| `pending` → `inactive` | Reject | required (≥ 5 chars), shown to the owner |
| `alive` → `suspended` | Suspend | required (≥ 5 chars), shown to the owner |
| `suspended` / `inactive` → `alive` | Reactivate | — |

The update only applies if the business is still in `from`, so two admins can't overwrite each other.

```ts
await setBusinessStatus({ id: 27, from: "pending", to: "alive" });
// → { ok: true }
await setBusinessStatus({ id: 27, from: "alive", to: "suspended", reason: "Documents expired" });
// → { ok: false, error: "This business changed in the meantime. Refresh and try again." }
```
Notifies: the business's team (bell + banner with the reason); on suspend / reactivate, customers with upcoming
bookings (push + in-app feed); on suspend with bookings, the other admins.

### createAdmin(input)

`app/(admin)/admins/actions.ts`. **Super admin**, and re-checks my own password.

`{ email, name (2–100), role: "support" | "admin" | "super_admin", myPassword }`

```ts
await createAdmin({ email: "ops@eventmart.in", name: "Ops Lead", role: "admin", myPassword: "…" });
// → { ok: true, tempPassword: "x5KDfFHBwqFTvwmKCXD3" }   // shown once; share privately
// → { ok: false, error: "Your password is incorrect" }
```

### adminAction(input)

**Super admin**, and re-checks my own password. Can't target my own account, and won't remove the last active
super admin.

`{ id: admin id, op, role?, myPassword }`

| op | Effect |
|---|---|
| `disable` | Blocks sign-in and ends their sessions |
| `enable` | Allows sign-in again |
| `set_role` | Changes role (`role` required) |
| `reset_password` | New temporary password (returned once), must change at next sign-in, sessions ended |
| `reset_2fa` | Removes their authenticator; they set it up again at next sign-in |

```ts
await adminAction({ id: "C13BNVGf4A3zh73VZXK9rhk4G", op: "reset_password", myPassword: "…" });
// → { ok: true, tempPassword: "…" }
await adminAction({ id: "…", op: "disable", myPassword: "…" });
// → { ok: false, error: "This is the last active super admin" }
```

---

### replySupport(input) / setSupportStatus(input)

`app/(admin)/support/actions.ts`. Admin role or higher (`support` is view-only). Answers the messages vendors send
from Help in their portal (`support_requests`, migrations 029–030).

```ts
await replySupport({ id: 12, reply: "Your listing needs a cover photo, then we'll approve it.", resolve: true });
await setSupportStatus({ id: 12, status: "resolved" | "open" });
// { ok: true } | { ok: false, error }
```

A reply is saved on the request (a second reply replaces the first) and goes to the bell of the one person who
wrote in (`support.reply`, link `/help#msg-<id>`). Resolving without a reply sends `support.resolved`; reopening
notifies nobody. Audited as `support.reply` / `support.resolve` / `support.reopen` (entity `support_request`).

## Page URLs

All pages need a signed-in, set-up admin. `support` can open every page except `/admins`.

| URL | Query parameters |
|---|---|
| `/dashboard` | `range` = `weekly` · `monthly` (default) · `yearly`; `month` = `YYYY-MM` (calendar); `cat` = `30` · `90` · `all` (category window); `denied=1` |
| `/businesses` | `status` = `pending` (default) · `alive` · `suspended` · `inactive` · `all`; `q` = name, city or id |
| `/bookings` | `tab` = `upcoming` (default) · `past` · `cancelled` · `all`; `q` = ref / business / customer; `customer` = customer id; `vendor` = business id; `date` = `YYYY-MM-DD`; `page` |
| `/customers` | `q` = name, email or id; `page` |
| `/support` | `status` = `open` (default, oldest first) · `resolved` · `all`; `q` = subject, message, business, email or id; `page` |
| `/audit` | `actor` = `all` · `admin` · `vendor_user` · `customer` · `system`; `q`; `page` |
| `/admins` | super admin only |
| `/search` | `q`: businesses, bookings and customers at once |
| `/sign-in`, `/two-factor`, `/account/password`, `/account/two-factor` | Sign-in and first-login setup |

## Scripts

```bash
npx tsx --env-file=.env.local scripts/create-admin.mts --email you@example.com --name "Your Name" --role super_admin
npx tsx --env-file=.env.local scripts/create-admin.mts --list
npx tsx --env-file=.env.local scripts/create-admin.mts --disable someone@example.com
npx tsx --env-file=.env.local scripts/print-auth-schema.mts   # SQL Better Auth needs (for migrations)
```

## Cross-app effects

- **Vendor bell** (`setBusinessStatus`): rows in `notifications` for every member of the business.
- **Vendor bell** (`replySupport`, `setSupportStatus`): one row for the vendor person who sent the message.
- **Customer push** (`setBusinessStatus` suspend / reactivate): Expo Push API with the customers' tokens, deduped
  through `notification_log`. Honours customers' topic switches when `CUSTOMER_CLERK_SECRET_KEY` is set.
