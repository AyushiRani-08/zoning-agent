# Zoning Feasibility Agent

An indicative zoning calculator for a user-drawn parcel. It is not a live zoning-data service or legal advice.

## Rules, sources, and coverage

The app does not fetch statutory rules from a public zoning API. It reads versioned rule records from MongoDB; `server/data/rules/` contains the sourced seed fixtures. Every used rule field carries a source document, clause/table reference, and effective date. Results include calculation derivations and source references, and unsupported numbers in generated explanations are rejected.

The current fixture is narrowly scoped to **warehousing agricultural products without refrigeration** (Tamil Nadu Combined Development and Building Rules, 2019, Annexure VI item 181). Its sourced values are FSI 2, no plot-coverage cap, Green-industry front setbacks of 1.5/3/4.5/6 m by abutting-road width, 2 m side and rear setbacks, and a 19.5 m maximum height. Sources:

- [G.O. Ms. No. 154 (7 Oct 2025), Tamil Nadu Government Gazette](https://www.stationeryprinting.tn.gov.in/extraordinary/2025/620_Ex_III_1a_2025.pdf)
- [G.O. Ms. No. 194 (26 Oct 2026), Tamil Nadu Government Gazette](https://www.stationeryprinting.tn.gov.in/extraordinary/2026/460_Ex_III_1a_2026.pdf)

**The fixture remains a draft.** Minimum road width is 7 m in Corporations, Municipalities, and Town Panchayats, but 6 m in Peri-Urban/Village Panchayats. The current calculator does not identify local-body type, so the 7 m value must not be presented as a universal statewide threshold or approved for production use until that distinction is modelled and legally reviewed. Normal seeding preserves draft status; only the test environment activates the fixture.

No authoritative zoning polygons are shipped or seeded. Automatic zone lookup only uses active, sourced geometry records and fails closed when there is no unique match. The [Coimbatore LPA downloads](https://coimbatorelpa.in/downloads/) provide land-use maps and schedules, but they have not been digitized and approved as GIS polygons for this app. A basemap or geocoder is not a source of statutory zoning.

## Run locally

Install each package set, then run the root dev command:

```bash
npm install
npm install --prefix server
npm install --prefix client
npm run dev
```

The server needs a configured `MONGODB_URI` and a strong `JWT_SECRET`. See `server/.env.example`; do not commit real credentials. The rule seed script connects to the configured MongoDB and leaves the rule as a draft outside `NODE_ENV=test`. Do not seed a production database before legal review.

Useful checks:

```bash
npm test
npm run lint --prefix server
npm run lint --prefix client
npm run build --prefix client
```

CI runs the backend tests and both lints, builds the client, and checks dependency advisories.

## Safeguards

- Authentication tokens are stored in HttpOnly cookies; API requests enforce origin checks and rate limits.
- Calculations are deterministic and separate from the language model. Missing rule or map data does not produce a guessed zoning result.
- Rule values are versioned with effective dates; extracted rules remain drafts until reviewed.
- Admin-managed rule and zone records require source metadata.

## Structure

```text
client/                                  # Next.js 16 App Router, React 19
  app/                                   # Map Studio, reports, auth, admin
  components/                            # Map, controls, result, source display
  eslint.config.mjs                      # ESLint flat config
server/
  data/rules/                            # Versioned, sourced rule seed fixtures
  scripts/seed-zones.js                  # Draft-by-default rule seeding
  src/models/                            # MongoDB rule and zone records
  src/services/feasibility/calculator.js # Pure calculations and derivation trace
  src/services/zoning/lookup.js          # Active, sourced geometry lookup
  tests/                                 # Calculation, API, auth, AI, and PDF tests
.github/workflows/ci.yml                 # Lint, test, build, and dependency checks
```
