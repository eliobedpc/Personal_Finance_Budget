"""Reusable financial intelligence calculations for the final group project.

This module intentionally contains no Flask or front-end code so it can be tested
independently and consumed by app.py routes.
"""

from collections import defaultdict
from datetime import date
import math


def _amount(value, default=0.0):
    """Convert a value to a non-negative float for analysis calculations."""
    try:
        number = float(value)
    except (TypeError, ValueError):
        return default
    return max(number, 0.0)


def _transaction_date(value):
    """Return a date object from YYYY-MM-DD, or None when unavailable/invalid."""
    if not value:
        return None
    try:
        return date.fromisoformat(str(value).strip())
    except (TypeError, ValueError):
        return None


def latest_month_scope(transactions):
    """Return transactions from the latest dated month when dates are available.

    Monthly budgets and health indicators are most meaningful when evaluated against
    one month. If no transactions have valid dates, the full transaction list is used
    as a graceful fallback.
    """
    dated = []
    for transaction in transactions:
        tx_date = _transaction_date(transaction.get("date"))
        if tx_date is not None:
            dated.append((tx_date, transaction))

    if not dated:
        return {
            "period": "all-recorded-data",
            "transactions": list(transactions),
            "used_latest_month": False,
        }

    latest_date = max(item[0] for item in dated)
    latest_key = latest_date.strftime("%Y-%m")
    selected = [
        transaction
        for tx_date, transaction in dated
        if tx_date.strftime("%Y-%m") == latest_key
    ]
    return {
        "period": latest_key,
        "transactions": selected,
        "used_latest_month": True,
    }


def calculate_savings_rate(income, expenses):
    """Return the percentage of income remaining after expenses."""
    income = _amount(income)
    expenses = _amount(expenses)
    if income <= 0:
        return None
    return round(((income - expenses) / income) * 100, 1)


def calculate_health_score(summary, savings_goal=0, savings_saved=0):
    """Calculate an educational 0-100 financial health score.

    The score is deliberately rule-based rather than an ML prediction. It uses four
    transparent components so the team can explain the calculation during the final:

    - Cash flow (30 points)
    - Budget management (25 points)
    - Savings rate / remaining income (25 points)
    - Savings-goal progress (20 points)

    The score is an educational dashboard indicator, not financial advice or a
    creditworthiness measure.
    """
    income = _amount(summary.get("income"))
    expenses = _amount(summary.get("expenses"))
    remaining = float(summary.get("remaining") or 0)
    budget_used = summary.get("budget_used_percent")
    savings_goal = _amount(savings_goal)
    savings_saved = _amount(savings_saved)

    components = {}

    # 1) Cash flow: reward keeping expenses within income.
    if income <= 0:
        cash_flow = 10 if expenses == 0 else 0
    else:
        expense_ratio = expenses / income
        if expense_ratio <= 0.70:
            cash_flow = 30
        elif expense_ratio <= 0.85:
            cash_flow = 25
        elif expense_ratio <= 1.00:
            cash_flow = 18
        elif expense_ratio <= 1.15:
            cash_flow = 8
        else:
            cash_flow = 0
    components["cash_flow"] = cash_flow

    # 2) Budget: neutral partial credit when no budget has been defined.
    if budget_used is None:
        budget_score = 12
    elif budget_used <= 75:
        budget_score = 25
    elif budget_used <= 90:
        budget_score = 20
    elif budget_used <= 100:
        budget_score = 14
    elif budget_used <= 115:
        budget_score = 6
    else:
        budget_score = 0
    components["budget_management"] = budget_score

    # 3) Savings rate / remaining income.
    savings_rate = calculate_savings_rate(income, expenses)
    if savings_rate is None:
        savings_rate_score = 8 if remaining >= 0 else 0
    elif savings_rate >= 20:
        savings_rate_score = 25
    elif savings_rate >= 10:
        savings_rate_score = 20
    elif savings_rate >= 5:
        savings_rate_score = 14
    elif savings_rate >= 0:
        savings_rate_score = 8
    else:
        savings_rate_score = 0
    components["savings_rate"] = savings_rate_score

    # 4) Savings goal progress. If no goal is set, use neutral partial credit.
    if savings_goal <= 0:
        goal_score = 10
        goal_progress = None
    else:
        goal_progress = min((savings_saved / savings_goal) * 100, 100.0)
        if goal_progress >= 100:
            goal_score = 20
        elif goal_progress >= 75:
            goal_score = 17
        elif goal_progress >= 50:
            goal_score = 14
        elif goal_progress >= 25:
            goal_score = 10
        elif goal_progress > 0:
            goal_score = 6
        else:
            goal_score = 2
    components["savings_goal"] = goal_score

    score = int(round(sum(components.values())))
    score = max(0, min(score, 100))

    if score >= 85:
        status = "Excellent"
    elif score >= 70:
        status = "Good"
    elif score >= 50:
        status = "Needs Attention"
    else:
        status = "High Risk"

    return {
        "score": score,
        "status": status,
        "components": components,
        "savings_rate_percent": savings_rate,
        "savings_goal_progress_percent": round(goal_progress, 1) if goal_progress is not None else None,
        "disclaimer": "Educational indicator only; not financial, lending, or investment advice.",
    }


