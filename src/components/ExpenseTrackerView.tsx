import React, { useState } from 'react';
import { Edit2, Plus, Search, Trash2, X } from 'lucide-react';
import { formatCurrency, formatDateShort } from '../lib/format.ts';
import type { Expense, TripFullDetails } from '../types/tripmate.ts';

interface ExpenseTrackerViewProps {
  details: TripFullDetails;
  currency: string;
  onUpdated: (next: TripFullDetails) => void;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

export function ExpenseTrackerView({
  details,
  currency,
  onUpdated,
  apiFetch,
}: ExpenseTrackerViewProps) {
  const { trip, categories, travellers, expenses, budgetSummary } = details;

  const [editingExpenseId, setEditingExpenseId] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id ?? 1);
  const [paidByTravellerId, setPaidByTravellerId] = useState<number>(travellers[0]?.id ?? 1);
  const [description, setDescription] = useState('');
  const [expenseDate, setExpenseDate] = useState(
    trip.startDate || new Date().toISOString().slice(0, 10),
  );

  const [filterCategoryId, setFilterCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setEditingExpenseId(null);
    setAmount('');
    setDescription('');
    setCategoryId(categories[0]?.id ?? 1);
    setPaidByTravellerId(travellers[0]?.id ?? 1);
    setExpenseDate(trip.startDate || new Date().toISOString().slice(0, 10));
    setError(null);
  };

  const startEdit = (exp: Expense) => {
    setEditingExpenseId(exp.id);
    setAmount(String(exp.amount));
    setCategoryId(exp.categoryId);
    setPaidByTravellerId(exp.paidByTravellerId);
    setDescription(exp.description);
    setExpenseDate(exp.expenseDate);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Please enter a valid expense amount greater than zero.');
      return;
    }
    if (!description.trim()) {
      setError('Please enter an expense description.');
      return;
    }

