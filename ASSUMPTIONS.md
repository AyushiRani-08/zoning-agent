# ASSUMPTIONS

**Project:** Municipal Zoning & Land Development Feasibility Agent
**Company:** Ricoz Innovation (BookMyWarehouse)
**Author:** [Your name]
**Version:** 0.1
**Last updated:** 10 November 2026
**Status:** Active. Proceeding on these assumptions until the mentor or team says otherwise.

---

## 1. Purpose

The project brief was a single problem statement plus a mandated tech stack. Several decisions were left open (region, data, scope, AI provider, demo definition) and the mentor has not yet been reachable to confirm them.

This file records every assumption made so that:

- work can continue without waiting;
- the mentor and teammates can see exactly what was decided and why;
- any wrong assumption can be corrected quickly, with a clear idea of what it affects.

**How to use this file:** if you disagree with an assumption, reply with the ID (for example "A3") and the change you want. Each entry lists what would need to change.

---

## 2. Assumptions

Status values: **Active** (in use), **To verify** (in use but needs a source check), **Confirmed** (approved by mentor or team), **Changed** (replaced, see change log).

### 2.1 Scope and region

| ID | Assumption | Why | If wrong, impact | Status |
|---|---|---|---|---|
| A1 | The pilot region is **Tamil Nadu**, governed by the **Tamil Nadu Combined Development and Building Rules, 2019 (TNCDBR)** and its amendments. | One statewide rulebook is far simpler than separate rules per city. | Rules data and zone maps must be replaced; calculation code stays the same. | Active |
| A2 | No pilot city has approved, digitized zoning polygons yet. | A map image or proposed land-use PDF is not equivalent to verified GIS geometry. | Automatic parcel lookup remains unavailable until authoritative polygons are imported and reviewed. | To verify |
| A3 | The only seeded intended use is **warehousing agricultural products without refrigeration** (Green industry, Annexure VI item 181). Other warehouse or industrial uses are unsupported. | Rule 36's Green-industry category and Annexure VI item 181 are narrower than "warehouse" generally. | Add only after source review and a new hand-checked test pack. | Confirmed |
| A4 | The sourced fixture models one Green-industry rule with road-width setback bands. Local-body-specific minimum road width is not yet resolved by the calculator. | Rule 36 Table A has different minimums for different local-body categories. | Keep the fixture draft until local-body type is represented and reviewed. | To verify |
| A5 | Results are **indicative, not legal advice**. Every report carries a disclaimer. | A feasibility tool does not replace a licensed planner or the approving authority. | Wording of the disclaimer. | Active |

### 2.2 Rules and data

| ID | Assumption | Why | If wrong, impact | Status |
|---|---|---|---|---|
| A6 | The supported use is listed in **TNCDBR 2019, Annexure VI item 181**; its industrial planning parameters are in **Rule 36**, as amended. | The official 2025 Gazette was checked directly; item 181 is warehousing of agricultural products without refrigeration. | Do not generalize this rule to other warehouses or industries. | Confirmed |
| A7 | G.O. Ms. No. 154 (7 Oct 2025) amends the industry categories and Rule 36 planning table. G.O. Ms. No. 194 (26 Oct 2026) changes Rule 36's maximum-height entry and note to 19.50 m. | Both official Gazette PDFs were text-extracted and checked against the stored values. | Recheck when subsequent amendments are published. | Confirmed |
| A8 | Rule 36 Table A minimum road width is 7 m for Corporations, Municipalities, and Town Panchayats, and 6 m for Peri-Urban/Village Panchayats. The app currently represents only 7 m. | The single `minRoadWidthM` field cannot encode local-body type. | Keep the rule draft until local-body applicability is represented and legally reviewed. | To verify |
| A9 | Each rule value is stored with its **source** (document, rule number, page) and an **effective date**. A value without a source is not used. | Traceability and the ability to reproduce old reports. | None; this is a design rule. | Active |
| A10 | FSI and FAR mean the same thing in this project. | Tamil Nadu uses "FSI"; the brief says "FAR". | Naming only. | Active |
| A11 | Zone boundaries must come from an approved master plan or detailed development plan and be digitized/validated before import. No approved polygons are currently shipped or seeded. | Official Coimbatore downloads provide maps and schedules, not app-ready approved GIS geometry. | Automatic lookup fails closed without an active sourced polygon. | To verify |
| A12 | Environmental features (water bodies, roads, protected areas) are **not** included in the 45% build. Only plot-boundary setbacks are applied. | Keeps the first calculator verifiable by hand. | Add `environmentalFeatures` data and buffer step later. | Active |

