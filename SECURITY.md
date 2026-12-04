# Phase 4 — Private Access & Security

## What changed
- Password gate protects the website HTML, JavaScript, styles, model files, memory images and other static assets.
- Login uses an HTTP-only, SameSite=Lax signed session cookie with a 12-hour expiry.
- The access code is checked server-side and never shipped to the browser.
- Failed logins are rate-limited per IP (8 failed attempts, then a 10-minute cooldown).
- Socket.IO connections require a valid session.
- Logout endpoint clears the session cookie.
- Security response headers are applied globally.

## Local setup
1. Copy `.env.example` to `.env`.
2. Set `PYAAR_ACCESS_CODE` to your chosen private code.
3. Set `PYAAR_SESSION_SECRET` to a random secret of at least 32 characters.
4. Run `npm install` and `npm run dev`.
5. Open `http://localhost:3000` and enter your access code.

Do not upload `.env` to GitHub or share the access code in screenshots. `.env` is excluded by `.gitignore`.

## Render setup
In the Render Web Service Environment tab, add:
- `NODE_ENV=production`
- `PYAAR_ACCESS_CODE` = your private access code
- `PYAAR_SESSION_SECRET` = a long random secret (32+ characters)

Build command: `npm install && npm run build`
Start command: `npm start`

HTTPS is required for secure production cookies. The in-memory login limiter resets when the server restarts and is not shared across multiple instances; use a persistent rate-limit store for a multi-instance public deployment.

## Scope
This is a single shared access-code gate, not individual accounts or role-based authorization. Anyone who knows the shared code can access the site. The project does not store visitor messages or personal data in a database.
