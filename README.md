# Ledger — Personal Finance Platform (Team SAILORS)

Ledger is a full-stack personal finance application built across six progressive features: atomic transfers, smart budgeting, bill splitting, transaction management, statement import & analytics, and a live Financial Health Score / Insight Engine. Every feature shares one Postgres schema and one React dashboard.

## Table of Contents
- [System Architecture](#system-architecture)
- [Tech Stack](#tech-stack)
- [Database Schema](#database-schema)
- [Feature Breakdown](#feature-breakdown)
- [Feature 6: Financial Health Score & Insight Engine](#feature-6-financial-health-score--insight-engine)
- [Logic Flow](#logic-flow)
- [Security & Technical Problem-Solving](#security--technical-problem-solving)
- [Running Locally](#running-locally)
- [Known Limitations](#known-limitations)

## System Architecture## System Architecture
┌─────────────────┐      HTTP/JSON       ┌──────────────────┐        SQL        ┌──────────────┐
│  React Frontend  │ ───────────────────► │  Express Backend  │ ─────────────────► │  PostgreSQL   │
│  (Vite, :5173)   │ ◄─────────────────── │  (Node/TS, :3000)  │ ◄───────────────── │   (:5432)     │
└─────────────────┘                      └──────────────────┘                    └──────────────┘
│                                          │
│  Landing page (Hero.tsx)                 │  Route modules:
│  Tabbed dashboard (Dashboard.tsx)         │  transactions, budgets, groups,
│  6 feature tabs, single-page app          │  imports, analytics, insights
All three services are containerized via Docker Compose and communicate over the internal Docker network. The frontend calls the backend exclusively through `http://localhost:3000/api/*`.

## Tech Stack

- **Frontend:** React + TypeScript + Vite, inline CSS-in-JS styling (no framework dependency), Recharts for data visualization, pure CSS 3D transforms for interactive tilt effects (no WebGL/Three.js — zero extra install risk)
- **Backend:** Node.js + Express + TypeScript, `ts-node-dev` for hot reload
- **Database:** PostgreSQL 15, accessed via the `pg` driver with parameterized queries throughout
- **File parsing:** Multer (uploads), `csv-parse` (CSV), `pdf-parse` (PDF statement text extraction)
- **Containerization:** Docker Compose, three services (frontend, backend, db), volume-mounted for live-reload during development

## Database Schema

| Table | Purpose | Key columns |
|---|---|---|
| `accounts` | User accounts | `id` (UUID, PK), `balance` (BIGINT, paise), `owner_token` |
| `transactions` | Money transfers | `from_account_id`, `to_account_id` (UUID FKs), `amount` (BIGINT), `idempotency_key` (UNIQUE), `category`, `description`, `merchant` |
| `budgets` | Monthly category budgets | `category`, `month` (YYYY-MM), `limit_amount` (BIGINT), `UNIQUE(category, month)` |
| `groups` / `group_members` | Bill-splitting groups | `group_id` FK chain |
| `expenses` / `expense_splits` | Shared expenses and per-member splits | `paid_by`, `split_type`, `amount_owed` |
| `settlements` | Computed minimum-transaction payoffs | `from_member_id`, `to_member_id`, `status` |
| `imported_transactions` | CSV/PDF statement imports | `source_type`, `merchant`, `category`, `is_recurring` |

**Why UUID account IDs, not SERIAL integers:** sequential integer IDs are guessable — a script can enumerate `id=1` through `id=1000` and attempt to drain every account (an IDOR vulnerability). UUIDs generated via Postgres's `pgcrypto` extension close that attack surface entirely.

**Why BIGINT for money, not NUMERIC or FLOAT:** all monetary values are stored and computed as integer paise (₹1 = 100 paise). This eliminates IEEE 754 floating-point rounding drift (e.g. `0.1 + 0.2 = 0.30000000000000004` in raw JS) — every money calculation in this app is exact integer arithmetic end-to-end, only converted to rupees at the final display layer.

## Feature Breakdown

1. **Transactions** — Atomic transfers with row-level locking (`SELECT ... FOR UPDATE`), overdraft protection, and idempotency-safe duplicate prevention (key generated once at form-mount, not per click, so a double-click reuses the same key and the database's `UNIQUE` constraint correctly rejects the second attempt).
2. **Smart Budgeting** — Category-wise monthly budgets with real-time utilization, auto-carry-forward into new months, and approaching/over-limit alerts.
3. **Bill Splitting** — Expense-sharing groups with equal or custom splits, and an optimized settlement algorithm (greedy debt netting: match the largest creditor against the largest debtor repeatedly) that minimizes the number of payments needed to clear a group's balances.
4. **Transaction Management** — Full-text search (description/merchant), multi-field filtering (category, account, date range, amount range), inline editing, and CSV export.
5. **Import & Analytics** — CSV/PDF bank statement ingestion, automatic merchant-keyword categorization, recurring-expense detection (groups transactions by merchant, flags repeats whose amounts stay within 15% of each other), and Recharts visualizations (spending by category, spending by month).
6. **Financial Health Score & Insight Engine** — see below.

## Feature 6: Financial Health Score & Insight Engine

### What it is
A composite 0–100 financial health score computed live from the data already generated by Features 1–5 — no new external data source, no third-party AI API, fully deterministic and explainable in a technical Q&A.

### The five weighted signals

| Signal | What it measures | How it's computed |
|---|---|---|
| **Savings Rate** | Inflow vs. outflow discipline | `(total credits − total debits) / total credits` over the observed period, scaled to 0–100 |
| **Budget Adherence** | How well spending tracks against set budgets | Average of `min(100, (limit / spent) × 100)` across all active budgets, or a neutral default if no budgets are set |
| **Liquidity Buffer** | Months of typical spend the current balance would cover | `total balance / average monthly spend`, capped and scaled — a thin buffer scores low even if nothing is currently overdrawn |
| **Spending Diversity** | Concentration risk across categories | A Herfindahl–Hirschman Index (HHI) computed across category spend shares; a portfolio spread across many categories scores higher than one dominated by a single category |
| **Recurring Stability** | Predictability of fixed/recurring costs | Ratio of imported transactions flagged as recurring (via the Feature 5 detector) to total imported transactions, plus variance in their amounts |

The overall score is a weighted average of these five, mapped to a letter grade (A/B/C/D) for quick reading.

### The insight feed (rule-based, not generative)
- **Trend detection:** flags any category whose month-over-month spend has swung ≥20% in either direction.
- **Anomaly detection:** flags any single transaction more than 2.5× that category's typical (median) transaction size.
- **Forecasting:** a weighted moving average over the last 2–3 months' spend per category projects next month's likely spend, shown per category in the "Next Month Forecast" panel.

### Why this design
Everything is derived from data the app already owns (transactions, budgets, imports) rather than calling an external LLM or analytics service — this keeps the feature fully deterministic, reproducible, explainable line-by-line during Q&A, and free of API-key/rate-limit dependencies. The backend exposes a single `GET /api/insights/summary` endpoint that computes all of the above on request; the frontend renders it as an animated SVG ring, a breakdown bar chart, and a scrollable insight/anomaly/forecast feed on the dashboard's Overview tab.

### EndpointGET /api/insights/summary
→ {
healthScore: { overall: number, grade: string, breakdown: { savingsRate, budgetAdherence, liquidityBuffer, spendingDiversity, recurringStability } },
insights: [{ severity: 'positive'|'warning'|'info', message: string }],
anomalies: [{ id, message }],
forecast: [{ category, predicted }]
}## Logic Flow

**A transfer, end to end:**
1. Frontend generates an idempotency key once when the transfer form mounts.
2. User submits → frontend sends `POST /api/transactions` with `X-Owner-Token` header.
3. Backend validates: owner token present, account IDs are valid UUIDs, amount is a strict positive integer (`Number.isInteger`), sender ≠ recipient.
4. Backend opens a Postgres transaction: `BEGIN` → lock sender row (`FOR UPDATE`) → verify ownership → verify balance → debit sender → credit recipient → insert the transaction record → `COMMIT`.
5. A duplicate submission (same idempotency key) hits the `UNIQUE` constraint and the backend returns `409 Conflict` instead of double-processing.
6. Frontend reloads all dashboard data, which cascades: the new transaction now counts toward that category's budget utilization, the Insight Engine's next fetch reflects the updated spend, and the liquidity bar updates.

## Security & Technical Problem-Solving

This section documents real issues found during a code review and how they were fixed — useful context for the Q&A session:

1. **Idempotency bypass (fixed):** the idempotency key was originally generated inside the click handler, so a double-click produced two different keys and the duplicate check never triggered. Fixed by generating the key once at component mount and only rotating it after a successful transfer.
2. **Float precision (fixed):** money was originally stored as Postgres `NUMERIC` and processed with `parseFloat()`, exposing IEEE 754 drift. Fixed by migrating to `BIGINT` paise throughout, with a safe non-destructive migration for existing data.
3. **Weak parameter verification (fixed):** loose truthy checks were replaced with explicit `Number.isInteger()` gates on every ID and amount before it reaches the `pg` driver.
4. **IDOR via sequential IDs (fixed):** `accounts.id` was originally a `SERIAL` integer, allowing enumeration. Migrated to `UUID PRIMARY KEY DEFAULT gen_random_uuid()`, combined with an `owner_token` ownership check performed inside the same database transaction as the balance mutation (not in separate middleware that could be bypassed).
5. **Category normalization (fixed):** categories were stored as raw user input, so "Groceries", "groceries", and "Groccery" were treated as three different budgets. Fixed with server-side `.trim().toLowerCase()` normalization applied consistently across transactions, budgets, and imports.
6. **ACID guarantees:** every balance-mutating operation runs inside a single `BEGIN`/`COMMIT` block with row-level locks, so a mid-transfer crash can never leave a debit without its matching credit.

## Running Locally

```bash
git clone https://github.com/PranavChauhan999/UnlockD-Master-Repo.git
cd UnlockD-Master-Repo
git checkout feature/round2-insights
docker-compose up -d --build
```

Then open `http://localhost:5173`. The backend seeds two demo accounts (Checking, Savings) on first boot.

## Known Limitations

- PDF import relies on statement lines following a `date – description – amount` pattern; scanned/image-based PDFs are not OCR'd.
- No authentication/login system — a single demo owner token is used per browser session (stored in `localStorage`) to demonstrate the ownership-check pattern without building a full auth system in scope.
- Group membership is fixed at creation time; there's no add-member-later flow.
- The Insight Engine's forecast is a weighted moving average, not a trained model — chosen deliberately for determinism and explainability over sophistication.
