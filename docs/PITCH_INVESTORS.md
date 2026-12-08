# Food Bundle — Pre-Seed Investor Presentation

**"Capturing Ghana's GH₵540M Student Provisions Market with Negative Working Capital, Built Tech, and Parent-Wallet Lock-In."**

---

## Investment Thesis, Cash Loop & 3-Year Scale Flowchart

```mermaid
flowchart LR
  Market["GHANA STUDENT MARKET GAP<br/>• TAM: ~600k students (~GHc540M/yr)<br/>• SAM: 5 launch campuses (~GHc162M/yr)<br/>• Glovo/Bolt: hot restaurant meals only<br/>• Jumia Food exited Ghana (2023)<br/>• Informal vendors lack scale & trust"] --> Engine

  subgraph Engine["NEGATIVE WORKING CAPITAL & RETENTION ENGINE"]
    direction LR
    E1["TECH BUILT & HARDENED<br/>• Storefront PWA, Driver & Packer apps<br/>• Server-verified Paystack, Arkesel SMS,<br/>  Resend Email & strict RLS<br/>• Expand cities by DB configuration"] --> E2["DEMAND & WALLET UNLOCK<br/>• Budget-first UI + Roommate Split (2x-4x)<br/>• 'Ask Parent SMS' taps high-trust<br/>  working-parent MoMo wallets<br/>• 3-Drop Plans (10% Off + Free Drop)"]
    E2 --> E3["CASH-BEFORE-STOCK LOOP<br/>• Customer pays Day 0 via Paystack<br/>• T+1 settlement before wholesale buy<br/>• Zero dead/spoiled inventory<br/>• GHc98 contribution/order (22%->26% GM)<br/>• LTV GHc318 : CAC GHc45 (7:1) | Day-1 payback"]
  end

  E3 --> Scale

  subgraph Scale["3-YEAR PATH TO GHc6.93M REVENUE"]
    Y1["YEAR 1: KNUST Pilot<br/>1,500 Bundles · GHc693k Rev<br/>EBITDA: (GHc70k)"] --> Y2["YEAR 2: +Accra & Sunyani<br/>6,000 Bundles · GHc2.77M Rev<br/>EBITDA: +GHc86k (Break-Even)"]
    Y2 --> Y3["YEAR 3: 5+ Campuses<br/>15,000 Bundles · GHc6.93M Rev<br/>EBITDA: +GHc547k (7.9% Margin)"]
  end

  Scale --> Ask["PRE-SEED ASK: GHc350,000 (~US$25,000)<br/>35% Stock Float (GHc122.5k) · 25% Ambassadors/Growth (GHc87.5k) · 20% Hub/Ops (GHc70k) · 12% Team · 8% Tech/Buffer"]
```

---

## 30-Second Spoken Pitch (Investors / KIC / TEF / Angels)

> *"Ghana's 600,000+ tertiary students spend over **GH₵540 million annually** on semester food provisions—yet Glovo and Bolt only deliver hot meals, Jumia Food exited, and parents in Accra or abroad have no transparent way to provision students at KNUST or Legon. **Food Bundle** has already built and security-hardened the full stack: student PWA, Parent-SMS no-login checkout, Hostel Pantry tracker, and packer/driver operations apps. Our growth engine captures two levers: **budget starters + Roommate Splits** drive viral campus trial, while **Direct Parent SMS payment links** route high-ticket checkout to working parents. Critically, Paystack upfront checkout powers a **Cash-Before-Stock negative working capital loop** yielding **GH₵98 contribution margin per GH₵450 average order**, **7:1 LTV:CAC**, and **Order-1 payback**. We are raising **GH₵350,000 (~$25k)** to fund peak inventory float and campus expansion to Accra/Sunyani, reaching **EBITDA break-even in Year 2 (GH₵2.77M revenue)** and **GH₵6.93M revenue in Year 3**."*

---

## Core Financial Snapshot & Pre-Seed Allocation

| Metric | Year 1 (KNUST Pilot) | Year 2 (Kumasi + Accra + Sunyani) | Year 3 (5+ Campuses) |
|---|---:|---:|---:|
| **Bundles Sold** | 1,500 | 6,000 | 15,000 |
| **Total Revenue (GH₵)** | 693,000 | 2,772,000 | 6,930,000 |
| **Gross Margin %** | 21.2% | 23.3% | 25.3% |
| **EBITDA (GH₵)** | (70,000) | **+86,000** | **+547,000** |
| **Contribution / Order (GH₵)** | 98.00 | 107.50 | 117.00 |

- **Pre-Seed Ask:** `GH₵350,000 (~US$25,000)` -> **35%** Semester Stock Float (`GH₵122.5k`) · **25%** Ambassadors & Growth (`GH₵87.5k`) · **20%** Hubs & Ops (`GH₵70k`) · **12%** Core Team (`GH₵42k`) · **8%** Tech, Compliance & Reserve (`GH₵28k`).

---

## Investor Due-Diligence Q&A

1. **"How do you protect margins against Ghana food inflation and cedi depreciation?"**
   -> Our Inventory Pricing Engine dynamically computes bundle pricing from live wholesale item costs + `1.95%` Paystack fees. Because scheduled orders run T+1 ahead of market purchase, we hold near-zero stale inventory, and Semester Subscriptions are calibrated at **10% off food + Free Delivery** so every drop remains contribution-positive.
2. **"Why won't Glovo, Bolt Food, or informal WhatsApp sellers beat you?"**
   -> Hot-meal couriers lose money hauling heavy multi-kg rice/oil/egg crates on single trips (`GH₵25+` delivery overhead), whereas our zone-batched scheduled drops hold rider cost at `GH₵7–8`. Meanwhile, informal sellers lack Parent-SMS checkout, live tracking, PIN audit security, or 3-drop subscription retention.
3. **"What technical and fraud risks remain?"**
   -> Minimal: Paystack `GHS` currency, authoritative DB totals, replay-reference guards, cryptographic webhooks, locked PostgreSQL RLS/RPCs, authenticated SMS triggers, and `pickup_pin` gating until confirmed payment are already live and tested.

