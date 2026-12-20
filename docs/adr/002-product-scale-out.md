# ADR-002: Product & Scale-Out Architecture (Public API, MCP Server, Billing, BookMyWarehouse, Signed PDFs, Caching)

- **Status:** Accepted
- **Date:** 2026-12-20

## Context
To turn the Zoning Feasibility Agent into a self-serve B2B/pilot product, external callers, AI assistants, and BookMyWarehouse need authenticated, quota-enforced programmatic access, verifiable PDF outputs, and predictable low-latency performance under load.

## Decisions

1. **Hashed API Keys, Monthly Quotas & HMAC Webhooks (`/api/v1`, `/api/account`)**
   - API keys are stored as SHA-256 hashes (`ApiKey.keyHash`) and returned in plaintext only once at creation. Monthly quotas are enforced in `authenticateApiKey` with standard `X-RateLimit-*` headers. Outgoing webhook events are signed with per-endpoint HMAC-SHA256 secrets (`X-Zoning-Signature`).

2. **Stdio MCP Server for AI Assistants**
   - An in-repo JSON-RPC 2.0 MCP server (`src/mcp/server.js`) exposes `evaluate_zoning_feasibility`, `ask_bylaw_qa`, `get_coverage_registry`, and `lookup_survey_parcel` directly over stdio without duplicating business logic.

3. **Tamper-Evident Signed PDFs**
   - Generated PDF bytes are hashed (SHA-256) and signed with HMAC-SHA256 (`X-Document-Sha256`, `X-Document-Signature`), with a public verification endpoint (`POST /api/v1/pdf/verify`).

4. **Billing & BookMyWarehouse Adapters**
   - Plan upgrades (`free`, `pilot`, `pro`, `enterprise`) use a provider-agnostic checkout/webhook adapter with HMAC verification. BookMyWarehouse listings are evaluated via `POST /api/integrations/bookmywarehouse/evaluate` returning a standardized compliance badge.

5. **In-Memory TTL LRU Cache & Load Benchmark**
   - Deterministic feasibility evaluations are cached by normalized study parameters (`studyCache`) to keep repeat queries sub-millisecond, paired with an automated load benchmark (`npm run load-test`).

## Consequences
- Pilot and paying customers can self-onboard API keys, webhooks, and plan upgrades without manual database intervention.
- Downstream partners (including BookMyWarehouse and AI agents via MCP) consume the exact same deterministic engine and provenance rules as the web UI.
