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
- **Parameter-Driven Catalogue & Pricing Engine**: Dynamic mm sizing, material/finish/mounting modifiers, volume discount tiers, VAT/tax calculation, and INR (`₹`) currency consistency across configurator, cart, checkout, and PDF invoices.
- **Cart Configuration Deduplication**: Identical product specifications merge quantities and recalculate volume discounts automatically; different dimensions/materials/designs stay separate.
- **Fabric.js Web-to-Print Designer**: Locked printable safe-zone clamping, product-specific bleed & safe-zone guides, text/font/color/alignment controls, logo/image uploads, shapes, undo/redo, zoom, layers, proof preview modal, save/update/load designs, and PNG export.
- **Proof Versioning & Approval Gate**: Versioned proofs (`v1`, `v2`, `v3`), version switcher, download proof preview, customer revision comments, and approval audit logs. Production files remain locked until proof approval.
- **Server-Side 300 DPI Print-File Engine**: Automated PDF (with bleed & trim crop marks) and 300 DPI PNG generation with output integrity validation, organized under `OrderID_ProductType_Date_Output`.
- **CSV Variable-Data Merge**: Upload participant/asset CSVs, select product templates, map columns with shrink-to-fit font sizing & horizontal tracking, detect duplicates/empty rows, and download a ZIP of per-row PDFs & PNGs.
- **Customer & Admin Consoles**: Role-protected dashboards, PDF tax invoices (`/api/orders/:id/invoice.pdf`), one-click reorder with live price recalculation, production pipeline (`QUOTE → ORDER → ARTWORK → PROOF → PRODUCTION → COMPLETED`), search & multi-filter orders, editable pricing rules, user management, archive, and live analytics.
- **Email Notifications**: Configurable Resend integration (`RESEND_API_KEY`) with non-blocking sandbox fallback and in-app notification tracking.

## API Endpoints Summary
- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/me`, `POST /api/auth/reset-password`
- **Catalogue & Pricing**: `GET /api/categories`, `GET /api/products`, `GET /api/products/:slug`, `POST /api/pricing/calculate`
- **Design & Artwork**: `GET /api/templates`, `GET /api/designs`, `GET /api/designs/:id`, `POST /api/designs`, `PUT /api/designs/:id`, `DELETE /api/designs/:id`, `POST /api/artwork/upload`
- **Orders & Invoices**: `POST /api/payments/create-intent`, `POST /api/orders/checkout`, `GET /api/orders`, `GET /api/orders/:id`, `GET /api/orders/:id/invoice.pdf`, `POST /api/orders/:id/reorder`
- **Proofs**: `GET /api/proofs`, `POST /api/proofs/:id/approve`, `POST /api/proofs/:id/revision`, `POST /api/proofs/:id/version`, `GET /api/proofs/:id/preview/:versionLabel`
- **CSV Merge**: `POST /api/csv-merge/preview`, `POST /api/csv-merge/execute`, `GET /api/csv-merge`, `GET /api/csv-merge/:jobId/download`
- **Admin**: `GET /api/admin/reports`, `GET /api/admin/orders`, `PATCH /api/admin/orders/:id/stage`, `PATCH /api/admin/orders/:id/archive`, `POST /api/admin/orders/:id/generate-files`, `GET /api/admin/production-files/:fileId/download`, `GET /api/admin/users`, `PATCH /api/admin/users/:id`, `GET /api/admin/pricing-rules`, `PUT /api/admin/pricing-rules/:id`, `GET /api/admin/audit-logs`

## Local Development Setup
```bash
npm install
npm install --prefix frontend
npm install --prefix backend
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000/api`

### Demo Accounts
- **Customer**: `customer@digitalheroes.co.in` / `Customer123!`
- **Administrator**: `admin@digitalheroes.co.in` / `Admin123!`

## Running Automated Tests
```bash
npm test
```
Tests cover unit pricing & discount thresholds, variable-data text fitting, design save/update validation, proof revision/approval gates, PDF invoice download, one-click reorder recalculation, CSV duplicate validation & ZIP output, and RBAC security isolation.

## Supabase Setup
Execute the 3 SQL migration files in order in your Supabase SQL Editor:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_policies.sql`
3. `supabase/migrations/003_seed_data.sql`
Create storage bucket `digital-heroes-assets` and configure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in your backend environment.
