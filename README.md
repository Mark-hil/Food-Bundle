# Food Bundle - Student Food Delivery & Semester Food Management System

Food Bundle is a modern, full-stack web application designed to help university students (and their parents) plan, fund, split, and schedule semester food provision deliveries directly to their campus hall or hostel.

## 🚀 Features

### For Students & Parents
- **Semester Food Management System:**
  - **Hostel Pantry Fuel Gauge:** Tracks days of hostel food supply remaining, effective daily meal cost, and estimated monthly savings vs. daily campus buying.
  - **3-Phase Semester Roadmap:** Guides restocks across **Phase 1: Resumption**, **Phase 2: Mid-Semester Refill**, and **Phase 3: Exam Week Brain-Fuel**.
  - **3-Drop Semester Subscriptions:** Pre-paid 3-drop plans offering **10% off food + 100% Free Delivery** across all 3 semester drops, with self-service next-drop date scheduling.
- **"Ask Parent / Sponsor to Pay":** Enter a parent or guardian's phone number to send a clickable Mobile Money payment link straight via **Direct SMS (Arkesel)** or **WhatsApp**, opening a personalized **No-Login Sponsor Payment Portal** (`/payment?order=<id>&sponsor=true`).
- **Roommate Split / Co-Buy Calculator:** Toggle between **Solo**, **2x**, **3x**, or **4x Roommates** on the catalog and checkout to calculate per-person costs and share the breakdown with roommates.
- **Guest Checkout:** Fast, frictionless ordering at `/guest-checkout` (no account creation or email required) for parents, sponsors, and walk-in buyers.
- **Campus Ambassador & Referral Program:** Self-service referral codes, tiered cash commissions, instant zero-minimum **Store Credit** conversion into loyalty points, milestone freebies, and VIP free delivery perks.
- **Real-Time Tracking & Loyalty:** Track delivery timelines, reveal your 4-digit Delivery Pickup PIN upon payment confirmation, earn loyalty points, and manage support tickets.
- **PWA Ready:** Installable on Android, iOS, and desktop with Workbox offline caching and service worker support.

### For Administrators & Operations (`super_admin`, `admin`, `packer`, `support`)
- **Dashboard Overview:** Monitor live metrics (orders, verified revenue, active students, delivery KPIs).
- **Inventory & Bundle Margin Engine:** Manage wholesale unit costs and build bundles with the built-in Paystack fee and profit margin calculator.
- **Order & Subscription Dispatch:** Track orders, update fulfilment stages, verify customer Pickup PINs, and execute **1-Click Pre-Paid Drop Dispatch** (`Drop 2 of 3`, `Drop 3 of 3`) for active Semester Subscriptions.
- **Delivery Zones & Scheduling:** Configure multi-city campus delivery hubs (`delivery_zones` across KNUST, Legon, UPSA, ATU, UENR, and Nationwide VIP/STC parcels) and delivery time windows.
- **Ambassadors & Promo Engine:** Manage discount codes, ambassador payouts, milestone tiers, and system settings.
- **Admin Push Alerts:** Real-time browser Web Push notifications for newly placed orders.

### For Drivers (`driver`)
- **Driver Dashboard:** Mobile-optimized view to claim and deliver assigned campus and guest orders using strict **4-digit Pickup PIN** verification and instant SMS updates.

## 🏗 Architecture

Food Bundle is built on a **Serverless (Backend-as-a-Service)** architecture, eliminating the cost and maintenance of an idle 24/7 backend server:

- **Frontend (React / Vite PWA):** Handles responsive UI, client routing, role-based dashboards, and direct Supabase RPC/table queries for non-sensitive workflows.
- **Database & Security (Supabase PostgreSQL):** Enforces data isolation with **Row Level Security (RLS)** and atomic `SECURITY DEFINER` RPCs so students, drivers, sponsors, and staff only access authorized records.
- **Backend Edge Logic (Supabase Edge Functions):** Privileged operations—Paystack transaction initialization/verification, signed webhooks, Arkesel SMS delivery, Resend transactional email, and Web Push—execute in globally distributed Deno Edge Functions.

## 🔒 Security & Data Model

- **Server-Side Payment Verification:** Paystack amounts, `GHS` currency, and `metadata.orderId` are strictly verified server-side against authoritative DB totals with replay-reference protection before confirming any order or revealing a delivery `pickup_pin`.
- **Restricted PII & RPCs:** Direct anonymous reads on `guest_orders` and `promo_codes` are locked down; guest checkouts, sponsor links, and promo validation route through hardened `SECURITY DEFINER` RPCs (`place_order`, `create_guest_order`, `get_guest_order_by_id`, `get_order_for_sponsor_payment`, `validate_promo_code`, `get_my_referral_summary`).
- **Locked Referral & Subscription Integrity:** Prevents self-referrals, `referral_code` overwrites, and client-side subscription quantity or freebie manipulation.
- **Authenticated Notification Relays:** `send-sms` requires valid Supabase JWT auth + order/bundle ownership checks for guardian sponsor SMS and staff/internal authorization for status updates; `send-push` enforces service-role/webhook secret verification; `send-contact-email` enforces strict validation and CRLF header protection.

