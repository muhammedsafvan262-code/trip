import React, { useEffect, useState } from 'react';
import { Check, Link2, Wallet } from 'lucide-react';
import { formatCurrency } from '../lib/format.ts';
import type { TripFullDetails } from '../types/tripmate.ts';

interface BudgetPlannerViewProps {
  details: TripFullDetails;
  currency: string;
  onUpdated: (next: TripFullDetails) => void;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

export function BudgetPlannerView({
  details,
  currency,
  onUpdated,
  apiFetch,
}: BudgetPlannerViewProps) {
  const { trip, categories, budgets, fuelMetrics, travellers } = details;
  const effectiveTravellers = Math.max(trip.travellerCount, travellers.length || 1);

  const [amounts, setAmounts] = useState<Record<number, number>>({});
  const [autoFuelSynced, setAutoFuelSynced] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const nextAmounts: Record<number, number> = {};
    let synced = false;
    for (const cat of categories) {
      const existing = budgets.find((b) => b.categoryId === cat.id);
      if (cat.slug === 'fuel') {
        synced = existing ? existing.isAutoFuelSynced : true;
        nextAmounts[cat.id] = synced
          ? fuelMetrics.estimatedFuelCost
          : existing?.estimatedAmount ?? 0;
      } else {
        nextAmounts[cat.id] = existing?.estimatedAmount ?? 0;
      }
    }
    setAmounts(nextAmounts);
    setAutoFuelSynced(synced);
    setNotice(null);
    setError(null);
  }, [trip.id, categories, budgets, fuelMetrics.estimatedFuelCost]);

  const totalEstimated = categories.reduce((sum, cat) => {
    const val =
      cat.slug === 'fuel' && autoFuelSynced
        ? fuelMetrics.estimatedFuelCost
        : Number(amounts[cat.id] ?? 0);
    return sum + (Number.isFinite(val) ? val : 0);
  }, 0);

  const perPersonBudget = totalEstimated / effectiveTravellers;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);

    try {
      const payload = categories.map((cat) => ({
        categoryId: cat.id,
        estimatedAmount:
          cat.slug === 'fuel' && autoFuelSynced
            ? fuelMetrics.estimatedFuelCost
            : Math.max(0, Number(amounts[cat.id] ?? 0) || 0),
        isAutoFuelSynced: cat.slug === 'fuel' ? autoFuelSynced : false,
      }));

      const res = await apiFetch(`/api/trips/${trip.id}/budgets`, {
        method: 'PUT',
        body: JSON.stringify({ budgets: payload }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || 'Unable to save budget plan.');
        return;
      }
      onUpdated(body);
      setNotice('Trip budget plan updated.');
    } catch {
      setError('Network error while saving budgets.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleSave}
        className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <Wallet className="w-5 h-5 text-teal-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Category Budget Planner</h2>
              <p className="text-xs text-slate-500">
                Estimate planned expenses across all trip categories
              </p>
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Budget Plan'}</span>
          </button>
        </div>

        {notice && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            {notice}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        <div className="divide-y divide-slate-100">
          {categories.map((cat) => {
            const isFuel = cat.slug === 'fuel';
            const value =
              isFuel && autoFuelSynced
                ? fuelMetrics.estimatedFuelCost
                : amounts[cat.id] ?? 0;
            const sharePct =
              totalEstimated > 0 ? Math.round((value / totalEstimated) * 100) : 0;

            return (
              <div
                key={cat.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={`budget-${cat.slug}`}
                      className="text-sm font-medium text-slate-900"
                    >
                      {cat.label}
                    </label>
                    <span className="text-xs font-mono tabular-nums text-slate-400">
                      {sharePct}%
                    </span>
                  </div>
                  {isFuel && (
                    <label className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoFuelSynced}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setAutoFuelSynced(checked);
                          if (checked) {
                            setAmounts((prev) => ({
                              ...prev,
                              [cat.id]: fuelMetrics.estimatedFuelCost,
                            }));
                          }
                        }}
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                      />
                      <Link2 className="w-3 h-3 text-teal-700" />
                      <span>
                        Sync from Fuel Calculator ({formatCurrency(fuelMetrics.estimatedFuelCost, currency)})
                      </span>
                    </label>
                  )}
                </div>

                <div className="flex items-center gap-2 sm:w-52 shrink-0">
                  <span className="text-xs font-mono text-slate-500">₹</span>
                  <input
                    id={`budget-${cat.slug}`}
                    type="number"
                    min={0}
                    step="50"
                    disabled={isFuel && autoFuelSynced}
                    value={value}
                    onChange={(e) =>
                      setAmounts((prev) => ({
                        ...prev,
                        [cat.id]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums text-right rounded-lg border border-slate-300 bg-white text-slate-900 disabled:bg-slate-50 disabled:text-slate-600"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </form>

      {/* Budget Summary Sidebar */}
      <div className="lg:col-span-4 space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Budget Summary</h3>
          <div className="space-y-3">
            <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200">
              <p className="text-xs text-slate-500">Total Estimated Budget</p>
              <p className="text-2xl font-mono tabular-nums font-bold text-slate-900 mt-1">
                {formatCurrency(totalEstimated, currency)}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200">
              <p className="text-xs text-slate-500">
                Estimated Cost per Person ({effectiveTravellers} travellers)
              </p>
              <p className="text-xl font-mono tabular-nums font-bold text-teal-800 mt-1">
                {formatCurrency(perPersonBudget, currency)}
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <p className="text-xs font-medium text-slate-700">Category Share</p>
            {categories.map((cat) => {
              const val =
                cat.slug === 'fuel' && autoFuelSynced
                  ? fuelMetrics.estimatedFuelCost
                  : amounts[cat.id] ?? 0;
              const pct = totalEstimated > 0 ? Math.round((val / totalEstimated) * 100) : 0;
              return (
                <div key={cat.id} className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>{cat.label}</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(val, currency)}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
