// Personal Finance & Budget Dashboard
// Stefan: base page interactions, Excel import/export, Flask connection.
// Eli: calculations integration, visualizations, persistence, editing, dates,
// custom categories, savings goal, currency converter, and final integration.

let transactions = [];
let budget = '0';
let savingsGoal = '0';
let savingsSaved = '0';
let editingIndex = null;
let tipTimer = null;
let statusTimer = null;

const STORAGE_KEY = 'balance-dashboard-state-v2';
const DEFAULT_CATEGORIES = ['Housing', 'Food', 'Transport', 'Entertainment', 'Utilities', 'Other'];
const element = id => document.getElementById(id);
const dollars = value => new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'}).format(Number(value || 0));
const percent = value => value === null || value === undefined ? 'N/A' : `${Number(value).toFixed(1)}%`;

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function titleCase(value) {
  const text = String(value || '');
  return text ? text.charAt(0).toUpperCase() + text.slice(1).toLowerCase() : '';
}

function message(text, error = false, keep = false) {
  const box = element('status');
  if (statusTimer) clearTimeout(statusTimer);
  box.textContent = text;
  box.classList.toggle('error', error);
  box.classList.toggle('success', !error);
  box.hidden = !text;
  if (text && !keep) {
    statusTimer = setTimeout(() => { box.hidden = true; }, 5000);
  }
}

function markInvalid(field, text) {
  document.querySelectorAll('.field-error').forEach(item => item.classList.remove('field-error'));
  field.classList.add('field-error');
  field.focus();
  message(text, true, true);
}

function clearInvalid() {
  document.querySelectorAll('.field-error').forEach(item => item.classList.remove('field-error'));
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    transactions,
    budget,
    savingsGoal,
    savingsSaved
  }));
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return false;
    transactions = Array.isArray(saved.transactions) ? saved.transactions : [];
    budget = String(saved.budget ?? '0');
    savingsGoal = String(saved.savingsGoal ?? '0');
    savingsSaved = String(saved.savingsSaved ?? '0');
    return true;
  } catch (_) {
    return false;
  }
}

function categoryValue() {
  if (element('category').value === '__custom__') {
    return element('custom-category').value.trim();
  }
  return element('category').value;
}

function syncCategoryInput() {
  const custom = element('category').value === '__custom__';
  element('custom-category').hidden = !custom;
  if (custom) element('custom-category').focus();
}

function setCategoryForEdit(category) {
  if (DEFAULT_CATEGORIES.includes(category)) {
    element('category').value = category;
    element('custom-category').hidden = true;
    element('custom-category').value = '';
  } else {
    element('category').value = '__custom__';
    element('custom-category').hidden = false;
    element('custom-category').value = category;
  }
}

function resetTransactionForm() {
  editingIndex = null;
  element('transaction-heading').textContent = 'Add a transaction';
  element('edit-badge').hidden = true;
  element('transaction-submit').textContent = 'Add transaction';
  element('cancel-edit').hidden = true;
  element('type').value = 'expense';
  element('transaction-date').value = todayISO();
  element('description').value = '';
  element('amount').value = '';
  element('category').value = 'Housing';
  element('custom-category').value = '';
  element('custom-category').hidden = true;
  element('category').disabled = false;
  clearInvalid();
  element('type').focus();
}

function beginEdit(index) {
  const transaction = transactions[index];
  editingIndex = index;
  element('transaction-heading').textContent = 'Edit transaction';
  element('edit-badge').hidden = false;
  element('transaction-submit').textContent = 'Save changes';
  element('cancel-edit').hidden = false;
  element('type').value = transaction.type;
  element('transaction-date').value = transaction.date || '';
  element('description').value = transaction.description;
  element('amount').value = transaction.amount;
  setCategoryForEdit(transaction.category || 'Other');
  element('category').disabled = transaction.type === 'income';
  element('transaction-form').scrollIntoView({behavior: 'smooth', block: 'center'});
  element('type').focus();
}

function renderCashFlow(summary) {
  const chart = element('cash-flow-chart');
  chart.replaceChildren();
  const values = [['Income', summary.income], ['Expenses', summary.expenses], ['Remaining', summary.remaining]];
  const maxValue = Math.max(1, ...values.map(([, value]) => Math.abs(value)));

  for (const [labelText, value] of values) {
    const row = document.createElement('div'); row.className = 'flow-row';
    const label = document.createElement('div'); label.className = 'flow-label';
    const name = document.createElement('span'); name.textContent = labelText;
    const amount = document.createElement('strong'); amount.textContent = dollars(value);
    if (value < 0) amount.classList.add('negative');
    label.append(name, amount);
    const track = document.createElement('div'); track.className = 'flow-track';
    const bar = document.createElement('div');
    bar.className = `flow-bar flow-${labelText.toLowerCase()}`;
    if (value < 0) bar.classList.add('negative-bar');
    bar.style.width = `${Math.abs(value) / maxValue * 100}%`;
    track.append(bar); row.append(label, track); chart.append(row);
  }
}

function renderAllocation(summary) {
  const donut = element('allocation-donut');
  const spent = summary.expenses;
  const income = summary.income;
  const remaining = summary.remaining;
  element('allocation-spent').textContent = dollars(spent);
  element('allocation-remaining').textContent = dollars(remaining);
  element('allocation-remaining').classList.toggle('negative', remaining < 0);

  if (income <= 0) {
    donut.style.setProperty('--spent-percent', '0%');
    element('allocation-percent').textContent = 'N/A';
    element('allocation-note').textContent = 'Add income to calculate allocation.';
    return;
  }

  const spentPercent = spent / income * 100;
  donut.style.setProperty('--spent-percent', `${Math.min(Math.max(spentPercent, 0), 100)}%`);
  element('allocation-percent').textContent = `${spentPercent.toFixed(1)}%`;
  element('allocation-note').textContent = remaining < 0
    ? `Spending is ${dollars(Math.abs(remaining))} above income.`
    : `${dollars(remaining)} remains after expenses.`;
}

