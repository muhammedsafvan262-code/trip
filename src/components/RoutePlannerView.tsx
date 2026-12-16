import React, { useEffect, useRef, useState } from 'react';
import { AdvancedMarker, Map, Pin, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Fuel,
  MapPin,
  Navigation,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { MapsAutocompleteInput } from './MapsAutocompleteInput.tsx';
import { calculateFuelMetrics } from '../lib/calculations.ts';
import { formatCurrency, formatDurationMinutes, formatNumber } from '../lib/format.ts';
import type { TripFullDetails } from '../types/tripmate.ts';

interface StopDraft {
  locationName: string;
  placeId: string | null;
  lat: number | null;
  lng: number | null;
  segmentDistanceKm: number;
  segmentDurationMin: number;
  isFinalReturn: boolean;
}

interface ComputedRouteSummary {
  index: number;
  label: string;
  totalDistanceKm: number;
  totalDurationMin: number;
  legs: Array<{
    distanceKm: number;
    durationMin: number;
    startLat: number | null;
    startLng: number | null;
    endLat: number | null;
    endLng: number | null;
  }>;
  routeObj: google.maps.routes.Route;
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429') ||
    msg.includes('Quota')
  );
}

function extractLatLng(
  loc: google.maps.LatLng | google.maps.LatLngLiteral | undefined | null,
): { lat: number | null; lng: number | null } {
  if (!loc) return { lat: null, lng: null };
  const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
  const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
  return {
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
  };
}

function serializeEndpoint(stop: {
  locationName: string;
  lat: number | null;
  lng: number | null;
}): string {
  if (stop.lat != null && stop.lng != null) {
    return `${stop.lat.toFixed(5)},${stop.lng.toFixed(5)}`;
  }
  return stop.locationName.trim();
}

function toRouteLocation(stop: {
  locationName: string;
  lat: number | null;
  lng: number | null;
}): string | google.maps.LatLngLiteral {
  if (stop.lat != null && stop.lng != null) {
    return { lat: stop.lat, lng: stop.lng };
  }
  return stop.locationName.trim();
}

