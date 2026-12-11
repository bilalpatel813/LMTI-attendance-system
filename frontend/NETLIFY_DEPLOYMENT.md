# Netlify Deployment Guide — LMTI Attendance Frontend

This app is a **Vite + React SPA** (`frontend/`). Netlify hosts the static
build (`dist/`); the **backend stays on Firebase** (Auth + callable Cloud
Functions in `asia-south1` + Firestore). Netlify does not host the backend.

```
Browser ──► Netlify (static React app, dist/)
                │  Firebase JS SDK (Auth + callable functions)
                ▼
           Firebase project iti-attendance-system-dev
             Auth · Firestore · Functions (asia-south1) · Storage
```

---

## 1. Before deploying: the backend must be live on Firebase

Netlify only serves the frontend. The login and data calls go to Firebase, so
deploy the functions first (from the project root `backend/` folder):

```powershell
cd backend
firebase deploy --only functions
```

All functions deploy to region **`asia-south1`** (matches
`FUNCTIONS_REGION` in `src/firebase/firebaseConfig.js`). Also confirm in the
Firebase Console that **Authentication → Sign-in method → Email/Password** is
enabled and that at least the Principal user exists.

> Local-only shortcut (not for production): `firebase emulators:start` +
> `VITE_USE_EMULATORS=true` + `node-seed` flows are for development only.

---

## 2. Environment variables

Vite bakes env vars into the JS bundle **at build time**. Every-variable must
exist in **two places**:

1. `frontend/.env` — for local development (already created, gitignored).
2. **Netlify dashboard** — for production builds (see step 4). The `.env`
   file is *not* uploaded to Netlify when deploying from git.

| Variable | Production value | Where to get it |
|---|---|---|
| `VITE_FIREBASE_API_KEY` | *(your web API key — already in `.env`)* | Firebase Console → Project settings → General → Your apps → Web app → `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `iti-attendance-system-dev.firebaseapp.com` | Same page (`authDomain`) |
| `VITE_FIREBASE_PROJECT_ID` | `iti-attendance-system-dev` | Same page (`projectId`) |
| `VITE_FIREBASE_STORAGE_BUCKET` | `iti-attendance-system-dev.appspot.com` | Same page (`storageBucket`) |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | from Firebase Console | Same page (`messagingSenderId`) |
| `VITE_FIREBASE_APP_ID` | from Firebase Console | Same page (`appId`) |
| `VITE_USE_MOCK` | **`false`** | Real Firebase mode (omit/`true` = demo data only) |
| `VITE_USE_EMULATORS` | **`false`** | Must be false in production, or the app will try to reach `localhost` emulators |

⚠️ **Important:** an API key alone is not enough. `VITE_FIREBASE_APP_ID` and
`VITE_FIREBASE_MESSAGING_SENDER_ID` must belong to the **same web app** as the
API key. The `.env` currently contains placeholder values
(`000000000000` / `demo-app-id`) for those two — replace them with the real
values from the Firebase Console page above, in both `.env` and Netlify,
whenever the key is from a real (non-dev) project.

### Local `.env` (already created at `frontend/.env`)

```env
VITE_FIREBASE_API_KEY=<your-api-key>
VITE_FIREBASE_AUTH_DOMAIN=iti-attendance-system-dev.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=iti-attendance-system-dev
VITE_FIREBASE_STORAGE_BUCKET=iti-attendance-system-dev.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=000000000000            # replace with real value
VITE_FIREBASE_APP_ID=1:000000000000:web:demo-app-id       # replace with real value
VITE_USE_MOCK=false
VITE_USE_EMULATORS=false
```

For local emulator development only, change the last line to
`VITE_USE_EMULATORS=true` and start the emulators from `backend/`.

---

## 3. Netlify build settings

The repo already contains `frontend/netlify.toml`:

```toml
[build]
  command = "npm run build"
  publish = "dist"

[build.environment]
  NODE_VERSION = "20"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

- The `[[redirects]]` rule is required: the app uses React Router
  (`BrowserRouter`), so deep links like `/students` must serve `index.html`
  instead of 404. (`public/_redirects` contains the same rule as a fallback
  for manual `dist/` drag-and-drop deploys.)

If you fill the settings manually in the Netlify UI instead of using the
toml file, use:

| Setting | Value |
|---|---|
| Base directory | `frontend` (if the git repo root is the project root containing `backend/`; leave empty if the repo root *is* `frontend/`) |
| Build command | `npm run build` |
| Publish directory | `dist` (relative to base directory: `frontend/dist`) |
| Node version | `20` (Site configuration → Environment variables → `NODE_VERSION`) |

---

## 4. Deploy steps

### Option A — Git-based deploy (recommended)

1. Push the project to GitHub/GitLab/Bitbucket. `frontend/.env` is gitignored,
   so it will **not** be pushed — that's expected; Netlify supplies env vars.