function renderTips(tips) {
  const tipList = Array.isArray(tips) && tips.length ? tips : [{
    message: 'Track income and expenses regularly to understand where your money is going.',
    source: 'Dashboard guidance', url: ''
  }];
  if (tipTimer) clearInterval(tipTimer);
  let index = 0;

  const showTip = () => {
    const tip = tipList[index];
    const track = element('tip-track');
    element('tip-text').textContent = tip.message;
    const source = element('tip-source');
    if (tip.url) {
      source.href = tip.url;
      source.textContent = `Source: ${tip.source} ↗`;
      source.hidden = false;
    } else source.hidden = true;
    track.classList.remove('ticker-move');
    void track.offsetWidth;
    track.classList.add('ticker-move');
    index = (index + 1) % tipList.length;
  };

  showTip();
  if (tipList.length > 1) tipTimer = setInterval(showTip, 11000);
}

function renderBudget(summary) {
  const used = summary.budget_used_percent;
  const status = element('budget-status');
  const bar = element('budget-progress-bar');
  if (used === null || used === undefined) {
    element('budget-used').textContent = percent(used);
    element('budget-used')._numValue = undefined;
  } else {
    tweenNumber(element('budget-used'), used, percent);
  }
  element('income-spent').textContent = `Income spent: ${percent(summary.income_spent_percent)}`;
  status.textContent = summary.budget_message;
  status.className = '';

  if (summary.budget_status === 'not_set') {
    status.classList.add('budget-neutral');
    bar.style.width = '0%';
    bar.className = '';
  } else if (summary.budget_status === 'over') {
    status.classList.add('budget-over');
    bar.style.width = '100%';
    bar.className = 'over';
  } else {
    status.classList.add('budget-under');
    bar.style.width = `${Math.min(Math.max(used || 0, 0), 100)}%`;
    bar.className = used >= 80 ? 'warning' : '';
  }
}

function shareLabel(share) {
  if (share > 0 && share < 0.1) return '<0.1%';
  if (share < 1) return `${share.toFixed(2)}%`;
  return `${share.toFixed(1)}%`;
}

function renderCategoryChart(summary) {
  const chart = element('chart');
  chart.replaceChildren();
  if (!summary.expenses) {
    const note = document.createElement('p');
    note.className = 'muted';
    note.textContent = 'No spending yet. Your chart will appear after an expense is added.';
    chart.append(note);
    return;
  }

  const entries = Object.entries(summary.categories)
    .filter(([, total]) => Number(total) > 0)
    .sort((a, b) => b[1] - a[1]);

  for (const [category, total] of entries) {
    const share = Number(total) / summary.expenses * 100;
    const row = document.createElement('div'); row.className = 'chart-row';
    const label = document.createElement('div'); label.className = 'chart-label';
    const name = document.createElement('span'); name.textContent = category;
    const value = document.createElement('span'); value.className = 'chart-value';
    const amount = document.createElement('strong'); amount.textContent = dollars(total);
    const pill = document.createElement('span'); pill.className = 'percent-pill'; pill.textContent = shareLabel(share);
    if (share >= 50) pill.classList.add('share-large');
    else if (share >= 25) pill.classList.add('share-medium');
    value.append(amount, pill); label.append(name, value);

    const track = document.createElement('div'); track.className = 'track'; track.setAttribute('aria-hidden', 'true');
    const bar = document.createElement('div'); bar.className = 'bar';
    if (share >= 50) bar.classList.add('bar-large');
    else if (share >= 25) bar.classList.add('bar-medium');
    bar.style.width = `${Math.max(share, 0.6)}%`;
    track.append(bar); row.append(label, track); chart.append(row);
  }
}

function renderSavings() {
  const goal = Number(savingsGoal || 0);
  const saved = Number(savingsSaved || 0);
  element('savings-goal').value = savingsGoal;
  element('savings-saved').value = savingsSaved;

  if (goal <= 0) {
    element('savings-progress-bar').style.width = '0%';
    element('savings-percent').textContent = 'No goal set';
    element('savings-message').textContent = 'Set a savings goal to track progress.';
    return;
  }

  const progress = saved / goal * 100;
  element('savings-progress-bar').style.width = `${Math.min(progress, 100)}%`;
  element('savings-percent').textContent = `${progress.toFixed(1)}% complete`;
  const remaining = Math.max(goal - saved, 0);
  element('savings-message').textContent = remaining > 0
    ? `${dollars(remaining)} to go toward your ${dollars(goal)} goal.`
    : `Goal reached! You have saved ${dollars(saved)}.`;
}

function renderTransactions() {
  const body = element('transactions');
  body.replaceChildren();
  transactions.forEach((transaction, index) => {
    const row = document.createElement('tr');
    const values = [
      transaction.date || '—',
      transaction.description,
      titleCase(transaction.type),
      transaction.type === 'income' ? '—' : transaction.category,
      dollars(transaction.amount)
    ];
    values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); });

    const actions = document.createElement('td'); actions.className = 'row-actions';
    const edit = document.createElement('button'); edit.className = 'edit'; edit.textContent = 'Edit';
    edit.addEventListener('click', () => beginEdit(index));
    const remove = document.createElement('button'); remove.className = 'remove'; remove.textContent = 'Remove';
    remove.addEventListener('click', () => update(transactions.filter((_, i) => i !== index), budget, 'Transaction removed.'));
    actions.append(edit, remove); row.append(actions); body.append(row);
  });
  element('count').textContent = `${transactions.length} ${transactions.length === 1 ? 'ENTRY' : 'ENTRIES'}`;
  element('empty').hidden = transactions.length > 0;
}

