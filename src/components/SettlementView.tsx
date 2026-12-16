import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Trash2, UserPlus, Users } from 'lucide-react';
import { formatCurrency } from '../lib/format.ts';
import type { TripFullDetails } from '../types/tripmate.ts';

interface SettlementViewProps {
  details: TripFullDetails;
  currency: string;
  onUpdated: (next: TripFullDetails) => void;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

export function SettlementView({
  details,
  currency,
  onUpdated,
  apiFetch,
}: SettlementViewProps) {
  const { trip, travellers, settlements, settlementSummary } = details;

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [addingTraveller, setAddingTraveller] = useState(false);
  const [settlingKey, setSettlingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAddTraveller = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!newName.trim()) {
      setError('Enter traveller name.');
      return;
    }

    setAddingTraveller(true);
    try {
      const res = await apiFetch(`/api/trips/${trip.id}/travellers`, {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim() || null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || 'Unable to add traveller.');
        return;
      }
      onUpdated(body);
      setNewName('');
      setNewEmail('');
    } catch {
      setError('Network error while adding traveller.');
    } finally {
      setAddingTraveller(false);
    }
  };

  const handleRemoveTraveller = async (travellerId: number) => {
    setError(null);
    try {
      const res = await apiFetch(`/api/trips/${trip.id}/travellers/${travellerId}`, {
        method: 'DELETE',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || 'Unable to remove traveller.');
        return;
      }
      onUpdated(body);
    } catch {
      setError('Network error while removing traveller.');
    }
  };

  const handleMarkSettled = async (
    fromTravellerId: number,
    toTravellerId: number,
    amount: number,
  ) => {
    const key = `${fromTravellerId}-${toTravellerId}`;
    setSettlingKey(key);
    setError(null);
    try {
      const res = await apiFetch(`/api/trips/${trip.id}/settlements`, {
        method: 'POST',
        body: JSON.stringify({
          fromTravellerId,
          toTravellerId,
          amount,
          note: 'Settled via TripMate',
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || 'Unable to record settlement.');
        return;
      }
      onUpdated(body);
    } catch {
      setError('Network error while recording settlement.');
    } finally {
      setSettlingKey(null);
    }
  };

  const handleDeleteSettlement = async (settlementId: number) => {
    setError(null);
    try {
      const res = await apiFetch(`/api/trips/${trip.id}/settlements/${settlementId}`, {
        method: 'DELETE',
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) onUpdated(body);
    } catch {
      setError('Network error while removing settlement.');
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Top Split Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Total Group Spending</p>
          <p className="text-2xl font-mono tabular-nums font-bold text-slate-900 mt-1">
            {formatCurrency(settlementSummary.totalSpent, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Travellers Splitting</p>
          <p className="text-2xl font-mono tabular-nums font-bold text-slate-900 mt-1">
            {settlementSummary.travellerCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Equal Fair Share / Person</p>
          <p className="text-2xl font-mono tabular-nums font-bold text-teal-800 mt-1">
            {formatCurrency(settlementSummary.fairSharePerPerson, currency)}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Individual Contributions & Net Balances */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900 mb-1">
              Individual Contributions &amp; Balances
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              How much each traveller paid compared to their equal share
            </p>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 pr-3 font-medium">Traveller</th>
                    <th className="py-2 px-2 font-medium text-right">Paid</th>
                    <th className="py-2 px-2 font-medium text-right">Fair Share</th>
                    <th className="py-2 pl-2 font-medium text-right">Net Position</th>
                    <th className="py-2 pl-2 text-right font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {settlementSummary.balances.map((b) => {
                    const isPositive = b.netBalance > 0.01;
                    const isNegative = b.netBalance < -0.01;
                    return (
                      <tr key={b.travellerId}>
                        <td className="py-3 pr-3">
                          <p className="font-medium text-slate-900">
                            {b.name}
                            {b.isOwner ? ' (Organizer)' : ''}
                          </p>
                          {b.email && <p className="text-xs text-slate-500">{b.email}</p>}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-800">
                          {formatCurrency(b.totalPaid, currency)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-600">
                          {formatCurrency(b.fairShare, currency)}
                        </td>
                        <td
                          className={`py-3 pl-2 text-right font-mono tabular-nums font-semibold text-xs ${
                            isPositive
                              ? 'text-emerald-700'
                              : isNegative
                                ? 'text-red-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {isPositive
                            ? `Gets back ${formatCurrency(b.netBalance, currency)}`
                            : isNegative
                              ? `Owes ${formatCurrency(Math.abs(b.netBalance), currency)}`
                              : 'Settled'}
                        </td>
                        <td className="py-3 pl-2 text-right">
                          {!b.isOwner && (
                            <button
                              type="button"
                              aria-label={`Remove ${b.name}`}
                              onClick={() => void handleRemoveTraveller(b.travellerId)}
                              className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Add Companion Form */}
          <form
            onSubmit={handleAddTraveller}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <UserPlus className="w-4 h-4 text-teal-700" />
              <span>Add Traveller to Split</span>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Traveller name"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
              />
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email (optional)"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
              />
              <button
                type="submit"
                disabled={addingTraveller}
                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {addingTraveller ? 'Adding...' : 'Add Traveller'}
              </button>
            </div>
          </form>
        </div>

        {/* Who Should Pay Whom + Recorded Settlements */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-700" />
              <h2 className="text-base font-semibold text-slate-900">Who Should Pay Whom</h2>
            </div>

            {settlementSummary.suggestedTransfers.length === 0 ? (
              <div className="p-5 rounded-lg bg-emerald-50 border border-emerald-200 text-center">
                <CheckCircle2 className="w-6 h-6 text-emerald-700 mx-auto mb-1.5" />
                <p className="text-sm font-semibold text-emerald-950">All balances settled</p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  No pending transfers required between travellers.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {settlementSummary.suggestedTransfers.map((tr) => {
                  const key = `${tr.fromTravellerId}-${tr.toTravellerId}`;
                  return (
                    <div
                      key={key}
                      className="p-4 rounded-lg border border-slate-200 bg-[#F8FAFC] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                          <span className="truncate">{tr.fromName}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                          <span className="truncate">{tr.toName}</span>
                        </div>
                        <p className="text-xs font-mono tabular-nums text-teal-800 font-semibold mt-0.5">
                          {formatCurrency(tr.amount, currency)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={settlingKey === key}
                        onClick={() =>
                          void handleMarkSettled(tr.fromTravellerId, tr.toTravellerId, tr.amount)
                        }
                        className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        {settlingKey === key ? 'Saving...' : 'Mark Settled'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {settlements.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Recorded Payments</h3>
              <div className="divide-y divide-slate-100">
                {settlements.map((st) => {
                  const fromT = travellers.find((t) => t.id === st.fromTravellerId);
                  const toT = travellers.find((t) => t.id === st.toTravellerId);
                  return (
                    <div
                      key={st.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-medium text-slate-800">
                          {fromT?.name ?? 'Traveller'} paid {toT?.name ?? 'Traveller'}
                        </p>
                        <p className="font-mono tabular-nums text-emerald-700 font-semibold">
                          {formatCurrency(st.amount, currency)} · Settled
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Undo settlement"
                        onClick={() => void handleDeleteSettlement(st.id)}
                        className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
