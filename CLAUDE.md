# Project Context: Unlock'D — Personal Finance App

## Event constraints (do not violate)
- 24hr progressive build-a-thon. 5 secret features, 2hrs each, revealed sequentially via PR gate.
- Must build ON TOP of provided starter (React+TS+Vite frontend, dockerized). Never scaffold a new frontend from scratch.
- Backend is 100% free choice — LOCKED DECISION: FastAPI + raw psycopg2 (no ORM). Do not suggest switching stacks mid-event.
- Every feature must be fully dockerized. `docker-compose up -d --build` must succeed from a clean state — judges test this locally, no cloud deploy in Round 1.
- Submission is via PR per feature (branch off main, never commit directly to main).
- I must be able to explain every line of code live in Round 3 Q&A, including manually editing AI-generated code on request. Prioritize readable, conventional code over clever/compressed code.

## Architecture decisions (already made — build consistently with these)
- Domain: personal finance / expense management app.
- Ledger pattern: `transactions` table is the source of truth. `accounts.balance` is a stored, denormalized value updated only inside the same atomic transaction as the transaction insert — never updated independently.
- All money-moving operations use idempotency_key (client-generated UUID, unique constraint) to make retries safe.
- Concurrent access safety: always lock rows with `SELECT ... FOR UPDATE`, always in ascending account id order, regardless of transfer direction — prevents deadlocks.
- Money type: NUMERIC(12,2) everywhere. Never float.
- Status fields use a fixed set of string enums checked via SQL CHECK constraints, not free text.
- No ORM (Prisma/SQLAlchemy ORM layer) — raw SQL via psycopg2, kept in small focused functions. This is a deliberate choice for explainability speed, not a placeholder.

## Style conventions
- Backend: FastAPI, one route file, thin main.py, DB logic in a separate module.
- Frontend: functional components, no new routing/component libraries added under time pressure unless explicitly asked.
- Every new table/endpoint should be additive — do not restructure earlier features' schema/endpoints when a new feature is revealed unless strictly necessary. Extend, don't rewrite.

## Current state
- Feature 1 (Transactions): implemented — atomic transfer, idempotency, overdraft prevention, balance + history endpoints.
- Feature 2+: not yet revealed. When revealed, append the spec here before building.

## When given a new feature spec
1. Check if it fits the existing accounts/transactions schema — extend via new columns/tables rather than modifying existing ones where possible.
2. Flag explicitly if a feature seems to require breaking an earlier architecture decision (e.g. switching balance calculation strategy) — don't do it silently.
3. Keep Docker working after every change — rebuild and verify before considering the feature done.