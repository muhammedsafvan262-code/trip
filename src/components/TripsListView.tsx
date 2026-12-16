import React, { useState } from 'react';
import { ArrowRight, Calendar, MapPin, Plus, Search } from 'lucide-react';
import { formatCurrency, formatDateShort, formatDurationMinutes, formatNumber } from '../lib/format.ts';
import type { TripSummary } from '../types/tripmate.ts';

interface TripsListViewProps {
  trips: TripSummary[];
  currency: string;
  onCreateTrip: () => void;
  onSelectTrip: (
    tripId: number,
    tab?: 'overview' | 'route' | 'budget' | 'expenses' | 'settlement',
  ) => void;
}

export function TripsListView({
  trips,
  currency,
  onCreateTrip,
  onSelectTrip,
}: TripsListViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'planned' | 'ongoing' | 'completed'>('all');
  const [search, setSearch] = useState('');

  const filtered = trips.filter((t) => {
    const matchesStatus = statusFilter === 'all' || t.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      t.title.toLowerCase().includes(q) ||
      t.startLocation.toLowerCase().includes(q) ||
      t.destinations.some((d) => d.locationName.toLowerCase().includes(q));
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['all', 'planned', 'ongoing', 'completed'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === status
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search trips or stops..."
              className="pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900"
            />
          </div>
          <button
            type="button"
            onClick={onCreateTrip}
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Trip</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm text-slate-600">No trips match your current filter.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((trip) => {
            const routeChain =
              trip.destinations.length > 0
                ? `${trip.startLocation.split(',')[0]} → ${trip.destinations
                    .map((d) => d.locationName.split(',')[0])
                    .join(' → ')}`
                : trip.startLocation;

            const pctBudget =
              trip.totalEstimatedBudget > 0
                ? Math.min(100, Math.round((trip.totalActualSpent / trip.totalEstimatedBudget) * 100))
                : 0;
            const overBudget =
              trip.totalEstimatedBudget > 0 && trip.totalActualSpent > trip.totalEstimatedBudget;

            return (
              <div
                key={trip.id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                    <span className="capitalize font-semibold text-teal-700">{trip.status}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {formatDateShort(trip.startDate)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{trip.travellerCount} travellers</span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 truncate">{trip.title}</h3>
                  <p className="text-xs text-slate-600 mt-1 flex items-start gap-1.5 line-clamp-2">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{routeChain}</span>
                  </p>
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-slate-400">Distance</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-800">
                        {formatNumber(trip.totalDistanceKm, 0)} km
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Duration</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-800">
                        {formatDurationMinutes(trip.totalDurationMin)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-slate-400">Spent</p>
                      <p
                        className={`font-mono tabular-nums font-semibold ${
                          overBudget ? 'text-red-700' : 'text-teal-800'
                        }`}
                      >
                        {formatCurrency(trip.totalActualSpent, currency)}
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                      <span>Budget progress</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(trip.totalActualSpent, currency)} /{' '}
                        {formatCurrency(trip.totalEstimatedBudget, currency)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          overBudget ? 'bg-red-600' : 'bg-teal-600'
                        }`}
                        style={{ width: `${pctBudget}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center gap-3 text-xs font-medium text-slate-600">
                      <button
                        type="button"
                        onClick={() => onSelectTrip(trip.id, 'route')}
                        className="hover:text-teal-700 cursor-pointer"
                      >
                        Route
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectTrip(trip.id, 'expenses')}
                        className="hover:text-teal-700 cursor-pointer"
                      >
                        Expenses
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectTrip(trip.id, 'settlement')}
                        className="hover:text-teal-700 cursor-pointer"
                      >
                        Split
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectTrip(trip.id, 'overview')}
                      className="text-xs font-semibold text-teal-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Details</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
