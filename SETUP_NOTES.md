# Bredren Project Setup Notes

## Current Status
Google OAuth is configured but **not yet fully working** - need to add test user.

## Environment Setup
- `.env.local` contains Google OAuth credentials (client ID and secret)
- Credentials are loading correctly
- Dev server runs on `http://localhost:3000`

## Google Cloud Console Configuration

### OAuth Consent Screen
- **App name:** bredren
- **Publishing status:** Testing (not verified)
- **Scopes requested:**
  - `openid`
  - `userinfo.email`
  - `userinfo.profile`
  - `gmail.readonly`
  - `gmail.send`
  - `gmail.compose`
  - `drive.readonly`
  - `documents`
  - `calendar`

### Next Step Required
**Add yourself as a test user:**
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Select the bredren project
3. Navigate to **APIs & Services** → **OAuth consent screen**
4. Scroll to **Test users** section
5. Click **+ ADD USERS**
6. Add your Gmail address
7. Save

After adding yourself as a test user, OAuth sign-in should work.

## Running the Project
```bash
npm run dev
```
Server starts at http://localhost:3000

## Troubleshooting
- If you get "client_id is required" error: Check `.env.local` has correct credentials
- If you get timeout errors: Kill all node processes and restart fresh
- If you get "access_denied" 403 error: Add your email as a test user in Google Cloud Console
- Unverified app warning: Click "Advanced" → "Go to bredren (unsafe)" to proceed

## Tech Stack
- Next.js 16.1.4 (Turbopack)
- NextAuth.js for authentication
- Google OAuth 2.0
