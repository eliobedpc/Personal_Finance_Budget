# Final Project Backend Handoff — Eli → Stefan

## What changed

The existing midterm front end was intentionally left unchanged. Eli's final-project work adds backend calculations and API routes for the five agreed enhancements:

1. Financial Health Score
2. Personalized Financial Insights
3. Monthly Spending Trends
4. Month-over-Month Comparison
5. Savings Projection / What-If Simulator

New Python modules:

- `finance_logic.py` — all reusable financial calculations
- `insights.py` — personalized, rule-based insight generation
- `test_final_backend.py` — backend checks

Updated file:

- `app.py` — imports the new modules and exposes JSON API endpoints

No new front-end HTML/CSS/JavaScript was added. Stefan can decide how to visualize the returned data.

---

## Recommended endpoint for Stefan

### `POST /api/intelligence`

This is the easiest route to use. It returns all new dashboard intelligence in one request.

### Request example

```json
{
  "transactions": [
    {
      "date": "2026-10-01",
      "description": "Paycheck",
      "type": "income",
      "category": "Other",
      "amount": 5000
    },
    {
      "date": "2026-10-05",
      "description": "Rent",
      "type": "expense",
      "category": "Housing",
      "amount": 1600
    }
  ],
  "budget": 4000,
  "savings_goal": 10000,
  "savings_saved": 3000,
  "monthly_contribution": 500,
  "expense_reduction": 200
}
```

`monthly_contribution` and `expense_reduction` are optional. If no monthly contribution is sent, the response still contains health, trends, comparison, and insights; `savings_projection` will be `null`.

### Response sections

```json
{
  "summary": {},
  "current_period": "2026-11",
  "current_period_summary": {},
  "health": {},
  "trends": {},
  "comparison": {},
  "insights": [],
  "savings_projection": {}
}
```

---

## 1. Financial Health Score

Also available separately at:

`POST /api/financial-health`

Example response:

```json
{
  "score": 85,
  "status": "Excellent",
  "components": {
    "cash_flow": 30,
    "budget_management": 20,
    "savings_rate": 25,
    "savings_goal": 10
  },
  "savings_rate_percent": 57.8,
  "savings_goal_progress_percent": 30.0,
  "disclaimer": "Educational indicator only; not financial, lending, or investment advice."
}
```

### Suggested visualization

- Large 0–100 score/gauge
- Status badge
- Four small component bars/cards
- Keep the disclaimer visible

### Score weighting

- Cash flow: 30 points
- Budget management: 25 points
- Savings rate: 25 points
- Savings-goal progress: 20 points

The formula is deliberately rule-based and explainable; it is not an ML credit score. When dated transactions exist, the health score uses the latest recorded month so one monthly budget is not compared against multiple months of spending.

---

## 2. Monthly Spending Trends

Also available at:

`POST /api/monthly-analysis`

Response:

```json
{
  "trends": {
    "months": [
      {
        "month": "2026-10",
        "income": 5000.0,
        "expenses": 2200.0,
        "remaining": 2800.0
      },
      {
        "month": "2026-11",
        "income": 5200.0,
        "expenses": 2100.0,
        "remaining": 3100.0
      }
    ],
    "average_monthly_expenses": 2150.0,
    "highest_spending_month": {},
    "lowest_spending_month": {},
    "skipped_undated_transactions": 0
  },
  "comparison": {}
}
```

### Suggested visualization

- Line chart or grouped bar chart with month on X-axis
- Series: income, expenses, remaining
- Small cards for average expenses, highest month, lowest month

Transactions without a valid `YYYY-MM-DD` date are skipped from monthly analysis and counted in `skipped_undated_transactions`.

---

## 3. Month-over-Month Comparison

Returned inside `/api/monthly-analysis` and `/api/intelligence`.

Example:

```json
{
  "available": true,
  "current": {
    "month": "2026-11",
    "income": 5200.0,
    "expenses": 2100.0,
    "remaining": 3100.0
  },
  "previous": {
    "month": "2026-10",
    "income": 5000.0,
    "expenses": 2200.0,
    "remaining": 2800.0
  },
  "changes": {
    "income_percent": 4.0,
    "expenses_percent": -4.5,
    "remaining_percent": 10.7,
    "income_difference": 200.0,
    "expenses_difference": -100.0,
    "remaining_difference": 300.0
  }
}
```