### 2.3 Calculation

| ID | Assumption | Why | If wrong, impact | Status |
|---|---|---|---|---|
| A13 | Plot input is a **GeoJSON polygon** in WGS84, coordinates as **[longitude, latitude]**. Survey number and address lookup are out of scope. | Simplest reliable input. | Add lookup services later. | Active |
| A14 | The first calculator version applies the **largest setback uniformly** to all sides (conservative). | Easy to verify by hand and never over-estimates buildable area. | Buildable area is understated for plots with smaller side setbacks. | Active |
| A15 | Applies Green-industry front setbacks from 1.5m to 6m by abutting-road width, with **2m side and rear setbacks**, when the user marks the front edge; otherwise it uses the largest applicable setback uniformly. | Rule 36 Table D in G.O. Ms. No. 154 (2025). | Implemented via `computePerEdgeFootprint` with local metric projection. | Confirmed |
| A16 | Maximum floor area = **FSI x plot area**. Maximum footprint = the smaller of the setback footprint and the ground-coverage cap (if the rule gives one). | Standard definition used in the rules. | Formula changes if the rule defines exclusions from FSI. | Active |
| A17 | Area is measured with **Turf.js** (geodesic). Results are cross-checked against QGIS on sample plots. | Keeps the stack in JavaScript. | Switch to projected-CRS calculation if differences are material. | Active |
| A18 | A buildable footprint under **200 sq m** is treated as "not useful" for a warehouse. | Placeholder threshold. | Tune the constant. | **To verify** |
| A19 | Verdicts are: `feasible`, `conditionally_feasible`, `not_feasible`, and `cannot_assess` (outside coverage or rules missing). Missing data never produces a guess. | Safety and honesty. | None. | Active |
| A20 | The current fixture cites FSI 2, no plot-coverage cap, Green front setbacks 1.5/3/4.5/6m by road width, side/rear setbacks 2m, and max height 19.50m. Minimum road width is body-dependent (7m or 6m) and not fully modelled. | Checked against official G.O. Ms. No. 154 (2025), Annexure VI item 181, and G.O. Ms. No. 194 (2026). | Do not activate the draft until the local-body threshold and applicability are reviewed. | Confirmed |

### 2.4 Technology

| ID | Assumption | Why | If wrong, impact | Status |
|---|---|---|---|---|
| A21 | Stack is exactly as mandated: **Next.js, Node.js + Express.js, MongoDB**. | Team instruction. | None. | Confirmed (team message) |
| A22 | GIS work uses **Turf.js and proj4js**. No Python service unless the team approves an exception. | Guideline 9 of the stack message. | Add a Python microservice after discussion. | Active |
| A23 | Language is **JavaScript** at the start. TypeScript may be adopted once teammates join. | Faster to start; not specified by the team. | Migration effort. | Active |
| A24 | Repository is a **monorepo** (`/client`, `/server`) on GitHub, with `main` always working. | Simplest for a small team. | Restructure later. | Active |
| A25 | The 45% version runs **locally and on one dev deployment**. Hosting target is undecided. | Not specified. | Deployment work later. | Active |
| A26 | Authentication is **JWT** with two roles (user, admin). No payments at 45%. | Matches the stack guidelines; billing is post-45%. | Add billing in a later phase. | Active |

### 2.5 AI