function render(summary) {
  ['income', 'expenses', 'remaining'].forEach(key => tweenNumber(element(key), summary[key], dollars));
  element('remaining').classList.toggle('negative', summary.remaining < 0);
  renderBudget(summary);
  renderCashFlow(summary);
  renderAllocation(summary);
  renderTips(summary.tips);
  renderCategoryChart(summary);
  renderTransactions();
  renderSavings();
  refreshIntelligence();
}

async function update(nextTransactions, nextBudget, successMessage = '') {
  document.querySelectorAll('button').forEach(button => button.disabled = true);
  clearInvalid();
  try {
    const response = await fetch('/api/summary', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({transactions: nextTransactions, budget: nextBudget, savings_goal: savingsGoal, savings_saved: savingsSaved})
    });
    const summary = await response.json();
    if (!response.ok) throw new Error(summary.error || 'Unable to calculate totals.');
    transactions = nextTransactions;
    budget = String(nextBudget);
    element('budget').value = budget;
    render(summary);
    saveState();
    if (successMessage) message(successMessage);
    return true;
  } catch (error) {
    message(`${error.message} Your last successful totals are unchanged.`, true, true);
    return false;
  } finally {
    document.querySelectorAll('button').forEach(button => button.disabled = false);
  }
}

function validateTransactionForm() {
  const description = element('description').value.trim();
  const amount = Number(element('amount').value);
  if (!description) { markInvalid(element('description'), 'Please enter a description.'); return null; }
  if (!element('amount').value || !Number.isFinite(amount) || amount <= 0) { markInvalid(element('amount'), 'Please enter an amount greater than $0.'); return null; }
  const category = categoryValue();
  if (element('type').value === 'expense' && !category) { markInvalid(element('custom-category'), 'Please enter a custom category name.'); return null; }
  return {
    date: element('transaction-date').value,
    description,
    type: element('type').value,
    amount: element('amount').value,
    category: element('type').value === 'income' ? 'Other' : category
  };
}

element('type').addEventListener('change', () => {
  const income = element('type').value === 'income';
  element('category').disabled = income;
  element('custom-category').disabled = income;
});
element('category').addEventListener('change', syncCategoryInput);
element('cancel-edit').addEventListener('click', resetTransactionForm);

element('transaction-form').addEventListener('submit', async event => {
  event.preventDefault();
  const transaction = validateTransactionForm();
  if (!transaction) return;
  const next = [...transactions];
  let text;
  if (editingIndex === null) {
    next.push(transaction); text = 'Transaction added.';
  } else {
    next[editingIndex] = transaction; text = 'Transaction updated.';
  }
  if (await update(next, budget, text)) resetTransactionForm();
});

element('budget-form').addEventListener('submit', async event => {
  event.preventDefault();
  const value = element('budget').value;
  if (value === '' || Number(value) < 0) return markInvalid(element('budget'), 'Budget must be $0 or greater.');
  await update(transactions, value, Number(value) === 0 ? 'Budget cleared.' : 'Monthly budget updated.');
});

element('savings-form').addEventListener('submit', event => {
  event.preventDefault();
  const goal = Number(element('savings-goal').value);
  const saved = Number(element('savings-saved').value);
  if (!Number.isFinite(goal) || goal < 0) return markInvalid(element('savings-goal'), 'Savings goal must be $0 or greater.');
  if (!Number.isFinite(saved) || saved < 0) return markInvalid(element('savings-saved'), 'Current savings must be $0 or greater.');
  savingsGoal = String(goal);
  savingsSaved = String(saved);
  renderSavings(); saveState(); refreshIntelligence(); message(goal > 0 ? 'Savings goal updated.' : 'Savings goal cleared.');
});

element('demo').addEventListener('click', () => {
  if (transactions.length && !window.confirm('Replace the current entries with the sample data?')) return;
  // Three months of fictional data so trends and month-over-month have something to show.
  const monthDate = (monthsBack, day) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - monthsBack);
    d.setDate(day);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const sample = [];
  [
    {back: 2, pay: 3000, groceries: 420, fun: 260, gas: 170},
    {back: 1, pay: 3000, groceries: 380, fun: 190, gas: 160},
    {back: 0, pay: 3150, groceries: 350, fun: 120, gas: 150}
  ].forEach(m => {
    sample.push(
      {date: monthDate(m.back, 1), description: 'Monthly pay', type: 'income', amount: String(m.pay), category: 'Other'},
      {date: monthDate(m.back, 2), description: 'Rent', type: 'expense', amount: '1000', category: 'Housing'},
      {date: monthDate(m.back, 8), description: 'Groceries', type: 'expense', amount: String(m.groceries), category: 'Food'},
      {date: monthDate(m.back, 12), description: 'Pet supplies', type: 'expense', amount: '45', category: 'Pets'},
      {date: monthDate(m.back, 15), description: 'Gas', type: 'expense', amount: String(m.gas), category: 'Transport'},
      {date: monthDate(m.back, 20), description: 'Movies & dining', type: 'expense', amount: String(m.fun), category: 'Entertainment'}
    );
  });
  if (Number(savingsGoal) <= 0) { savingsGoal = '10000'; savingsSaved = '3000'; }
  update(sample, '2000', 'Sample data loaded: three fictional months.');
});

