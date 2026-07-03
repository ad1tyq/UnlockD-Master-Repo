# Unlock'D Build-a-thon: Official Master Repository

Welcome to **Unlock'D**, the 24-hour progressive build-a-thon! This repository contains your initial starter code. This guide will walk you through the entire event flow, how to set up your environment, and how to submit your work for judging.

---

## 🎯 The Challenge: A Personal Finance Application
You will be building a comprehensive **personal finance and expense management application**. 

- **Creative Freedom:** You have full control over the branding, the name of your product, and the UI/UX design. Get creative!
- **Secret Features:** The specific core features you must implement are currently classified. You will receive your product roadmap progressively, with new features being revealed as you successfully pass each judging gate.

---

## 🏆 1. The Event Workflow

Unlock'D is a unique **24-hour progressive build-a-thon**. You will work in teams, receiving a secret product roadmap and starter code. 

- **Progressive Gates:** You must complete timed development sprints.
- **Deployment & Validation:** After each sprint, you must package your code and clear a "live judging gate" to unlock the next round.
- **Exclusive Communication:** All updates, guidelines, and announcements will happen exclusively through our **Discord server**. Keep an eye on the announcements channel!

---

## 💻 2. Tech Stack Freedom & The Backend

- **Frontend:** Provided as a React + TypeScript + Vite application.
- **Backend:** **You have COMPLETE FREEDOM to use any backend language or framework.** Whether you prefer Node.js, Python (FastAPI/Flask), Go, Java, or anything else—it is entirely up to you.
- **Databases:** You can also add any database you prefer (PostgreSQL, MongoDB, MySQL, etc.) by defining it in the provided `docker-compose.yml`.

---

## 🐳 3. Mandatory Docker Requirement (Crucial)

**The Dockerfile Rule:** To ensure our judges can run your application locally without dealing with dependency hell, **your submission MUST be fully Dockerized.** 

If the judge cannot build and run your containers, your submission will automatically fail the judgement, and you will not **unlock** the next task!

### How the project is currently Dockerized:
We have provided a boilerplate Docker setup for you:
1. **Root `docker-compose.yml`**: Orchestrates both the frontend, backend, and any databases you choose to add.
2. **`frontend/Dockerfile`**: Already configured to serve your Vite React app on port `5173`.
3. **`backend/Dockerfile`**: A placeholder. **You must update this file** with the instructions for whatever backend language you choose to build with.

### How to Run the Product:
To spin up the entire application (both frontend and backend), open your terminal in the root directory and run:

```bash
docker-compose up -d --build
```
*This command will build the images and run your containers in detached mode. You can view your frontend in your browser at `http://localhost:5173`.*

---

## 🚀 4. Integrations, Databases & Bonus Features

We encourage you to go above and beyond the baseline requirements! As long as you successfully complete the core sprint tasks, you have complete freedom to integrate extra features to "wow" the judges:

- **Databases:** You can integrate ANY database (PostgreSQL, MySQL, MongoDB, Redis, etc.). 
- **Advanced Tech:** Feel free to implement WebSockets for real-time updates, Redis for caching, or integrate AI/ML APIs (like OCR for receipt scanning or LLMs for spending insights).
- **External APIs:** You can connect to third-party services, webhooks, or open APIs.

**Crucial Docker Rule for Integrations:** If your integration requires a local service (like a database or Redis cache), **you must not run it separately**. Instead, add it as an additional service in the provided `docker-compose.yml` file. We have left commented-out examples in the `docker-compose.yml` file to show you exactly how to do this.

---

## 🛠️ 5. Installation & Setup (Fork & Clone)

To keep the main repository pristine and track your team's progress securely, we are using a **Fork-and-Pull Request workflow**.

### Step 1: Fork the Repository
Navigate to the main UnlockD Repository on GitHub and click the **"Fork"** button in the top right corner. This creates a personal copy of the project under your team's/personal GitHub account.

### Step 2: Clone Your Fork
Open your terminal and clone your newly created fork onto your local machine:
```bash
git clone https://github.com/YOUR_GITHUB_USERNAME/UnlockD-Master-Repo.git
cd UnlockD-Master-Repo
```

### Step 3: Start the Docker Environment
Ensure you have **Docker Desktop** installed and running on your machine. Then, execute:
```bash
docker-compose up -d --build
```

---

## 📤 6. Submission & Judging Process

We are not just judging code; we are judging **functionality**.

### The PR Submission Workflow:
When you finish a sprint, you must submit a Pull Request (PR) to the main UnlockD repository.

1. **Create a Feature Branch:** Never work directly on `main`. Always branch off for a sprint.
   ```bash
   git checkout -b feature/your-sprint-name
   ```
2. **Commit your work:**
   ```bash
   git add .
   git commit -m "feat: completed sprint 1"
   ```
3. **Push to your Fork:**
   ```bash
   git push origin feature/your-sprint-name
   ```
4. **Open a PR:** Go to the main project repository on GitHub and open a Pull Request comparing your feature branch against the main repo.

### The PR Template
You **must** fill out the provided PR template when submitting (Team Name, Features Added, Known Bugs). Incomplete PRs will not be judged.

### Local Judging Process
- **No Cloud Deployment Required:** You are not required to host your app on AWS, Heroku, or Vercel. 
- Our judges will pull your PR locally, run `docker-compose up --build`, and test your application directly on their machines.
- **Standardized Ports:** Ensure your application is configured to expose its web server on the ports specified in your configuration. If you change ports, document it in your PR or README!