If only one month exists, `available` is false and the response explains that two months are needed.

### Suggested visualization

Three comparison cards:

- Income: current vs previous
- Expenses: current vs previous
- Remaining: current vs previous

Use arrows/positive-negative styling on the front end.

---

## 4. Personalized Insights

Returned by `/api/intelligence` as an array:

```json
[
  {
    "type": "positive",
    "title": "Positive cash flow",
    "message": "You currently have $3,100.00 remaining after recorded expenses."
  },
  {
    "type": "info",
    "title": "Largest spending category",
    "message": "Housing is the largest expense category..."
  }
]
```

Possible `type` values:

- `positive`
- `warning`
- `info`
- `score`

### Suggested visualization

Insight cards, alert tiles, or a rotating insight area. The front end should style by `type` rather than parsing message text.

---

## 5. Savings Projection / What-If Simulator

Separate endpoint:

`POST /api/savings-projection`

Request:

```json
{
  "goal": 10000,
  "current_savings": 3000,
  "monthly_contribution": 500,
  "expense_reduction": 200
}
```

Response:

```json
{
  "goal": 10000.0,
  "current_savings": 3000.0,
  "remaining_to_goal": 7000.0,
  "progress_percent": 30.0,
  "monthly_contribution": 500.0,
  "months_to_goal": 14,
  "expense_reduction_scenario": 200.0,
  "projected_monthly_savings_with_scenario": 700.0,
  "scenario_months_to_goal": 10,
  "months_saved_by_scenario": 4,
  "assumptions": "Simple projection with no interest or investment return."
}
```

If monthly contribution is zero and the goal has not been met, `months_to_goal` is `null` rather than causing an error.

### Suggested visualization

- Goal/current contribution inputs
- Optional "reduce expenses by" input
- Current projection card
- What-if projection card
- Progress bar
- "Months saved" result

---

## Front-end call example

Stefan can extend the existing JavaScript refresh flow with something similar to:

```javascript
const response = await fetch('/api/intelligence', {
  method: 'POST',
  headers: {'Content-Type': 'application/json'},
  body: JSON.stringify({
    transactions,
    budget,
    savings_goal: savingsGoal,
    savings_saved: savingsSaved,
    monthly_contribution: 500,
    expense_reduction: 0
  })
});

const intelligence = await response.json();
```

Then use:

```javascript
intelligence.health
intelligence.trends
intelligence.comparison
intelligence.insights
intelligence.savings_projection
```

No front-end field names have been forced by the backend, so Stefan can design the UI freely.

---

## Important project assumptions

1. Monthly analysis uses only dated transactions.
2. Financial Health Score and personalized insights use the latest dated month when dates exist; otherwise they fall back to all recorded data.
3. The latest two months present in the data are compared; it does not assume the computer's current calendar month.
4. Savings projections assume no interest or investment return.
5. The Financial Health Score is an educational rule-based indicator, not a lending score or financial recommendation.
6. Existing midterm `/api/summary`, Excel, currency, and ML analysis routes remain intact.

---

## Testing

After dependencies are installed:

```bash
python test_final_backend.py
```

The test checks:

- score range
- two-month aggregation
- month-over-month differences
- savings projection
- what-if scenario
- personalized insights
- `/api/intelligence` Flask response
- undated transaction handling
- zero-contribution savings projection

---

## Files Stefan should receive

Stefan should receive the whole project folder, but the files Eli changed/added are:

- `app.py` — UPDATED
- `finance_logic.py` — NEW
- `insights.py` — NEW
- `test_final_backend.py` — NEW
- `ELI_BACKEND_HANDOFF.md` — NEW

The existing files below are unchanged and remain Stefan's working area:

- `templates/dashboard.html`
- `static/dashboard.js`
- `static/styles.css`

This separation is intentional so Eli's backend work can be merged before Stefan completes the final visual design.