// Excel import/export
element('import').addEventListener('click', () => element('import-file').click());
element('import-file').addEventListener('change', async () => {
  const file = element('import-file').files[0]; element('import-file').value = '';
  if (!file) return;
  if (transactions.length && !window.confirm('Replace the current entries with the spreadsheet?')) return;
  message('Importing…', false, true);
  try {
    const form = new FormData(); form.append('file', file);
    const response = await fetch('/api/import', {method: 'POST', body: form});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Unable to import the spreadsheet.');
    savingsGoal = String(data.savings_goal ?? '0');
    savingsSaved = String(data.savings_saved ?? '0');
    await update(data.transactions, data.budget, `Imported ${data.transactions.length} transactions from ${file.name}.`);
  } catch (error) { message(`${error.message} Your current entries are unchanged.`, true, true); }
});

element('export').addEventListener('click', async () => {
  if (!transactions.length) return message('Add a transaction before exporting.', true, true);
  message('Preparing spreadsheet…', false, true);
  try {
    const response = await fetch('/api/export', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({transactions, budget, savings_goal: savingsGoal, savings_saved: savingsSaved})
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || 'Unable to export the spreadsheet.');
    }
    const name = response.headers.get('content-disposition')?.match(/filename="?([^";]+)"?/)?.[1] || 'budget.xlsx';
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await response.blob()); link.download = name; link.click();
    URL.revokeObjectURL(link.href); message(`Exported ${transactions.length} transactions to ${name}.`);
  } catch (error) { message(error.message, true, true); }
});

element('clear-saved').addEventListener('click', async () => {
  if (!window.confirm('Clear all saved dashboard data from this browser?')) return;
  localStorage.removeItem(STORAGE_KEY);
  transactions = []; budget = '0'; savingsGoal = '0'; savingsSaved = '0';
  await update([], '0', 'Saved dashboard data cleared.');
  resetTransactionForm();
});

// Currency converter
element('converter-form').addEventListener('submit', async event => {
  event.preventDefault();
  const amountField = element('convert-amount');
  const amount = Number(amountField.value);
  if (!amountField.value || !Number.isFinite(amount) || amount < 0) return markInvalid(amountField, 'Enter a valid amount to convert.');
  element('converter-result').textContent = 'Converting…';
  try {
    const response = await fetch('/api/convert', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({amount, from: element('convert-from').value, to: element('convert-to').value})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Unable to convert currency.');
    element('converter-result').innerHTML = `<strong>${Number(data.amount).toLocaleString(undefined, {maximumFractionDigits: 2})} ${data.from}</strong><span>=</span><strong>${Number(data.converted).toLocaleString(undefined, {maximumFractionDigits: 2})} ${data.to}</strong><small>Rate: 1 ${data.from} = ${Number(data.rate).toFixed(4)} ${data.to}${data.date ? ` · ${data.date}` : ''}</small>`;
  } catch (error) {
    element('converter-result').textContent = error.message;
    message(error.message, true, true);
  }
});

async function loadExchangeRates() {
  try {
    const response = await fetch('/api/exchange-rates');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Unable to load exchange rates.');
    const container = element('exchange-rates'); container.replaceChildren();
    for (const currency of ['EUR', 'GBP', 'MXN', 'CAD', 'JPY']) {
      const card = document.createElement('article');
      const label = document.createElement('p'); label.textContent = `1 USD → ${currency}`;
      const value = document.createElement('strong'); value.textContent = data.rates[currency] !== undefined ? Number(data.rates[currency]).toFixed(4) : 'N/A';
      card.append(label, value); container.append(card);
    }
    element('exchange-date').textContent = data.date ? `Exchange-rate date: ${data.date} · Source: ${data.source}` : `Source: ${data.source}`;
  } catch (error) {
    element('exchange-rates').textContent = 'Exchange rates are temporarily unavailable.';
    element('exchange-date').textContent = '';
  }
}

// Startup
(async function start() {
  element('transaction-date').value = todayISO();
  const restored = loadState();
  element('budget').value = budget;
  element('savings-goal').value = savingsGoal;
  element('savings-saved').value = savingsSaved;
  await update(transactions, budget, restored ? 'Saved dashboard data restored.' : 'Ready. Add your first transaction or load a sample month.');
  loadExchangeRates();
})();

// =========================================================
// Stefan: Final project — Financial Intelligence front end.
// One POST /api/intelligence call (Eli's backend) feeds the
// health score, insights, monthly trends, month-over-month
// comparison, and the savings projection / what-if simulator.
// =========================================================

const SIM_KEY = 'balance-simulator-v1';
const HEALTH_MAX = {cash_flow: 30, budget_management: 25, savings_rate: 25, savings_goal: 20};
const HEALTH_LABELS = {
  cash_flow: 'Cash flow',
  budget_management: 'Budget management',
  savings_rate: 'Savings rate',
  savings_goal: 'Savings-goal progress'
};
const STATUS_CLASS = {'Excellent': 'status-excellent', 'Good': 'status-good', 'Needs Attention': 'status-attention', 'High Risk': 'status-risk'};
let intelRequest = 0;
let simTimer = null;

const monthName = key => {
  if (!/^\d{4}-\d{2}$/.test(String(key || ''))) return '—';
  const [y, m] = String(key).split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-US', {month: 'short', year: 'numeric'});
};
const shortDollars = value => {
  const n = Number(value || 0);
  return Math.abs(n) >= 1000 ? `${n < 0 ? '-' : ''}$${(Math.abs(n) / 1000).toFixed(1)}k` : `${n < 0 ? '-' : ''}$${Math.round(Math.abs(n))}`;
};
function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function loadSimulator() {
  try {
    const saved = JSON.parse(localStorage.getItem(SIM_KEY) || 'null');
    if (saved) {
      element('monthly-contribution').value = saved.contribution ?? 500;
      element('expense-reduction').value = saved.reduction ?? 0;
    }
  } catch (_) { /* keep defaults */ }
  element('expense-reduction-range').value = element('expense-reduction').value;
}
function saveSimulator() {
  try {
    localStorage.setItem(SIM_KEY, JSON.stringify({
      contribution: element('monthly-contribution').value,
      reduction: element('expense-reduction').value
    }));
  } catch (_) { /* storage unavailable */ }
}
function simulatorValues() {
  const contribution = Math.max(Number(element('monthly-contribution').value) || 0, 0);
  const reduction = Math.max(Number(element('expense-reduction').value) || 0, 0);
  return {contribution, reduction};
}

async function refreshIntelligence() {
  const requestId = ++intelRequest;
  const {contribution, reduction} = simulatorValues();
  try {
    const response = await fetch('/api/intelligence', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        transactions,
        budget,
        savings_goal: savingsGoal,
        savings_saved: savingsSaved,
        monthly_contribution: contribution,
        expense_reduction: reduction
      })
    });
    const data = await response.json();
    if (requestId !== intelRequest) return; // a newer request is in flight
    if (!response.ok) throw new Error(data.error || 'Unable to load financial intelligence.');
    renderIntelligence(data);
  } catch (error) {
    if (requestId !== intelRequest) return;
    element('insights').replaceChildren(make('p', 'muted', `${error.message}`));
  }
}

