@AGENTS.md

# EventMart Admin — project guide

Internal admin console of the EventMart system. EventMart staff review and approve businesses, look up bookings,
customers and the audit log, and manage admin accounts. It shares **one Neon database** with the customer mobile app
(`../newEMApple`) and the vendor portal (`../EventMartVendor`), but has its **own login** (Better Auth): no Clerk, and
no link to customer (`users`) or vendor (`vendor_users`) accounts.

| File | Read it when |
|---|---|
| [docs/API.md](docs/API.md) | Every auth endpoint, route handler and server action, with inputs and examples. Update it when one changes |
| `../EventMartVendor/docs/WORKFLOW.md` | Business review, booking status, cancellations: the shared rules |
| `../EventMartVendor/docs/UI_DESIGN.md` | Light / dark theme rules (section at the end), brand tokens |
| `../newEMApple/docs/ARCHITECTURE.md` | Shared DB schema (source of truth today) |
| `../PENDING.md` | Cross-app parked work (email provider, SMS/WhatsApp, notification status) |

## Stack

- Next.js **16.4.5** (App Router, Turbopack), React 19.3, TypeScript `strict`. Next 16 differs from older docs: read
  `node_modules/next/dist/docs/` first. Middleware is `proxy.ts`; `params`/`searchParams` are Promises (use the global
  `PageProps<"/route">` / `LayoutProps` types; run `npx next typegen` after adding routes).
- Auth: **Better Auth 1.7** (`lib/auth.ts`) with email + password and the `twoFactor` plugin. Tables `admin_users`,
  `admin_sessions`, `admin_accounts`, `admin_verifications`, `admin_two_factors`, `admin_rate_limits` (camelCase
  columns, quote them in SQL: `"twoFactorEnabled"`). Cookie prefix `em_admin`. Sign-up is disabled.
- DB: `@neondatabase/serverless` tagged templates (`lib/server/db.ts`), `server-only` modules.
- Validation: Zod 4 on every action input. UI: Tailwind CSS 4, lucide icons, hand-built SVG/HTML charts (no chart lib).
- Dev server runs on **port 3001** (the vendor portal uses 3000).

## Layout of the code

```
app/
  (admin)/            signed-in console: layout (rail + top bar + toasts), dashboard, businesses, bookings,
                      customers, audit, admins, search — each page calls requireAdmin()
  sign-in/, two-factor/, account/password, account/two-factor   sign-in and first-login setup (AuthCard)
  api/auth/[...all]   Better Auth handler          api/notifications   bell feed (GET) / read all (POST)
  notifications/[id]  open a notification (mark read + redirect)
components/           AdminRail, AdminTopBar, NotificationBell, ThemeToggle, toast/Toaster, ui.tsx, overview/*
lib/auth.ts           Better Auth config (+ failed sign-in alert hook)   lib/auth-client.ts  browser client
lib/notify.ts         bell notifications + customer push (no server-only: lib/auth.ts and scripts import it)
lib/server/           admin.ts (requireAdmin, roles) · db.ts · inbox.ts · overview.ts (dashboard queries) · params.ts
lib/theme.ts          theme cookie + boot script      lib/notification-tones.ts  toast tone per notification kind
scripts/              create-admin.mts (create / list / disable admins) · print-auth-schema.mts
```

## Hard rules

- **Every page and action goes through `requireAdmin()`** (`lib/server/admin.ts`). It checks the session, that the
  account is active, that the password was changed and two-step is on (except on the setup pages, `{ setup: true }`),
  and the role. `proxy.ts` is only a coarse cookie check.
- **Roles:** `support` (view only) < `admin` (business decisions) < `super_admin` (manage admins).
  Use `requireAdmin({ role: "admin" })` / `{ role: "super_admin" }` in actions, and `canWrite(role)` to hide buttons.
- **Admin-account actions re-check the caller's own password** (step-up) and never act on the caller's own account;
  never leave the system without an active super admin.
- **Write an `audit_log` row for every change** (`actor_type 'admin'`, actor = admin id), in the same statement or
  transaction as the change. Never edit or delete audit rows from the app.
- **Status changes are conditional** (`UPDATE … WHERE status = <expected>`), so two admins can't overwrite each other.
- **Notifications never break the action that sent them**: use `lib/notify.ts` (`notifyVendor`, `notifyAdmins`,
  `notifyAdmin`, `pushToCustomer`); they swallow and log their own errors.
