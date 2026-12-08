# Food Bundle — Business Plan

**Semester food provisions, delivered to every student's door.**

| | |
|---|---|
| **Company** | Food Bundle |
| **Sector** | Food & grocery e-commerce / last-mile delivery |
| **Location** | Kumasi (HQ, KNUST pilot), expanding to Accra & Sunyani — Ghana |
| **Stage** | Pre-launch — platform built and production-ready |
| **Funding sought** | **GH₵350,000 (≈ US$25,000) pre-seed** |
| **Contact** | +233 241 626 072 · support@food-bundle.com · https://www.food-bundle.com |
| **Date** | December 2026 |

> *Confidential. This document contains forward-looking projections based on stated assumptions. All financial figures are estimates for a pre-revenue business and are summarised in Appendix A.*

---

## 1. Executive Summary

**The problem.** At the start of every semester, hundreds of thousands of Ghanaian university students stock up on food provisions — rice, oil, sardines, spaghetti, milk, Milo, gari. Today this means a crowded trip to Kejetia, Makola or a campus shop, opaque and inconsistent prices, transport costs, and carrying heavy loads back to a hostel. Parents, who very often pay for these provisions, have no reliable way to buy and deliver them from another city.

**Our solution.** Food Bundle is a **Semester Food Management Operating System** that sells **curated provision bundles** (ALPHA GH₵500, BETA GH₵450, GAMMA GH₵420), **fully custom bundles**, and **3-Drop Semester Subscriptions (10% off food + 100% Free Delivery)**, delivered directly to the student's hall or hostel. Students track their hostel pantry days remaining, split packs across roommates, or click **"Ask Parent / Sponsor to Pay"** to send a clickable Mobile Money link straight to a parent's phone via **Direct SMS or WhatsApp**—no login required. Parents can also order independently via Guest Checkout. Every order is paid securely via Paystack, tracked in real time, and released only upon **4-digit Delivery PIN** verification.

**The opportunity.** Ghana has an estimated 600,000+ tertiary students. If each spends the price of one bundle per semester on provisions, the addressable market exceeds **GH₵500 million per year**. Our launch campuses — KNUST, University of Ghana (Legon), UPSA, ATU and UENR — represent a serviceable market of roughly **GH₵160 million per year**.

**Business model.** We earn a margin on every bundle (targeting 22% rising to 26% through bulk purchasing), plus delivery fees. Payment processing costs are passed through transparently. The platform runs on a serverless architecture with near-zero fixed technology costs.

**Why us, why now.** The full platform is already built and hardened for production: customer storefront, guest checkout, no-login Parent/Sponsor payment links (Direct SMS & WhatsApp), Hostel Pantry Fuel Gauge, 3-Drop Semester Subscriptions, Roommate Split calculator, tiered Campus Ambassador & loyalty programs, inventory management, packer and driver apps, and an admin operations suite. Food-delivery incumbents (Glovo, Bolt Food) focus on hot restaurant meals, and Jumia exited food delivery in 2023, leaving the **student provisions segment underserved**.

**Projections (base case).**

| | Year 1 | Year 2 | Year 3 |
|---|---:|---:|---:|
| Bundles sold | 1,500 | 6,000 | 15,000 |
| Revenue (GH₵) | 693,000 | 2,772,000 | 6,930,000 |
| EBITDA (GH₵) | (70,000) | 86,000 | 547,000 |

**The ask.** We are raising **GH₵350,000** to fund inventory working capital, launch marketing, and operations for a 12-month KNUST pilot and expansion into Accra. We expect to reach **EBITDA break-even in Year 2**.

---

## 2. The Problem

### 2.1 For students
- **Time and effort.** A provisions trip to a central market takes half a day, often during the busiest week of the semester.
- **Transport and carrying cost.** Taxi or trotro fares plus porter fees add GH₵30–80 per trip, and heavy items (5 kg rice bags, oil, crates of eggs) are difficult to move into hostels.
- **Price opacity.** Prices vary between sellers and change without notice; students, particularly first-years, are easily overcharged.
- **Budget pressure.** Students run out of food mid-semester with no easy, affordable way to restock.

