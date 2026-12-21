# Amanah — Good food. A shared trust.

**Amanah** is a surplus food rescue platform built for **Lahore, Pakistan**, connecting **Food Donors** (restaurants, caterers, event venues, households) with **Verified Welfare Organizations** and their **Field Volunteers** so surplus meals reach families instead of landfills.

---

## Platform Architecture

Amanah runs as a **three-app monorepo**:

| App | Folder | Audience | Purpose |
|---|---|---|---|
| **Backend REST API** | [`api/`](./api/README.md) | Mobile & Web | Express v5 + Drizzle ORM + PostgreSQL API, JWT auth, and ImageKit CDN uploads |
| **Mobile App** | `mobile/` | **Donors** & **Volunteers** | Donors register, sign in, and post/edit/delete food surplus with photos; Volunteers log in to browse & claim available food |
| **Organization Web Portal** | `web/` | **Welfare Organizations** | Next.js 16 dashboard where organizations register, verify, create/suspend/remove volunteer accounts, and monitor claimed & available food |

```mermaid
flowchart TD
    subgraph Mobile["Mobile App (Expo React Native)"]
        DUI["Donor Flow\nRegister · Login · Post/Edit/Delete Surplus"]
        VUI["Volunteer Flow\nLogin Only · Browse & Claim Surplus"]
    end

    subgraph Web["Organization Web Portal (Next.js 16)"]
        OUI["Organization Dashboard\nRegister · Verify Org · Create/Manage Volunteers · View Claims"]
    end

    subgraph Backend["Express v5 API + Socket.IO (Port 5000)"]
        ROUTES["/donors · /volunteers · /organizations · /donations"]
        SOCKET["Socket.IO\nNearby volunteer donation events"]
        MW["auth.middleware.js · upload.middleware.js (Multer 5 MB)"]
        REPO["Drizzle ORM Repositories"]
        IKSVC["ImageKit Upload Service"]
    end

    subgraph Data["PostgreSQL & Media CDN"]
        PG[("PostgreSQL\ndonors · organizations · volunteers · donations")]
        IK["ImageKit CDN"]
    end

    DUI -->|JWT + FormData/JSON| ROUTES
    VUI -->|JWT + JSON| ROUTES
    VUI -->|Authenticated Socket.IO subscription| SOCKET
    OUI -->|JWT + JSON| ROUTES
    ROUTES --> MW --> REPO --> PG
    MW --> IKSVC --> IK
```

---

## Key Features

### Mobile App (`mobile/`)
- **Food Donors (`donor`):**
  - Register & log in securely using email or phone (`POST /donors/register`, `POST /donors/login`).
  - Post surplus food listings with camera/gallery photos (`expo-image-picker`), serving count, pickup address, collection deadline presets (`+2h`, `+4h`, `+6h`), and dietary/handling notes.
  - Manage listings in the **My donations** tab — view details, edit info/photo, or delete listings.
  - Edit donor account profile (`name`, `phone`, `address`) and track contribution impact.
- **Organization Volunteers (`volunteer`):**
  - **Login-only on mobile** using credentials issued by their organization from the web dashboard (no public volunteer self-registration).
  - Browse available food surplus within 5 km of the volunteer's recorded location.
  - Claim available donations for their distributing organization (`PATCH /donations/:id`) and confirm collection & community distribution.
  - Pending/suspended volunteers are blocked from claiming until activated by their organization.

### Organization Web Dashboard (`web/`)
- Register and sign in as a welfare organization (`POST /organizations/register`, `POST /organizations/login`).
- Complete organization verification (`PATCH /organizations/:id/verify`).
- **Issue & manage volunteer accounts** (`POST /volunteers/register`, `GET /volunteers`, `PATCH /volunteers/:id/verify`, `DELETE /volunteers/:id`) so volunteers can immediately log in on the mobile app.
- Monitor **Claimed Donations** across the organization and inspect the live **Available Surplus** feed.
- Edit organization details (`name`, `phone`, `address`, `registrationNumber`).

---

## Live Donations & Nearby Matching

Live donation delivery and nearby feed filtering are implemented for the volunteer mobile app:

