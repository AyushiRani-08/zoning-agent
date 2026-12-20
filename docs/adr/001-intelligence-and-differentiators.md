# ADR-001: Intelligence & Differentiators Architecture (Warehouse Ops, Cited Bylaw Q&A, Regulatory Monitor, and Eval Harness)

- **Status:** Accepted
- **Date:** 2026-12-20

## Context
To move beyond a basic zoning calculator, the platform needs domain-specific warehouse engineering checks, a cited Q&A assistant over municipal bylaws, proactive detection of gazette amendments, and a repeatable release evaluation gate.

## Decisions

1. **Deterministic Warehouse Engineering Module**
   - Truck access classification (40ft articulated vs. rigid vs. LCV), clear height compliance (`maxHeightM - 1.5m` truss allowance), rack tier estimation, and lorry loading bay counts are computed deterministically rather than by an LLM, keeping feasibility verdicts reproducible and auditable.

2. **Hybrid Cited Bylaw Q&A (Atlas Vector Search + Lexical Fallback)**
   - Bylaw Q&A attempts MongoDB Atlas `$vectorSearch` over embedded `BylawChunk` records first, and falls back to deterministic lexical scoring over seeded/built-in statutory clauses when embeddings or Atlas Vector Search are unavailable. Every response is required to include structured clause citations.

3. **Non-Blocking Regulatory Change Monitor**
   - Gazette source URLs from State Packs are checked with timeouts, retries, and SHA-256 content hashing. Changes create `pending_review` alerts for human planners rather than auto-mutating active rules, and unreachable government portals are logged without failing the application.

4. **Release Evaluation Harness**
   - An automated evaluation suite scores hand-checked State Pack plots, rule extraction field accuracy, and explanation structural/numeric grounding (`numberGuard`) as a single release gate (`npm run eval`).

## Consequences
- All four capabilities work offline/degraded without external AI or portal dependencies while seamlessly upgrading when MongoDB Atlas Vector Search and Gemini are available.
- Future rule or prompt changes can be measured objectively against the evaluation scorecard before merging.