| ID | Assumption | Why | If wrong, impact | Status |
|---|---|---|---|---|
| A27 | The **calculator is built and tested first, with no LLM**. Rules for the pilot are entered **manually**. | The core must be correct before anything depends on it. | None. | Active |
| A28 | The LLM is added later for **two jobs only**: extracting structured rules from bylaw text, and writing a plain-language explanation. It never calculates and never decides the verdict. | Reproducible, defensible numbers. | None; this is a design rule. | Active |
| A29 | Extracted rules stay as **draft until a human approves them**. | LLMs can misread legal text. | Approval flow. | Active |
| A30 | LLM provider and budget are **not yet decided**. A low-cost provider with a small spending cap will be used, subject to approval. | No budget information given. | Swap the SDK; prompts may need tuning. | **To verify** |
| A31 | Manual rule entries serve as the **accuracy baseline** for LLM extraction (compare extracted values against manual ones). | Gives a real accuracy number for the 45% report. | None. | Active |

### 2.6 The 45% milestone

| ID | Assumption | Why | If wrong, impact | Status |
|---|---|---|---|---|
| A32 | The 45% demo shows: draw or upload a plot, zone detection, permitted-use check, setback footprint on a map, maximum floor area, verdict, rule sources, PDF report, a clear "outside coverage" message, and one example of LLM rule extraction. | Matches the PRD's MVP scope. | Scope of the final two weeks. | **To verify** |
| A33 | Success means the calculator **matches hand-calculated results on at least 5 sample plots**. | Correctness is the main value of the product. | Test set. | Active |
| A34 | The 45% timeline is **14 days** of focused work. | Working assumption; the real deadline is unknown. | Reschedule the plan. | **To verify** |
| A35 | After 45%, teammates take over: frontend, backend and admin, data collection, and QA. The author keeps the calculation engine and architecture. | From the project brief. | Reassign tasks. | Active |

---

## 3. Out of scope for the 45% build

- Multiple cities or states
- Payments, subscriptions and API keys
- Flood, CRZ, protected-area and road-access checks
- Survey number or address lookup
- Local-body-aware minimum road-width evaluation and parking norms
- Chat about reports and bylaw search over large document sets
- Production hosting, monitoring and backups
- Branded or multi-template reports

---

## 4. Items that must be verified before they are relied on

1. [VERIFIED] Read G.O. Ms. No. 154 (2025) and confirm Annexure VI item 181, FSI 2, no plot-coverage cap, the Green front-setback bands, and 2m side/rear setbacks (A6, A7, A15, A20).
2. [VERIFIED] Read G.O. Ms. No. 194 (2026) and confirm the Rule 36 maximum height is amended to 19.50m (A7, A20).
3. Model and verify the 7m/6m local-body minimum-road-width distinction before approving the rule for production (A4, A8, A20).
4. Obtain authoritative zoning polygons, digitize/validate them, and record source/effective dates before enabling automatic coverage (A2, A11).
5. Cross-check additional plot areas against QGIS (A17).

---

## 5. Open questions for the mentor or team

These do not block work, but a reply would change an assumption.

1. Is Tamil Nadu (TNCDBR) acceptable as the pilot region, and which city or area?
2. Does the company already have zoning data, parcel data or a BookMyWarehouse database to reuse?
3. What exactly should the 45% demo show, and by what date?
4. Which LLM provider and budget are approved?
5. JavaScript or TypeScript, and where will it be hosted?
6. Who can review the results from a planning or legal point of view?

---

## 6. Change log

| Date | ID | Change | Reason | Decided by |
|---|---|---|---|---|
| 10 Nov 2026 | All | Initial version | Mentor unreachable; proceeding on documented assumptions | Author |
| 10 Nov 2026 | A6, A20 | Recorded the initial Rule 36 interpretation in `pilotRules.js`; its values were later superseded by the 2025 and 2026 amendments. | The original review did not account for the later Gazette changes. | Author |
| 10 Nov 2026 | A15 | Implemented per-edge setbacks (`setback.js` with local metric projection & line intersection); updated `calculator.js`, API controller, and Zod schema with unit tests | Implemented feature | Author |
| 18 Dec 2026 | A6–A8, A15, A20 | Checked G.O. Ms. No. 154 (2025) and G.O. Ms. No. 194 (2026) against the official Gazette PDFs; corrected Green side setback to 2m and recorded the local-body road-width distinction. The rule fixture remains draft pending applicability review. | Prevent stale or statewide-overgeneralized values from being activated. | Author |

When an assumption changes, mark the old row **Changed**, add the new one, and add a line here.