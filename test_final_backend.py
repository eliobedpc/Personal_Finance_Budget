"""Checks for Eli's final-project backend enhancements.

Run after installing requirements:
    python test_final_backend.py
"""

from finance_logic import (
    calculate_health_score,
    compare_latest_months,
    monthly_trends,
    savings_projection,
)
from insights import generate_personalized_insights


TRANSACTIONS = [
    {"date": "2026-10-01", "description": "October Pay", "type": "income", "category": "Other", "amount": 5000},
    {"date": "2026-10-04", "description": "October Rent", "type": "expense", "category": "Housing", "amount": 1600},
    {"date": "2026-10-10", "description": "October Food", "type": "expense", "category": "Food", "amount": 600},
    {"date": "2026-11-01", "description": "November Pay", "type": "income", "category": "Other", "amount": 5200},
    {"date": "2026-11-04", "description": "November Rent", "type": "expense", "category": "Housing", "amount": 1600},
    {"date": "2026-11-10", "description": "November Food", "type": "expense", "category": "Food", "amount": 500},
]


def pure_logic_checks():
    summary = {
        "income": 10200.0,
        "expenses": 4300.0,
        "remaining": 5900.0,
        "budget_used_percent": 86.0,
        "budget_status": "under",
        "budget_message": "$700.00 left in budget",
        "categories": {"Housing": 3200.0, "Food": 1100.0},
    }

    health = calculate_health_score(summary, 10000, 3000)
    trends = monthly_trends(TRANSACTIONS)
    comparison = compare_latest_months(TRANSACTIONS)
    projection = savings_projection(10000, 3000, 500, 200)
    insights = generate_personalized_insights(summary, health, trends, comparison, 10000, 3000)

    assert 0 <= health["score"] <= 100
    assert len(trends["months"]) == 2
    assert comparison["available"] is True
    assert comparison["changes"]["expenses_difference"] == -100.0
    assert projection["months_to_goal"] == 14
    assert projection["scenario_months_to_goal"] == 10
    assert projection["months_saved_by_scenario"] == 4
    assert len(insights) >= 4

    no_dates = monthly_trends([
        {"description": "Undated", "type": "expense", "amount": 25, "category": "Other"}
    ])
    assert no_dates["months"] == []
    assert no_dates["skipped_undated_transactions"] == 1

    open_projection = savings_projection(5000, 1000, 0, 0)
    assert open_projection["months_to_goal"] is None

    return health, comparison, projection


def flask_integration_check():
    # Flask is part of requirements.txt. Keeping this import here also lets the pure
    # calculations be checked in a minimal Python environment.
    from app import app

    client = app.test_client()
    response = client.post("/api/intelligence", json={
        "transactions": TRANSACTIONS,
        "budget": 5000,
        "savings_goal": 10000,
        "savings_saved": 3000,
        "monthly_contribution": 500,
        "expense_reduction": 200,
    })
    assert response.status_code == 200, response.get_data(as_text=True)
    data = response.get_json()
    assert "health" in data
    assert "trends" in data
    assert "comparison" in data
    assert "insights" in data
    assert data["savings_projection"]["months_to_goal"] == 14


if __name__ == "__main__":
    health, comparison, projection = pure_logic_checks()
    print("Pure backend logic checks passed.")
    print("Health score:", health)
    print("Monthly comparison:", comparison)
    print("Savings projection:", projection)

    try:
        flask_integration_check()
        print("Flask endpoint integration check passed.")
    except ModuleNotFoundError as error:
        print(f"Flask integration check skipped until requirements are installed: {error}")
