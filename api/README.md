# Amanah API

REST API backend for the **Amanah** surplus food rescue platform. Built with **Node.js (ESM)**, **Express v5**, **Drizzle ORM**, **PostgreSQL**, **JWT** authentication, and **Multer + ImageKit CDN** for image uploads.

---

## Tech Stack

| Component | Package / Technology |
|---|---|
| **Runtime** | Node.js (ES Modules) |
| **Framework** | Express `^5.3.0` |
| **ORM** | Drizzle ORM `drizzle-orm` + `drizzle-kit` |
| **Database** | PostgreSQL (`pg`) |
| **Authentication** | `jsonwebtoken` + `bcrypt` |
| **File Upload** | `multer` (in-memory, max 5 MB, `image/*` only) |
| **Image CDN** | `@imagekit/nodejs` |

---

## Project Structure

```text
api/
├── index.js                              # Entry point — starts HTTP server on PORT (default 5000)
├── drizzle.config.js                     # Drizzle Kit schema & connection config
├── package.json
└── src/
    ├── app.js                            # Express app, CORS, double-slash normalization, route mounts
    ├── db/
    │   ├── index.js                      # PostgreSQL Drizzle instance
    │   └── schema/
    │       ├── donor.js                  # donors table
    │       ├── organization.js           # organizations table
    │       ├── volunteer.js              # volunteers table (FK -> organizations.id)
    │       └── donations.js              # donations table (FK -> donors.id, volunteers.id)
    ├── lib/
    │   └── account.helper.js             # Shared auth/profile factories, invite code, token & formatting helpers
    ├── middlewares/
    │   ├── auth.middleware.js            # JWT verification + live account lookup per role
    │   └── upload.middleware.js          # Multer memoryStorage wrapper (5 MB limit, image MIME check)
    ├── repositories/
    │   ├── donor.repo.js                 # Donor DB queries
    │   ├── organization.repo.js          # Organization DB queries
    │   ├── volunteer.repo.js             # Volunteer DB queries
    │   └── donations.repo.js             # Donation CRUD & joined donor/volunteer/org queries
    ├── controllers/
    │   ├── donor.controller.js           # Donor register, login, profile
    │   ├── organization.controller.js    # Organization register, login, list, verify, profile
    │   ├── volunteer.controller.js       # Org-managed volunteer creation/verification + volunteer auth
    │   └── donations.controller.js       # Donation CRUD, claim workflow & ImageKit upload
    ├── routes/
    │   ├── donor.route.js                # /donors/*
    │   ├── organization.route.js         # /organizations/*
    │   ├── volunteer.route.js            # /volunteers/*
    │   └── donations.route.js            # /donations/*
    └── services/
        └── imageUpload.service.js        # Base64 buffer upload to ImageKit CDN
```

---

## Environment Variables & Setup

Create `api/.env`:

```env
PORT=5000
DATABASE_URL=postgresql://username:password@localhost:5432/amanah
JWT_SECRET=your_super_secret_jwt_key

IMAGEKIT_PUBLIC_KEY=your_imagekit_public_key
IMAGEKIT_PRIVATE_KEY=your_imagekit_private_key
IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/your_imagekit_id
```

Install dependencies, push the Drizzle schema, and start the dev server:

```bash
cd api
npm install
npm run db:push
npm run dev
```

Default base URL: `http://localhost:5000`

### Available Scripts

| Script | Command | Purpose |
|---|---|---|
| `npm run dev` | `node --watch index.js` | Development server with file watch reload |
| `npm run db:push` | `drizzle-kit push` | Push Drizzle schema directly to PostgreSQL |
| `npm run db:generate` | `drizzle-kit generate` | Generate SQL migration files |
| `npm run db:migrate` | `drizzle-kit migrate` | Run generated SQL migrations |
| `npm run db:studio` | `drizzle-kit studio` | Open Drizzle Studio DB browser |

---

## Authentication & Role Model

Amanah separates accounts into **three independent database tables** with role-scoped JWT tokens (`{ id, role }`, 1-day expiry):

1. **`donor`** (`donors` table) — Food donors (restaurants, caterers, households). Registers & logs in via the mobile app. Has no organization association.
2. **`organization`** (`organizations` table) — Registered welfare/relief organizations (e.g., community kitchens, foundations). Registers & logs in via the web dashboard (`web/`). Must be verified (`isVerified: true`) before creating volunteers or having volunteers claim food.
3. **`volunteer`** (`volunteers` table) — Field volunteers belonging to a specific organization (`organizationId NOT NULL`). **Cannot self-register publicly**; accounts are created and managed by their organization via `/volunteers/register`, and volunteers log in through the mobile app.

### Request Headers

Protected routes require:

