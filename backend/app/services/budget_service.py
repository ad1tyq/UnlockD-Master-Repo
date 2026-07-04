from app.models.budget import Budget


def create_budget(db, payload):
    budget = Budget(
        category=payload.category,
        limit=payload.limit,
        spent=0,
        month=payload.month,
    )
    db.add(budget)
    db.commit()
    db.refresh(budget)
    return budget


def add_spend(db, budget: Budget, amount: float) -> Budget:
    budget.spent = (budget.spent or 0) + amount
    db.commit()
    db.refresh(budget)
    return budget


def to_response_dict(budget: Budget) -> dict:
    remaining = budget.limit - budget.spent
    utilization = (budget.spent / budget.limit * 100) if budget.limit else 0
    return {
        "id": budget.id,
        "category": budget.category,
        "limit": budget.limit,
        "spent": budget.spent,
        "month": budget.month,
        "remaining": remaining,
        "utilization": utilization,
    }