### 2.2 For parents and guardians
- Parents frequently fund provisions but live in another city.
- Current options — sending cash (which may not be spent on food) or shipping items by bus — are unreliable and offer no visibility.

### 2.3 For the market
- Existing delivery apps are optimised for **hot meals from restaurants**, not bulk dry provisions.
- Informal WhatsApp vendors exist on campuses but offer no secure payment, no tracking and inconsistent quality.

---

## 3. Our Solution

Food Bundle makes buying semester provisions **simple, transparent and delivered**.

| Offering | Description |
|---|---|
| **Curated bundles** | Ready-made packages at clear price points — ALPHA (premium, GH₵500), BETA (popular, GH₵450), GAMMA (essential, GH₵420). |
| **Custom bundles** | Customers build their own bundle from 100+ inventory items across rice & carbs, canned proteins, breakfast cereals, milk & beverages, drinks and more. |
| **Semester Food Management & Subscriptions** | Hostel Pantry Fuel Gauge (days remaining & daily meal cost), 3-Phase Semester Roadmap (Resumption, Mid-Sem Refill, Exam Week Fuel), and pre-paid **3-Drop Semester Subscriptions (10% off food + 100% Free Delivery)**. |
| **"Ask Parent / Sponsor to Pay"** | Students enter a parent/guardian's phone number to send a **Direct SMS** (with a shortened clickable link) or **WhatsApp link** opening a no-login Mobile Money checkout displaying exact bundle staples and hostel room details. |
| **Roommate Split / Co-Buy** | Interactive **Solo / 2x / 3x / 4x Roommate** cost divider on the catalog and checkout with instant WhatsApp group sharing. |
| **Guest & parent checkout** | Frictionless ordering at `/guest-checkout` with optional email — a parent in Accra can buy provisions for a student in Kumasi in minutes. |
| **Campus & nationwide delivery** | Hall/hostel delivery in campus zones (GH₵8–15) and inter-city delivery via VIP/STC parcel stations (GH₵40). |
| **Secure payment & notifications** | Mobile Money and card via server-verified Paystack checkout, Resend email receipts, and automated Arkesel SMS status + PIN alerts. |
| **Tracking & delivery PIN** | Real-time order timeline and a 4-digit Pickup PIN unlocked only after confirmed payment to prevent mis-delivery. |
| **Campus Ambassadors & Rewards** | Tiered ambassador commissions, instant zero-minimum store-credit conversion into loyalty points, milestone freebies, and VIP free delivery. |

### Customer journey
1. **Plan & Browse** bundles on the web app (installable PWA on any phone, no app store needed) using the Semester Phase Guide and Roommate Split preview.
2. **Customise or Subscribe** — build a custom box, pick a single bundle, or lock in a 3-Drop Semester Subscription (10% off + Free Delivery); choose a campus zone and delivery date.
3. **Pay Directly or Ask Sponsor** — pay via Mobile Money/card or enter a guardian's number to send a direct SMS/WhatsApp payment link.
4. **Track** the order from *confirmed → preparing → ready → out for delivery* with live SMS updates.
5. **Receive** at the hall/hostel and verify handover using the 4-digit Pickup PIN.

---

## 4. Market Opportunity

> Enrolment figures below are approximate and will be verified against the Ghana Tertiary Education Commission (GTEC) and institutional reports before external distribution.

| Market layer | Definition | Est. students | Est. annual value* |
|---|---|---:|---:|
| **TAM** | All Ghanaian tertiary students | ~600,000 | ~GH₵540 million |
| **SAM** | Launch campuses: KNUST, UG Legon, UPSA, ATU, UENR | ~180,000 | ~GH₵162 million |
| **SOM (Year 3)** | 15,000 bundles sold | — | ~GH₵6.75 million (≈4% of SAM) |

