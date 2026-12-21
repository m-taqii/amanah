# Amanah Organization Portal

The Next.js portal is for welfare organizations that coordinate food rescue volunteers. Organizations can register and sign in, manage volunteer accounts, inspect available surplus, and monitor their volunteers' claimed donations.

## Run Locally

Requirements: Node.js 20+ and the Amanah API running.

```bash
pnpm install
```

Create `web/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
```

Run the development server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Project Layout

- `app/page.js` — organization authentication gate and dashboard entry.
- `app/api/[...path]/route.js` — server-side proxy to the backend API.
- `components/OrgAuthCard.jsx` — organization login and registration.
- `components/OrgDashboard.jsx` — organization profile, volunteer management, available surplus, and claim monitoring.
- `lib/api.js` — browser API client; requests use the same-origin proxy.

The API sends live donation events to eligible, connected volunteers within 5 km, and the foreground volunteer mobile app refreshes its nearby feed on those events. For volunteer callers, `GET /donations` returns available donations within 5 km of their recorded location; the organization portal retains the general feed and does not use Socket.IO. See the [repository README](../README.md) and [API README](../api/README.md) for platform status.