> **Brutally Honest Reminder:** If your submission does not follow these technical guidelines, it will fail the automated "gate check," and your team will not unlock the next task. If you experience technical setup issues, reach out to the organizers on Discord immediately!

Good luck, and Happy Building!
## Feature 1 — Transactions

Implemented:

- Atomic transaction processing
- Duplicate request prevention
- Overdraft protection
- Transaction lifecycle tracking
- Persistent audit trail
- Dynamic balance updates
- Local storage persistence
## Feature 2 — Smart Budgeting 
- `types/budget.ts`, `lib/budgetEngine.ts`, `hooks/useBudgets.ts`,
  `components/Budgets/Budgets.tsx` + `.css`
- Category budgets with real-time utilization meters, 80%/100% threshold
  notices, and automatic monthly reset (checked on mount, every 60s, and on
  tab refocus) plus a "Simulate next month" demo control. Persisted under
  `budgets:v1`.
- **Not modified** while building Feature 3 — confirmed byte-identical.

## Feature 3 — Bill Splitting 
- `types/split.ts` — groups, members, shared expenses, settlement records.
- `lib/splitEngine.ts` — pure functions:
  - `computeEqualShares` — divides a total across participants in integer
    minor units with no rounding drift (leftover pennies go to the first N
    participants so shares always sum exactly to the total).
  - `validateCustomShares` — confirms a custom split's entries are
    non-negative and sum exactly to the expense total before it's accepted.
  - `computeBalances` — nets each member's paid vs. owed across every
    expense in a group, then folds in any settlements already marked paid.
  - `simplifyDebts` — the settlement optimizer: greedily matches the
    largest creditor against the largest debtor and settles the smaller
    amount, repeating until everyone nets to zero. This collapses an
    N-person web of debts into a near-minimal set of point-to-point
    payments instead of one per original expense.
- `hooks/useSplitGroups.ts` — stateful hook:
  - Multiple groups, each with its own members and expense history.
  - `addExpense` supports **equal** splits (auto-computed) and **custom**
    splits (caller-supplied, validated to sum to the total).
  - `generateSettlementPlan` recomputes the optimized plan for a group:
    clears out old *pending* suggestions (they're regenerable), keeps every
    *paid* settlement as permanent history, and proposes a fresh
    minimum-transaction list for whatever's still outstanding.
  - `markSettlementPaid` flips a proposed transaction to **paid** — it
    then permanently reduces both members' balances so it's correctly
    excluded from the next generated plan.
  - Persisted to `localStorage` under `splitgroups:v1`.
- `components/Splits/Splits.tsx` + `.css` — group switcher, member chips,
  an add-expense form with an equal/custom split toggle and per-person
  amount inputs, a live balances panel (who's owed / who owes), and the
  settlement plan with per-transaction "Mark paid" actions. Same
  letterhead, panel, and card language as the other two screens.

## Feature 4 — Transaction Management Tab

- `types/txmgmt.ts` — contains types for managed transactions, accounts, categories, and filter states.
- `lib/txmgmtEngine.ts` — helper functions for:
  - `applyFilters` — filters transactions dynamically by search keywords, category, account, date range, and amount range.
  - `toCSV` / `downloadCSV` — generates and initiates download of transaction statements as CSV files.
  - `parseMajorToMinor` — utility for converting user input amounts to integer minor units (cents).
- `hooks/useTxManagement.ts` — manages stateful transactions:
  - Multi-account setup (Checking, Savings, Credit Card).
  - CRUD operations: `addTransaction`, `updateTransaction`, `deleteTransaction` with auto-timestamps.
  - `recategorize` and `resetAll` controls.
  - Persisted under `txmgmt:v1`.
- `components/TxManagement/TxManagement.tsx` + `.css` — tab implementation containing:
  - Add-transaction forms with signed inputs (positive for income, negative for expense).
  - Advanced filter sidebar supporting combined search queries and range inputs.
  - Interactive grid list supporting inline editing, categorization select dropdowns, and individual item deletion.
  - Bulk actions such as exporting filtered lists to CSV statements.

## Feature 5 — Transaction Import & Analytics

- `lib/statementParser.ts` — parse module containing:
  - `parseCSV` — standard CSV text reader mapping fields like Date, Merchant, and Amount to standard models.
  - `parsePDFText` — line-by-line regex engine extracting dates and dollar amounts from PDF statements.
- `hooks/useAnalytics.ts` — analytical processing:
  - Auto-categorizes merchants on import using regular keyword checks (e.g. Netflix &rarr; `entertainment`, Uber &rarr; `transport`).
  - Detects recurring items (Weekly, Monthly, Bi-weekly) by grouping matching merchants, identifying consistent intervals (+/- 3 days), and verifying amount ranges.
  - Computes KPI indicators: Total Income, Total Expenses, Net Savings, and Savings Rate.
  - Maps category groupings and cumulative day-by-day trends for visualization.
- `components/Analytics/Analytics.tsx` + `.css` — tab rendering:
  - **Drag-and-Drop Zone**: Upload zone integrating a dynamic, browser-side PDF.js worker load to extract raw statement text.
  - **Preview Panel**: Interactive draft grid allowing users to select rows, correct parsed details, modify categories, and import into their main Ledger.
  - **Spending by Category (Donut Chart)**: Zero-dependency SVG Donut chart displaying proportion percentages with hover tooltips.
  - **Cumulative Spending Trend (Area Chart)**: SVG line/area chart drawing cumulative expense projections with interactive hover crosshairs.
  - **Subscription List**: Displays identified recurring expenses showing average costs and estimated upcoming payments.