\*Assumes one GH₵450 bundle per student per semester (two semesters per year). Many students buy more than once per semester, so this is a conservative base.

### Market drivers
- **Growing tertiary enrolment** driven by free SHS graduates entering university.
- **Mobile Money ubiquity** — digital payment is now the default for young Ghanaians.
- **Smartphone penetration** among students is near-universal.
- **Food price inflation** makes students and parents more price-conscious and receptive to transparent, bundled pricing.
- **Strong seasonality** (semester start, mid-semester restock, exam periods) creates predictable demand peaks.

---

## 5. Target Customers

| Segment | Profile | Needs | How we reach them |
|---|---|---|---|
| **Students** (primary user) | 17–26, living in halls or private hostels, budget-conscious | Convenience, fair prices, hostel delivery, funding help | Campus ambassadors, Roommate Split sharing, Hostel Pantry tracker, TikTok, Instagram, WhatsApp status |
| **Parents & guardians** (primary payer) | 40–60, working, often in a different city | Confidence the money goes to food, visibility, zero-login ease | Direct **"Ask Parent to Pay" SMS & WhatsApp links**, Guest checkout (`/guest-checkout`), church/PTA networks, Facebook |
| **Groups & institutions** | Roommates, hostel managers, student associations, NGOs/scholarship bodies | Bulk orders, invoices, scheduled delivery | Direct sales, custom bundles, volume pricing |

---

## 6. Competitive Landscape

| Alternative | Strengths | Weaknesses | Food Bundle advantage |
|---|---|---|---|
| Open markets (Kejetia, Makola, etc.) | Low prices, wide choice | Time, transport, crowds, carrying, price haggling | Delivered, fixed transparent prices |
| Campus provision shops | Close by | Higher prices, limited stock, no delivery | Better prices through bulk sourcing, delivery |
| Glovo / Bolt Food / Yango | Strong brands, rider networks | Built for hot meals; costly for bulk dry goods | Purpose-built for provisions and semester plans |
| Supermarkets (online/offline) | Trusted quality | Not student-priced, limited campus delivery | Student-focused bundles and campus logistics |
| Informal WhatsApp vendors | Personal, cheap | No secure payment, tracking or consistency | Paystack security, tracking, receipts, PIN delivery |

### Sustainable competitive advantages
1. **Semester Food Management product design** — Hostel Pantry Fuel Gauge, 3-Drop Semester Subscriptions, Roommate Split, and campus zones built around the academic calendar.
2. **Parent-as-payer frictionless flow** — direct SMS/WhatsApp "Ask Parent to Pay" payment links (no guardian login required), guest checkout, and nationwide parcel delivery capture a payer segment competitors ignore.
3. **Proprietary hardened operating platform** — integrated inventory, packing, driver, ambassador, and admin tools already built and security-audited; near-zero fixed hosting cost to expand across campuses.
4. **Network effects through ambassadors and referrals** — built-in tiered ambassador codes, store-credit conversion, milestone freebies, and loyalty points turn students into a commission sales channel.
5. **Procurement scale** — aggregated campus demand enables wholesaler and distributor pricing unavailable to individual students.

---

## 7. Business Model & Unit Economics

### 7.1 Revenue streams
1. **Product margin** on bundles and custom orders (core revenue).
2. **Delivery fees** — GH₵8–15 per campus order, GH₵40 for nationwide parcel delivery.
3. **3-Drop Semester Subscriptions** — pre-paid 3-drop plans offering **10% off food bundle costs + 100% Free Delivery** across all 3 drops (protecting unit margins while locking in upfront cash flow and full-semester retention).
4. **Future streams** — FMCG brand partnerships and sponsored products, bulk/institutional contracts, and premium express delivery.

