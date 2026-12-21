# Mãos de Seda

Full-stack web application for scheduling, organizing, and communicating nail, manicure, and pedicure appointments.

- **UI Language:** Brazilian Portuguese (`pt-BR`)
- **Code & Documentation:** English
- **Stack:** Node.js (>= 20) + Express, PostgreSQL + Drizzle ORM, React + TypeScript (strict) + Vite + TanStack Query

## Local Development

### 1. Prerequisites
- Node.js >= 20
- PostgreSQL 18 (or Docker)

### 2. Environment Setup
```bash
cp .env.example .env
```

### 3. Install Dependencies
```bash
npm install
npm --prefix web install
```

### 4. Run Database Migrations
```bash
npm run db:migrate
```

### 5. Start Development Servers
In two terminals:
```bash
# Terminal 1: Backend API
npm run dev

# Terminal 2: Frontend Vite dev server (proxies /api and /healthz to :3000)
npm --prefix web run dev
```

## Running with Docker Compose

```bash
docker compose up --build
```
The app will be available at `http://localhost:3000`.

## Testing

- **Backend API & Unit tests (PGlite, no external DB required):**
  ```bash
  npm test
  ```
- **Frontend tests (Vitest + Testing Library):**
  ```bash
  npm run test:web
  ```
- **E2E Smoke tests (Playwright):**
  ```bash
  npm run build
  npm run test:e2e
  ```

## Free Deployment (Render + Neon)

1. **Neon (PostgreSQL Free):**
   - Create a project on Neon and copy the pooled connection string (`DATABASE_URL`).
   - Run migrations against Neon:
     ```bash
     DATABASE_URL="postgres://..." DATABASE_SSL=true npm run db:migrate
     ```
2. **Render (Web Service via Docker):**
   - Create a new **Web Service** connected to your repository with **Runtime: Docker**.
   - Set environment variables:
     - `NODE_ENV=production`
     - `TRUST_PROXY=1`
     - `DATABASE_URL=<your-neon-connection-string>`
     - `DATABASE_SSL=true`
     - `SESSION_SECRET=<random-64-char-hex-string>`
   - Set Health Check Path to `/healthz`.

## Features & Roles

- **Roles:**
  - `admin`: Full access — manage users/roles, services, availability, products, and all appointments/reservations.
  - `professional` (Manicure/Pedicure): Manage own availability windows, services, products, appointments, and WhatsApp reminders.
  - `client`: Browse professionals and services, book appointments within available windows, reserve products for in-salon payment, and cancel own bookings.
- **Availability Rules (`/api/availability`):** Professionals can define recurring weekly or specific-date time windows (or leave their schedule open).
- **Product Sales & Reservations (`/api/products`):** Clients can reserve products (e.g., nail polish, files) for in-salon payment with automatic stock tracking.
- **Responsive UI (`pt-BR`):** Mobile-friendly layout (`<= 640px`) and desktop dashboard.

## Local Quick-Start (No External DB)

```bash
$env:USE_PGLITE="true"; npm start
```
Seeds 3 test accounts (`admin@maosdeseda.com` / `admin1234`, `camila@maosdeseda.com` / `manicure123`, `cliente@maosdeseda.com` / `cliente123`), sample services, and sample products.

### Recent Additions (MVP+)
- **Dynamic Time-Slot Calendar (`GET /api/appointments/slots`):** Monthly green/red calendar and grouped time-slot chips (Morning / Afternoon / Evening) calculated from each professional's availability rules, existing bookings, and the selected service duration.
- **Clean Professional Booking Links (`/<professional-slug>`):** Shareable URLs per professional (e.g., `/camila-manicure`) that pre-select the professional and filter their products.
- **Profile & Brazilian WhatsApp Validation (`PATCH /api/users/me`, `PATCH /api/users/:id`, `DELETE /api/users/:id`):** Staff can update their display name and WhatsApp (validated as 10–11 digits with DDD); admins can manage team members and roles.
- **Service Packages & Media:** Services and products support descriptions, photo URLs (`imageUrl`), and package flags (`isPackage`).
