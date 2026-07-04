from pydantic import BaseModel


class AnalyticsStatsResponse(BaseModel):
    total_spend: int
    transaction_count: int


class CategorySpendResponse(BaseModel):
    category: str
    amount: int


class TrendPointResponse(BaseModel):
    date: str
    amount: int


class RecurringExpenseResponse(BaseModel):
    merchant: str
    occurrences: int