Paystack transaction fees (1.95%) are passed through in the customer price, protecting our margin.

### 7.2 Unit economics per order (Year 1)

| Per average order | GH₵ |
|---|---:|
| Bundle price | 450.00 |
| Less: cost of goods (78%) | (351.00) |
| **Product margin** | **99.00** |
| Add: delivery fee charged | 12.00 |
| Less: rider cost | (8.00) |
| Less: packaging | (5.00) |
| **Contribution per order** | **98.00** |

### 7.3 Customer lifetime value

| Metric | Assumption / result |
|---|---:|
| Orders per active customer per semester | 1.3 |
| Semester-to-semester retention | 60% |
| Expected lifetime orders | 3.25 |
| **Lifetime value (LTV)** | **≈ GH₵318** |
| Customer acquisition cost (CAC) target | GH₵45 |
| **LTV : CAC** | **≈ 7 : 1** |
| CAC payback | First order |

Contribution per order rises to **GH₵107.50 in Year 2** and **GH₵117 in Year 3** as bulk purchasing lowers cost of goods (78% → 76% → 74%) and route batching lowers rider cost.

---

## 8. Go-to-Market Strategy

### Phase 1 — KNUST pilot (Months 1–6)
- Launch at **KNUST / Kumasi** across four delivery zones (Main Campus halls, Ayeduase/Gaza/Brunei, Kotei/Boadi, Bomso/Kentinkrono).
- Recruit **10–15 campus ambassadors** paid per referral, using the built-in referral program.
- **"Back-to-Campus" campaign** timed to semester reopening: launch promo codes, first-order discounts, hall activations.
- Partnerships with **hall JCRs, SRC and student associations** for group orders.
- Parent outreach: shareable "Send provisions to your child" links via WhatsApp.

### Phase 2 — Accra & Sunyani (Months 7–18)
- Open **Legon / UPSA / ATU** and **UENR** zones (already configured in the platform).
- Scale nationwide delivery through **VIP / STC parcel stations** for parents and smaller campuses.
- Launch **semester subscriptions** as the flagship product.

### Phase 3 — National scale (Months 19–36)
- Expand to UCC (Cape Coast), UDS (Tamale), UMaT (Tarkwa) and major technical universities.
- FMCG brand partnerships (sponsored bundles, sampling) and institutional contracts.

### Marketing mix
| Channel | Role | Share of marketing budget |
|---|---|---:|
| Campus ambassadors & referrals | Acquisition, trust | 35% |
| TikTok / Instagram / WhatsApp | Awareness, virality | 30% |
| Hall activations & sponsorships | Trial, brand | 20% |
| Promotions & loyalty rewards | Conversion, retention | 15% |

---

## 9. Operations

### 9.1 Order fulfilment flow
**Order placed & paid → admin confirms → packer assembles bundle → quality check → driver assigned → delivery with PIN confirmation → customer receipt.**

Every step is tracked in the platform with role-specific dashboards for **admins, packers, drivers and support staff**.

### 9.2 Sourcing
- Buy directly from **wholesalers and distributors** (rice, oil, canned fish, milk, beverages) and, as volume grows, negotiate manufacturer/distributor terms.
- Maintain buffer stock ahead of semester peaks; the inventory module tracks stock levels and cost per item, and bundle prices are calculated from inventory cost.

### 9.3 Packing hub
- Year 1: a small rented store/packing room near KNUST.
- Years 2–3: additional hubs in Accra and Sunyani.

### 9.4 Delivery
- Campus deliveries by contracted riders (motorbike/tricycle) on a per-delivery payout model.
- Scheduled delivery days and batching by zone keep cost per drop low.
- Inter-city orders shipped through VIP/STC parcel services for station pickup.

### 9.5 Customer support
- WhatsApp line, in-app help centre and support tickets, contact form with email follow-up.
- Clear refund policy published on the platform.

---

## 10. Technology Platform

