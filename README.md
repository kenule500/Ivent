# Ivent

An event platform: organizers publish events, attendees discover and register for
them, and a full admin console governs the platform.

Built on Next.js 16 (App Router) + React 19, Convex as the backend and data layer,
and Clerk for authentication.

## Getting started

```bash
cp .env.example .env.local   # then fill in your keys (see Environment below)
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment

[`.env.example`](.env.example) is the template — it lists every variable with
comments and is split into two sections:

1. **Next.js variables** → copy into `.env.local` (used by `npm run dev`,
   `npm run build` and the Docker image).
2. **Convex deployment variables** (Mailtrap SMTP, Clerk JWT issuer, …) → set
   these on the Convex deployment itself, not in `.env.local`:
   `npx convex env set MAILTRAP_SMTP_USER your_user` etc., or use the Convex
   dashboard → Settings → Environment Variables.

All variables are server-side except the `NEXT_PUBLIC_*` ones, which are
exposed to the browser by design.

| Variable | Purpose |
|----------|---------|
| `CONVEX_DEPLOYMENT` | Convex deployment identifier |
| `NEXT_PUBLIC_CONVEX_URL` | Convex client URL |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| `CLERK_SECRET_KEY` | Clerk secret key (server only) |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | Sign-in route (`/signin`) |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | Sign-up route (`/signup`) |
| `CLERK_JWT_ISSUER_DOMAIN` | Clerk JWT issuer, validated by Convex |
| `SITE_URL` | Public origin of the app; used for SEO metadata and email links |
| `NEXT_PUBLIC_UNSPLASH_ACCESS_KEY` | Unsplash cover-image search |
| `CLOD_API_KEY` | AI event generation (`/api/generate-event`, CLōD OpenAI-compatible API) |
| `MAILTRAP_SMTP_HOST` | SMTP host; defaults to `sandbox.smtp.mailtrap.io` (Email Testing). Use `live.smtp.mailtrap.io` for real delivery |
| `MAILTRAP_SMTP_PORT` | SMTP port; defaults to `2525` (`465` uses implicit TLS) |
| `MAILTRAP_SMTP_USER` | SMTP username (inbox username for sandbox, `api` for live) |
| `MAILTRAP_SMTP_PASS` | SMTP password (inbox password for sandbox, sending API token for live) |
| `MAILTRAP_FROM_EMAIL` | From address for outbound email; live sending needs a domain verified in Mailtrap |
| `MAILTRAP_FROM_NAME` | Sender display name (defaults to `Ivent`) |
| `BROADCAST_SENDING_ENABLED` | Set to `true` to enable admin broadcasts |

## Scripts

| Command | What it does |
|---------|--------------|
| `npm run dev` | Dev server (webpack) |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm test` | Vitest, single run |
| `npm run test:watch` | Vitest, watch mode |
| `npm run a11y` | axe-core WCAG 2.1 A/AA suite over the accessibility primitives and reference components |
| `npm run lighthouse` | Lighthouse CI budget check (performance ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms) against the production build |

## Surfaces

### Public

- `/` — landing page with featured and popular events
- `/explore` — browse by category, city, and state
- `/events/[slug]` — event detail and registration
- `/feedback` — submit a bug, feature request, or abuse report

### Signed-in users

- `/create-event` — create an event, optionally seeded by AI
- `/my-events` — events you organize, with per-event dashboard and QR check-in
- `/my-tickets` — your registrations and QR codes

### Registration questions

