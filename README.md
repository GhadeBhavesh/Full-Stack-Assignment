# Digital Heroes — Level 2 Web-to-Print Platform

A full-stack, parameter-driven Web-to-Print commerce and production platform built with **React + Vite + TypeScript + Tailwind CSS** and **Node.js + Express + TypeScript**, backed by **Supabase PostgreSQL / Auth / Storage** and **Stripe**.

## Six Product Divisions
1. **Labels & Stickers** (`DIV-01`)
2. **Race & Event Numbers** (`DIV-02`) — CSV Variable-Data Merge enabled
3. **MTB Boards** (`DIV-03`) — CSV Variable-Data Merge enabled
4. **Stamps** (`DIV-04`)
5. **Trophies** (`DIV-05`)
6. **Laser-Cut Work** (`DIV-06`)

## Key Capabilities
- **Parameter-Driven Catalogue & Pricing Engine**: Dynamic mm sizing, material/finish/mounting modifiers, volume discount tiers, and VAT calculation.
- **Fabric.js Web-to-Print Designer**: Locked printable safe-zone & bleed-area validation, text/font/color/alignment controls, image uploads, layers, undo/redo, zoom, and PNG export.
- **Proof Versioning & Approval Gate**: Versioned proofs (`v1`, `v2`, `v3`), customer revision requests, and approval audit logs. Production files remain locked until proof approval.
- **Server-Side 300 DPI Print-File Engine**: Automated PDF (with bleed & crop marks) and PNG generation organized under `OrderID_ProductType_Date_Output`.
- **CSV Variable-Data Merge**: Upload participant/asset CSVs, map columns to placeholders with shrink-to-fit text rules, and download a ZIP of per-row PDFs & PNGs.
- **Customer & Admin Consoles**: Role-protected dashboards, one-click reorder, Xero-ready invoice payloads, production pipeline (`QUOTE → ORDER → ARTWORK → PROOF → PRODUCTION → COMPLETED`), and live analytics.

## Local Development Setup

### 1. Install Dependencies
```bash
npm install
npm install --prefix frontend
npm install --prefix backend
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your Supabase and Stripe test credentials.
> Note: For immediate local evaluation without external keys, the backend automatically initializes a persistent local JSON store (`backend/storage/local-db.json`) and Stripe test-mode simulation.

### 3. Run Database Migrations (Supabase)
Run the SQL files in `supabase/migrations/` in order inside your Supabase SQL Editor:
1. `001_initial_schema.sql` (25 relational tables, foreign keys, indexes)
2. `002_rls_policies.sql` (Row Level Security policies & `is_admin()` helper)
3. `003_seed_data.sql` (Roles & 6 product divisions)

### 4. Start Development Servers
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000/api`

### 5. Demo Accounts
- **Customer**: `customer@digitalheroes.co.in` / `Customer123!`
- **Administrator**: `admin@digitalheroes.co.in` / `Admin123!`

## Running Automated Tests
```bash
npm test
```

## Deployment
- **Frontend (Vercel)**: Deploy `frontend/` using `frontend/vercel.json` for SPA routing and set `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_STRIPE_PUBLISHABLE_KEY`.
- **Backend (Render / Railway / Fly.io)**: Build with `npm run build --prefix backend` and start with `npm start --prefix backend`. Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, and `JWT_SECRET`.