Food Bundle's platform is **built and ready for launch** — a significant de-risking factor for investors.

| Capability | Business benefit |
|---|---|
| **Progressive Web App** (installable on Android/iOS) | No app-store fees or approval delays; works on low-end phones |
| **Serverless cloud backend** (Supabase, Vercel) | Near-zero fixed infrastructure cost; scales automatically during semester peaks |
| **Paystack integration & verified fulfillment** (Mobile Money & card) | Authoritative DB-backed amounts, `GHS` currency verification, replay-reference protection, and HMAC-SHA512 signed webhooks |
| **Role-based operations suite** (`super_admin`, `admin`, `packer`, `driver`, `support`) | One system runs procurement, packing, PIN-verified delivery, 1-click subscription drop dispatch, and support |
| **Inventory-driven pricing** with Paystack fee calculator | Protects 20–26% margins as supplier prices fluctuate |
| **Delivery zones** (multi-city, configurable fees) | New campuses launched by configuration, not development |
| **Semester planner, referrals, loyalty & Roommate Split** | Built-in Pantry Fuel Gauge, 3-Drop Semester Subscriptions, tiered Campus Ambassador engine, and store-credit conversion |
| **Authenticated SMS (Arkesel), email (Resend) & VAPID Web Push** | JWT-verified sponsor payment SMS with shortened clickable links, order lifecycle/PIN alerts, email receipts, and real-time admin push notifications |
| **Hardened database security** (RLS & `SECURITY DEFINER` RPCs) | Customer PII isolated from public reads, `pickup_pin` hidden until paid confirmation, and self-referral / price tampering prevented server-side |

---

## 11. Team

> *To be completed by the founders.*

| Name | Role | Background & responsibilities |
|---|---|---|
| [Founder Name] | Founder & CEO | [Background]. Strategy, partnerships, fundraising |
| [Name] | Co-founder & CTO | [Background]. Built the Food Bundle platform; technology and product |
| [Name] | Head of Operations | [Background]. Sourcing, packing hub, delivery network |
| [Name] | Growth Lead | [Background]. Ambassadors, marketing, campus partnerships |

**Planned hires (Year 1):** packers (2, part-time), riders (contracted), campus ambassadors (10–15, commission-based), customer support (1, part-time).

**Advisors sought:** FMCG distribution, logistics, and university student-affairs expertise.

---

## 12. Milestones & Roadmap

| Timeline | Milestone |
|---|---|
| Q1 (Months 1–3) | Company registration and compliance complete; supplier agreements signed; KNUST packing hub set up; ambassador team recruited; public launch |
| Q2 (Months 4–6) | 500 bundles sold; 300+ registered customers; first semester subscriptions |
| Q3–Q4 (Months 7–12) | 1,500 bundles cumulative; Accra (Legon/UPSA/ATU) launch; nationwide parcel delivery live |
| Year 2 | 6,000 bundles; EBITDA break-even; UENR/Sunyani hub; first FMCG brand partnership |
| Year 3 | 15,000 bundles; 5+ campuses; GH₵6.9M revenue; positioned for seed round |

---

## 13. Financial Projections

All figures in Ghana cedis (GH₵), constant prices. See **Appendix A** for assumptions.

### 13.1 Projected income statement

| GH₵ | Year 1 | Year 2 | Year 3 |
|---|---:|---:|---:|
| Bundles sold | 1,500 | 6,000 | 15,000 |
| Product revenue | 675,000 | 2,700,000 | 6,750,000 |
| Delivery revenue | 18,000 | 72,000 | 180,000 |
| **Total revenue** | **693,000** | **2,772,000** | **6,930,000** |
| Cost of goods | 526,500 | 2,052,000 | 4,995,000 |
| Rider costs | 12,000 | 45,000 | 105,000 |
| Packaging | 7,500 | 30,000 | 75,000 |
| **Gross profit** | **147,000** | **645,000** | **1,755,000** |
| Gross margin % | 21.2% | 23.3% | 25.3% |
| Total operating expenses | 217,000 | 559,000 | 1,208,000 |
| **EBITDA** | **(70,000)** | **86,000** | **547,000** |
| EBITDA margin % | -10.1% | 3.1% | 7.9% |