def monthly_trends(transactions):
    """Aggregate dated transactions by month for trend visualization.

    Transactions without valid dates are skipped because month comparisons require a
    reliable date. Returns chronological rows ready for a front-end line/bar chart.
    """
    buckets = defaultdict(lambda: {"income": 0.0, "expenses": 0.0})
    skipped = 0

    for transaction in transactions:
        tx_date = _transaction_date(transaction.get("date"))
        if tx_date is None:
            skipped += 1
            continue

        key = tx_date.strftime("%Y-%m")
        amount = _amount(transaction.get("amount"))
        tx_type = str(transaction.get("type", "")).lower()
        if tx_type == "income":
            buckets[key]["income"] += amount
        elif tx_type == "expense":
            buckets[key]["expenses"] += amount

    rows = []
    for month in sorted(buckets):
        income = buckets[month]["income"]
        expenses = buckets[month]["expenses"]
        rows.append({
            "month": month,
            "income": round(income, 2),
            "expenses": round(expenses, 2),
            "remaining": round(income - expenses, 2),
        })

    expense_rows = [row for row in rows if row["expenses"] > 0]
    average_expenses = (
        sum(row["expenses"] for row in expense_rows) / len(expense_rows)
        if expense_rows else 0.0
    )
    highest = max(expense_rows, key=lambda row: row["expenses"], default=None)
    lowest = min(expense_rows, key=lambda row: row["expenses"], default=None)

    return {
        "months": rows,
        "average_monthly_expenses": round(average_expenses, 2),
        "highest_spending_month": highest,
        "lowest_spending_month": lowest,
        "skipped_undated_transactions": skipped,
    }


def _percent_change(current, previous):
    """Return percentage change, with None when there is no valid baseline."""
    if previous == 0:
        return None if current != 0 else 0.0
    return round(((current - previous) / previous) * 100, 1)


def compare_latest_months(transactions):
    """Compare the two latest months that contain dated transactions."""
    trends = monthly_trends(transactions)
    months = trends["months"]

    if not months:
        return {
            "available": False,
            "message": "Add dated transactions to compare monthly activity.",
            "current": None,
            "previous": None,
            "changes": None,
        }

    current = months[-1]
    previous = months[-2] if len(months) >= 2 else None

    if previous is None:
        return {
            "available": False,
            "message": "At least two months of dated transactions are needed for comparison.",
            "current": current,
            "previous": None,
            "changes": None,
        }

    changes = {
        "income_percent": _percent_change(current["income"], previous["income"]),
        "expenses_percent": _percent_change(current["expenses"], previous["expenses"]),
        "remaining_percent": _percent_change(current["remaining"], previous["remaining"]),
        "income_difference": round(current["income"] - previous["income"], 2),
        "expenses_difference": round(current["expenses"] - previous["expenses"], 2),
        "remaining_difference": round(current["remaining"] - previous["remaining"], 2),
    }

    return {
        "available": True,
        "message": "Latest two months compared successfully.",
        "current": current,
        "previous": previous,
        "changes": changes,
    }


def savings_projection(goal, current_savings, monthly_contribution, monthly_expense_reduction=0):
    """Project time to a savings goal and an optional what-if scenario.

    The optional expense reduction is treated as additional monthly savings. No interest
    or investment return is assumed, keeping the calculation transparent for the course.
    """
    goal = _amount(goal)
    current_savings = _amount(current_savings)
    monthly_contribution = _amount(monthly_contribution)
    monthly_expense_reduction = _amount(monthly_expense_reduction)

    if goal <= 0:
        raise ValueError("Savings goal must be greater than zero.")

    remaining = max(goal - current_savings, 0.0)

    if remaining == 0:
        base_months = 0
    elif monthly_contribution <= 0:
        base_months = None
    else:
        base_months = math.ceil(remaining / monthly_contribution)

    scenario_contribution = monthly_contribution + monthly_expense_reduction
    if remaining == 0:
        scenario_months = 0
    elif scenario_contribution <= 0:
        scenario_months = None
    else:
        scenario_months = math.ceil(remaining / scenario_contribution)

    months_saved = None
    if base_months is not None and scenario_months is not None:
        months_saved = max(base_months - scenario_months, 0)

    progress = min((current_savings / goal) * 100, 100.0)

    return {
        "goal": round(goal, 2),
        "current_savings": round(current_savings, 2),
        "remaining_to_goal": round(remaining, 2),
        "progress_percent": round(progress, 1),
        "monthly_contribution": round(monthly_contribution, 2),
        "months_to_goal": base_months,
        "projected_monthly_savings_with_scenario": round(scenario_contribution, 2),
        "expense_reduction_scenario": round(monthly_expense_reduction, 2),
        "scenario_months_to_goal": scenario_months,
        "months_saved_by_scenario": months_saved,
        "assumptions": "Simple projection with no interest or investment return.",
    }