function renderIntelligence(data) {
  element('intel-period').textContent = !transactions.length
    ? 'NO ACTIVITY YET'
    : monthName(data.current_period) !== '—'
      ? `LATEST MONTH · ${monthName(data.current_period).toUpperCase()}`
      : 'ALL RECORDED DATA';
  // A monthly budget should be compared with one month of spending, not all
  // recorded months, so the budget card uses the latest dated month when present.
  const period = monthName(data.current_period);
  if (data.current_period_summary && period !== '—') {
    renderBudget(data.current_period_summary);
    element('budget-label').textContent = `Monthly budget · ${period}`;
  } else {
    element('budget-label').textContent = 'Monthly budget';
  }
  renderHealth(data.health, transactions.length > 0);
  renderInsights(data.insights || []);
  renderTrends(data.trends || {months: []});
  renderComparison(data.comparison || {available: false});
  renderProjection(data.savings_projection);
  lastIntel = data;
  if (introPending()) playIntro(data);
}

// 1. Financial Health Score
function renderHealth(health, hasData) {
  const gauge = element('health-gauge');
  const pill = element('health-status');
  pill.className = 'status-pill';
  if (!health || !hasData) {
    element('health-score').textContent = '—';
    element('health-score')._numValue = undefined;
    sweepGauge(gauge, 0);
    lastRender.health = null;
    gauge.dataset.level = '';
    pill.textContent = 'NO DATA';
    element('health-components').replaceChildren(make('p', 'muted', 'Add income and expenses to calculate your score.'));
    element('health-note').textContent = '';
    return;
  }
  if (unchanged('health', health)) return;
  tweenNumber(element('health-score'), health.score, v => String(Math.round(v)));
  sweepGauge(gauge, health.score);
  gauge.dataset.level = STATUS_CLASS[health.status] || '';
  gauge.setAttribute('aria-label', `Financial health score ${health.score} out of 100, ${health.status}`);
  pill.textContent = health.status;
  pill.classList.add(STATUS_CLASS[health.status] || '');

  const list = element('health-components');
  list.replaceChildren();
  let best = null; let worst = null;
  Object.keys(HEALTH_MAX).forEach(key => {
    const value = Number(health.components?.[key] ?? 0);
    const max = HEALTH_MAX[key];
    const share = value / max;
    if (!best || share > best.share) best = {key, share};
    if (!worst || share < worst.share) worst = {key, share};
    const row = make('div', 'component-row');
    const label = make('div', 'component-label');
    label.append(make('span', '', HEALTH_LABELS[key]), make('strong', '', `${value} / ${max}`));
    const track = make('div', 'component-track');
    const bar = make('div', `component-bar ${share >= 0.75 ? 'good' : share >= 0.45 ? 'mid' : 'low'}`);
    bar.style.width = `${Math.max(share * 100, 2)}%`;
    track.append(bar);
    row.append(label, track);
    list.append(row);
  });
  const parts = [];
  if (best) parts.push(`Strongest area: ${HEALTH_LABELS[best.key]}.`);
  if (worst && worst.key !== best?.key && worst.share < 1) parts.push(`Most room to improve: ${HEALTH_LABELS[worst.key]}.`);
  if (health.savings_rate_percent !== null && health.savings_rate_percent !== undefined) parts.push(`Savings rate ${percent(health.savings_rate_percent)}.`);
  element('health-note').textContent = parts.join(' ');
  if (health.disclaimer) element('health-disclaimer').textContent = health.disclaimer;
}

