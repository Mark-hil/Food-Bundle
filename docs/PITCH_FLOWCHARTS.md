# Food Bundle — 3-Audience Marketing & Pitch Flowchart Kit

**One platform, three tailored value stories.** Use the exact diagram, 30-second spoken pitch script, and objection handlers below depending on who is sitting across from you: **Students**, **School Heads / Hall Masters / SRC**, or **Investors**.

| Pitch Room | Primary Slide | Core Emotional & Rational Hook | Primary Call to Action |
|---|---|---|---|
| **1. Students** (Hostels, Halls, Classrooms) | `docs/pitch_slides/01_Pitch_Students.png` | *"Beat Sapa, skip the Kejetia stress, split with roommates or send a 1-tap SMS to Mum/Dad to pay."* | Scan / visit `food-bundle.com`, split a pack or send Guardian SMS, join as Ambassador (`GH₵15–20`/order) |
| **2. School Heads / Deans / SRC** | `docs/pitch_slides/02_Pitch_School_Head.png` | *"Fed students, safer halls, zero random campus traffic, FDA-checked staples, and student jobs — at GH₵0 university cost."* | Grant KNUST Hall / Orientation pilot endorsement + noticeboard & fresher welcome access |
| **3. Investors / Incubators / Angels** | `docs/pitch_slides/03_Pitch_Investors.png` | *"Built & live tech + Negative Working Capital + Parent-wallet SMS unlock + 7:1 LTV:CAC in a GH₵540M student market."* | Fund `GH₵350,000` (`~$25k`) pre-seed to finance semester float & Accra scale |

---

## 1. Pitch to Students — *"Eat Well All Semester. Beat Sapa. Never Haul Heavy Rice Again."*

### Student Acquisition & Viral Loop Flowchart

```mermaid
flowchart LR
  Pain["THE CAMPUS STRUGGLE<br/>• Half-day Kejetia/Makola market chaos<br/>• GHc30-80 trotro, taxi & porter fees<br/>• Carrying 5kg rice, oil & eggs to 4th floor<br/>• Running out mid-semester ('Sapa' weeks)"] --> S1

  subgraph Funnel["3-STEP SMART RESTOCK FLOW (ON YOUR PHONE IN 2 MINUTES)"]
    direction LR
    S1["1. PICK & SPLIT<br/>• Choose ALPHA (GHc500), BETA (GHc450),<br/>  GAMMA (GHc420) or 100+ Custom Items<br/>• Toggle Roommate Split (2x / 3x / 4x)<br/>  to share cost per person"] --> S2["2. FUND WITHOUT STRESS<br/>• Pay via Mobile Money / Card OR<br/>• Tap 'Ask Parent / Sponsor to Pay'<br/>• Enter Mum/Dad's number -> sends Direct<br/>  Clickable SMS Link (No login for parent!)"]
    S2 --> S3["3. DELIVER & TRACK RUNWAY<br/>• Delivered straight to your hall/hostel<br/>• Unlock 4-Digit Pickup PIN for safe drop<br/>• Hostel Pantry Fuel Gauge tracks days left<br/>• 3-Drop Semester Plan: 10% Off + Free Delivery"]
  end

  S3 --> Viral

  subgraph Viral["THE VIRAL CAMPUS EARNING LOOP"]
    V1["Get Your Referral Code (/referrals)"] --> V2["Friends Get GHc10 Off Every Order"]
    V2 --> V3["You Earn GHc15-20 Cash per Order<br/>(or Instant Zero-Min Store Credit)"]
    V3 --> V4["Unlock Milestone Freebies + VIP Free Delivery"]
    V4 -.-> V1
  end
```

### 30-Second Spoken Pitch (Hostel Door / Lecture Hall)
> *"You know how the first week of semester feels—paying GH₵40 for transport and porters just to drag 5kg rice, Frytol oil, and a crate of eggs up to your hostel, only to hit Sapa by Week 6? **Food Bundle** fixes that in 2 minutes. Pick a ready pack like **BETA** or build your own from 100+ items, split it 2x to 4x with your roommates, or just tap **Ask Parent to Pay**—type your Mum or Dad's number and they get an instant SMS link to pay via Mobile Money with zero app download or login. We deliver straight to your hostel with a **4-digit Pickup PIN**, our **Pantry Gauge** tracks your food days left, and if you lock a **3-Drop Semester Plan**, you get **10% off food + Free Delivery** all semester. Better yet: share your referral code—your friends get **GH₵10 off**, and you earn **GH₵15–20 cash or free food store credit** every time someone orders!"*

