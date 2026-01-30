# Bredren - Project Context

## What Is This
Bredren is a Next.js 16 AI administrative operator. Users sign in with Google OAuth, then interact with a chat interface powered by Claude (Anthropic API). Claude has tool access to Gmail, Google Docs, Google Calendar, and a task system — all via the user's OAuth token.

## Tech Stack
- **Framework:** Next.js 16.1.4 (App Router, Turbopack)
- **Auth:** NextAuth (JWT strategy, Google OAuth provider)
- **Database:** Supabase (PostgreSQL) — users, workspaces, oauth_tokens, chat_messages, audit_logs
- **AI:** Anthropic Claude API (claude-sonnet-4-20250514) with tool use loop
- **Styling:** Tailwind CSS

## Architecture Overview

```
app/
  api/
    auth/[...nextauth]/route.ts  — NextAuth handler
    chat/route.ts                — Chat endpoint (auth + token refresh + Claude call)
    approvals/route.ts           — Tool approval workflow (not yet wired up)
    tasks/                       — Task CRUD API
  dashboard/                     — Authenticated pages (chat, inbox, docs, calendar, tasks, audit, settings)
  page.tsx                       — Landing/sign-in page (redirects to /dashboard if session exists)
  providers.tsx                  — NextAuth SessionProvider wrapper

lib/
  ai/
    claude.ts                    — chatWithTools() loop: sends messages to Claude, executes tools, returns response
    prompts.ts                   — System prompt for Claude
  auth/
    config.ts                    — NextAuth config (Google provider, signIn/jwt/session callbacks)
  db/
    supabase-server.ts           — Supabase client (service role key)
    supabase-client.ts           — Supabase client (anon key, browser-side)
    types.ts                     — TypeScript types for DB tables
  mcp/
    tools/
      index.ts                   — Tool interface, tool registry, requiresApproval helper
      gmail.ts                   — gmail_search, gmail_read, gmail_draft_reply, gmail_send
      docs.ts                    — Google Docs tools
      calendar.ts                — Google Calendar tools
      tasks.ts                   — Task management tools
    policy.ts                    — logToolExecution (audit logging)

components/
  chat/
    ChatInterface.tsx            — Client-side chat UI (message state, fetch to /api/chat)
    ChatInput.tsx                — Message input component
    MessageList.tsx              — Message rendering
    ToolCallCard.tsx             — Tool call result display
  dashboard/
    Sidebar.tsx                  — Navigation sidebar with sign-out
    AuditPanel.tsx               — Audit log viewer
    TasksPanel.tsx               — Tasks panel

middleware.ts                    — withAuth middleware protecting /dashboard routes
```

## Key Files to Know

| File | What It Does |
|------|-------------|
| `lib/auth/config.ts` | NextAuth config. Google OAuth with Gmail/Drive/Calendar/Docs scopes. signIn callback creates user + workspace in Supabase, stores OAuth tokens. JWT callback maps Supabase UUID to token. |
| `lib/ai/claude.ts` | Core AI loop. Sends messages to Claude with tool definitions, executes tool calls, feeds results back, repeats until Claude gives a text response (max 20 iterations). |
| `app/api/chat/route.ts` | Chat endpoint. Authenticates user, refreshes Google OAuth token if expired, calls chatWithTools(), logs tool executions, saves messages. |
| `lib/mcp/tools/gmail.ts` | Gmail tools using Gmail API v1. gmail_send has `requiresApproval: true` but approval is not enforced in the execution path (see Known Issues). |
| `app/page.tsx` | Landing page. Calls `signIn("google", { callbackUrl: "/dashboard" })`. Redirects to /dashboard if session exists. |
| `app/dashboard/page.tsx` | Server component. Fetches workspace + recent messages from Supabase, renders ChatInterface. |

## Database Schema (Supabase)