## 🛠 Tech Stack

- **Frontend Framework:** React 18 with TypeScript
- **Build Tool & PWA:** Vite 8, `vite-plugin-pwa`, Workbox
- **Styling & Charts:** Tailwind CSS, PostCSS, Lucide React, Recharts
- **Backend & Database:** Supabase (PostgreSQL, Auth, RLS, Edge Functions, Storage)
- **Payments & Messaging:** Paystack (Mobile Money & Card), Arkesel SMS API, Resend Email API, Web Push (`web-push` VAPID)
- **Analytics & SEO:** Vercel Analytics, React Helmet Async

## ⚙️ Getting Started

### Prerequisites
- Node.js (v18 or higher recommended)
- npm
- A [Supabase](https://supabase.com) project and CLI

### Installation

1. **Navigate to the project directory:**
   ```bash
   cd "food bundle"
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Environment Setup:**
   Create a `.env` file in the project root:
   ```env
   VITE_SUPABASE_URL=your_supabase_project_url
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   VITE_VAPID_PUBLIC_KEY=your_vapid_public_key
   ```

4. **Database Setup:**
   Push local database migrations to your Supabase project:
   ```bash
   npm run db:push
   ```

5. **Start the development server:**
   ```bash
   npm run dev
   ```
   The application will be available at `http://localhost:5173`.

## ⚡ Supabase Edge Functions

The project uses 5 Supabase Edge Functions under `supabase/functions/`:
- `paystack-payment` — Initializes Paystack checkouts with authoritative DB amounts and verifies completed transactions + server-side SMS confirmation.
- `paystack-webhook` — Processes HMAC-SHA512 signed Paystack `charge.success` webhooks, confirms orders atomically, triggers SMS, and sends Resend email receipts.
- `send-sms` — Dispatches Arkesel SMS notifications for order lifecycle events and authenticated Parent/Guardian sponsor payment requests (with TinyURL/`is.gd` link shortening and Ghana telco filter compliance).
- `send-push` — Sends VAPID Web Push alerts to authenticated administrators on new orders.
- `send-contact-email` — Validates and relays support/contact inquiries to `support@food-bundle.com` via Resend.

### Required Edge Function Secrets
Configure these secrets in Supabase (`supabase secrets set ...`):
- `PAYSTACK_SECRET_KEY`
- `ARKESEL_API_KEY`
- `ARKESEL_SENDER_ID` (defaults to `FoodBundle`)
- `ADMIN_PHONE`
- `RESEND_API_KEY`
- `VAPID_PUBLIC_KEY` (or `VITE_VAPID_PUBLIC_KEY`) & `VAPID_PRIVATE_KEY`
- `WEBHOOK_SECRET` (optional custom header secret for DB webhooks calling `send-push`/`send-sms`)

### Local Development & Deployment
To serve edge functions locally:
```bash
npx supabase functions serve
```

Deploy all 5 functions (each enforces JWT, HMAC-SHA512, or service-role/webhook-secret verification inside the function handler):
```bash
npx supabase functions deploy paystack-payment paystack-webhook send-sms send-push send-contact-email --no-verify-jwt
```

## 📂 Project Structure

```text
src/
├── components/   # Reusable UI components (Navbar, Footer, Layouts, etc.)
├── contexts/     # React Context providers (AuthContext)
├── lib/          # Supabase client, SMS helpers, push utilities, navigation
├── pages/        # Application pages grouped by role/feature
│   ├── account/  # User profile & account management
│   ├── admin/    # Admin & packer operations dashboards
│   ├── auth/     # Authentication pages (Login, Register, Password Reset)
│   ├── dashboard/# Student dashboard (Overview, Tracking, Subscriptions, Referrals)
│   ├── driver/   # Delivery driver PIN verification & dispatch dashboard
│   ├── payment/  # Payment & Paystack verification pages
│   ├── public/   # Informational pages (Home, About, FAQ, Contact, Legal)
│   └── support/  # Help center and ticketing system
├── App.tsx       # Application routing & role guards
├── main.tsx      # Entry point
└── index.css     # Global Tailwind styles

supabase/
├── functions/    # 5 Deno Edge Functions (Paystack, SMS, Push, Contact Email)
└── migrations/   # PostgreSQL schema, RLS policies, triggers & RPCs
```

## 📜 Scripts

- `npm run dev`: Starts the Vite development server (`http://localhost:5173`).
- `npm run build`: Builds the production client bundle and PWA service worker.
- `npm run preview`: Locally previews the production build.
- `npm run lint`: Runs ESLint to check code quality.
- `npm run typecheck`: Runs TypeScript type checking (`tsc --noEmit`).
- `npm run db:push`: Pushes local Supabase migrations to the remote database.
