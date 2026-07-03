from app.models.budget import Budget


def create_budget(
    db,
    payload
):

    budget = Budget(
        category=payload.category,
        limit=payload.limit,
        spent=0,
        month="2026-07"
    )

    db.add(budget)

    db.commit()

    db.refresh(budget)

    return budget