import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Compass,
  MapPin,
  Plus,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { DashboardSummary, TripSummary } from '../types/tripmate.ts';
import { formatCurrency, formatDateShort, formatDurationMinutes, formatNumber } from '../lib/format.ts';

interface DashboardViewProps {
  data: DashboardSummary | null;
  loading: boolean;
  error: string | null;
  currency: string;
  onRetry: () => void;
  onCreateTrip: () => void;
  onLoadSampleTrip: () => Promise<void>;
  onSelectTrip: (tripId: number, subTab?: 'overview' | 'route' | 'budget' | 'expenses' | 'settlement') => void;
}

const CHART_COLORS = [
  '#0D9488',
  '#0284C7',
  '#6366F1',
  '#D97706',
  '#059669',
  '#E11D48',
  '#64748B',
];

export function DashboardView({
  data,
  loading,
  error,
  currency,
  onRetry,
  onCreateTrip,
  onLoadSampleTrip,
  onSelectTrip,
}: DashboardViewProps) {
  const [seedingSample, setSeedingSample] = useState(false);
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-72 rounded-xl border border-slate-200 bg-white animate-pulse" />
          <div className="lg:col-span-5 h-72 rounded-xl border border-slate-200 bg-white animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 flex items-center justify-between gap-4">
        <p className="text-sm text-red-800">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="px-4 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 cursor-pointer shrink-0"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data || data.trips.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center max-w-2xl mx-auto my-8">
        <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center mx-auto mb-4">
          <Compass className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 mb-2">No trips planned yet</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto mb-6 leading-relaxed">
          Create your first road trip to calculate multi-stop routes, fuel costs, category budgets,
          and group expense settlements—or load a sample Kerala circuit to explore right away.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onCreateTrip}
            className="px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Trip</span>
          </button>
          <button
            type="button"
            disabled={seedingSample}
            onClick={async () => {
              setSeedingSample(true);
              try {
                await onLoadSampleTrip();
              } finally {
                setSeedingSample(false);
              }
            }}
            className="px-5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4 text-teal-700" />
            <span>
              {seedingSample ? 'Loading Sample Trip...' : 'Load Sample Trip (Tirur → Munnar)'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  const { metrics, trips, recentExpenses, categoryTotals } = data;
  const upcomingSchedules = trips.filter((t) => t.status !== 'completed').slice(0, 4);

  const maxCategoryValue = Math.max(
    1,
    ...categoryTotals.flatMap((c) => [c.estimated, c.actual]),
  );

  const totalActualForDonut = categoryTotals.reduce((sum, c) => sum + c.actual, 0);
  const activeSpendCategories = categoryTotals.filter((c) => c.actual > 0);

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <MetricCard label="Total Trips" value={String(metrics.totalTrips)} sub="All itineraries" />
        <MetricCard
          label="Upcoming & Active"
          value={String(metrics.upcomingTrips)}
          sub="Planned or ongoing"
        />
        <MetricCard
          label="Completed Trips"
          value={String(metrics.completedTrips)}
          sub="Finished journeys"
        />
        <MetricCard
          label="Estimated Budgets"
          value={formatCurrency(metrics.totalEstimatedBudgets, currency)}
          sub="Combined plan"
          mono
        />
        <MetricCard
          label="Total Money Spent"
          value={formatCurrency(metrics.totalMoneySpent, currency)}
          sub={
            metrics.totalEstimatedBudgets > 0
              ? `${Math.round((metrics.totalMoneySpent / metrics.totalEstimatedBudgets) * 100)}% of budget`
              : 'Recorded expenses'
          }
          highlight={
            metrics.totalEstimatedBudgets > 0 &&
            metrics.totalMoneySpent > metrics.totalEstimatedBudgets
              ? 'danger'
              : 'teal'
          }
          mono
        />
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Budget vs Actual Bar Chart */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Budget vs. Actual by Category
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Aggregated across all your planned and completed trips
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-300 inline-block" />
                Estimated
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-teal-600 inline-block" />
                Actual
              </span>
            </div>
          </div>

          <div className="space-y-3.5">
            {categoryTotals.map((cat, idx) => {
              const estPct = Math.round((cat.estimated / maxCategoryValue) * 100);
              const actPct = Math.round((cat.actual / maxCategoryValue) * 100);
              const over = cat.estimated > 0 && cat.actual > cat.estimated;
              const isHovered = hoveredBarIndex === idx;

              return (
                <div
                  key={cat.categoryId}
                  onMouseEnter={() => setHoveredBarIndex(idx)}
                  onMouseLeave={() => setHoveredBarIndex(null)}
                  className={`p-2 -mx-2 rounded-lg transition-colors ${isHovered ? 'bg-slate-50' : ''}`}
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-800">{cat.label}</span>
                    <div className="font-mono tabular-nums text-slate-600 flex items-center gap-2">
                      <span>Est {formatCurrency(cat.estimated, currency)}</span>
                      <span aria-hidden="true">/</span>
                      <span className={over ? 'text-red-700 font-semibold' : 'text-teal-800 font-semibold'}>
                        Act {formatCurrency(cat.actual, currency)}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-300 rounded-full transition-all"
                        style={{ width: `${Math.max(cat.estimated > 0 ? 3 : 0, estPct)}%` }}
                      />
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          over ? 'bg-red-600' : 'bg-teal-600'
                        }`}
                        style={{ width: `${Math.max(cat.actual > 0 ? 3 : 0, actPct)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Category Spending Distribution */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Spending Breakdown</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Share of total actual expenditure by category
            </p>
          </div>

          {totalActualForDonut <= 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
              <TrendingUp className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-sm text-slate-500">
                Log expenses inside any trip to visualize spending proportions.
              </p>
            </div>
          ) : (
            <div className="my-6 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-6">
              <DonutChart
                segments={activeSpendCategories.map((c, idx) => ({
                  label: c.label,
                  value: c.actual,
                  color: CHART_COLORS[idx % CHART_COLORS.length],
                }))}
                total={totalActualForDonut}
                currency={currency}
              />

              <div className="flex-1 w-full space-y-2.5">
                {activeSpendCategories.map((c, idx) => {
                  const pct = Math.round((c.actual / totalActualForDonut) * 100);
                  return (
                    <div key={c.categoryId} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                        />
                        <span className="text-slate-700 truncate">{c.label}</span>
                      </div>
                      <span className="font-mono tabular-nums text-slate-800 shrink-0">
                        {formatCurrency(c.actual, currency)} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Total Recorded Spend</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {formatCurrency(totalActualForDonut, currency)}
            </span>
          </div>
        </div>
      </div>

      {/* Upcoming Schedules & Recent Expenses */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Upcoming Travel Schedules</h2>
            <button
              type="button"
              onClick={onCreateTrip}
              className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
            >
              + New Trip
            </button>
          </div>

          {upcomingSchedules.length === 0 ? (
            <p className="text-sm text-slate-500 py-6">
              All trips are marked completed. Start planning your next journey.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingSchedules.map((trip) => (
                <TripRowItem
                  key={trip.id}
                  trip={trip}
                  currency={currency}
                  onOpen={() => onSelectTrip(trip.id, 'overview')}
                />
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Expenses</h2>
            <span className="text-xs text-slate-500">Latest 8 entries</span>
          </div>

          {recentExpenses.length === 0 ? (
            <p className="text-sm text-slate-500 py-6">
              No expenses recorded yet. Open a trip to log fuel, food, or hotel spending.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 pr-3 font-medium">Description</th>
                    <th className="py-2 px-2 font-medium">Category</th>
                    <th className="py-2 px-2 font-medium">Paid By</th>
                    <th className="py-2 pl-2 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {recentExpenses.map((exp) => (
                    <tr
                      key={exp.id}
                      onClick={() => onSelectTrip(exp.tripId, 'expenses')}
                      className="hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-slate-900 truncate max-w-[190px]">
                          {exp.description}
                        </p>
                        <p className="text-slate-500 truncate max-w-[190px]">
                          {exp.tripTitle} · {formatDateShort(exp.expenseDate)}
                        </p>
                      </td>
                      <td className="py-2.5 px-2 text-slate-600">{exp.categoryLabel}</td>
                      <td className="py-2.5 px-2 text-slate-600">{exp.paidByName}</td>
                      <td className="py-2.5 pl-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatCurrency(exp.amount, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  sub,
  mono = false,
  highlight,
}: {
  label: string;
  value: string;
  sub: string;
  mono?: boolean;
  highlight?: 'teal' | 'danger';
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <p className="text-xs font-medium text-slate-500 mb-1">{label}</p>
      <p
        className={`text-2xl font-bold tracking-tight ${mono ? 'font-mono tabular-nums' : 'tabular-nums'} ${
          highlight === 'danger'
            ? 'text-red-700'
            : highlight === 'teal'
              ? 'text-teal-800'
              : 'text-slate-900'
        }`}
      >
        {value}
      </p>
      <p className="text-xs text-slate-500 mt-1">{sub}</p>
    </div>
  );
}

function TripRowItem({
  trip,
  currency,
  onOpen,
}: {
  trip: TripSummary;
  currency: string;
  onOpen: () => void;
}) {
  const stopsSummary =
    trip.destinations.length > 0
      ? `${trip.startLocation.split(',')[0]} → ${trip.destinations
          .map((d) => d.locationName.split(',')[0])
          .join(' → ')}`
      : trip.startLocation;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full text-left py-3.5 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors flex items-center justify-between gap-4 cursor-pointer"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-xs text-slate-500 mb-0.5">
          <span className="capitalize font-medium text-teal-700">{trip.status}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {formatDateShort(trip.startDate)}
          </span>
          <span aria-hidden="true">·</span>
          <span>{trip.travellerCount} travellers</span>
        </div>
        <p className="text-sm font-semibold text-slate-900 truncate">{trip.title}</p>
        <p className="text-xs text-slate-500 truncate mt-0.5 flex items-center gap-1">
          <MapPin className="w-3 h-3 shrink-0 text-slate-400" />
          <span className="truncate">{stopsSummary}</span>
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-xs font-mono tabular-nums font-semibold text-slate-900">
          {formatCurrency(trip.totalActualSpent, currency)}
        </p>
        <p className="text-[11px] font-mono tabular-nums text-slate-500">
          {formatNumber(trip.totalDistanceKm, 0)} km ·{' '}
          {formatDurationMinutes(trip.totalDurationMin)}
        </p>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 mt-1">
          Open <ArrowRight className="w-3 h-3" />
        </span>
      </div>
    </button>
  );
}

function DonutChart({
  segments,
  total,
  currency,
}: {
  segments: Array<{ label: string; value: number; color: string }>;
  total: number;
  currency: string;
}) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
      <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
        <circle cx="70" cy="70" r={radius} fill="none" stroke="#F1F5F9" strokeWidth="18" />
        {segments.map((seg) => {
          const frac = seg.value / total;
          const dashLength = frac * circumference;
          const currentOffset = offset;
          offset += dashLength;
          return (
            <circle
              key={seg.label}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth="18"
              strokeDasharray={`${dashLength} ${circumference - dashLength}`}
              strokeDashoffset={-currentOffset}
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        <span className="text-[10px] text-slate-500">Total</span>
        <span className="text-xs font-mono tabular-nums font-bold text-slate-900">
          {formatCurrency(total, currency)}
        </span>
      </div>
    </div>
  );
}
