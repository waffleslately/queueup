# QueueUp

Shared sign-up lists built to replace copy-pasted WhatsApp lists. Organizers create a link with an optional slot limit; participants join simultaneously without overwriting each other, waitlisted users auto-promote when spots open, and organizers export to WhatsApp, CSV, or PDF.

## Stack

- **Next.js 16** (App Router, `16.5.3`), **React 19**, **TypeScript** (strict)
- **Tailwind CSS v4**
- **Supabase**: Postgres (RPCs + row locking), Anonymous Auth, Realtime Broadcast
- **`@supabase/supabase-js`**, **`zod`** (v4), **Vitest** (v5)
- Hosted on **Vercel** (client-rendered against Supabase — no custom API server or ORM)

## Setup

### 1. Supabase project

Using a hosted Supabase project (recommended if Docker/Supabase CLI are not installed locally):

1. Create a new project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. **Authentication → Sign In / Providers**: enable **Anonymous Sign-Ins**.
3. **Authentication → Rate Limits**: temporarily raise **Anonymous Sign-Ins** from `30` to `500`/hr/IP before running the concurrency test suite. (Lower it back and consider enabling CAPTCHA before public launch.)
4. **SQL Editor**: paste and run [`supabase/migrations/20261230000001_init_queueup.sql`](./supabase/migrations/20261230000001_init_queueup.sql).
5. **Project Settings → API Keys**: copy your **Project URL** and **Publishable Key** (`sb_publishable_...`). Do **not** use the legacy `anon` key and never put any secret/`service_role` key in the app.

For local Supabase CLI development, [`supabase/config.toml`](./supabase/config.toml) enables anonymous sign-ins and sets `[auth.rate_limit] anonymous_users = 500`.

### 2. Environment variables

Copy `.env.example` to `.env.local` (never commit `.env.local`):

```env
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

### 3. Install & run locally

```bash
npm install
npm run dev
```

On Windows PowerShell, if `npm.ps1` is blocked by execution policy, use `npm.cmd` / `npx.cmd` instead.

### 4. Commands

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run lint` | Run ESLint (`eslint-config-next`) |
| `npm run build` | Production build via Turbopack |
| `npx vitest run tests/validation.test.ts tests/exports.test.ts` | Unit tests (no Supabase env required) |
| `npm test` | Full Vitest suite including real-Supabase concurrency & security tests |

The database test suite (`tests/queueup.db.test.ts`) fails loudly if `.env.local` is missing and verifies:
- 50 simultaneous joins with capacity 10 → 10 confirmed, 40 waitlisted
- One user sending 10 simultaneous joins → 1 entry
- 3 confirmed users leaving at once → next 3 waitlisted by `seq` promoted
- User B cannot rename/remove A's entry, update A's list, or read/write tables directly
- Raising capacity promotes waitlisted entries; lowering below confirmed fails with `CAPACITY_TOO_LOW`; unlimited confirms everyone
- `create_list` idempotency on `request_id`, `name_key` normalization, Hindi & emoji round-trips, and no `owner_id`/`user_id` leakage

## Architecture

```text
src/
  app/
    page.tsx                 # Create form + "lists on this device"
    l/[slug]/page.tsx        # Live list view, join/rename/leave, organizer controls
    l/[slug]/print/page.tsx  # Print / Save as PDF layout
    globals.css              # Tailwind v4 + @media print styles
  components/
    CreateListForm.tsx       # Idempotent list creation form
    DeviceLists.tsx          # localStorage list history (useSyncExternalStore)
    EntryControls.tsx        # Join form or "your entry" (rename + leave confirm)
    OrganizerEditPanel.tsx   # Title/description/capacity editor (organizer only)
    OrganizerExportMenu.tsx  # WhatsApp, CSV, Print/PDF export menu (organizer only)
    ParticipantLists.tsx     # Confirmed + separately numbered Waitlist
    ShareButton.tsx          # Origin-based share link with clipboard/Web Share fallback
  hooks/
    useQueueList.ts          # RPC fetch + Realtime Broadcast + reconnect/visibility refetch
  lib/
    api.ts                   # Typed RPC wrappers
    device-lists.ts          # try/catch localStorage helper
    errors.ts                # Stable DB error-code mapper
    exports.ts               # WhatsApp formatter, wa.me URL, hardened CSV builder
    supabase.ts              # Singleton client + shared in-flight anonymous sign-in promise
    types.ts                 # Shared TypeScript types
    validation.ts            # zod v4 schemas with Unicode code-point length checks
supabase/
  config.toml                # Local Supabase Auth & rate limit reference
  migrations/
    20261230000001_init_queueup.sql
tests/
  validation.test.ts         # Validation & error-code unit tests
  exports.test.ts            # WhatsApp & CSV edge-case tests
  queueup.db.test.ts         # Real-Supabase concurrency & security integration tests
```