### 13.2 Operating expenses

| GH₵ | Year 1 | Year 2 | Year 3 |
|---|---:|---:|---:|
| Salaries & stipends | 96,000 | 240,000 | 520,000 |
| Marketing & ambassadors | 60,000 | 180,000 | 380,000 |
| Packing hub (rent, utilities) | 24,000 | 60,000 | 150,000 |
| Technology & SaaS | 12,000 | 24,000 | 48,000 |
| Admin, legal & insurance | 15,000 | 30,000 | 60,000 |
| Miscellaneous / contingency | 10,000 | 25,000 | 50,000 |
| **Total** | **217,000** | **559,000** | **1,208,000** |

### 13.3 Break-even analysis

| | Year 1 | Year 2 | Year 3 |
|---|---:|---:|---:|
| Contribution per order (GH₵) | 98.00 | 107.50 | 117.00 |
| Break-even bundles per year | 2,214 | 5,200 | 10,325 |
| Break-even bundles per month | 185 | 433 | 860 |
| Projected bundles per year | 1,500 | 6,000 | 15,000 |

Year 1 operates below break-even as the brand is established; **Year 2 volume exceeds break-even by ~15%**, and Year 3 by ~45%.

### 13.4 Cash-flow considerations
- **Seasonality:** 50–60% of annual sales are expected in the four weeks around semester reopening. Inventory must be purchased ahead of these peaks, which is the main driver of working-capital needs.
- **Fast cash conversion:** customers pay upfront via Paystack before goods are packed; settlement is typically T+1. Supplier credit terms, once negotiated, further improve cash flow.
- **Cumulative EBITDA over three years:** GH₵563,000.

---

## 14. Funding Ask & Use of Funds

We are raising **GH₵350,000 (≈ US$25,000)** in pre-seed funding (equity, convertible note or grant).

| Use of funds | % | GH₵ |
|---|---:|---:|
| Inventory working capital (semester stock float) | 35% | 122,500 |
| Marketing & campus ambassador program | 25% | 87,500 |
| Operations (packing hub, equipment, delivery set-up) | 20% | 70,000 |
| Team (core staff stipends) | 12% | 42,000 |
| Technology, compliance & registration | 5% | 17,500 |
| Contingency | 3% | 10,500 |
| **Total** | **100%** | **350,000** |

### What this funding achieves
- A **12-month runway** covering the Year 1 operating loss (GH₵70,000) plus inventory float for two semester peaks.
- Launch at KNUST and expansion into Accra.
- **1,500 bundles sold**, a proven unit-economics model, and a validated parent-payer channel — the evidence base for a seed round in Year 2.

---

## 15. Risks & Mitigation

| Risk | Impact | Mitigation |
|---|---|---|
| Food price inflation & cedi depreciation | Margin squeeze | Inventory-driven dynamic pricing; supplier contracts; bundle composition flexibility |
| Seasonal cash-flow peaks | Stock-outs or idle cash | Pre-orders and subscriptions ahead of reopening; supplier credit; working-capital reserve |
| Low initial adoption | Slower growth | Ambassador and referral incentives; launch promotions; parent-targeted marketing |
| Delivery reliability | Poor customer experience | Zone batching, scheduled delivery days, PIN confirmation, rider performance tracking |
| Food safety & expiry | Reputational and legal | FIFO stock rotation, expiry tracking, reputable suppliers, FDA-registered products only |
| Competition from large delivery apps | Price pressure | Focus on provisions, subscriptions and the parent payer — a segment they don't target |
| Payment & relay fraud | Financial / SMS abuse loss | Server-side DB total + `GHS` currency + replay-reference checks, signed Paystack webhooks, JWT-authenticated sponsor SMS, and `pickup_pin` held until confirmation |
| Data protection & regulation | Legal | Strict PostgreSQL RLS, `SECURITY DEFINER` RPC isolation on guest/sponsor/promo lookups, Data Protection Act, 2012 (Act 843) compliance, published privacy and refund policies |
| Key-person dependency | Operational | Documented processes in the platform; role-based tools; early hiring of an operations lead |

