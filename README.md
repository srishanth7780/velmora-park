# Velmora Park — 3D Interactive Stadium Ticketing Engine

Production-grade full-stack MERN + Three.js (`@react-three/fiber` + `@react-three/drei`) stadium ticketing platform featuring full 3D bowl exploration, GPU-instanced 3D section seat grids, 360° eye-level **"View From Your Seat" POV**, ACID seat holds & idempotent checkout, streaming 50,000+ seat CSV/NDJSON ETL ingestion, MongoDB Aggregation analytics, and HMAC-SHA256 QR e-ticket verification.

## Tech Stack
- **Frontend (`/client`)**: React 19, Vite 6, Tailwind CSS v4, React Router v7, Axios (silent 401 refresh queue + automatic `Idempotency-Key`), Three.js, React Three Fiber v9, Drei v10, Lucide React, QRCode.
- **Backend (`/server`)**: Node.js 22+ LTS, Express 5, Mongoose 9, Zod validation, Winston daily-rotating logs + Morgan HTTP logging, Multer disk storage, `stream/promises` ETL pipeline (`csv-parse` + backpressure `bulkWrite`), PDFKit + QRCode async e-ticket generator, Swagger OpenAPI UI (`/api/docs`).

## Quick Start (3 Steps)

### Prerequisites
- **Node.js v20.19+ or v22+ LTS**
- **MongoDB**: Either Docker Desktop (recommended — launches a single-node Replica Set `rs0` automatically for full multi-document ACID transactions), local MongoDB, or a free MongoDB Atlas connection string.

### 1. Start MongoDB & Configure Environment
**Option A — Docker (Recommended for full ACID Replica Set transactions):**
```bash
docker compose up -d
cp server/.env.example server/.env
```

**Option B — Existing Local Standalone MongoDB or Atlas:**
```bash
cp server/.env.example server/.env
```
If using a standalone local MongoDB without Docker, edit `server/.env` and set:
```env
MONGODB_URI=mongodb://127.0.0.1:27017/velmora_park
```
*(The backend automatically detects replica-set vs standalone topology: full `session.withTransaction()` with WriteConflict retry runs on replica sets/Atlas, and an atomic conditional-update fallback protects standalone local instances.)*

### 2. Install Dependencies & Seed Velmora Park
```bash
npm run install:all
npm run seed
```
`npm run seed` populates **Velmora Park**, 24 3D stadium sections (including **Section 110 Kestrel Corner** and **Section 113 Kestrel Stand · Row H · Seat 15**), ~4,500 interactive 3D seats, the flagship match **Velmora City v Greenhaven (13 Mar 2027 · 15:00 UTC)**, realistic historical orders/tickets, demo role accounts, a **10,000-seat sample CSV** (`server/sample-data/velmora-10000-seats.csv`), and a **3D `.glb` asset** (`server/sample-data/velmora-preview.glb`).

### 3. Run Locally
Open two terminals in the project root:

**Terminal 1 — Backend API (`http://localhost:5000`):**
```bash
npm run dev:server
```

**Terminal 2 — Frontend (`http://localhost:5173`):**
```bash
npm run dev:client
```

### Deploy with Vercel Services
The root `vercel.json` defines two services: the Vite client handles all non-API paths, while the Express server handles `/api/*`. The browser calls the API through the same public origin (`/api/v1`), so no service binding is needed.

Configure these environment variables for the Vercel project:
- `MONGODB_URI`
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `QR_HMAC_SECRET`
- `COOKIE_SECURE=true`

Vercel deployment hostnames are added to the server's CORS allowlist automatically. If you use a custom domain, add its origin to `CORS_ORIGINS`.

Open:
- **3D Ticketing Engine**: `http://localhost:5173`
- **Swagger OpenAPI Docs**: `http://localhost:5000/api/docs`
- **Health Diagnostics**: `http://localhost:5000/api/v1/health`

## Seeded Demo Accounts (Also Available as 1-Click Buttons on `/auth`)
| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@velmora.park` | `Admin@2027!` | Full Venue Ops, Streaming ETL, Analytics, QR Scanner, Audit Logs |
| **Venue Manager** | `manager@velmora.park` | `Manager@2027!` | Events CRUD, Streaming ETL, Box-Office Analytics, Exports |
| **Gate Staff** | `gate@velmora.park` | `Gate@2027!` | Turnstile HMAC-SHA256 QR Ticket Scanner |
| **Fan** | `fan@velmora.park` | `Fan@2027!` | 3D Booking, 10-min Seat Holds, Checkout, PDF E-Tickets, Refunds |

## Automated Pillar & Concurrency Verification
With the server running (`npm run dev:server`), run the full automated verification script (tests refresh-token reuse detection, `$facet` 3D overview, **simultaneous 2-fan double-booking race prevention**, idempotent checkout replay, gate QR verification, atomic refund, 10,000-seat streaming CSV ETL, cursor sales export, HTTP 206 byte-range `.glb` streaming, and Audit Logs):
```bash
npm run verify:api
```
You can also import `scripts/Velmora-Park.postman_collection.json` directly into Postman.