// 2. Personalized insights (styled by type, never by parsing text)
function renderInsights(insights) {
  if (unchanged('insights', insights)) return;
  const box = element('insights');
  box.replaceChildren();
  if (!insights.length) {
    box.append(make('p', 'muted', 'Add transactions to see insights.'));
    return;
  }
  const icons = {positive: '▲', warning: '!', info: 'i', score: '★'};
  insights.forEach(item => {
    const type = ['positive', 'warning', 'info', 'score'].includes(item.type) ? item.type : 'info';
    const card = make('article', `insight insight-${type}`);
    card.append(make('span', 'insight-icon', icons[type]));
    const body = make('div');
    body.append(make('strong', '', item.title || ''), make('p', '', item.message || ''));
    card.append(body);
    box.append(card);
  });
}

// 3. Monthly trends: grouped bar chart drawn as inline SVG
// Month keys ("YYYY-MM") strictly between two months, e.g. 2026-09 → 2026-12 gives Oct, Nov.
function monthsBetween(from, to) {
  const out = [];
  if (!/^\d{4}-\d{2}$/.test(from || '') || !/^\d{4}-\d{2}$/.test(to || '')) return out;
  let [y, m] = from.split('-').map(Number);
  for (let guard = 0; guard < 240; guard++) {
    m += 1; if (m > 12) { m = 1; y += 1; }
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (key >= to) break;
    out.push(key);
  }
  return out;
}

function rangeText(keys) {
  if (!keys.length) return '';
  return keys.length === 1 ? monthName(keys[0]) : `${monthName(keys[0])} – ${monthName(keys[keys.length - 1])}`;
}

function renderTrends(trends) {
  if (unchanged('trends', trends)) return;
  const chart = element('trend-chart');
  const months = [];
  (trends.months || []).forEach((m, i, all) => {
    if (i) monthsBetween(all[i - 1].month, m.month).forEach(month => months.push({month, income: 0, expenses: 0, remaining: 0, empty: true}));
    months.push(m);
  });
  chart.replaceChildren();
  if (months.length) tweenNumber(element('trend-average'), trends.average_monthly_expenses, dollars);
  else { element('trend-average').textContent = '—'; element('trend-average')._numValue = undefined; }
  element('trend-high').textContent = monthName(trends.highest_spending_month?.month);
  element('trend-high-amount').textContent = trends.highest_spending_month?.month ? dollars(trends.highest_spending_month.expenses) : '';
  element('trend-low').textContent = monthName(trends.lowest_spending_month?.month);
  element('trend-low-amount').textContent = trends.lowest_spending_month?.month ? dollars(trends.lowest_spending_month.expenses) : '';
  // Months with no activity still get a slot on the chart, so the timeline never jumps.
  const gaps = [];
  for (let i = 1; i < (trends.months || []).length; i++) gaps.push(...monthsBetween(trends.months[i - 1].month, trends.months[i].month));
  const notes = [];
  if (gaps.length) notes.push(`${gaps.length === 1 ? monthName(gaps[0]) : `${gaps.length} months`} with no activity ${gaps.length === 1 ? 'is' : 'are'} shown as $0.`);
  if (trends.skipped_undated_transactions) notes.push(`${trends.skipped_undated_transactions} undated transaction(s) are not included in monthly trends.`);
  element('trend-note').textContent = notes.join(' ');

  if (!months.length) {
    chart.append(make('p', 'muted trend-empty', 'Add dated transactions to see monthly trends.'));
    return;
  }

  const ns = 'http://www.w3.org/2000/svg';
  const W = 720, H = 260, padL = 56, padR = 12, padT = 16, padB = 36;
  const values = months.flatMap(m => [m.income, m.expenses, m.remaining]);
  const maxV = Math.max(...values, 0);
  const minV = Math.min(...values, 0);
  const span = (maxV - minV) || 1;
  const y = v => padT + (maxV - v) / span * (H - padT - padB);
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  const add = (tag, attrs, text) => {
    const n = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
    if (text !== undefined) n.textContent = text;
    svg.append(n);
    return n;
  };

  // gridlines + y labels
  for (let i = 0; i <= 4; i++) {
    const v = minV + span * i / 4;
    const yy = y(v);
    add('line', {x1: padL, x2: W - padR, y1: yy, y2: yy, class: 'grid-line'});
    add('text', {x: padL - 8, y: yy + 4, class: 'axis-label', 'text-anchor': 'end'}, shortDollars(v));
  }
  add('line', {x1: padL, x2: W - padR, y1: y(0), y2: y(0), class: 'zero-line'});

  const groupW = (W - padL - padR) / months.length;
  const barW = Math.min(28, groupW / 4.2);
  const series = [['income', 'bar-income'], ['expenses', 'bar-expenses'], ['remaining', 'bar-remaining']];
  months.forEach((m, i) => {
    const cx = padL + groupW * i + groupW / 2;
    series.forEach(([key, cls], j) => {
      const v = Number(m[key] || 0);
      const x = cx + (j - 1) * (barW + 4) - barW / 2;
      const top = Math.min(y(v), y(0));
      const h = Math.max(Math.abs(y(v) - y(0)), 1.5);
      const rect = add('rect', {x, y: top, width: barW, height: h, rx: 3, class: `${cls}${v < 0 ? ' bar-negative' : ''}`});
      const title = document.createElementNS(ns, 'title');
      title.textContent = m.empty ? `${monthName(m.month)} · no activity` : `${monthName(m.month)} · ${titleCase(key)}: ${dollars(v)}`;
      rect.append(title);
    });
    add('text', {x: cx, y: H - 12, class: 'axis-label', 'text-anchor': 'middle'}, monthName(m.month));
  });
  chart.append(svg);
}