---

## 16. Conclusion

Food Bundle addresses a real, recurring and largely unserved need: getting affordable food provisions to university students reliably, with a payment and delivery experience that both students and parents trust. With the technology platform already built, the business can launch quickly at low cost and expand campus-by-campus through configuration rather than new development. With GH₵350,000 in pre-seed funding, Food Bundle will prove its model at KNUST, expand to Accra, and build a path to profitability in Year 2.

---

## Appendix A — Key Assumptions

| Assumption | Value | Rationale |
|---|---|---|
| Average bundle price | GH₵450 | Live pricing of ALPHA (500), BETA (450), GAMMA (420) |
| Cost of goods (% of product revenue) | 78% / 76% / 74% (Y1/Y2/Y3) | Wholesale sourcing; improving with volume |
| Average delivery fee charged | GH₵12 | Campus zone fees GH₵8–15; nationwide GH₵40 |
| Rider cost per delivery | GH₵8.00 / 7.50 / 7.00 | Per-delivery payout; improves with batching |
| Packaging per bundle | GH₵5 | Bags, cartons, labels |
| Paystack fee | 1.95%, passed to customer | Included in customer price |
| Bundles sold | 1,500 / 6,000 / 15,000 | KNUST pilot → Accra & Sunyani → 5+ campuses |
| Orders per customer per semester | 1.3 | Semester stock-up plus partial mid-semester restock |
| Semester retention | 60% | Conservative for a recurring essential purchase; supported by 3-Drop Semester Subscriptions (10% food discount + Free Delivery) |
| Customer acquisition cost | GH₵45 | Ambassador commission + promotional cost |
| Exchange rate | GH₵14 = US$1 | Placeholder — update at time of distribution |
| Prices | Constant (real terms) | Inflation assumed to be passed through to customers |

## Appendix B — Product & Pricing

| Bundle | Price | Typical contents |
|---|---:|---|
| **ALPHA** (Premium) | GH₵500 | Rice, sardines, oil, spaghetti, tomato paste, eggs, mackerel |
| **BETA** (Popular) | GH₵450 | Rice, oil, mackerel or sardines, tomato paste, eggs |
| **GAMMA** (Essential) | GH₵420 | Rice, oil, protein variety, eggs |
| **Custom** | Variable | Built from 100+ items: rice & carbs, canned proteins & ready meals, cereals & flours, milk & hot beverages, drinks & juices, and more |

## Appendix C — Launch Delivery Zones

| Hub | Zone | Fee (GH₵) | Est. time |
|---|---|---:|---|
| KNUST / Kumasi | Main Campus (Republic, Unity, Queen's, Africa Hall) | 8 | 20–30 min |
| KNUST / Kumasi | Ayeduase / Gaza / Brunei / New Hall hostels | 10 | 25–35 min |
| KNUST / Kumasi | Kotei / Boadi environs | 12 | 30–40 min |
| KNUST / Kumasi | Bomso / Kentinkrono / Tech Junction | 10 | 25–35 min |
| UENR / Sunyani | UENR campus & hostels | 8 | 20–30 min |
| Accra | Legon Main Campus / Pentagon / Evandy | 12 | 30–45 min |
| Accra | UPSA / Madina environs | 15 | 35–50 min |
| Accra | ATU / Central Accra | 15 | 35–50 min |
| Nationwide | VIP / STC parcel station pickup | 40 | 24–48 hrs |