Organizers with `edit_event` can add up to 10 active registration questions (50 total
over the event's lifetime): short text, long text, single select, or checkbox. Choice
questions take 2–20 options, and every question can carry optional help text. Questions
can be reordered and archived; once answers exist, the question type is locked.

The public registration form renders the active questions, and answers appear on the
organizer's attendee cards and in both registration CSV exports. Dynamic question columns
are appended after the built-in columns: active questions in position order, then archived
questions in archival order. Duplicate labels are disambiguated with the event title.
Checkbox answers are joined with `; ` for display and CSV output.

### Admin console (`/admin`)

Sign in at `/admin`; invited admins sign up at `/admin/signup`.

| Route | Purpose |
|-------|---------|
| `/admin/dashboard` | Command center: stats, recent audit activity |
| `/admin/analytics` | Filtered analytics workspace with charts |
| `/admin/events` | Event list, detail modal, delete |
| `/admin/registrations` | Registrations, cancellation |
| `/admin/users` | User list, ban/unban, role changes |
| `/admin/invites` | Admin invites: create, resend, revoke, delete |
| `/admin/announcements` | Broadcast email to an audience |
| `/admin/feedback` | Feedback inbox and triage |
| `/admin/reports` | Reports hub, per-event reports, CSV export |
| `/admin/health` | System health: crons, email, rate limits |
| `/admin/platform` | Platform settings, feature flags, maintenance mode |
| `/admin/audit` | Audit log of admin actions |
| `/admin/settings` | Your admin profile and notification preferences |

## Roles

- **user** — default role; can create events and register for them
- **admin** — full admin console access
- **super_admin** — additionally: assign roles, manage invites, change platform
  settings, send broadcasts

Roles are enforced in Convex (`requireAdmin` / `requireSuperAdmin`), never only in
the UI.

## Architecture

```
app/            Next.js routes: (public), (main), (auth), admin, api
components/     Shared UI; components/ui holds the design primitives
components/admin/  Admin console components
convex/         Backend: schema, queries, mutations, crons, email
hooks/          Client hooks (Convex wrappers, onboarding, platform settings)
lib/            Formatting, CSV, filters, navigation config, utilities
test/           Vitest suites, one folder per feature
proxy.ts        Clerk middleware: route protection and security headers
```

Key conventions:

- Authenticated Convex functions use `secureQuery` / `secureMutation`, or call
  `requireAdmin`, and perform their own ownership checks.
- Admin mutations that change users, events, invites, or registrations record an
  entry through `logAdminAction`.
- Convex function arguments are declared with `convex/values` validators.
- Cross-directory imports use the `@/*` alias.

### Email (Mailtrap)

Invite and announcement email goes through [Mailtrap](https://mailtrap.io)
Email Sending, spoken as plain HTTP from `convex/mailtrap.ts` — no SDK, so
nothing extra is bundled into the Convex Node action.

- Create an API token at <https://mailtrap.io/api-tokens> and set `MAILTRAP_API_KEY`.
- `MAILTRAP_FROM_EMAIL` must sit on a domain verified under Sending Domains.
- To keep test traffic out of real inboxes, set `MAILTRAP_USE_SANDBOX=true` and
  `MAILTRAP_INBOX_ID` to an inbox id from Email Testing. In sandbox mode nothing
  is delivered; messages appear in the Mailtrap inbox UI.
- Announcements send on Mailtrap's Bulk stream when `MAILTRAP_BULK_API_KEY` is
  set (a token with bulk-sending access); otherwise they fall back to the
  transactional stream. Invites always use the transactional stream. Sandbox mode
  always uses the transactional stream, because Mailtrap rejects bulk sends to a
  test inbox.
- Every send is logged (recipient, template, status, provider error) to the
  `emailEvents` table, and `/admin/health` reports the active transport and
  failures from it.

## Accessibility and performance

The accessibility layer is a small set of shared primitives rather than per-screen fixes:

| Module | Purpose |
|--------|---------|
| `components/a11y/live-region.tsx` | `LiveRegionProvider` + `useAnnounce` — polite and assertive announcements for async outcomes |
| `components/a11y/focus-trap.tsx` | *Not present on purpose* — `@base-ui/react` Dialog already traps and restores focus |
| `components/a11y/skip-link.tsx` | First focusable element, targets `#main` |
| `components/a11y/visually-hidden.tsx` | Screen-reader-only text |
| `lib/a11y/focus.ts` | `rememberFocus`, `restoreFocus`, `focusFirstInvalid`, `prefersReducedMotion` |
| `lib/a11y/use-prefers-reduced-motion.ts` | Reactive reduced-motion flag for JS-driven motion (carousel autoplay) |

Conventions worth keeping:

- Every async outcome that changes the screen announces through `useAnnounce`; nothing relies on a toast alone.
- Icon-only controls carry an `aria-label`; decorative icons are `aria-hidden="true"`.
- Motion honours `prefers-reduced-motion` in both CSS (`app/globals.css`) and JS.
- Focus is never hidden: `:focus-visible` renders a 2px ring at 3:1 contrast.

Two gates enforce this: `npm run a11y` (axe-core, WCAG 2.1 A/AA) and `npm run lighthouse`
(budgets declared in `.lighthouserc.json`). Both run against the production build.

**Known budget position:** first-load JavaScript is ~331 KB, of which Clerk's UI
bundles are ~343 KB — so the 180 KB budget in `.lighthouserc.json` cannot be met
while `@clerk/nextjs` loads its UI on public pages. The measured history and the
remaining options are in
`.sdrive/reports/performance/performance-report-accessibility-and-performance-hardening-v1-2026-11-08.md`.

## Testing

Vitest, with suites under `test/<feature>/`. Test names carry their acceptance
criterion ID (for example `AC-001: ...`).

```bash
npm test
npx vitest run test/admin-dashboard-update   # one feature
```

## Deployment

### Vercel

The app builds with `npm run build` and deploys to Vercel. Convex functions deploy
separately with the Convex CLI. Set the environment variables above in both places.

### Running locally with Docker (optional)

If you do have Docker installed locally, you can build and run the image
yourself. Values come from your `.env.local` (created from
[`.env.example`](.env.example) — see [Environment](#environment)).
`NEXT_PUBLIC_*` values are baked in at build time, so they are passed as build
args; server-only secrets are passed at run time.

In Git Bash / Linux / macOS:

```bash
# Load .env.local into the shell
set -a; source .env.local; set +a

docker build -t ivent-app:latest \
  --build-arg NEXT_PUBLIC_CONVEX_URL="$NEXT_PUBLIC_CONVEX_URL" \
  --build-arg NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="$NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY" \
  --build-arg NEXT_PUBLIC_UNSPLASH_ACCESS_KEY="$NEXT_PUBLIC_UNSPLASH_ACCESS_KEY" \
  .

docker run --rm -p 3000:3000 --env-file .env.local ivent-app:latest
```

`--env-file .env.local` supplies the runtime secrets (`CLERK_SECRET_KEY`,
`CLOD_API_KEY`, `SITE_URL`, …). In PowerShell, replace the `source` step by
reading the file and setting the variables manually, or pass literal values to
`--build-arg`.

Then open http://localhost:3000. Without the build args the app still starts,
but sign-in and Convex data will not work.

Troubleshooting: if `npm ci` fails inside the build because `package.json` and
`package-lock.json` are out of sync, run `npm install` locally to regenerate the
lock file, commit it, and rebuild.

### Docker + Kubernetes (no Docker Desktop needed)

The image is built in the cloud by GitHub Actions
(`.github/workflows/docker.yml`) on every push to `main` and pushed to
`ghcr.io/kenule500/ivent`. Kubernetes manifests live in `k8s/`.

One-time GitHub setup (repo → Settings → Secrets and variables → Actions).
Use the same values as in your `.env.local`:

| Kind | Name | Value |
| --- | --- | --- |
| Variable | `NEXT_PUBLIC_CONVEX_URL` | `https://adjoining-hawk-389.convex.cloud` |
| Secret | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| Secret | `NEXT_PUBLIC_UNSPLASH_ACCESS_KEY` | Unsplash access key |

`NEXT_PUBLIC_*` values are inlined at build time, so they are passed as Docker
build args — changing them requires a rebuild. After the first successful
workflow run, make the GHCR package public (GitHub profile → Packages → ivent →
Package settings → Change visibility) so the cluster can pull it without a
registry secret.

Deploying into a free browser sandbox such as
[Killercoda](https://killercoda.com/playgrounds) (Kubernetes playground):

```bash
git clone https://github.com/kenule500/Ivent.git && cd Ivent

# Create the secret from the template and fill in real values (never committed).
# Use CLERK_SECRET_KEY and CLOD_API_KEY from your .env.local.
cp k8s/secret.example.yaml k8s/secret.yaml
vi k8s/secret.yaml   # CLERK_SECRET_KEY, CLOD_API_KEY

kubectl apply -f k8s/secret.yaml
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml

kubectl get pods -w   # wait until both replicas are Ready
```

The service is a NodePort on `30080`. In Killercoda use the "Traffic / Ports"
panel to expose port 30080, or `curl http://localhost:30080` from the sandbox
terminal. Set `SITE_URL` in `k8s/configmap.yaml` to the URL the app is actually
reachable at.

Useful `kubectl` commands once deployed:

```bash
kubectl get pods,svc                  # overview of pods and the service
kubectl logs -l app=ivent --tail=50   # app logs from both replicas
kubectl port-forward svc/ivent 8080:80  # then open http://localhost:8080
kubectl rollout restart deployment/ivent  # re-pull :latest after a new CI build
kubectl scale deployment/ivent --replicas=3
kubectl delete -f k8s/                # tear everything down
```

After changing `k8s/configmap.yaml` or `k8s/secret.yaml`, re-apply the file and
run `kubectl rollout restart deployment/ivent` — pods only pick up new values
on restart.

Notes:

- Convex and Clerk stay hosted — the cluster only runs the Next.js frontend, so
  the Convex deployment env vars (Mailtrap SMTP etc.) are unchanged.
- Sandbox sessions are ephemeral: everything disappears when the session ends;
  re-apply the manifests in a new session.
- On a cloud cluster, switch `k8s/service.yaml` to `type: LoadBalancer` or put
  an Ingress in front instead of the NodePort.