- **Identity separation:** admin ids live only in `admin_users`. Never compare them with `users.clerk_id` or
  `vendor_users`. Customer PII stays minimal: show it only where an admin needs it.
- **SQL:** Neon tagged templates only (`` sql`… ${v}` ``). No string-built SQL. Cast parameters whose type Postgres
  can't infer (e.g. inside `jsonb_build_object`, nullable arrays): `${x}::int`, `${arr}::text[]`.
- **Schema changes don't go in this repo.** Add a numbered step to `../newEMApple/scripts/migrate.js` and run it there.
  For Better Auth tables, generate the SQL with `scripts/print-auth-schema.mts`.
- **Client components must not import server-only code.** Anything importing `next/headers`, `lib/server/*` or
  `lib/auth.ts` is server-only. Shared constants go in client-safe files (e.g. `components/auth-styles.ts`).
- **Secrets are server-only.** Nothing here is `NEXT_PUBLIC_`. Never print secrets or temporary passwords in logs.
- Don't use `eventmart.com` anywhere (parked domain, not ours). Commit when asked; **always ask before pushing**.

## UI conventions

- Design: near-black "studio" look with a blue accent (`--color-accent`), cards `.card` (28px radius), icon rail,
  white active pills. Light theme is token swaps in `app/globals.css`; write components once (dark) and follow
  `../EventMartVendor/docs/UI_DESIGN.md` → "Light and dark theme": `text-white` / `bg-white/[x]` flip automatically,
  use `text-snow` for text that must stay white on colour, `.theme-dark` to keep a subtree dark.
- Charts: colours from `--color-viz-*` (validated palettes for both themes), single axis, hover tooltip, a legend for
  2+ series, an `sr-only` table for the data. No hex colours in components.
- Feedback: `useToast()` (`components/toast/Toaster.tsx`) for action results; `Busy` / `LinkPending` /
  `FormPending` (`components/Busy.tsx`) for loading states; `loading.tsx` shows the rings loader.
- Twins of vendor-portal files (keep in step): `components/NotificationBell.tsx`, `components/ThemeToggle.tsx`,
  `lib/theme.ts`, the light-theme block in `globals.css`. `lib/format.ts` is a twin of the customer app's
  `../newEMApple/lib/format.ts` (money and date formatting must match everywhere).

## Commands

```bash
npm install
npm run dev                      # http://localhost:3001
npm run lint                     # 5 known warnings (window.location after sign-in/out), 0 errors expected
npx tsc --noEmit
npm run build
npx tsx --env-file=.env.local scripts/create-admin.mts --email you@example.com --name "Your Name" --role super_admin
npx tsx --env-file=.env.local scripts/create-admin.mts --list | --disable <email>
```

## Environment (`.env.local`, template in `.env.example`)

| Var | Notes |
|---|---|
| `DATABASE_URL` | Shared Neon database |
| `BETTER_AUTH_SECRET` | 32+ random bytes. Rotating it signs every admin out |
| `BETTER_AUTH_URL` | Public URL of this app (cookies / origin checks); `http://localhost:3001` in dev |
| `CUSTOMER_CLERK_SECRET_KEY` | Optional. Customer Clerk app secret, only to read customers' push topic switches |
| `EXPO_ACCESS_TOKEN` | Optional. Only if Expo "Enhanced push security" is on |

## Known gotchas

- **Running `npm run build` while `npm run dev` is up** can leave the dev server serving stale routes (404 on new
  routes). Restart the dev server after a build.
- **Testing signed-in pages** needs an admin with two-step on. Create a throwaway admin with `create-admin.mts`
  (`qa-…@example.test`), sign in, set a password, read the setup key from "Can’t scan?" and compute the TOTP code
  (RFC 6238, SHA-1, 30 s). Delete the admin and its `audit_log` / `notifications` rows afterwards.
- Better Auth endpoints need an `Origin` header matching `BETTER_AUTH_URL`, and are rate-limited (5 sign-in attempts
  per 5 minutes per IP).
- `lib/notify.ts` and `lib/auth.ts` are also loaded by `tsx` scripts: keep them free of `server-only` / `@/` imports
  that scripts can't resolve (they import with `./x.ts` extensions; `allowImportingTsExtensions` is on).
- Better Auth's `user`/`session` objects carry the extra fields (`role`, `status`, `mustChangePassword`) typed loosely;
  read them through `getAdmin()` rather than casting in pages.