interface RouteMapOverlayProps {
  startLocation: string;
  startLat: number | null;
  startLng: number | null;
  stops: StopDraft[];
  travelMode: google.maps.TravelModeString;
  selectedRouteIndex: number;
  triggerCount: number;
  onRoutesComputed: (routes: ComputedRouteSummary[]) => void;
  onRouteError: (message: string | null) => void;
  onComputingChange: (loading: boolean) => void;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

function RouteMapOverlay({
  startLocation,
  startLat,
  startLng,
  stops,
  travelMode,
  selectedRouteIndex,
  triggerCount,
  onRoutesComputed,
  onRouteError,
  onComputingChange,
}: RouteMapOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const computedRoutesRef = useRef<ComputedRouteSummary[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);

  const startRef = useRef({ locationName: startLocation, lat: startLat, lng: startLng });
  const stopsRef = useRef(stops);
  const onRoutesComputedRef = useRef(onRoutesComputed);
  const onRouteErrorRef = useRef(onRouteError);
  const onComputingChangeRef = useRef(onComputingChange);

  useEffect(() => {
    startRef.current = { locationName: startLocation, lat: startLat, lng: startLng };
    stopsRef.current = stops;
    onRoutesComputedRef.current = onRoutesComputed;
    onRouteErrorRef.current = onRouteError;
    onComputingChangeRef.current = onComputingChange;
  });

  const validStops = stops.filter((s) => s.locationName.trim().length > 0);
  const originKey = serializeEndpoint({ locationName: startLocation, lat: startLat, lng: startLng });
  const finalStop = validStops.length > 0 ? validStops[validStops.length - 1] : null;
  const destinationKey = finalStop ? serializeEndpoint(finalStop) : '';
  const intermediatesKey =
    validStops.length > 1
      ? validStops
          .slice(0, -1)
          .map(serializeEndpoint)
          .filter(Boolean)
          .join('|')
      : '';

  // Compute routes when primitive route key changes
  useEffect(() => {
    if (!originKey || !destinationKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      computedRoutesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onRoutesComputedRef.current([]);
      onRouteErrorRef.current(null);
      onComputingChangeRef.current(false);
      return;
    }

    if (!routesLib || !map) return;

    const requestKey = `${originKey}->${intermediatesKey}->${destinationKey}:${travelMode}:${triggerCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const currentStops = stopsRef.current.filter((s) => s.locationName.trim().length > 0);
      const destStop = currentStops[currentStops.length - 1];
      const intermediateStops = currentStops.slice(0, -1);

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: toRouteLocation(startRef.current),
        destination: toRouteLocation(destStop),
        ...(intermediateStops.length > 0
          ? {
              intermediates: intermediateStops.map((s) => ({
                location: toRouteLocation(s),
              })),
            }
          : { computeAlternativeRoutes: true }),
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteErrorRef.current(null);
    onComputingChangeRef.current(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onComputingChangeRef.current(false);

        if (!routes || routes.length === 0) {
          computedRoutesRef.current = [];
          onRoutesComputedRef.current([]);
          onRouteErrorRef.current('No drivable route found between these stops.');
          return;
        }

        const summaries: ComputedRouteSummary[] = routes.map((r, idx) => {
          const totalDistanceKm = Math.round(((r.distanceMeters ?? 0) / 1000) * 10) / 10;
          const totalDurationMin = Math.round((r.durationMillis ?? 0) / 60000);
          const legs = (r.legs ?? []).map((leg) => {
            const startCoords = extractLatLng(
              (leg as unknown as { startLocation?: google.maps.LatLng }).startLocation,
            );
            const endCoords = extractLatLng(
              (leg as unknown as { endLocation?: google.maps.LatLng }).endLocation,
            );
            return {
              distanceKm: Math.round(((leg.distanceMeters ?? 0) / 1000) * 10) / 10,
              durationMin: Math.round((leg.durationMillis ?? 0) / 60000),
              startLat: startCoords.lat,
              startLng: startCoords.lng,
              endLat: endCoords.lat,
              endLng: endCoords.lng,
            };
          });

          return {
            index: idx,
            label: idx === 0 ? 'Primary Recommended Route' : `Alternative Route ${idx}`,
            totalDistanceKm,
            totalDurationMin,
            legs,
            routeObj: r,
          };
        });

        computedRoutesRef.current = summaries;
        onRoutesComputedRef.current(summaries);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onComputingChangeRef.current(false);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Error computing routes:', err);
        onRouteErrorRef.current(
          'Unable to load route data right now. Verify your stop names or check your network connection.',
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destinationKey, intermediatesKey, travelMode, triggerCount]);

  // Draw polylines whenever selectedRouteIndex or routes update
  useEffect(() => {
    if (!map) return;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    const allRoutes = computedRoutesRef.current;
    if (allRoutes.length === 0) return;

    const activeIdx = selectedRouteIndex < allRoutes.length ? selectedRouteIndex : 0;

    // Render unselected alternative routes first in muted slate
    allRoutes.forEach((item, idx) => {
      if (idx === activeIdx) return;
      const altLines = item.routeObj.createPolylines();
      altLines.forEach((poly: google.maps.Polyline) => {
        poly.setOptions({
          strokeColor: '#94A3B8',
          strokeOpacity: 0.7,
          strokeWeight: 4,
          zIndex: 1,
        });
        poly.setMap(map);
      });
      polylinesRef.current.push(...altLines);
    });

    // Render active route in crisp coastal teal
    const activeRoute = allRoutes[activeIdx];
    const activeLines = activeRoute.routeObj.createPolylines();
    activeLines.forEach((poly: google.maps.Polyline) => {
      poly.setOptions({
        strokeColor: '#0D9488',
        strokeOpacity: 0.95,
        strokeWeight: 6,
        zIndex: 10,
      });
      poly.setMap(map);
    });
    polylinesRef.current.push(...activeLines);

    if (activeRoute.routeObj.viewport) {
      map.fitBounds(activeRoute.routeObj.viewport);
    }
  }, [map, selectedRouteIndex, triggerCount, originKey, destinationKey, intermediatesKey]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  // Render AdvancedMarkers for start and all stops with known coordinates
  const markerPoints: Array<{ label: string; badge: string; lat: number; lng: number; isStart?: boolean }> = [];
  if (startLat != null && startLng != null) {
    markerPoints.push({
      label: startLocation,
      badge: 'S',
      lat: startLat,
      lng: startLng,
      isStart: true,
    });
  }
  validStops.forEach((stop, i) => {
    if (stop.lat != null && stop.lng != null) {
      markerPoints.push({
        label: stop.locationName,
        badge: String(i + 1),
        lat: stop.lat,
        lng: stop.lng,
      });
    }
  });

  return (
    <>
      {markerPoints.map((pt, idx) => (
        <AdvancedMarker key={`${pt.badge}-${idx}`} position={{ lat: pt.lat, lng: pt.lng }} title={pt.label}>
          <Pin
            background={pt.isStart ? '#0F172A' : '#0D9488'}
            borderColor="#FFFFFF"
            glyphColor="#FFFFFF"
            glyphText={pt.badge}
          />
        </AdvancedMarker>
      ))}
    </>
  );
}

interface RoutePlannerViewProps {
  details: TripFullDetails;
  currency: string;
  hasMapsKey: boolean;
  onUpdated: (next: TripFullDetails) => void;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

export function RoutePlannerView({
  details,
  currency,
  hasMapsKey,
  onUpdated,
  apiFetch,
}: RoutePlannerViewProps) {
  const { trip, destinations } = details;

  const [startLocation, setStartLocation] = useState(trip.startLocation);
  const [startPlaceId, setStartPlaceId] = useState<string | null>(trip.startPlaceId);
  const [startLat, setStartLat] = useState<number | null>(trip.startLat);
  const [startLng, setStartLng] = useState<number | null>(trip.startLng);

  const [stops, setStops] = useState<StopDraft[]>(() =>
    destinations.length > 0
      ? destinations.map((d) => ({
          locationName: d.locationName,
          placeId: d.placeId,
          lat: d.lat,
          lng: d.lng,
          segmentDistanceKm: d.segmentDistanceKm,
          segmentDurationMin: d.segmentDurationMin,
          isFinalReturn: d.isFinalReturn,
        }))
      : [
          {
            locationName: '',
            placeId: null,
            lat: null,
            lng: null,
            segmentDistanceKm: 0,
            segmentDurationMin: 0,
            isFinalReturn: false,
          },
        ],
  );

  // Sync local draft when switching trips
  useEffect(() => {
    setStartLocation(trip.startLocation);
    setStartPlaceId(trip.startPlaceId);
    setStartLat(trip.startLat);
    setStartLng(trip.startLng);
    setStops(
      destinations.length > 0
        ? destinations.map((d) => ({
            locationName: d.locationName,
            placeId: d.placeId,
            lat: d.lat,
            lng: d.lng,
            segmentDistanceKm: d.segmentDistanceKm,
            segmentDurationMin: d.segmentDurationMin,
            isFinalReturn: d.isFinalReturn,
          }))
        : [
            {
              locationName: '',
              placeId: null,
              lat: null,
              lng: null,
              segmentDistanceKm: 0,
              segmentDurationMin: 0,
              isFinalReturn: false,
            },
          ],
    );
    setTransportType(trip.transportType);
    setVehicleMileage(trip.vehicleMileage);
    setFuelType(trip.fuelType);
    setFuelPricePerLitre(trip.fuelPricePerLitre);
    setSelectedRouteIndex(trip.selectedRouteIndex ?? 0);
  }, [trip.id]);

  const [computedRoutes, setComputedRoutes] = useState<ComputedRouteSummary[]>([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(trip.selectedRouteIndex ?? 0);
  const [computingRoute, setComputingRoute] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [triggerCount, setTriggerCount] = useState(0);

  // Fuel Calculator local fields
  const [transportType, setTransportType] = useState(trip.transportType);
  const [vehicleMileage, setVehicleMileage] = useState(trip.vehicleMileage);
  const [fuelType, setFuelType] = useState(trip.fuelType);
  const [fuelPricePerLitre, setFuelPricePerLitre] = useState(trip.fuelPricePerLitre);

  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const activeComputed =
    computedRoutes.find((r) => r.index === selectedRouteIndex) ?? computedRoutes[0] ?? null;

  const activeDistanceKm = activeComputed
    ? activeComputed.totalDistanceKm
    : stops.reduce((s, d) => s + (Number(d.segmentDistanceKm) || 0), 0) || trip.totalDistanceKm;

  const activeDurationMin = activeComputed
    ? activeComputed.totalDurationMin
    : stops.reduce((s, d) => s + (Number(d.segmentDurationMin) || 0), 0) || trip.totalDurationMin;

  const fuelCalc = calculateFuelMetrics({
    totalDistanceKm: activeDistanceKm,
    vehicleMileage,
    fuelPricePerLitre,
    travellerCount: Math.max(trip.travellerCount, details.travellers.length || 1),
  });

  const handleRoutesComputed = (routesList: ComputedRouteSummary[]) => {
    setComputedRoutes(routesList);
    if (routesList.length > 0) {
      const chosen = routesList[0];
      setSelectedRouteIndex(0);
      applyComputedRouteToStops(chosen);
    }
  };

  const applyComputedRouteToStops = (route: ComputedRouteSummary) => {
    setStops((prev) => {
      const validIndices: number[] = [];
      prev.forEach((s, idx) => {
        if (s.locationName.trim()) validIndices.push(idx);
      });
      return prev.map((stop, idx) => {
        const legIdx = validIndices.indexOf(idx);
        if (legIdx >= 0 && route.legs[legIdx]) {
          const leg = route.legs[legIdx];
          return {
            ...stop,
            segmentDistanceKm: leg.distanceKm,
            segmentDurationMin: leg.durationMin,
            lat: stop.lat ?? leg.endLat,
            lng: stop.lng ?? leg.endLng,
          };
        }
        return stop;
      });
    });
    if (route.legs[0] && startLat == null && route.legs[0].startLat != null) {
      setStartLat(route.legs[0].startLat);
      setStartLng(route.legs[0].startLng);
    }
  };

  const handleSelectAlternative = (idx: number) => {
    setSelectedRouteIndex(idx);
    const chosen = computedRoutes.find((r) => r.index === idx);
    if (chosen) {
      applyComputedRouteToStops(chosen);
    }
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setSaveError(null);
    setSaveNotice(null);

    try {
      const cleanStops = stops.filter((s) => s.locationName.trim().length > 0);
      const routeRes = await apiFetch(`/api/trips/${trip.id}/route`, {
        method: 'PUT',
        body: JSON.stringify({
          startLocation: startLocation.trim(),
          startPlaceId,
          startLat,
          startLng,
          totalDistanceKm: activeDistanceKm,
          totalDurationMin: activeDurationMin,
          selectedRouteIndex,
          destinations: cleanStops,
        }),
      });
      if (!routeRes.ok) {
        const errBody = await routeRes.json().catch(() => ({}));
        setSaveError(errBody.error || 'Failed to save route.');
        return;
      }

      const patchRes = await apiFetch(`/api/trips/${trip.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          transportType,
          vehicleMileage: Math.max(0.5, Number(vehicleMileage) || 16),
          fuelType,
          fuelPricePerLitre: Math.max(0, Number(fuelPricePerLitre) || 0),
        }),
      });
      const updated = await patchRes.json().catch(() => ({}));
      if (!patchRes.ok) {
        setSaveError(updated.error || 'Failed to save fuel settings.');
        return;
      }
      onUpdated(updated);
      setSaveNotice('Route, segment metrics, and fuel cost estimate saved.');
    } catch {
      setSaveError('Network error while saving route.');
    } finally {
      setSaving(false);
    }
  };

  const travelMode: google.maps.TravelModeString =
    transportType === 'bike' ? 'TWO_WHEELER' : 'DRIVING';

  const defaultCenter =
    startLat != null && startLng != null
      ? { lat: startLat, lng: startLng }
      : { lat: 10.9167, lng: 75.9245 };

  const validStops = stops.filter((s) => s.locationName.trim().length > 0);

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Waypoint Editor + Segment Breakdown */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Route Stops</h2>
              <p className="text-xs text-slate-500">
                Add destinations in order to calculate segments
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTriggerCount((c) => c + 1)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${computingRoute ? 'animate-spin' : ''}`} />
              <span>Recalculate</span>
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Starting Location
              </label>
              <MapsAutocompleteInput
                value={startLocation}
                onChangeText={setStartLocation}
                onSelectPlace={(place) => {
                  setStartLocation(place.locationName);
                  setStartPlaceId(place.placeId);
                  setStartLat(place.lat);
                  setStartLng(place.lng);
                }}
              />
            </div>

            {stops.map((stop, idx) => (
              <div key={idx} className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Stop {idx + 1} {stop.isFinalReturn ? '· Return to Start' : ''}
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() =>
                        setStops((prev) => {
                          const next = [...prev];
                          const t = next[idx];
                          next[idx] = next[idx - 1];
                          next[idx - 1] = t;
                          return next;
                        })
                      }
                      className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === stops.length - 1}
                      onClick={() =>
                        setStops((prev) => {
                          const next = [...prev];
                          const t = next[idx];
                          next[idx] = next[idx + 1];
                          next[idx + 1] = t;
                          return next;
                        })
                      }
                      className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    {stops.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setStops((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <MapsAutocompleteInput
                  value={stop.locationName}
                  placeholder={`Destination ${idx + 1}`}
                  onChangeText={(txt) =>
                    setStops((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, locationName: txt } : item)),
                    )
                  }
                  onSelectPlace={(place) =>
                    setStops((prev) =>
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
            ))}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  setStops((prev) => [
                    ...prev,
                    {
                      locationName: '',
                      placeId: null,
                      lat: null,
                      lng: null,
                      segmentDistanceKm: 0,
                      segmentDurationMin: 0,
                      isFinalReturn: false,
                    },
                  ])
                }
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Destination</span>
              </button>
              <button
                type="button"
                disabled={!startLocation.trim()}
                onClick={() =>
                  setStops((prev) => [
                    ...prev,
                    {
                      locationName: startLocation.trim(),
                      placeId: startPlaceId,
                      lat: startLat,
                      lng: startLng,
                      segmentDistanceKm: 0,
                      segmentDurationMin: 0,
                      isFinalReturn: true,
                    },
                  ])
                }
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Return to Start</span>
              </button>
            </div>
          </div>

          {/* Alternative Routes Selector (when direct A->B returns multiple) */}
          {computedRoutes.length > 1 && (
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <p className="text-xs font-semibold text-slate-800">Alternative Routes Available</p>
              <div className="space-y-2">
                {computedRoutes.map((r) => {
                  const active = r.index === selectedRouteIndex;
                  return (
                    <button
                      key={r.index}
                      type="button"
                      onClick={() => handleSelectAlternative(r.index)}
                      className={`w-full text-left p-3 rounded-lg border text-xs flex items-center justify-between cursor-pointer transition-colors ${
                        active
                          ? 'border-teal-600 bg-teal-50/70 text-teal-950'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="font-medium">{r.label}</span>
                      <span className="font-mono tabular-nums font-semibold">
                        {formatNumber(r.totalDistanceKm, 1)} km ·{' '}
                        {formatDurationMinutes(r.totalDurationMin)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Segment Breakdown */}
          <div className="pt-4 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-800 mb-3">
              Segment-by-Segment Distance &amp; Duration
            </h3>
            {validStops.length === 0 ? (
              <p className="text-xs text-slate-500">Add at least one stop to view route legs.</p>
            ) : (
              <div className="space-y-2">
                {validStops.map((stop, idx) => {
                  const fromName =
                    idx === 0
                      ? startLocation.split(',')[0]
                      : validStops[idx - 1].locationName.split(',')[0];
                  const toName = stop.locationName.split(',')[0];
                  return (
                    <div
                      key={idx}
                      className="p-2.5 rounded-lg bg-[#F8FAFC] border border-slate-200 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="text-slate-800 font-medium truncate">
                        {fromName || 'Start'} → {toName}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 shrink-0">
                        {formatNumber(stop.segmentDistanceKm, 1)} km ·{' '}
                        {formatDurationMinutes(stop.segmentDurationMin)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Interactive Google Map + Fuel Cost Calculator */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3 px-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Navigation className="w-4 h-4 text-teal-700" />
                <span>Interactive Route Map</span>
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-700 flex items-center gap-3">
                <span>Total: {formatNumber(activeDistanceKm, 1)} km</span>
                <span aria-hidden="true">·</span>
                <span>Est. Time: {formatDurationMinutes(activeDurationMin)}</span>
              </div>
            </div>

            {routeError && (
              <div className="mb-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {routeError}
              </div>
            )}

            {hasMapsKey ? (
              <div className="w-full h-[440px] rounded-lg overflow-hidden border border-slate-200">
                <Map
                  mapId="DEMO_MAP_ID"
                  defaultCenter={defaultCenter}
                  defaultZoom={7}
                  gestureHandling="greedy"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                >
                  <RouteMapOverlay
                    startLocation={startLocation}
                    startLat={startLat}
                    startLng={startLng}
                    stops={stops}
                    travelMode={travelMode}
                    selectedRouteIndex={selectedRouteIndex}
                    triggerCount={triggerCount}
                    onRoutesComputed={handleRoutesComputed}
                    onRouteError={setRouteError}
                    onComputingChange={setComputingRoute}
                  />
                </Map>
              </div>
            ) : (
              <div className="w-full h-[360px] rounded-lg border border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
                <MapPin className="w-8 h-8 text-slate-400 mb-2" />
                <p className="text-sm font-medium text-slate-800">
                  Google Maps API key is not configured in this environment
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-md">
                  You can still edit stops and enter total distance or mileage below to compute fuel
                  and trip budgets.
                </p>
              </div>
            )}
          </div>

          {/* Fuel Cost Calculator */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Fuel className="w-5 h-5 text-teal-700" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Fuel Cost Calculator</h2>
                  <p className="text-xs text-slate-500">
                    Fuel Required = Distance / Mileage · Fuel Cost = Fuel Required × Price
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveAll}
                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Route & Fuel Plan'}</span>
              </button>
            </div>

            {saveNotice && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                {saveNotice}
              </div>
            )}
            {saveError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {saveError}
              </div>
            )}

            <div className="grid sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Vehicle Type
                </label>
                <select
                  value={transportType}
                  onChange={(e) => setTransportType(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
                >
                  <option value="car">Car</option>
                  <option value="suv">SUV</option>
                  <option value="bike">Bike</option>
                  <option value="van">Van</option>
                  <option value="bus">Bus</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mileage (km/L)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={1}
                  value={vehicleMileage}
                  onChange={(e) => setVehicleMileage(Number(e.target.value) || 1)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 bg-white text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Fuel Type</label>
                <select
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
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Price / Litre (₹)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  value={fuelPricePerLitre}
                  onChange={(e) => setFuelPricePerLitre(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 bg-white text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
              <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200">
                <p className="text-[11px] text-slate-500">Total Distance</p>
                <p className="text-lg font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                  {formatNumber(fuelCalc.totalDistanceKm, 1)} km
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200">
                <p className="text-[11px] text-slate-500">Fuel Required</p>
                <p className="text-lg font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                  {formatNumber(fuelCalc.fuelRequiredLitres, 2)} L
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200">
                <p className="text-[11px] text-slate-500">Est. Fuel Cost</p>
                <p className="text-lg font-mono tabular-nums font-bold text-teal-800 mt-0.5">
                  {formatCurrency(fuelCalc.estimatedFuelCost, currency)}
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200">
                <p className="text-[11px] text-slate-500">Fuel Cost / Person</p>
                <p className="text-lg font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                  {formatCurrency(fuelCalc.fuelCostPerPerson, currency)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