- **Live donation updates:** After an available donation is created, the API emits `donation:new` only to connected, verified, unblocked volunteers whose recorded location is no more than six hours old and is within 5 km of the donation coordinates. The mobile app listens for the event and refreshes the REST feed on receipt and reconnect.
- **5 km donation feed:** For volunteer requests, `GET /donations` returns only available donations within 5 km of that volunteer's recorded coordinates. Other roles continue to receive the general donation feed.
- If a volunteer has no recorded coordinates, the feed request returns an error asking them to enable location and retry. The mobile app records location before its initial feed load.

At present, donation coordinates are captured from the donor device's current location and may not represent the actual pickup point. Handling denied volunteer location and applying the coordinate schema changes to deployment databases also remain necessary.

See [api/README.md](./api/README.md) and [mobile/README.md](./mobile/README.md) for implementation notes.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Mobile** | React Native `0.88` · Expo `~58` · `expo-router` · `expo-image-picker` · `expo-location` · `expo-secure-store` · Axios · TypeScript |
| **Web Portal** | Next.js `16.5` (App Router) · React `19.3` · Tailwind CSS `v4` |
| **Backend API** | Node.js (ESM) · Express `v5` · Socket.IO · `jsonwebtoken` · `bcrypt` |
| **Database & ORM** | PostgreSQL (`pg`) · Drizzle ORM + `drizzle-kit` |
| **Image Uploads** | Multer (`memoryStorage`, max 5 MB, `image/*`) → `@imagekit/nodejs` CDN |

---

## Repository Structure

```text
amanah/
├── README.md                          # Project overview & setup guide (this file)
├── api/                               # Express + Drizzle PostgreSQL REST API
│   ├── README.md                      # Complete API documentation & endpoint reference
│   ├── index.js
│   ├── drizzle.config.js
│   └── src/
│       ├── app.js
│       ├── db/
│       │   ├── index.js
│       │   └── schema/                # donor.js, organization.js, volunteer.js, donations.js
│       ├── lib/                         # Account and location helpers
│       ├── middlewares/               # auth.middleware.js, upload.middleware.js
│       ├── repositories/              # donor, organization, volunteer, donations queries
│       ├── controllers/               # donor, organization, volunteer, donations controllers
│       ├── routes/                    # /donors, /organizations, /volunteers, /donations
│       ├── socket/                    # Authenticated Socket.IO server and handlers
│       └── services/                  # ImageKit uploads and nearby volunteer notifications
│
├── web/                               # Next.js Organization Portal
│   ├── app/
│   │   ├── globals.css
│   │   ├── layout.js
│   │   └── page.js                    # Auth gate -> OrgAuthCard / OrgDashboard
│   ├── components/
│   │   ├── OrgAuthCard.jsx            # Organization login & registration
│   │   └── OrgDashboard.jsx           # Volunteers CRUD, claims, surplus feed & org profile
│   └── lib/api.js                     # Fetch client for /organizations, /volunteers, /donations
│
└── mobile/                            # Expo React Native App (Donors & Volunteers)
    └── src/
        ├── app/
        │   ├── _layout.tsx
        │   └── index.tsx              # Auth gate + Donor/Volunteer screen router
        ├── components/
        │   ├── AmanahHeader.tsx
        │   ├── BottomNavBar.tsx
        │   └── screens/               # Login, Register (Donor), DonorHome, ShareSurplus, DonationsList, NearbyRescues, RescueDetails, ActiveRescue, Impact, Profile
        ├── context/AppContext.tsx      # Auth state, SecureStore session, donations/myDonations sync
        ├── lib/api.ts                 # Axios client (/donors, /volunteers, /donations)
        ├── lib/notifications.ts       # Authenticated Socket.IO connection for volunteer events
        └── constants/theme.ts
```

---

## Getting Started

### Prerequisites

