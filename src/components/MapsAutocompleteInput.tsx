import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { MapPin, Search, X } from 'lucide-react';

export interface SelectedPlaceResult {
  locationName: string;
  placeId: string | null;
  lat: number | null;
  lng: number | null;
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

interface MapsAutocompleteInputProps {
  value: string;
  placeholder?: string;
  onChangeText: (text: string) => void;
  onSelectPlace: (place: SelectedPlaceResult) => void;
  disabled?: boolean;
  id?: string;
}

const HAS_MAPS_KEY = Boolean((import.meta.env['VITE_GOOGLE_MAPS_API_KEY'] as string | undefined) ?? '');

export function MapsAutocompleteInput(props: MapsAutocompleteInputProps) {
  if (!HAS_MAPS_KEY) {
    return (
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          id={props.id}
          type="text"
          disabled={props.disabled}
          value={props.value}
          onChange={(e) => props.onChangeText(e.target.value)}
          placeholder={props.placeholder ?? 'Enter city, landmark, or address...'}
          className="w-full pl-9 pr-8 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 disabled:bg-slate-50"
        />
      </div>
    );
  }
  return <MapsAutocompleteInner {...props} />;
}

function MapsAutocompleteInner({
  value,
  placeholder = 'Search city, landmark, or address...',
  onChangeText,
  onSelectPlace,
  disabled = false,
  id,
}: MapsAutocompleteInputProps) {
  const placesLib = useMapsLibrary('places');

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [suppressSearch, setSuppressSearch] = useState(false);

  const trimmed = value.trim();

  useEffect(() => {
    const handleOutsideClick = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (!placesLib || suppressSearch) return;

    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions ?? []);
          setIsLoading(false);
          setIsOpen(true);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setError('Location suggestions unavailable. You can still enter the place manually.');
          console.error('Autocomplete request failed:', err);
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed && lastFetchedKeyRef.current === requestKey) {
        lastFetchedKeyRef.current = null;
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, retryCount, suppressSearch]);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setSuggestions([]);
    setIsOpen(false);
  }, []);

  const handleSelect = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    const prediction = suggestion.placePrediction;
    if (!prediction) return;

    const fallbackText = prediction.text.text;
    setSuppressSearch(true);
    setIsOpen(false);

    try {
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });
      const label = place.displayName
        ? place.formattedAddress && !place.formattedAddress.startsWith(place.displayName)
          ? `${place.displayName}, ${place.formattedAddress}`
          : place.formattedAddress || place.displayName
        : fallbackText;

      const loc = place.location;
      const lat = loc ? (typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat)) : null;
      const lng = loc ? (typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng)) : null;

      onChangeText(label || fallbackText);
      onSelectPlace({
        locationName: label || fallbackText,
        placeId: place.id ?? prediction.placeId ?? null,
        lat: Number.isFinite(lat) ? lat : null,
        lng: Number.isFinite(lng) ? lng : null,
      });
      resetSession();
    } catch (err) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      console.error('Place detail fetch halted:', err);
      onChangeText(fallbackText);
      onSelectPlace({
        locationName: fallbackText,
        placeId: prediction.placeId ?? null,
        lat: null,
        lng: null,
      });
      resetSession();
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          id={id}
          type="text"
          disabled={disabled}
          value={value}
          onChange={(e) => {
            setSuppressSearch(false);
            onChangeText(e.target.value);
          }}
          onFocus={() => {
            if (suggestions.length > 0) setIsOpen(true);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full pl-9 pr-8 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 disabled:bg-slate-50"
        />
        {value && !disabled && (
          <button
            type="button"
            aria-label="Clear location"
            onClick={() => {
              setSuppressSearch(false);
              onChangeText('');
              resetSession();
            }}
            className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isOpen && (suggestions.length > 0 || isLoading || error) && (
        <div className="absolute z-40 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg max-h-60 overflow-y-auto">
          {isLoading && (
            <div className="px-3.5 py-2.5 text-xs text-slate-500">Searching places...</div>
          )}
          {error && (
            <div className="px-3.5 py-2.5 text-xs text-amber-800 bg-amber-50 flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => {
                  lastFetchedKeyRef.current = null;
                  setRetryCount((c) => c + 1);
                }}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}
          {!isLoading &&
            suggestions.map((suggestion) => {
              const pred = suggestion.placePrediction;
              if (!pred) return null;
              return (
                <button
                  key={pred.placeId || pred.text.text}
                  type="button"
                  onClick={() => void handleSelect(suggestion)}
                  className="w-full text-left px-3.5 py-2.5 text-sm text-slate-800 hover:bg-slate-50 flex items-start gap-2.5 border-b border-slate-100 last:border-b-0 cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                  <span className="leading-snug">{pred.text.text}</span>
                </button>
              );
            })}
        </div>
      )}
    </div>
  );
}