// 4. Month-over-month comparison
function renderComparison(comparison) {
  if (unchanged('comparison', comparison)) return;
  const box = element('comparison');
  box.replaceChildren();
  if (!comparison.available) {
    element('compare-label').textContent = 'LATEST TWO MONTHS';
    box.append(make('p', 'muted', comparison.message || 'At least two months of dated transactions are needed for comparison.'));
    return;
  }
  const {current, previous, changes} = comparison;
  element('compare-label').textContent = `${monthName(current.month)} VS ${monthName(previous.month)}`.toUpperCase();
  // For expenses, going down is the good direction.
  [
    {key: 'income', label: 'Income', goodWhenUp: true},
    {key: 'expenses', label: 'Expenses', goodWhenUp: false},
    {key: 'remaining', label: 'Remaining (savings)', goodWhenUp: true}
  ].forEach(({key, label, goodWhenUp}) => {
    const diff = Number(changes[`${key}_difference`] || 0);
    const pct = changes[`${key}_percent`];
    const up = diff > 0; const flat = diff === 0;
    const good = flat ? null : (up === goodWhenUp);
    const card = make('article', `compare-card ${good === null ? 'flat' : good ? 'good' : 'bad'}`);
    card.append(make('p', 'compare-label', label));
    card.append(make('strong', '', dollars(current[key])));
    card.append(make('small', '', `${monthName(previous.month)}: ${dollars(previous[key])}`));
    const arrow = flat ? '→' : up ? '▲' : '▼';
    const pctText = pct === null || pct === undefined ? 'new' : `${pct > 0 ? '+' : ''}${Number(pct).toFixed(1)}%`;
    const word = flat ? 'No change' : key === 'expenses' ? (up ? 'Spending increased' : 'Spending decreased') : key === 'remaining' ? (up ? 'Savings improved' : 'Savings reduced') : (up ? 'Income increased' : 'Income decreased');
    card.append(make('span', 'compare-change', `${arrow} ${pctText} (${diff >= 0 ? '+' : ''}${dollars(diff)}) · ${word}`));
    box.append(card);
  });
  // Be clear when the "previous" month is not the calendar month right before.
  const skipped = monthsBetween(previous.month, current.month);
  if (skipped.length) {
    box.append(make('p', 'compare-note muted', `No activity in ${rangeText(skipped)}, so ${monthName(current.month)} is compared with ${monthName(previous.month)}, the last month with transactions.`));
  }
}

// 5. Savings projection / what-if simulator
function monthsText(months) {
  if (months === null || months === undefined) return 'Not reachable';
  if (months === 0) return 'Goal reached';
  const yrs = Math.floor(months / 12); const mo = months % 12;
  const longForm = yrs ? ` (${yrs} yr${yrs > 1 ? 's' : ''}${mo ? ` ${mo} mo` : ''})` : '';
  return `${months} month${months === 1 ? '' : 's'}${longForm}`;
}
function targetDate(months) {
  if (!months) return '';
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + months);
  return `Around ${d.toLocaleString('en-US', {month: 'long', year: 'numeric'})}`;
}
function renderProjection(p) {
  if (unchanged('projection', p)) return;
  const box = element('projection');
  box.replaceChildren();
  if (!p) {
    box.append(make('p', 'muted', Number(savingsGoal) > 0 ? 'Enter a monthly contribution to see a projection.' : 'Set a savings goal in the Savings goal panel to see a projection.'));
    return;
  }
  const progress = make('div', 'projection-progress');
  const track = make('div', 'savings-progress');
  const bar = make('div'); bar.style.width = `${Math.min(p.progress_percent, 100)}%`;
  track.append(bar);
  progress.append(make('p', '', `${dollars(p.current_savings)} saved of ${dollars(p.goal)} · ${percent(p.progress_percent)} · ${dollars(p.remaining_to_goal)} to go`), track);
  box.append(progress);

  const cards = make('div', 'projection-cards');
  const now = make('article', 'projection-card');
  now.append(make('p', '', `Current plan · ${dollars(p.monthly_contribution)}/mo`), make('strong', '', monthsText(p.months_to_goal)), make('small', '', p.months_to_goal === null ? 'Add a monthly contribution to reach your goal.' : targetDate(p.months_to_goal)));
  const what = make('article', 'projection-card what-if');
  what.append(make('p', '', `What-if · ${dollars(p.projected_monthly_savings_with_scenario)}/mo`), make('strong', '', monthsText(p.scenario_months_to_goal)), make('small', '', targetDate(p.scenario_months_to_goal) || (p.expense_reduction_scenario > 0 ? '' : 'Move the slider to try cutting expenses.')));
  const saved = make('article', 'projection-card saved');
  const ms = p.months_saved_by_scenario;
  saved.append(make('p', '', 'Time saved'), make('strong', '', ms === null || ms === undefined ? '—' : `${ms} month${ms === 1 ? '' : 's'}`), make('small', '', p.expense_reduction_scenario > 0 ? `By cutting ${dollars(p.expense_reduction_scenario)}/mo` : 'No expense cut applied'));
  cards.append(now, what, saved);
  box.append(cards);
  if (p.assumptions) box.append(make('p', 'tip-disclaimer', p.assumptions));
}

function onSimulatorInput(source) {
  if (source === 'range') element('expense-reduction').value = element('expense-reduction-range').value;
  if (source === 'number') element('expense-reduction-range').value = element('expense-reduction').value;
  saveSimulator();
  clearTimeout(simTimer);
  simTimer = setTimeout(refreshIntelligence, 200);
}
element('simulator-form').addEventListener('submit', event => event.preventDefault());
element('monthly-contribution').addEventListener('input', () => onSimulatorInput('contribution'));
element('expense-reduction').addEventListener('input', () => onSimulatorInput('number'));
element('expense-reduction-range').addEventListener('input', () => onSimulatorInput('range'));
loadSimulator();