- **users** — `id` (UUID, auto-generated), `email`, `name`, `image`
- **oauth_tokens** — `user_id`, `provider`, `access_token`, `refresh_token`, `expires_at`, `scopes[]`
- **workspaces** — `id`, `user_id`, `name`, `slug`, `tool_permissions` (JSONB)
- **chat_messages** — `id`, `workspace_id`, `role`, `content`, `tool_calls` (JSONB), `created_at`
- **audit_logs** — `workspace_id`, `tool_name`, `params`, `result`, `status`

Key constraints:
- `users.id` is UUID (not Google's numeric ID)
- `users.email` has a unique constraint (used for upsert conflict resolution)
- `oauth_tokens` has unique constraint on `(user_id, provider)`

## Changes Made This Session

### 1. Fixed 404 after Google sign-in (lib/auth/config.ts)

**Problem:** The `signIn` callback was passing Google's numeric user ID (e.g. `"118193079708905378140"`) as the Supabase `users.id`, which expects a UUID. This caused a Postgres `22P02` error, the callback returned `false`, and NextAuth redirected to `/?error=AccessDenied`.

**Fix:**
- Removed `id: user.id` from the user upsert. Now checks if user exists by email first, inserts without an `id` (letting Supabase auto-generate the UUID) for new users, or updates name/image for existing users.
- Updated the `jwt` callback to look up the Supabase UUID by email instead of using `user.id` (Google's ID). This ensures `session.user.id` contains the correct Supabase UUID that the dashboard queries depend on.

### 2. Fixed NEXTAUTH_URL port mismatch

**Problem:** `NEXTAUTH_URL` in `.env.local` was set to `http://localhost:3000` but the dev server was running on port 3003 (port 3000 was occupied). OAuth callbacks failed because the redirect URL didn't match.

**Fix:** Killed the process occupying port 3000 so the dev server starts on the correct port. `NEXTAUTH_URL=http://localhost:3000` in `.env.local` is correct.

### 3. Fixed expired Google OAuth token (app/api/chat/route.ts)

**Problem:** The chat API stored the Google access token at sign-in but never refreshed it. Google access tokens expire after ~1 hour. After expiry, all Gmail/Docs/Calendar API calls fail silently. Claude sees the error result but may still tell the user the action succeeded.

**Fix:** Added automatic token refresh before every chat request (lines 57-95 in `app/api/chat/route.ts`):
- Checks if the token expires within 5 minutes
- Uses the stored `refresh_token` to call `https://oauth2.googleapis.com/token`
- Updates `access_token` and `expires_at` in the `oauth_tokens` table
- Falls back to the existing token if refresh fails

### 4. Replaced invalid Anthropic API key

**Problem:** The `ANTHROPIC_API_KEY` in `.env.local` was returning 401 `invalid x-api-key`. All chat requests failed with a 500.

**Fix:** User generated a new API key from https://console.anthropic.com/settings/keys and updated `.env.local`.

## Known Issues / TODO

1. **Approval workflow not enforced:** `gmail_send` and other tools have `requiresApproval: true`, but `claude.ts` calls `tool.execute()` directly without checking this flag. The approval API route (`app/api/approvals/route.ts`) exists but is not integrated into the tool execution loop. Tools that should require user confirmation (sending emails, deleting things) execute immediately.

2. **middleware.ts deprecation:** Next.js 16 warns that the `middleware` file convention is deprecated in favor of `proxy`. Functional but will need migration eventually.

3. **No error surfacing to user:** When a tool call fails (e.g., Gmail API returns an error), the error is passed back to Claude as a tool result, but Claude may still report success in its response. The UI doesn't show tool call errors distinctly.

4. **Google OAuth app is likely in "Testing" mode:** If other users try to sign in, they'll get blocked unless added as test users in Google Cloud Console, or the app is published/verified.

## Environment (.env.local)

Required variables:
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
ANTHROPIC_API_KEY=
TOKEN_ENCRYPTION_KEY=
```

## How to Run

```bash
npm run dev
# Starts on http://localhost:3000
# Make sure nothing else is using port 3000, or NEXTAUTH_URL won't match
```