- **Node.js** v20+ (`npm` and `pnpm` for `web/`)
- **PostgreSQL** (local instance or cloud Postgres such as Neon/Supabase)
- **ImageKit** account ([imagekit.io](https://imagekit.io)) for food photo hosting
- **Expo Go** on Android/iOS (for physical-device testing)

---

### 1. Start the Backend API (`api/`)

```bash
cd api
npm install
```

Create `api/.env`:

```env
PORT=5000
DATABASE_URL=postgresql://username:password@localhost:5432/amanah
JWT_SECRET=your_super_secret_jwt_key

IMAGEKIT_PUBLIC_KEY=your_imagekit_public_key
IMAGEKIT_PRIVATE_KEY=your_imagekit_private_key
IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/your_imagekit_id
```

Push the schema to PostgreSQL and start the server:

```bash
npm run db:push
npm run dev
```

API runs at `http://localhost:5000`. See [api/README.md](./api/README.md) for full endpoint documentation.

---

### 2. Start the Organization Web Portal (`web/`)

```bash
cd web
pnpm install
```

Ensure `web/.env.local` points to your API:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
```

Start the Next.js development server:

```bash
pnpm dev
```

Open `http://localhost:3000` in your browser to register/sign in as an organization, verify your org, and create volunteer accounts.

---

### 3. Start the Mobile App (`mobile/`)

```bash
cd mobile
npm install
```

Create `mobile/.env`:

```env
# Android Emulator
EXPO_PUBLIC_API_URL=http://10.0.2.2:5000

# Physical device on same Wi-Fi
# EXPO_PUBLIC_API_URL=http://YOUR_LOCAL_IP:5000

# Physical device on another network (VS Code Port Forwarding on 5000, Visibility = Public)
# EXPO_PUBLIC_API_URL=https://your-devtunnel-5000.devtunnels.ms
```

Start Expo:

```bash
npx expo start
# Or if using a dev tunnel / after updating .env:
npx expo start --tunnel -c
```

---

## Account & Rescue Workflow

```mermaid
sequenceDiagram
    participant Org as Organization (Web)
    participant Donor as Donor (Mobile)
    participant Vol as Volunteer (Mobile)
    participant API as Express API + PostgreSQL

    Org->>API: POST /organizations/register
    Org->>API: PATCH /organizations/:id/verify
    Org->>API: POST /volunteers/register (creates volunteer credentials)

    Donor->>API: POST /donors/register
    Donor->>API: POST /donations (multipart image -> ImageKit + DB)

    Vol->>API: POST /volunteers/login
    Vol->>API: GET /donations (browse available listings)
    Vol->>API: PATCH /donations/:id { status: "claimed" }
    Org->>API: GET /donations/my (monitors claimed batch)
```

---

## Environment Variables Reference

| File | Variable | Purpose |
|---|---|---|
| `api/.env` | `PORT` | Backend listening port (default `5000`) |
| `api/.env` | `DATABASE_URL` | PostgreSQL connection URL |
| `api/.env` | `JWT_SECRET` | Secret key used to sign/verify JWT tokens |
| `api/.env` | `IMAGEKIT_PUBLIC_KEY` | ImageKit public key |
| `api/.env` | `IMAGEKIT_PRIVATE_KEY` | ImageKit private key |
| `api/.env` | `IMAGEKIT_URL_ENDPOINT` | ImageKit CDN URL endpoint |
| `web/.env.local` | `NEXT_PUBLIC_API_URL` | Backend API base URL for Next.js portal |
| `mobile/.env` | `EXPO_PUBLIC_API_URL` | Backend API base URL (no trailing slash) |

> Never commit `.env` or `.env.local` files to Git.

---

## Development Tips

- **VS Code Port Forwarding for Mobile:** When forwarding port `5000` in VS Code (`Ports` tab), right-click port `5000` and set **Port Visibility → Public**. Private ports redirect mobile HTTP requests to a GitHub auth login page instead of your Express server.
- **Clear Expo Cache After `.env` Changes:** Always restart with `npx expo start --tunnel -c` so Metro bundles the latest `EXPO_PUBLIC_API_URL`.
- **Database Schema Updates:** Run `npm run db:push` inside `api/` whenever modifying files in `api/src/db/schema/`.

---

## Roadmap

| Feature | Status |
|---|---|
| Separate `donors`, `organizations`, `volunteers`, and `donations` schemas | ✅ Implemented |
| Donor mobile signup, login, profile edit & donation CRUD + ImageKit photo upload | ✅ Implemented |
| Next.js Organization Web Portal (org registration, verification, volunteer account creation/management, claim monitoring) | ✅ Implemented |
| Volunteer login-only mobile workflow & organization-verified claiming | ✅ Implemented |
| Socket.IO event delivery to connected, eligible volunteers within 5 km | ✅ Implemented for foreground clients with recent locations |
| Filter volunteer donation feed to available donations within 5 km | ✅ Implemented |
| DSA Enhancements: feed sorting, API rate limiting, PostgreSQL B-tree indexes | 🔜 Next |
| Google Sign-In, Phone OTP & push notifications | 🔜 Future |