```http
Authorization: Bearer <jwt_token>
```

On every authenticated request, `authenticateUser` (`src/middlewares/auth.middleware.js`) verifies the token signature, loads the live record from `donors`, `volunteers`, or `organizations`, rejects blocked accounts (`403`), and populates `req.user`:

```js
req.user = {
  id,
  role,            // "donor" | "volunteer" | "organization"
  name,
  isVerified,      // true for donors; boolean for volunteer / organization
  organizationId,  // org id for volunteer & organization; null for donor
  organization,    // organization record (or null)
}
```

---

## Database Schema

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ VOLUNTEERS : "has verified team"
    DONORS ||--o{ DONATIONS : "posts surplus"
    VOLUNTEERS ||--o{ DONATIONS : "claims for org"

    DONORS {
        int id PK
        varchar name
        varchar email UK
        varchar phone UK
        varchar password
        varchar address
        boolean isBlocked
    }

    ORGANIZATIONS {
        int id PK
        varchar name
        varchar email UK
        varchar phone UK
        varchar password
        varchar address
        varchar registrationNumber
        varchar inviteCode UK
        boolean isVerified
        boolean isBlocked
    }

    VOLUNTEERS {
        int id PK
        varchar name
        varchar email UK
        varchar phone UK
        varchar password
        varchar address
        int organizationId FK
        boolean isVerified
        boolean isBlocked
    }

    DONATIONS {
        int id PK
        int donorId FK
        varchar imageUrl
        varchar title
        int amount
        varchar pickupLocation
        timestamp collectBy
        varchar notes
        enum status
        int claimedBy FK
    }
```

- **`donation_status` enum:** `"available" | "claimed" | "expired"`

---

## API Reference

> Base URL: `http://localhost:5000` (all duplicate slashes in paths are normalized automatically).

### 1. Donors (`/donors`)

| Method | Path | Auth | Role | Description |
|---|---|---|---|---|
| `POST` | `/donors/register` | Public | — | Register a new donor account |
| `POST` | `/donors/login` | Public | — | Log in as a donor (email or phone) |
| `GET` | `/donors/me` | Bearer JWT | `donor` | Fetch authenticated donor profile |
| `PATCH` | `/donors/me` | Bearer JWT | `donor` | Update donor `name`, `phone`, or `address` |

#### `POST /donors/register`

**Request Body (`application/json`):**

```json
{
  "name": "Al-Noor Kitchen",
  "email": "donor@example.com",
  "phone": "03001234567",
  "address": "24 Main Blvd, Gulberg III, Lahore",
  "password": "password123"
}
```

**Success Response (`201 Created`):**

```json
{
  "message": "Donor account created successfully",
  "user": {
    "id": 1,
    "name": "Al-Noor Kitchen",
    "email": "donor@example.com",
    "phone": "03001234567",
    "address": "24 Main Blvd, Gulberg III, Lahore",
    "profilePicture": null,
    "isBlocked": false,
    "createdAt": "2026-12-04T04:00:00.000Z",
    "updatedAt": "2026-12-04T04:00:00.000Z",
    "role": "donor"
  },
  "token": "<jwt_token>"
}
```

**Errors:** `400` missing required fields or duplicate email/phone.

#### `POST /donors/login`

**Request Body:**

```json
{
  "identifier": "donor@example.com",
  "password": "password123"
}
```

*(Also accepts `email` or `phone` instead of `identifier`.)*

**Responses:** `200 OK` `{ message, user, token }` | `400` missing input | `401` invalid password | `403` blocked | `404` donor not found.

#### `GET /donors/me`

**Responses:** `200 OK` `{ message, user }` | `401` unauthenticated | `403` non-donor token | `404` not found.

#### `PATCH /donors/me`

**Request Body (any subset):**

```json
{
  "name": "Al-Noor Catering",
  "phone": "03009876543",
  "address": "18 Liberty Market, Gulberg III, Lahore"
}
```

**Responses:** `200 OK` `{ message, user }` | `400` empty field, duplicate phone, or no fields | `403` non-donor token.

---

### 2. Organizations (`/organizations`)

| Method | Path | Auth | Role | Description |
|---|---|---|---|---|
| `POST` | `/organizations/register` | Public | — | Register a new partner organization |
| `POST` | `/organizations/login` | Public | — | Log in to organization portal |
| `GET` | `/organizations` | Public | — | List verified organizations (`?all=true` for all) |
| `GET` | `/organizations/me` | Bearer JWT | `organization` | Get authenticated organization profile & `inviteCode` |
| `PATCH` | `/organizations/me` | Bearer JWT | `organization` | Update org `name`, `phone`, `address`, `registrationNumber` |
| `PATCH` | `/organizations/:id/verify` | Bearer JWT | `organization` | Set organization `isVerified` status (default `true`) |

#### `POST /organizations/register`

**Request Body (`application/json`):**

```json
{
  "name": "Al-Khidmat Community Kitchen",
  "email": "contact@alkhidmat-kitchen.org",
  "phone": "03211112223",
  "address": "12 C Block, Model Town, Lahore",
  "registrationNumber": "SWD-LHR-4821",
  "password": "password123"
}
```

**Notes:**
- `registrationNumber` is optional.
- Generates a unique `inviteCode` (e.g., `ALK-9F2A1C`) and sets `isVerified: false` initially.

**Success Response (`201 Created`):** Returns `{ message, user, organization, token }`.

#### `POST /organizations/login`

Accepts `{ identifier, password }` (or `email` / `phone` + `password`). Returns `{ message, user, token }` (`200 OK`).

#### `GET /organizations`

Query parameter: `?all=true` returns all organizations; omitted returns only `isVerified: true` organizations (`id`, `name`, `address`, `registrationNumber`, `isVerified`, `createdAt`).

#### `PATCH /organizations/:id/verify`

Must be authenticated as the matching organization (`req.user.id === id`).

**Request Body:**

```json
{
  "isVerified": true
}
```

**Responses:** `200 OK` `{ message, organization }` | `403` different organization | `404` organization not found.

---

### 3. Volunteers (`/volunteers`)

> Volunteers **cannot self-register publicly**. Only an authenticated, verified organization can create, verify, suspend, or remove volunteer accounts under its organization.

| Method | Path | Auth | Role | Description |
|---|---|---|---|---|
| `POST` | `/volunteers/register` | Bearer JWT | `organization` (verified) | Create a volunteer account linked to this org |
| `GET` | `/volunteers` | Bearer JWT | `organization` | List all volunteers belonging to this org |
| `PATCH` | `/volunteers/:volunteerId/verify` | Bearer JWT | `organization` (verified) | Activate or suspend a volunteer account |
| `DELETE` | `/volunteers/:volunteerId` | Bearer JWT | `organization` | Delete a volunteer account belonging to this org |
| `POST` | `/volunteers/login` | Public | — | Volunteer sign-in for mobile app |
| `GET` | `/volunteers/me` | Bearer JWT | `volunteer` | Get authenticated volunteer profile + linked org |
| `PATCH` | `/volunteers/me` | Bearer JWT | `volunteer` | Update volunteer `name`, `phone`, or `address` |

#### `POST /volunteers/register`

**Requires:** `Authorization: Bearer <organization_token>` where the organization has `isVerified: true`.

**Request Body:**

```json
{
  "name": "Bilal Ahmed",
  "email": "bilal@alkhidmat-kitchen.org",
  "phone": "03331234567",
  "address": "Model Town, Lahore",
  "password": "tempPassword123",
  "isVerified": true
}
```

*(Note: `isVerified` defaults to `true` when created by a verified organization; pass `false` to pre-provision as pending.)*

**Success Response (`201 Created`):**

```json
{
  "message": "Volunteer account created successfully",
  "volunteer": {
    "id": 1,
    "name": "Bilal Ahmed",
    "email": "bilal@alkhidmat-kitchen.org",
    "phone": "03331234567",
    "address": "Model Town, Lahore",
    "organizationId": 1,
    "isVerified": true,
    "isBlocked": false
  }
}
```

**Errors:** `400` missing fields or duplicate volunteer email/phone | `403` non-organization caller or unverified organization.

#### `PATCH /volunteers/:volunteerId/verify`

**Request Body:**

```json
{
  "isVerified": false
}
```

**Responses:** `200 OK` `{ message, volunteer }` | `403` not owning org or unverified org | `404` volunteer not found.

#### `DELETE /volunteers/:volunteerId`

**Responses:** `200 OK` `{ message: "Volunteer account removed successfully" }` | `403` not owning org | `404` volunteer not found.

#### `POST /volunteers/login`

**Request Body:** `{ "identifier": "bilal@alkhidmat-kitchen.org", "password": "tempPassword123" }`

**Success Response (`200 OK`):** Includes `user` with `organizationName` and nested `organization` object (`{ id, name, email, phone, address, registrationNumber, isVerified }`).

---

### 4. Donations (`/donations`)

| Method | Path | Auth | Role | Description |
|---|---|---|---|---|
| `POST` | `/donations` | Bearer JWT | `donor` | Create food donation + upload photo to ImageKit |
| `GET` | `/donations` | Bearer JWT | Any | List all donations ordered newest first |
| `GET` | `/donations/my` | Bearer JWT | Any | Role-scoped list (donor's posts / volunteer's claims / org's claims) |
| `GET` | `/donations/:id` | Bearer JWT | Any | Get a single donation by numeric ID |
| `PATCH` | `/donations/:id` | Bearer JWT | `donor` (owner) / `volunteer` (verified, claim only) | Edit donation fields/image OR claim donation |
| `DELETE` | `/donations/:id` | Bearer JWT | `donor` (owner) | Permanently delete a donation |

#### `POST /donations`

Supports `multipart/form-data` (recommended when uploading a file) or `application/json` (when passing `imageUrl`).

**Form Fields:**

| Field | Type | Required | Constraints |
|---|---|---|---|
| `image` | File (`image/*`) | ✅ (or `imageUrl`) | Max `5 MB`; MIME must start with `image/` |
| `imageUrl` | string | ✅ (if no `image` file) | Fallback URL if already hosted |
| `title` | string | ✅ | Non-empty, max `255` chars |
| `amount` | integer | ✅ | Positive integer (servings) |
| `pickupLocation` | string | Optional | Max `255` chars |
| `collectBy` | ISO-8601 date string | ✅ | Valid parseable date (`new Date(collectBy)`) |
| `notes` | string | Optional | Max `255` chars |
| `status` | string | Optional | `"available"` (default), `"claimed"`, or `"expired"` |

**Success Response (`201 Created`):**

```json
{
  "message": "Donation created successfully",
  "donation": {
    "id": 1,
    "donorId": 1,
    "imageUrl": "https://ik.imagekit.io/your_id/food-donations/food_1733290000.jpg",
    "title": "Chicken Biryani Trays",
    "amount": 120,
    "pickupLocation": "24 Main Blvd, Gulberg III, Lahore",
    "collectBy": "2026-12-04T15:00:00.000Z",
    "notes": "Packed in covered trays",
    "status": "available",
    "claimedBy": null,
    "createdAt": "2026-12-04T04:05:00.000Z",
    "updatedAt": "2026-12-04T04:05:00.000Z"
  }
}
```

**Errors:** `400` invalid image type/size > 5MB, missing fields, invalid date | `401` unauthenticated | `403` non-donor caller.

#### `GET /donations` & `GET /donations/my` & `GET /donations/:id`

Joined fields returned on each donation object:
- Donor info: `donorId`, `donorName`, `donorPhone`, `donorAddress`
- Claimer info (when claimed): `claimedBy`, `claimerName`, `claimerOrganization`, `claimerPhone`, `claimerAddress`

`GET /donations/my` scoping by caller role:
- **`donor`:** Donations created by `req.user.id`.
- **`volunteer`:** Donations claimed by `req.user.id`.
- **`organization`:** All donations claimed by volunteers belonging to `req.user.id`.

#### `PATCH /donations/:id`

Supports two distinct operations enforced by role:

1. **Donor Editing (`title`, `amount`, `pickupLocation`, `collectBy`, `notes`, optional `image` file, `status: "available" | "expired"`):**
   - Caller must be `role === "donor"` and `existing.donorId === req.user.id` (`403` otherwise).
   - Accepts `multipart/form-data` (to replace the food photo on ImageKit) or `application/json`.
2. **Volunteer Claiming (`{ "status": "claimed" }`):**
   - Caller must be `role === "volunteer"`.
   - Both the volunteer (`req.user.isVerified`) AND their organization (`req.user.organization.isVerified`) must be `true` (`403` otherwise).
   - Donation must currently be `"available"` (`409 Conflict` if already claimed/expired).
   - Sets `status = "claimed"` and `claimedBy = req.user.id`.

#### `DELETE /donations/:id`

- Caller must be `role === "donor"` and `existing.donorId === req.user.id` (`403` otherwise).
- Returns `200 OK` `{ "message": "Donation deleted successfully" }`.

---

## Image Upload Pipeline

```mermaid
flowchart LR
    Client["Client (Mobile FormData)"] -->|POST /donations or PATCH /donations/:id| Auth["authenticateUser"]
    Auth --> Multer["uploadFoodImage('image')\nmemoryStorage · 5 MB · image/*"]
    Multer -->|req.file.buffer| IKService["imageUpload.service.js\nbase64 → ImageKit SDK"]
    IKService -->|HTTPS upload| CDN["ImageKit CDN (/food-donations)"]
    CDN -->|url| Repo["Drizzle ORM → PostgreSQL"]
```

- Files are buffered strictly in RAM (`multer.memoryStorage()`), never written to local disk.
- Rejected with `400` if non-image MIME or size > `5 MB`.
- Uploaded via `@imagekit/nodejs` (`files.upload`) and stored as the CDN `imageUrl` in PostgreSQL.
