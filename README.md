# Ledger & Co.

A modern personal finance dashboard built with FastAPI, React, PostgreSQL, Tailwind CSS, and Recharts.

Ledger & Co. helps users manage financial goals, track budgets, monitor spending patterns, and visualize their financial health through an intuitive analytics dashboard.

---

## Features

### Dashboard
- Overview of financial activity
- Total balance tracking
- Budget progress visualization
- Goal completion monitoring
- Quick financial insights

### Budget Management
- Create monthly budgets
- Track spending against limits
- Monitor remaining balances
- Visual budget progress indicators

### Financial Goals
- Create savings goals
- Track goal completion percentages
- Set target amounts
- Monitor progress over time

### Analytics
- Interactive financial charts
- Spending trend analysis
- Budget utilization reports
- Goal achievement statistics
- Data visualization using Recharts

### Modern UI
- Responsive design
- Tailwind CSS styling
- Clean dashboard experience
- Mobile-friendly layout

---

## Tech Stack

### Frontend
- React
- Vite
- CSS
- React Router

### Backend
- FastAPI
- SQLAlchemy
- Pydantic
- Uvicorn

### Database
- PostgreSQL

### DevOps
- Docker
- Docker Compose

---

## Project Structure

```text
UnlockD-Master-Repo/
│
├── backend/
│   ├── app/
│   │   ├── routers/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── database.py
│   │   └── main.py
│   │
│   ├── requirements.txt
│   └── Dockerfile
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   └── App.jsx
│   │
│   ├── package.json
│   └── Dockerfile
│
├── docker-compose.yml
└── README.md
```

---

## Installation

### Prerequisites

Make sure you have installed:

- Node.js (18+ recommended)
- Python 3.11+
- PostgreSQL
- Docker Desktop

---

## Running with Docker

### Start Containers

```bash
docker compose up --build
```

### Backend

```text
http://localhost:8000
```

### API Documentation

```text
http://localhost:8000/docs
```

### Frontend

```text
http://localhost:5173
```

---

## Running Without Docker

### Backend Setup

Navigate to backend:

```bash
cd backend
```

Create virtual environment:

```bash
python -m venv venv
```

Activate environment:

Windows:

```bash
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Run backend:

```bash
uvicorn app.main:app --reload
```

Backend URL:

```text
http://localhost:8000
```

---

### Frontend Setup

Navigate to frontend:

```bash
cd frontend
```

Install packages:

```bash
npm install
```

Start development server:

```bash
npm run dev
```

Frontend URL:

```text
http://localhost:5173
```

---

## Database Configuration

Example PostgreSQL connection:

```python
DATABASE_URL = "postgresql://postgres:postgres@postgres:5432/unlockd"
```

For local development:

```python
DATABASE_URL = "postgresql://postgres:postgres@localhost:2203/unlockd"
```

---

## API Endpoints

### Goals

| Method | Endpoint |
|----------|----------|
| GET | /goals |
| POST | /goals |
| PUT | /goals/{id} |
| DELETE | /goals/{id} |

### Budgets

| Method | Endpoint |
|----------|----------|
| GET | /budgets |
| POST | /budgets |
| PUT | /budgets/{id} |
| DELETE | /budgets/{id} |

### Analytics

| Method | Endpoint |
|----------|----------|
| GET | /analytics |
| GET | /dashboard |

---

## Key Concepts

### Budgets

Budgets represent spending limits.

Example:

```text
Food Budget: ₹10,000/month
```

Used for tracking expenses against a predefined limit.

---

### Goals

Goals represent savings targets.

Example:

```text
Emergency Fund Goal: ₹100,000
Current Saved: ₹45,000
```

Used for tracking progress toward financial objectives.

---

## Screenshots

### Dashboard
- Financial overview
- Budget summaries
- Goal progress

### Analytics
- Spending trends
- Budget performance
- Goal tracking charts

---

## Future Improvements

- User authentication
- JWT authorization
- Expense tracking module
- Transaction history
- Export reports (PDF/Excel)
- Notifications and reminders
- Multi-user support
- Dark mode
- AI integration

---

## Authors

Developed as part of the UnlockD Financial Dashboard project.

UI Branding: **Ledger & Co.**

---

## License

This project is for educational and portfolio purposes.