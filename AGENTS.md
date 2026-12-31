# QueueUp

## Problem
Groups collect names on WhatsApp by copying, editing and resending a list. Simultaneous edits overwrite entries and organizers fix it by hand. QueueUp replaces this with a shared link where nobody can overwrite anyone else.

## Requirements (all mandatory)
1. Organizers create lists with an optional slot limit and share them by link.
2. Users join easily, even when many join at the same moment.
3. Confirmed and waitlisted participants; capacity is never exceeded.
4. Changes appear in real time for everyone.
5. Users can modify only their own entries.
6. No duplicate entries, even with repeated requests.
7. Vacant slots are filled automatically from the waitlist.
8. Organizers export as WhatsApp numbered text, CSV or PDF.

## Stack (ask before substituting or adding libraries)
Next.js 16 App Router (latest patched release), TypeScript strict, Tailwind CSS, @supabase/supabase-js, Supabase (Postgres, Anonymous Auth, Realtime Broadcast), zod, Vitest, Vercel.
The app is client-rendered against Supabase; no custom API server or ORM.
Folder and package name: queueup.

## Screens
- `/` create form (title, description, optional capacity) and "lists on this device" (localStorage, convenience only, wrapped in try/catch).
- `/l/[slug]` header, filled/capacity count, join form or "your entry" (rename, leave with confirm), Confirmed list, Waitlist with positions, share button.
- Organizer only, on the same page: edit title/capacity, export menu.
- `/l/[slug]/print` print layout for PDF.
- Not-found, loading, empty and error states.

## Data model
- lists(id uuid pk, slug text unique, title text, description text, capacity int null check (capacity > 0), owner_id uuid, request_id uuid, created_at timestamptz), unique(owner_id, request_id)
- entries(id uuid pk, list_id uuid fk on delete cascade, user_id uuid, name text, name_key text, status text check in ('confirmed','waitlisted'), seq bigint identity, created_at timestamptz), unique(list_id, user_id), unique(list_id, name_key)
- name_key: lowercased, trimmed, inner spaces collapsed, computed in the database.

## Database functions (the only way to read or write)
- create_list(p_title, p_description, p_capacity, p_request_id) -> slug
- get_list(p_slug) -> json {title, description, capacity, is_owner, entries:[{id, name, status, is_mine}]} ordered by seq
- join_list(p_slug, p_name) -> entry
- rename_entry(p_entry_id, p_name)
- leave_list(p_slug)
- update_list(p_slug, p_title, p_description, p_capacity)
Errors use stable codes the UI maps to messages: NOT_FOUND, NOT_ALLOWED, NAME_TAKEN, INVALID_INPUT, CAPACITY_TOO_LOW.

## Invariants (never break)
1. RLS enabled on both tables, no permissive policies, no table privileges for anon or authenticated.
2. Functions are SECURITY DEFINER, set search_path = '', use schema-qualified names, and take identity from auth.uid(), never from a parameter. Revoke execute from public; grant get_list to anon and authenticated, the rest to authenticated.
3. Anything that changes entries or capacity locks the list row first (SELECT ... FOR UPDATE), then counts and writes in the same transaction.
4. join_list is idempotent: an existing entry for this user is returned unchanged. A name used by someone else gives NAME_TAKEN ("add an initial").
5. leave_list and update_list fill every vacant slot in the same transaction, lowest seq first. Order by seq, never by timestamp. Unlimited capacity confirms everyone.
6. Never return user_id or owner_id.
7. Triggers on lists and entries call realtime.send('{}'::jsonb, 'changed', 'list:' || slug, false). Clients use a public channel, treat the message only as a signal and refetch get_list. Also refetch on subscribe, reconnect and tab becoming visible.
8. create_list is idempotent on request_id, generated once per form.
9. Sign in anonymously on the first write, reusing any session. Share one in-flight sign-in promise so double taps cannot create two users.

## Exports (organizer)
- WhatsApp: title, blank line, numbered confirmed names, then "Waitlist" numbered separately. Copy button and https://wa.me/?text= with encodeURIComponent.
- CSV: position, name, status. UTF-8 with BOM, quoted fields, prefix cells starting with = + - @ with '.
- PDF: print page and window.print(), so Hindi and emoji render.

## Config and security
- Env: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Commit .env.example, never .env.local.
- Use the publishable key (sb_publishable_...), not the legacy anon key. No secret key anywhere in the app.
- Share links are built from window.location.origin.

## No hardcoding, everything must work
- All data comes from the database. No sample arrays, fake delays or stubs.
- Never special-case test values.
- Every button is wired end to end and shows a readable error on failure.
- Done means run and shown (build, lint, tests, browser). If you could not run something, say so.

## Design
Mobile-first (360px wide), most users arrive from WhatsApp. Large tap targets, visible labels, good contrast, status shown in text and not color alone. Disable buttons while pending.
Lengths, checked in zod and SQL: name 1-40, title 1-80, description 0-300.

## Required tests (separate anonymous users, real Supabase instance)
- 50 simultaneous joins, capacity 10 -> 10 confirmed, 40 waitlisted
- one user sends 10 simultaneous joins -> 1 entry
- 3 confirmed users leave at once -> next 3 by seq promoted
- user B cannot rename or remove A's entry, or read or write tables directly
- raising capacity promotes; lowering below confirmed count fails
Anonymous sign-ins are limited to 30 per hour per IP by default. Before testing, tell me to raise it (supabase/config.toml auth.rate_limit.anonymous_users locally, or Auth > Rate Limits in the dashboard) and to enable anonymous sign-ins.

## Docs (consult only when needed; check current APIs here instead of guessing)
- Anonymous sign-ins: https://supabase.com/docs/guides/auth/auth-anonymous
- Rate limits: https://supabase.com/docs/guides/auth/rate-limits
- API keys: https://supabase.com/docs/guides/getting-started/api-keys
- Securing data: https://supabase.com/docs/guides/database/secure-data
- Realtime Broadcast: https://supabase.com/docs/guides/realtime/broadcast
- Local CLI: https://supabase.com/docs/guides/local-development/cli/getting-started
- Next.js with Supabase: https://supabase.com/docs/guides/getting-started/tutorials/with-nextjs
- Next.js: https://nextjs.org/docs

## Working style
One phase at a time, then stop. Short replies. Do not reprint unchanged files. Keep files small. SQL lives in supabase/migrations. Ask before destructive commands.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