2. Netlify → **Add new site → Import an existing project** → select the repo.
3. Confirm the build settings from the table above (Netlify auto-reads
   `netlify.toml` when the base directory contains it).
4. **Before the first deploy**, add the environment variables:
   **Site configuration → Environment variables → Add a variable** — add all
   8 variables from the table in section 2 with their production values
   (`VITE_USE_MOCK=false`, `VITE_USE_EMULATORS=false`).
5. **Deploy site.** Netlify runs `npm run build` and publishes `dist/`.
6. Note your site URL, e.g. `https://<your-site>.netlify.app`.

### Option B — Manual deploy (drag & drop)

```powershell
cd frontend
npm install
npm run build
```

Then drag the `frontend/dist` folder onto Netlify's **Deploys** page
("Want to deploy a new site without connecting to Git? Drag and drop your
site output folder here"). Env vars are read from `frontend/.env` during this
local build, so make sure that file is filled in first.

### Option C — Netlify CLI

```powershell
npm install -g netlify-cli
cd frontend
netlify deploy --build --prod
```

---

## 5. Register the Netlify domain in Firebase (required for login)

Firebase Auth only accepts sign-ins from authorized domains. After the first
deploy:

1. Firebase Console → **Authentication → Settings → Authorized domains**.
2. **Add domain**: your Netlify domain, e.g. `<your-site>.netlify.app`.
3. If you use a custom domain (step 6), add that domain too.
4. Without this step, login fails with `auth/unauthorized-domain`.

---

## 6. Custom domain (optional)

1. Netlify → **Domain management → Add a custom domain** → enter your domain.
2. Follow Netlify's DNS instructions at your registrar (CNAME/ALIAS to
   `<your-site>.netlify.app`), or point the registrar's nameservers to Netlify.
3. HTTPS certificates are issued automatically once DNS propagates.
4. Add the custom domain to Firebase **Authorized domains** (step 5).

---

## 7. Verify the deployment

Open `https://<your-site>.netlify.app` and check:

- [ ] Login page loads (no blank screen).
- [ ] Refreshing on a deep link (e.g. `/students`) still loads the app
      (SPA redirect working).
- [ ] Principal login works (`principal@iti.edu`).
- [ ] Teacher login works (e.g. `teacher-rajesh.kumar@iti.edu`).
- [ ] Student login works by roll number (e.g. `RACS-001`).
- [ ] Trades / Teachers / Students lists show live Firebase data.
- [ ] Logout returns to the login page.
- [ ] Browser console shows no `auth/unauthorized-domain` or
      `functions/...` errors.

Note: Students in the seed data were left `INACTIVE` by the verification
flow — create/reactivate accounts in the app or via the backend seed before
testing student login against production data.

---

## 8. Updating the site later

- **Code change:** push to git → Netlify auto-deploys. Or rebuild locally and
  drag `dist/` again.
- **Env var change:** update the variable in Netlify, then
  **Deploys → Trigger deploy → Deploy site without build cache** (env vars are
  baked in at build time; a normal deploy may reuse the old build).
- **Rollback:** Netlify → **Deploys** → pick a previous deploy →
  **Publish deploy**.

---

## 9. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| 404 on refresh at `/students` etc. | SPA redirect missing | Ensure `netlify.toml` `[[redirects]]` (or `public/_redirects`) is deployed; redeploy |
| Login fails: `auth/unauthorized-domain` | Netlify domain not in Firebase | Step 5 — add the domain under Authentication → Settings → Authorized domains |
| App loads demo data instead of real data | `VITE_USE_MOCK=true` baked into build | Set `VITE_USE_MOCK=false` in Netlify env vars and redeploy without cache |
| Network errors to `localhost:9099/5001/...` | `VITE_USE_EMULATORS=true` in production build | Set `VITE_USE_EMULATORS=false` in Netlify env vars and redeploy without cache |
| Login works locally but not on Netlify | Env vars differ between `.env` and Netlify dashboard | Copy all 8 variables into Netlify (section 2) — `.env` is not deployed from git |
| `functions/internal` errors | Functions not deployed, or wrong region | `firebase deploy --only functions` from `backend/`; region must stay `asia-south1` |
| Build succeeds but old content still shows | Build cache reused | Deploys → Trigger deploy → without build cache |
| `NODE_VERSION` errors during build | Netlify picked a wrong Node version | Set `NODE_VERSION=20` in env vars (already in `netlify.toml`) |

---

## Quick checklist

1. ☐ `firebase deploy --only functions` from `backend/` (region `asia-south1`)
2. ☐ All 8 env vars set in Netlify (real `APP_ID` + `MESSAGING_SENDER_ID` from Firebase Console)
3. ☐ Build settings: base `frontend`, command `npm run build`, publish `dist`
4. ☐ First deploy published
5. ☐ Netlify domain added to Firebase Authorized domains
6. ☐ Login verified for Principal / Teacher / Student
7. ☐ Deep-link refresh verified (SPA redirect)