// =========================================================
// Stefan: motion helpers and the quick-intro start screen.
// Timings come from the validated interaction thesis (see static/motion.js).
// =========================================================

const lastRender = {};
let lastIntel = null;

// True when this section's data is the same as last time, so nothing is redrawn
// (keeps bars from regrowing while the simulator slider moves).
function unchanged(key, value) {
  const signature = JSON.stringify(value);
  if (lastRender[key] === signature) return true;
  lastRender[key] = signature;
  return false;
}

// Numbers roll to their new value in 400 ms; without motion.js they just update.
function tweenNumber(el, value, format) {
  if (window.Motion) window.Motion.number(el, value, format, 400);
  else el.textContent = format(value);
}

// Health gauge sweep: 600 ms the first time, 400 ms on later changes.
function sweepGauge(gauge, score) {
  const from = Number.isFinite(gauge._score) ? gauge._score : 0;
  const duration = Number.isFinite(gauge._score) ? 400 : 600;
  gauge._score = score;
  if (gauge._cancel) gauge._cancel();
  if (!window.Motion) { gauge.style.setProperty('--score', `${score}%`); return; }
  gauge._cancel = window.Motion.tween(duration, p => gauge.style.setProperty('--score', `${from + (score - from) * p}%`));
}

// ---------- Quick intro ----------
const ARC_LENGTH = 2 * Math.PI * 52; // circumference of the intro gauge circle (r = 52)
let introState = 'idle'; // idle | playing | closing
let introTimers = [];
let introCancels = [];

function introPending() {
  return introState === 'idle' && document.documentElement.classList.contains('intro-on');
}

function playIntro(data) {
  introState = 'playing';
  const intro = element('intro');
  intro.classList.remove('leaving', 'logo');
  element('intro-skip').focus({preventScroll: true});
  document.addEventListener('keydown', introKeys);

  const scope = data && data.current_period_summary ? data.current_period_summary : (data ? data.summary : null);
  const month = monthName(data && data.current_period);
  element('intro-title').textContent = month !== '—' ? `BALANCE · ${month.toUpperCase()} SO FAR` : 'BALANCE · YOUR MONTH SO FAR';
  const arc = element('intro-arc');
  arc.style.strokeDasharray = ARC_LENGTH;
  arc.style.strokeDashoffset = ARC_LENGTH;
  ['intro-income', 'intro-expenses', 'intro-remaining'].forEach(id => { element(id).textContent = '$0'; element(id)._numValue = 0; });
  element('intro-score').textContent = '0';

  if (!transactions.length || !scope) {
    element('intro-status').textContent = 'No activity yet. Add a transaction or load the sample data to see your month.';
    introTimers.push(setTimeout(playLogo, 1200));
    return;
  }
  element('intro-status').textContent = '';

  // Count-up: 900 ms per figure, 120 ms apart.
  [['intro-income', scope.income], ['intro-expenses', scope.expenses], ['intro-remaining', scope.remaining]].forEach(([id, value], i) => {
    introTimers.push(setTimeout(() => window.Motion.number(element(id), value, dollars, 900), i * 120));
  });

  // Gauge sweep: 1100 ms, starting at 300 ms. Then hold 500 ms and lift away.
  const score = data.health ? Number(data.health.score) || 0 : 0;
  introTimers.push(setTimeout(() => {
    introCancels.push(window.Motion.tween(1100, p => {
      arc.style.strokeDashoffset = ARC_LENGTH * (1 - (score / 100) * p);
      element('intro-score').textContent = String(Math.round(score * p));
    }, () => {
      if (data.health && data.health.status) element('intro-status').textContent = data.health.status;
      introTimers.push(setTimeout(playLogo, 500));
    }));
  }, 300));
}

// Logo after the tally: numbers fade out (200 ms), the mark drops onto the beam,
// the beam tips and settles level (900 ms), the name rises; the intro closes 1.6 s later.
function playLogo() {
  if (introState !== 'playing') return;
  element('intro').classList.add('logo');
  introTimers.push(setTimeout(closeIntro, 1600));
}

function introKeys(event) {
  if (event.key === 'Escape') closeIntro();
}

// Lifts the intro away (350 ms ease-in), then lets the dashboard cards settle in.
function closeIntro() {
  if (introState === 'closing') return;
  introState = 'closing';
  introTimers.forEach(clearTimeout); introTimers = [];
  introCancels.forEach(cancel => cancel()); introCancels = [];
  document.removeEventListener('keydown', introKeys);
  const intro = element('intro');
  intro.classList.add('leaving');
  setTimeout(() => {
    document.documentElement.classList.remove('intro-on');
    intro.classList.remove('leaving', 'logo');
    introState = 'idle';
    if (document.activeElement && intro.contains(document.activeElement)) element('replay-intro').focus({preventScroll: true});
    window.scrollTo(0, 0);
    if (window.Motion) window.Motion.observe();
  }, 350);
}

function replayIntro() {
  if (!window.Motion || window.Motion.reduced()) {
    message('The intro is turned off because your device is set to reduce motion.');
    return;
  }
  if (introState !== 'idle') return;
  window.Motion.rewind();
  document.documentElement.classList.add('intro-on');
  if (lastIntel) playIntro(lastIntel);
}

element('intro').addEventListener('click', event => {
  if (introState === 'playing') closeIntro();
  event.stopPropagation();
});
element('replay-intro').addEventListener('click', replayIntro);

// Failsafe: if the numbers never arrive, do not keep the intro on screen.
setTimeout(() => { if (introPending()) closeIntro(); }, 2500);