    setSubmitting(true);
    try {
      const url = editingExpenseId
        ? `/api/trips/${trip.id}/expenses/${editingExpenseId}`
        : `/api/trips/${trip.id}/expenses`;
      const method = editingExpenseId ? 'PATCH' : 'POST';

      const res = await apiFetch(url, {
        method,
        body: JSON.stringify({
          categoryId,
          paidByTravellerId,
          amount: numAmount,
          description: description.trim(),
          expenseDate,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || 'Unable to save expense.');
        return;
      }
      onUpdated(body);
      resetForm();
    } catch {
      setError('Network error while saving expense.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (expenseId: number) => {
    try {
      const res = await apiFetch(`/api/trips/${trip.id}/expenses/${expenseId}`, {
        method: 'DELETE',
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        if (editingExpenseId === expenseId) resetForm();
        onUpdated(body);
      }
    } catch {
      setError('Unable to delete expense.');
    }
  };

  const filteredExpenses = expenses.filter((exp) => {
    const matchesCat =
      filterCategoryId === 'all' || exp.categoryId === Number(filterCategoryId);
    const matchesSearch =
      !searchQuery.trim() ||
      exp.description.toLowerCase().includes(searchQuery.trim().toLowerCase());
    return matchesCat && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Budget vs Actual KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total Estimated</p>
          <p className="text-xl font-mono tabular-nums font-bold text-slate-900 mt-1">
            {formatCurrency(budgetSummary.totalEstimated, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Actual Spending</p>
          <p className="text-xl font-mono tabular-nums font-bold text-teal-800 mt-1">
            {formatCurrency(budgetSummary.totalActual, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Remaining Budget</p>
          <p className="text-xl font-mono tabular-nums font-bold text-emerald-700 mt-1">
            {formatCurrency(budgetSummary.remainingBudget, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Overspending</p>
          <p
            className={`text-xl font-mono tabular-nums font-bold mt-1 ${
              budgetSummary.overspendingAmount > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {formatCurrency(budgetSummary.overspendingAmount, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Actual / Person</p>
          <p className="text-xl font-mono tabular-nums font-bold text-slate-900 mt-1">
            {formatCurrency(budgetSummary.perPersonActual, currency)}
          </p>
        </div>
      </div>

      {/* Add / Edit Form + Budget vs Actual Comparison */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Expense Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              {editingExpenseId ? 'Edit Expense' : 'Record New Expense'}
            </h2>
            {editingExpenseId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Cancel edit
              </button>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="1250"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 bg-white text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Paid By</label>
              <select
                value={paidByTravellerId}
                onChange={(e) => setPaidByTravellerId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
              >
                {travellers.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Kozhikode lunch, petrol refill, toll gate"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>
              {submitting
                ? 'Saving...'
                : editingExpenseId
                  ? 'Update Expense'
                  : 'Add Expense'}
            </span>
          </button>
        </form>

        {/* Budget vs Actual Table */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-1">
            Budget vs. Actual Comparison
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Category variance and live utilization status
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-3 font-medium">Category</th>
                  <th className="py-2.5 px-2 font-medium text-right">Estimated</th>
                  <th className="py-2.5 px-2 font-medium text-right">Actual</th>
                  <th className="py-2.5 px-2 font-medium text-right">Status</th>
                  <th className="py-2.5 pl-3 font-medium w-28">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {budgetSummary.categories.map((row) => {
                  const isOver = row.actual > row.estimated && row.estimated > 0;
                  const isNear = !isOver && row.percentUsed >= 85 && row.estimated > 0;
                  const statusLabel = isOver
                    ? `Over by ${formatCurrency(Math.abs(row.variance), currency)}`
                    : row.estimated === 0 && row.actual > 0
                      ? 'Unbudgeted'
                      : `Left ${formatCurrency(Math.max(0, row.variance), currency)}`;

                  return (
                    <tr key={row.categoryId}>
                      <td className="py-3 pr-3 font-medium text-slate-900">{row.label}</td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-600">
                        {formatCurrency(row.estimated, currency)}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatCurrency(row.actual, currency)}
                      </td>
                      <td
                        className={`py-3 px-2 text-right font-mono tabular-nums font-medium ${
                          isOver
                            ? 'text-red-700'
                            : isNear
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {statusLabel}
                      </td>
                      <td className="py-3 pl-3">
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isOver
                                ? 'bg-red-600'
                                : isNear
                                  ? 'bg-amber-500'
                                  : 'bg-teal-600'
                            }`}
                            style={{ width: `${Math.min(100, row.percentUsed)}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recorded Expenses Ledger */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">
            Expense Ledger ({filteredExpenses.length})
          </h2>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search description..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-900"
              />
            </div>

            <select
              value={filterCategoryId}
              onChange={(e) => setFilterCategoryId(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-900"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredExpenses.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            No matching expenses found. Use the form above to log your trip spending.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-3 font-medium">Date</th>
                  <th className="py-2.5 px-2 font-medium">Description</th>
                  <th className="py-2.5 px-2 font-medium">Category</th>
                  <th className="py-2.5 px-2 font-medium">Paid By</th>
                  <th className="py-2.5 px-2 font-medium text-right">Amount</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredExpenses.map((exp) => {
                  const cat = categories.find((c) => c.id === exp.categoryId);
                  const payer = travellers.find((t) => t.id === exp.paidByTravellerId);
                  return (
                    <tr key={exp.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-3 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatDateShort(exp.expenseDate)}
                      </td>
                      <td className="py-3 px-2 font-medium text-slate-900">{exp.description}</td>
                      <td className="py-3 px-2 text-xs text-slate-600">{cat?.label ?? 'Other'}</td>
                      <td className="py-3 px-2 text-xs text-slate-700">{payer?.name ?? 'Unknown'}</td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatCurrency(exp.amount, currency)}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          aria-label="Edit expense"
                          onClick={() => startEdit(exp)}
                          className="p-1.5 text-slate-500 hover:text-teal-700 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete expense"
                          onClick={() => void handleDelete(exp.id)}
                          className="p-1.5 text-slate-500 hover:text-red-700 cursor-pointer ml-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
