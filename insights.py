"""Personalized, rule-based insight generation for the final project."""


def generate_personalized_insights(summary, health, trends, comparison, savings_goal=0, savings_saved=0):
    """Return plain-English insights derived from the user's own dashboard data."""
    insights = []

    income = float(summary.get("income") or 0)
    expenses = float(summary.get("expenses") or 0)
    remaining = float(summary.get("remaining") or 0)
    categories = summary.get("categories") or {}

    # Cash-flow insight
    if income <= 0 and expenses <= 0:
        insights.append({
            "type": "info",
            "title": "Start with your transactions",
            "message": "Add income and expenses to generate personalized financial insights.",
        })
    elif remaining < 0:
        insights.append({
            "type": "warning",
            "title": "Expenses are above income",
            "message": f"Expenses exceed income by ${abs(remaining):,.2f} in the current transaction set.",
        })
    else:
        insights.append({
            "type": "positive",
            "title": "Positive cash flow",
            "message": f"You currently have ${remaining:,.2f} remaining after recorded expenses.",
        })

    # Largest expense category
    positive_categories = [(name, float(value)) for name, value in categories.items() if float(value or 0) > 0]
    if positive_categories and expenses > 0:
        category, amount = max(positive_categories, key=lambda item: item[1])
        share = amount / expenses * 100
        insights.append({
            "type": "info",
            "title": "Largest spending category",
            "message": f"{category} is the largest expense category at ${amount:,.2f}, or {share:.1f}% of recorded expenses.",
        })

    # Budget insight
    budget_status = summary.get("budget_status")
    if budget_status == "over":
        insights.append({
            "type": "warning",
            "title": "Budget exceeded",
            "message": summary.get("budget_message", "The current budget has been exceeded."),
        })
    elif budget_status == "under" and summary.get("budget_used_percent") is not None:
        used = float(summary["budget_used_percent"])
        if used >= 80:
            insights.append({
                "type": "warning",
                "title": "Budget is getting tight",
                "message": f"You have used {used:.1f}% of the budget. Review upcoming expenses before adding new discretionary spending.",
            })
        else:
            insights.append({
                "type": "positive",
                "title": "Budget currently on track",
                "message": f"You have used {used:.1f}% of the budget so far.",
            })

    # Health-score insight
    insights.append({
        "type": "score",
        "title": "Financial health indicator",
        "message": f"The educational health score is {health['score']}/100 ({health['status']}).",
    })

    # Savings goal insight
    try:
        goal = float(savings_goal or 0)
        saved = float(savings_saved or 0)
    except (TypeError, ValueError):
        goal = saved = 0
    if goal > 0:
        progress = min(saved / goal * 100, 100)
        remaining_goal = max(goal - saved, 0)
        if remaining_goal == 0:
            text = "Your recorded savings goal has been reached."
            insight_type = "positive"
        else:
            text = f"Savings are {progress:.1f}% toward the goal, with ${remaining_goal:,.2f} remaining."
            insight_type = "info"
        insights.append({"type": insight_type, "title": "Savings goal progress", "message": text})

    # Month-over-month insight
    if comparison.get("available"):
        change = comparison["changes"]["expenses_percent"]
        diff = comparison["changes"]["expenses_difference"]
        if change is not None:
            if diff > 0:
                text = f"Expenses increased {abs(change):.1f}% compared with the previous recorded month."
                kind = "warning"
            elif diff < 0:
                text = f"Expenses decreased {abs(change):.1f}% compared with the previous recorded month."
                kind = "positive"
            else:
                text = "Expenses were unchanged from the previous recorded month."
                kind = "info"
            insights.append({"type": kind, "title": "Monthly spending change", "message": text})

    # Trend insight
    highest = trends.get("highest_spending_month")
    if highest:
        insights.append({
            "type": "info",
            "title": "Highest recorded spending month",
            "message": f"{highest['month']} currently has the highest recorded expenses at ${highest['expenses']:,.2f}.",
        })

    return insights
