import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { MapsAutocompleteInput } from './MapsAutocompleteInput.tsx';
import type { TripFullDetails, Vehicle } from '../types/tripmate.ts';

interface DestinationDraft {
  locationName: string;
  placeId: string | null;
  lat: number | null;
  lng: number | null;
  isFinalReturn: boolean;
}

interface TripFormViewProps {
  mode: 'create' | 'edit';
  initialDetails?: TripFullDetails | null;
  vehicles: Vehicle[];
  onCancel: () => void;
  onSaved: (tripId: number) => void;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

export function TripFormView({
  mode,
  initialDetails,
  vehicles,
  onCancel,
  onSaved,
  apiFetch,
}: TripFormViewProps) {
  const existingTrip = initialDetails?.trip;
  const todayStr = new Date().toISOString().slice(0, 10);
  const nextWeekStr = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

  const [title, setTitle] = useState(existingTrip?.title ?? '');
  const [startLocation, setStartLocation] = useState(existingTrip?.startLocation ?? '');
  const [startPlaceId, setStartPlaceId] = useState<string | null>(
    existingTrip?.startPlaceId ?? null,
  );
  const [startLat, setStartLat] = useState<number | null>(existingTrip?.startLat ?? null);
  const [startLng, setStartLng] = useState<number | null>(existingTrip?.startLng ?? null);

  const [destinations, setDestinations] = useState<DestinationDraft[]>(() => {
    if (initialDetails?.destinations && initialDetails.destinations.length > 0) {
      return initialDetails.destinations.map((d) => ({
        locationName: d.locationName,
        placeId: d.placeId,
        lat: d.lat,
        lng: d.lng,
        isFinalReturn: d.isFinalReturn,
      }));
    }
    return [{ locationName: '', placeId: null, lat: null, lng: null, isFinalReturn: false }];
  });

  const [startDate, setStartDate] = useState(existingTrip?.startDate ?? todayStr);
  const [endDate, setEndDate] = useState(existingTrip?.endDate ?? nextWeekStr);
  const [transportType, setTransportType] = useState(existingTrip?.transportType ?? 'car');
  const [travellerCount, setTravellerCount] = useState(existingTrip?.travellerCount ?? 2);
  const [travellerNamesText, setTravellerNamesText] = useState('');
  const [status, setStatus] = useState<'planned' | 'ongoing' | 'completed'>(
    existingTrip?.status ?? 'planned',
  );
  const [vehicleMileage, setVehicleMileage] = useState(existingTrip?.vehicleMileage ?? 16);
  const [fuelType, setFuelType] = useState(existingTrip?.fuelType ?? 'petrol');
  const [fuelPricePerLitre, setFuelPricePerLitre] = useState(
    existingTrip?.fuelPricePerLitre ?? 105.5,
  );
  const [notes, setNotes] = useState(existingTrip?.notes ?? '');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleApplySavedVehicle = (vehicleIdStr: string) => {
    const v = vehicles.find((item) => item.id === Number(vehicleIdStr));
    if (!v) return;
    setTransportType(v.vehicleType);
    setFuelType(v.fuelType);
    setVehicleMileage(v.mileageKmPerLitre);
    setFuelPricePerLitre(v.defaultFuelPrice);
  };

  const addStop = () => {
    setDestinations((prev) => [
      ...prev,
      { locationName: '', placeId: null, lat: null, lng: null, isFinalReturn: false },
    ]);
  };

  const addReturnToStart = () => {
    if (!startLocation.trim()) return;
    setDestinations((prev) => [
      ...prev,
      {
        locationName: startLocation.trim(),
        placeId: startPlaceId,
        lat: startLat,
        lng: startLng,
        isFinalReturn: true,
      },
    ]);
  };

  const moveStop = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= destinations.length) return;
    setDestinations((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim() || !startLocation.trim()) {
      setError('Trip title and starting location are required.');
      return;
    }
    if (endDate < startDate) {
      setError('End date cannot be earlier than start date.');
      return;
    }

    const cleanedStops = destinations.filter((d) => d.locationName.trim().length > 0);
    setSubmitting(true);

    try {
      if (mode === 'create') {
        const companionList = travellerNamesText
          .split(',')
          .map((n) => n.trim())
          .filter(Boolean);

        const res = await apiFetch('/api/trips', {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            startLocation: startLocation.trim(),
            startPlaceId,
            startLat,
            startLng,
            startDate,
            endDate,
            transportType,
            travellerCount: Math.max(1, Number(travellerCount) || 1),
            status,
            vehicleMileage: Math.max(0.5, Number(vehicleMileage) || 16),
            fuelType,
            fuelPricePerLitre: Math.max(0, Number(fuelPricePerLitre) || 0),
            notes: notes.trim() || null,
            destinations: cleanedStops,
            travellerNames: companionList,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(body.error || 'Unable to create trip.');
          return;
        }
        onSaved(body.trip.id);
      } else if (existingTrip) {
        const patchRes = await apiFetch(`/api/trips/${existingTrip.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: title.trim(),
            startDate,
            endDate,
            transportType,
            travellerCount: Math.max(1, Number(travellerCount) || 1),
            status,
            vehicleMileage: Math.max(0.5, Number(vehicleMileage) || 16),
            fuelType,
            fuelPricePerLitre: Math.max(0, Number(fuelPricePerLitre) || 0),
            notes: notes.trim() || null,
          }),
        });
        if (!patchRes.ok) {
          const body = await patchRes.json().catch(() => ({}));
          setError(body.error || 'Unable to update trip.');
          return;
        }

        const routeRes = await apiFetch(`/api/trips/${existingTrip.id}/route`, {
          method: 'PUT',
          body: JSON.stringify({
            startLocation: startLocation.trim(),
            startPlaceId,
            startLat,
            startLng,
            totalDistanceKm: existingTrip.totalDistanceKm,
            totalDurationMin: existingTrip.totalDurationMin,
            selectedRouteIndex: existingTrip.selectedRouteIndex,
            destinations: cleanedStops.map((s) => ({
              ...s,
              segmentDistanceKm: 0,
              segmentDurationMin: 0,
            })),
          }),
        });
        if (!routeRes.ok) {
          const body = await routeRes.json().catch(() => ({}));
          setError(body.error || 'Unable to update stops.');
          return;
        }
        onSaved(existingTrip.id);
      }
    } catch {
      setError('Network error while saving trip.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-200 mb-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {mode === 'create' ? 'Plan a New Trip' : 'Edit Trip Details'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Set your starting point, ordered stops, travel dates, and vehicle fuel profile.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="trip-title"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Trip Title
              </label>
              <input
                id="trip-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Malabar to Munnar Circuit"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="trip-start-date"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Start Date
              </label>
              <input
                id="trip-start-date"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="trip-end-date"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                End Date
              </label>
              <input
                id="trip-end-date"
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
          </div>

          {/* Starting Location & Multi-Stop Destinations */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div>
              <label
                htmlFor="trip-start-loc"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Starting Location
              </label>
              <MapsAutocompleteInput
                id="trip-start-loc"
                value={startLocation}
                placeholder="e.g., Tirur, Kerala"
                onChangeText={(txt) => setStartLocation(txt)}
                onSelectPlace={(place) => {
                  setStartLocation(place.locationName);
                  setStartPlaceId(place.placeId);
                  setStartLat(place.lat);
                  setStartLng(place.lng);
                }}
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label className="text-xs font-medium text-slate-700">
                  Destinations (in travel order)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={addReturnToStart}
                    disabled={!startLocation.trim()}
                    className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Add Return to Start</span>
                  </button>
                  <button
                    type="button"
                    onClick={addStop}
                    className="px-2.5 py-1 text-xs font-semibold rounded-md bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Stop</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {destinations.map((dest, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-6 text-xs font-mono tabular-nums text-slate-400 text-right shrink-0">
                      {idx + 1}.
                    </span>
                    <div className="flex-1">
                      <MapsAutocompleteInput
                        value={dest.locationName}
                        placeholder={`Stop ${idx + 1} (e.g., Kozhikode, Wayanad, Munnar)`}
                        onChangeText={(txt) =>
                          setDestinations((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, locationName: txt } : item,
                            ),
                          )
                        }
                        onSelectPlace={(place) =>
                          setDestinations((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    locationName: place.locationName,
                                    placeId: place.placeId,
                                    lat: place.lat,
                                    lng: place.lng,
                                  }
                                : item,
                            ),
                          )
                        }
                      />
                    </div>
                    <button
                      type="button"
                      aria-label="Move stop up"
                      disabled={idx === 0}
                      onClick={() => moveStop(idx, -1)}
                      className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Move stop down"
                      disabled={idx === destinations.length - 1}
                      onClick={() => moveStop(idx, 1)}
                      className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    {destinations.length > 1 && (
                      <button
                        type="button"
                        aria-label="Remove stop"
                        onClick={() =>
                          setDestinations((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:border-red-200 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Transport, Travellers & Vehicle */}
          <div className="pt-4 border-t border-slate-200 grid sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="trip-transport"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Transportation Type
              </label>
              <select
                id="trip-transport"
                value={transportType}
                onChange={(e) => setTransportType(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              >
                <option value="car">Car</option>
                <option value="suv">SUV</option>
                <option value="bike">Bike / Motorcycle</option>
                <option value="van">Traveller Van</option>
                <option value="bus">Bus / Coach</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="trip-travellers"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Number of Travellers
              </label>
              <input
                id="trip-travellers"
                type="number"
                min={1}
                max={100}
                value={travellerCount}
                onChange={(e) => setTravellerCount(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="trip-status"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Trip Status
              </label>
              <select
                id="trip-status"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as 'planned' | 'ongoing' | 'completed')
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              >
                <option value="planned">Planned</option>
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          {mode === 'create' && (
            <div>
              <label
                htmlFor="trip-companions"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Companion Names (comma-separated, optional)
              </label>
              <input
                id="trip-companions"
                type="text"
                value={travellerNamesText}
                onChange={(e) => setTravellerNamesText(e.target.value)}
                placeholder="e.g., Arjun, Nikhil, Riyas (you are added automatically)"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
          )}

          {/* Fuel & Mileage Settings */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-800">
                Vehicle &amp; Fuel Estimation Defaults
              </p>
              {vehicles.length > 0 && (
                <select
                  aria-label="Apply saved vehicle"
                  defaultValue=""
                  onChange={(e) => handleApplySavedVehicle(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-700"
                >
                  <option value="" disabled>
                    Apply saved vehicle...
                  </option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.mileageKmPerLitre} km/L · {v.fuelType})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="trip-fuel-type"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Fuel Type
                </label>
                <select
                  id="trip-fuel-type"
                  value={fuelType}
                  onChange={(e) => setFuelType(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
                >
                  <option value="petrol">Petrol</option>
                  <option value="diesel">Diesel</option>
                  <option value="cng">CNG</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="trip-mileage"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Mileage (km/litre)
                </label>
                <input
                  id="trip-mileage"
                  type="number"
                  step="0.5"
                  min={1}
                  value={vehicleMileage}
                  onChange={(e) => setVehicleMileage(Number(e.target.value) || 1)}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 bg-white text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="trip-fuel-price"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Fuel Price (₹/litre)
                </label>
                <input
                  id="trip-fuel-price"
                  type="number"
                  step="0.5"
                  min={0}
                  value={fuelPricePerLitre}
                  onChange={(e) => setFuelPricePerLitre(Number(e.target.value) || 0)}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 bg-white text-slate-900"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="trip-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
              Trip Notes (optional)
            </label>
            <textarea
              id="trip-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Checkpoints, hotel check-in times, or packing reminders..."
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer disabled:opacity-60"
            >
              {submitting
                ? 'Saving Trip...'
                : mode === 'create'
                  ? 'Create Trip & Plan Route'
                  : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