### Security & concurrency model

- **Database-only access**: RLS is enabled on `lists` and `entries` with zero permissive policies and all table/sequence privileges revoked from `anon` and `authenticated`.
- **Six RPCs only**: `get_list` is granted to `anon` and `authenticated`; `create_list`, `join_list`, `rename_entry`, `leave_list`, and `update_list` are granted only to `authenticated`. All run as `SECURITY DEFINER` with `SET search_path = ''`, schema-qualified names, and identity derived exclusively from `auth.uid()`.
- **No identity leaks**: `user_id` and `owner_id` are never returned by any function.
- **Serialized writes**: every entry or capacity mutation locks the parent `lists` row (`SELECT ... FOR UPDATE`) before counting, checking, writing, and promoting in the same transaction.
- **Deterministic ordering**: waitlist promotion always orders by `seq ASC` (identity column), never by timestamp.
- **Idempotency**: `create_list` deduplicates on `(owner_id, request_id)` (generated once per form); `join_list` checks for the caller's existing entry before checking `NAME_TAKEN`.
- **Realtime Broadcast**: table triggers call `realtime.send('{}'::jsonb, 'changed', 'list:' || slug, false)`. Clients treat broadcasts strictly as a debounced refetch signal and also refetch on subscribe/reconnect, `online`, and tab `visibilitychange`.

### Exports

- **WhatsApp**: title, blank line, numbered confirmed entries, optional separate `Waitlist` section; copy button (with preview fallback) and `https://wa.me/?text=` with `encodeURIComponent`.
- **CSV**: `position,name,status`, UTF-8 BOM (`\uFEFF`) for Hindi/emoji in Excel, RFC-4180 quoting (`"` → `""`), formula-injection guard prefixing leading `= + - @ \t \r` with `'`.
- **PDF**: dedicated `/l/[slug]/print` view calling `window.print()` so Hindi and emoji render via OS/browser fonts.

## Key design decisions

- **Unicode code-point validation**: JavaScript `.length` counts UTF-16 code units (emoji = 2+), while Postgres `char_length()` counts code points. `src/lib/validation.ts` uses `Array.from(value).length` so client and SQL limits agree.
- **Single in-flight anonymous sign-in**: `ensureAnonymousSession()` shares one `Promise` so rapid double taps cannot create duplicate anonymous users.
- **Trigger-computed `name_key`**: normalized (trimmed, inner whitespace collapsed, lowercased) inside a `BEFORE INSERT OR UPDATE` trigger to avoid collation/immutability surprises across Postgres versions.
- **Local history is convenience-only**: `lists on this device` lives in `localStorage` wrapped in `try/catch` and rendered with `useSyncExternalStore` to avoid hydration mismatches.
- **Print route access**: the Export menu is only shown when `is_owner` is true, while `/l/[slug]/print` renders the same public `get_list` data already visible to anyone holding the slug.

## Limitations & production notes

- **Anonymous ownership is device-bound**: clearing browser storage or switching devices loses ownership of created lists and entries (there is no email/OAuth account linking yet).
- **Link-based visibility**: anyone with a list's 12-character slug can view participant names.
- **Anonymous user growth**: Supabase does not automatically delete anonymous `auth.users` rows. Periodically purge stale rows via scheduled SQL (example from Supabase docs):
  ```sql
  delete from auth.users
  where is_anonymous = true
    and created_at < now() - interval '30 days';
  ```
- **Abuse prevention**: before opening to the public, lower the anonymous sign-in rate limit from the test value (`500`/hr/IP) and enable CAPTCHA (Cloudflare Turnstile or hCaptcha) in Supabase Auth settings.
- **Tooling notes**: `eslint@9` logs a support deprecation warning on install, and Vitest logs an ESM-in-CJS loader notice for `vitest.config.ts`. Both are non-blocking.

## Deploying to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket (confirm `.env.local` is **not** committed — it is in `.gitignore`).
2. In [Vercel](https://vercel.com), click **Add New → Project** and import the repository.
   - Framework preset: **Next.js** (auto-detected).
   - Root directory: repository root (`queueup`).
3. Under **Settings → Environment Variables**, add for **Production** (and **Preview** if desired):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`)
4. Click **Deploy**.
5. After deploy:
   - Open the deployed URL on two separate browsers/devices (or one normal + one incognito window) at mobile width (~360px).
   - Create a list with capacity `2`, join from both sessions plus a third, rename an entry, confirm leave triggers auto-promotion in real time, and test WhatsApp, CSV, and `/l/[slug]/print` PDF export with commas, quotes, emoji, and Hindi.
   - Verify Supabase **Authentication → Rate Limits** is set appropriately for production.