### Student Objection Handlers
- **"Is it more expensive than going to Kejetia myself?"** -> Once you add GH₵30–80 in trotro/taxi/porter costs plus 4 hours lost and inflated fresher prices, a delivered Food Bundle costs the same or *less*—and 3-Drop Semester subscribers save 10% plus Free Delivery on all 3 drops.
- **"I don't have money on my MoMo right now."** -> Don't pay with your own MoMo! Tap **Ask Parent / Sponsor to Pay**, enter your guardian's number, and our system sends a clean SMS directly to them showing your exact food items (so parents trust it's 100% real groceries, not wasted cash).
- **"How do I know I won't get scammed online?"** -> You pay via verified **Paystack**, receive an instant **4-digit Pickup PIN**, and the rider cannot complete the delivery until you inspect your sealed box and give them your PIN.

---

## 2. Pitch to School Heads — *"Better Student Welfare, Safer Campuses, Zero Cost to the University."*

### Institutional Safety, Logistics & Student Welfare Flowchart

```mermaid
flowchart LR
  Challenge["CAMPUS ADMINISTRATION CHALLENGES<br/>• Students miss Week 1-2 lectures commuting to markets<br/>• Mid-semester & exam-week hunger hurts grades<br/>• Random unvetted hostel vendors & cash scams<br/>• Uncontrolled bike traffic around halls of residence"] --> P1

  subgraph Protocol["FOOD BUNDLE CONTROLLED CAMPUS PROTOCOL"]
    direction LR
    P1["1. QUALITY & HYGIENE<br/>• FDA-registered wholesale brands only<br/>• >6 months shelf-life inspection<br/>• Tamper-sealed carton + printed<br/>  Packing & Quality Checklist"] --> P2["2. SCHEDULED GATE FLOW<br/>• Batched fixed delivery windows<br/>  (Wed & Sat daytime slots)<br/>• Campus zone routing avoids<br/>  chaotic peak congestion"]
    P2 --> P3["3. VETTED HANDOVER AUDIT<br/>• Pre-registered campus riders<br/>  with tracked IDs in system<br/>• Mandatory 4-Digit Pickup PIN<br/>  verifies exact student recipient"]
    P3 --> P4["4. DIRECT PARENT NUTRITION<br/>• Parents pay for real food packs<br/>  via Direct SMS or Guest Portal<br/>• Prevents chop-money diversion<br/>  into non-essential spending"]
  end

  P4 --> Impact

  subgraph Impact["UNIVERSITY PARTNERSHIP IMPACT (GHc0 COST TO SCHOOL)"]
    I1["Academic Focus<br/>Less market absenteeism & exam stress"]
    I2["Student Employment<br/>Paid part-time Packers & Ambassadors"]
    I3["Data & Payment Compliance<br/>Act 843 RLS + Paystack Audit Trail"]
  end
```

### 30-Second Spoken Pitch (Dean of Students / Hall Master / SRC Executive)
> *"Every semester reopening, thousands of students lose days of orientation and early lectures commuting to congested markets—and during mid-semester and exams, food insecurity quietly drops academic performance while informal WhatsApp sellers flood hostels with unverified food and cash scams. **Food Bundle** solves student food logistics with military-grade accountability at **zero cost to the university**. We source exclusively FDA-registered wholesale staples, seal every package with a packing checklist, batch campus deliveries into scheduled daytime windows using vetted riders, and enforce a **4-digit Pickup PIN** handover audit trail. Parents fund their wards' provisions directly via verified Mobile Money SMS links—ensuring fees meant for nutrition actually buy food—while our hub creates part-time income for students as packers and campus ambassadors. All we request is a formal pilot endorsement across halls and inclusion on freshers' welfare noticeboards."*

### School Head / SRC Objection Handlers
- **"Will delivery bikes crowd our halls and create security risks?"** -> No. Unlike hot-food couriers arriving randomly every 10 minutes all night, we batch provisions into scheduled daytime delivery runs (e.g., Wednesdays and Saturdays), using identified riders who log every handover via 4-digit PIN at designated hall gates or porters' lodges.
- **"What if a student has a food safety or missing-item complaint?"** -> Every box has a printed packing slip showing who packed and checked it, we enforce >6-month expiry rules on sealed branded goods (no loose unhygienic prep), and students have an in-app support desk + refund policy.
- **"What does this cost the university or SRC?"** -> **GH₵0.** Better yet, hall JCRs and student associations can co-brand group restocks or earn welfare support from campus campaigns.

---

## 3. Pitch to Investors — *"De-Risked Execution, Negative Working Capital, and Parent-Wallet Lock-In in a GH₵540M Market."*

### Unit Economics, Negative Working Capital & Scale Engine Flowchart

```mermaid
flowchart LR
  Market["GHANA STUDENT MARKET GAP<br/>• TAM: ~600k tertiary students (~GHc540M/yr)<br/>• SAM: 5 launch campuses (~GHc162M/yr)<br/>• Glovo/Bolt: hot restaurant meals only<br/>• Jumia Food exited (2023)<br/>• Informal vendors lack trust & parent UX"] --> Engine

  subgraph Engine["NEGATIVE WORKING CAPITAL & RETENTION FLYWHEEL"]
    direction LR
    E1["TECH BUILT & HARDENED<br/>• Storefront PWA, Packer & Driver apps<br/>• Server-verified Paystack, Arkesel SMS,<br/>  Resend Email & strict DB RLS<br/>• Expand cities by DB zone config"] --> E2["GROWTH & PAYER UNLOCK<br/>• 'Ask Parent SMS' captures high-trust<br/>  working-parent Mobile Money wallets<br/>• Tiered Ambassadors + Roommate Split<br/>• 3-Drop Subscriptions (10% Off + Free Drop)"]
    E2 --> E3["CASH-BEFORE-STOCK LOOP<br/>• Customer pays Day 0 via Paystack<br/>• T+1 settlement before market buy<br/>• Zero dead/perishable warehouse stock<br/>• GHc98 contribution/order (22%->26% GM)<br/>• LTV GHc318 : CAC GHc45 (7:1) | Order-1 payback"]
  end

  E3 --> Scale

  subgraph Scale["3-YEAR PROVEN PATH TO GHc6.93M REVENUE"]
    Y1["YEAR 1 (KNUST Pilot)<br/>1,500 Bundles<br/>GHc693k Revenue<br/>Prove unit economics"] --> Y2["YEAR 2 (+Accra & Sunyani)<br/>6,000 Bundles | GHc2.77M Rev<br/>GHc86k EBITDA (Break-Even)<br/>7-14d supplier credit"]
    Y2 --> Y3["YEAR 3 (5+ Campuses)<br/>15,000 Bundles | GHc6.93M Rev<br/>GHc547k EBITDA (7.9%)<br/>Direct FMCG & Private Label"]
  end

  Scale --> Ask["PRE-SEED ASK: GHc350,000 (~US$25,000)<br/>35% Inventory Float (GHc122.5k) · 25% Ambassadors/Growth (GHc87.5k) · 20% Hub/Ops (GHc70k) · 12% Team · 8% Compliance/Reserve"]
```

### 30-Second Spoken Pitch (Investors / KIC / TEF / Angels)
> *"Ghana has 600,000+ university students spending over **GH₵540 million a year** on hostel provisions—yet Glovo and Bolt only deliver hot meals, Jumia Food exited, and parents in Accra or abroad have no trusted way to buy real groceries for their kids at KNUST or Legon. **Food Bundle** already built the full production platform—customer PWA, parent SMS checkout, hostel pantry tracker, and packer/driver operations apps. Our growth flywheel unlocks two huge moats: **first, Direct Parent SMS payment links** let cash-strapped students route Mobile Money checkout straight to high-trust working parents; **second, scheduled Paystack checkout runs a Cash-Before-Stock negative working capital loop**, yielding **GH₵98 contribution margin per GH₵450 bundle**, a **7:1 LTV:CAC**, and **Order-1 payback**. We are raising **GH₵350,000 (~$25k)**—primarily for semester peak working-capital float and campus ambassador growth—to scale from KNUST (1,500 bundles in Year 1) to Accra and Sunyani, reaching **EBITDA break-even in Year 2 (GH₵2.77M revenue)** and **GH₵6.93M revenue in Year 3**."*

### Investor Objection Handlers
- **"Food inflation and cedi swings will crush your 22% margin."** -> Our Inventory Pricing Engine recalculates wholesale cost + 1.95% Paystack fees directly into bundle pricing before every semester peak, we never hold bloated months of idle stock thanks to T+1 batched purchasing, and our Semester Subscription discount was specifically calibrated at **10% off food + free delivery** so every drop remains contribution-positive.
- **"Why won't Glovo or Bolt Food copy this?"** -> Their unit economics and rider routing are built for 25-minute single hot meals—paying GH₵25+ per heavy multi-kg rice/oil/egg trip kills their margins. Our zone-batched scheduled drops cut rider cost to **GH₵8**, and our Parent-SMS link + 3-Drop academic subscription engine builds deep calendar lock-in.
- **"How do you prevent fraud or rider theft?"** -> Server-side Paystack verification (`GHS` + exact DB total check + replay protection), cryptographic HMAC webhooks, role-isolated PostgreSQL RLS, and mandatory **4-digit Pickup PIN** validation held server-side until payment confirms.

