import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Edit2,
  Fuel,
  MapPin,
  Navigation,
  Receipt,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { formatCurrency, formatDateShort, formatDurationMinutes, formatNumber } from '../lib/format.ts';
import type { TripFullDetails } from '../types/tripmate.ts';

interface TripDetailsViewProps {
  details: TripFullDetails;
  currency: string;
  onNavigateTab: (tab: 'route' | 'budget' | 'expenses' | 'settlement') => void;
  onEditTrip: () => void;
  onDeleteTrip: () => Promise<void>;
}

export function TripDetailsView({
  details,
  currency,
  onNavigateTab,
  onEditTrip,
  onDeleteTrip,
}: TripDetailsViewProps) {
  const { trip, destinations, fuelMetrics, budgetSummary, travellers, settlementSummary } = details;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <div className="space-y-6">
      {/* Header Summary Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
              <span className="capitalize font-semibold text-teal-700">{trip.status}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {formatDateShort(trip.startDate)} – {formatDateShort(trip.endDate)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{trip.transportType}</span>
              <span aria-hidden="true">·</span>
              <span>{Math.max(trip.travellerCount, travellers.length)} travellers</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">{trip.title}</h2>
            {trip.notes && <p className="text-sm text-slate-600 mt-1.5">{trip.notes}</p>}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onEditTrip}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit Trip</span>
            </button>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="px-3.5 py-2 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs font-semibold text-red-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true);
                    await onDeleteTrip();
                  }}
                  className="px-3 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {deleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2.5 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 4 Key Trip Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-5">
          <div>
            <p className="text-xs text-slate-500">Total Route Distance</p>
            <p className="text-xl font-mono tabular-nums font-bold text-slate-900 mt-0.5">
              {formatNumber(trip.totalDistanceKm, 1)} km
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Est. drive {formatDurationMinutes(trip.totalDurationMin)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Estimated Fuel Cost</p>
            <p className="text-xl font-mono tabular-nums font-bold text-teal-800 mt-0.5">
              {formatCurrency(fuelMetrics.estimatedFuelCost, currency)}
            </p>
            <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
              {formatNumber(fuelMetrics.fuelRequiredLitres, 1)} L ·{' '}
              {formatCurrency(fuelMetrics.fuelCostPerPerson, currency)}/person
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Estimated Budget</p>
            <p className="text-xl font-mono tabular-nums font-bold text-slate-900 mt-0.5">
              {formatCurrency(budgetSummary.totalEstimated, currency)}
            </p>
            <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
              {formatCurrency(budgetSummary.perPersonEstimated, currency)}/person
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Actual Spent</p>
            <p
              className={`text-xl font-mono tabular-nums font-bold mt-0.5 ${
                budgetSummary.overspendingAmount > 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {formatCurrency(budgetSummary.totalActual, currency)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {budgetSummary.overspendingAmount > 0
                ? `Over by ${formatCurrency(budgetSummary.overspendingAmount, currency)}`
                : `Remaining ${formatCurrency(budgetSummary.remainingBudget, currency)}`}
            </p>
          </div>
        </div>
      </div>

      {/* Quick Action Modules Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('route')}
          className="text-left p-5 rounded-xl border border-slate-200 bg-white hover:border-teal-600 transition-colors cursor-pointer"
        >
          <Navigation className="w-5 h-5 text-teal-700 mb-3" />
          <p className="text-sm font-semibold text-slate-900">Route &amp; Fuel Map</p>
          <p className="text-xs text-slate-500 mt-1">
            View interactive Google Map, alternative routes &amp; fuel calculator.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 mt-3">
            Open Route Planner <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('budget')}
          className="text-left p-5 rounded-xl border border-slate-200 bg-white hover:border-teal-600 transition-colors cursor-pointer"
        >
          <Wallet className="w-5 h-5 text-teal-700 mb-3" />
          <p className="text-sm font-semibold text-slate-900">Budget Planner</p>
          <p className="text-xs text-slate-500 mt-1">
            Configure estimates for Fuel, Food, Hotel, Toll, Parking &amp; Shopping.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 mt-3">
            Manage Budget <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('expenses')}
          className="text-left p-5 rounded-xl border border-slate-200 bg-white hover:border-teal-600 transition-colors cursor-pointer"
        >
          <Receipt className="w-5 h-5 text-teal-700 mb-3" />
          <p className="text-sm font-semibold text-slate-900">Expense Tracker</p>
          <p className="text-xs text-slate-500 mt-1">
            Log receipts, compare Budget vs. Actual, and monitor variances.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 mt-3">
            Track Expenses <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('settlement')}
          className="text-left p-5 rounded-xl border border-slate-200 bg-white hover:border-teal-600 transition-colors cursor-pointer"
        >
          <Users className="w-5 h-5 text-teal-700 mb-3" />
          <p className="text-sm font-semibold text-slate-900">Group Settlement</p>
          <p className="text-xs text-slate-500 mt-1">
            {settlementSummary.suggestedTransfers.length > 0
              ? `${settlementSummary.suggestedTransfers.length} transfer(s) pending to settle.`
              : 'All traveller balances are settled.'}
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 mt-3">
            View Splits <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      </div>

      {/* Itinerary Sequence */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="text-base font-semibold text-slate-900 mb-4">Planned Route Sequence</h3>
        <div className="space-y-2.5">
          <div className="flex items-center gap-3 text-sm">
            <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-mono flex items-center justify-center shrink-0">
              S
            </span>
            <span className="font-medium text-slate-900">{trip.startLocation}</span>
            <span className="text-xs text-slate-400">Starting point</span>
          </div>

          {destinations.map((dest, idx) => (
            <div
              key={dest.id ?? idx}
              className="flex items-center justify-between gap-4 pl-0.5 py-1.5 border-t border-slate-100"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-mono flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span className="text-sm font-medium text-slate-800 truncate">
                  {dest.locationName}
                </span>
                {dest.isFinalReturn && (
                  <span className="text-xs text-slate-500 shrink-0">· Return leg</span>
                )}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600 shrink-0 flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {formatNumber(dest.segmentDistanceKm, 1)} km ·{' '}
                  {formatDurationMinutes(dest.segmentDurationMin)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
