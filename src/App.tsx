import React, { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  Compass,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  Navigation,
  Plus,
  Receipt,
  User as UserIcon,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { LandingAndAuth } from './components/LandingAndAuth.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { TripsListView } from './components/TripsListView.tsx';
import { TripFormView } from './components/TripFormView.tsx';
import { TripDetailsView } from './components/TripDetailsView.tsx';
import { RoutePlannerView } from './components/RoutePlannerView.tsx';
import { BudgetPlannerView } from './components/BudgetPlannerView.tsx';
import { ExpenseTrackerView } from './components/ExpenseTrackerView.tsx';
import { SettlementView } from './components/SettlementView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import type { DashboardSummary, TripFullDetails, Vehicle } from './types/tripmate.ts';

const GOOGLE_MAPS_API_KEY = (import.meta.env['VITE_GOOGLE_MAPS_API_KEY'] as string | undefined) ?? '';

type WorkspacePage =
  | 'dashboard'
  | 'trips'
  | 'create-trip'
  | 'edit-trip'
  | 'trip-overview'
  | 'trip-route'
  | 'trip-budget'
  | 'trip-expenses'
  | 'trip-settlement'
  | 'profile';

function TripMateShell() {
  const { user, loading: authLoading, logout, refreshUser, apiFetch } = useAuth();

  const [page, setPage] = useState<WorkspacePage>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashError, setDashError] = useState<string | null>(null);

  const [selectedTripId, setSelectedTripId] = useState<number | null>(null);
  const [tripDetails, setTripDetails] = useState<TripFullDetails | null>(null);
  const [tripLoading, setTripLoading] = useState(false);
  const [tripError, setTripError] = useState<string | null>(null);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);

  const loadDashboardAndProfile = useCallback(async () => {
    if (!user) return;
    setDashLoading(true);
    setDashError(null);
    try {
      const [dashRes, profRes] = await Promise.all([
        apiFetch('/api/dashboard'),
        apiFetch('/api/profile'),
      ]);
      if (!dashRes.ok) {
        const body = await dashRes.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load dashboard.');
      }
      const dashData = (await dashRes.json()) as DashboardSummary;
      setDashboard(dashData);

      if (profRes.ok) {
        const profData = (await profRes.json()) as { vehicles: Vehicle[] };
        setVehicles(profData.vehicles ?? []);
      }

      if (dashData.trips.length > 0) {
        setSelectedTripId((prev) =>
          prev && dashData.trips.some((t) => t.id === prev) ? prev : dashData.trips[0].id,
        );
      } else {
        setSelectedTripId(null);
        setTripDetails(null);
      }
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Unable to load workspace.');
    } finally {
      setDashLoading(false);
    }
  }, [user, apiFetch]);

  const loadTripDetails = useCallback(
    async (tripId: number) => {
      if (!user) return;
      setTripLoading(true);
      setTripError(null);
      try {
        const res = await apiFetch(`/api/trips/${tripId}`);
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body.error || 'Unable to load trip details.');
        }
        setTripDetails(body as TripFullDetails);
      } catch (err) {
        setTripError(err instanceof Error ? err.message : 'Unable to load trip.');
      } finally {
        setTripLoading(false);
      }
    },
    [user, apiFetch],
  );

  useEffect(() => {
    if (user) {
      void loadDashboardAndProfile();
    } else {
      setDashboard(null);
      setTripDetails(null);
      setSelectedTripId(null);
      setPage('dashboard');
    }
  }, [user, loadDashboardAndProfile]);

  useEffect(() => {
    if (user && selectedTripId) {
      void loadTripDetails(selectedTripId);
    }
  }, [user, selectedTripId, loadTripDetails]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-center space-y-2">
          <p className="text-lg font-bold tracking-tight text-slate-900">TripMate</p>
          <p className="text-xs text-slate-500">Loading your travel workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LandingAndAuth />;
  }

  const currency = user.defaultCurrency || 'INR';

  const openTripModule = (
    tripId: number,
    tab: 'overview' | 'route' | 'budget' | 'expenses' | 'settlement' = 'overview',
  ) => {
    setSelectedTripId(tripId);
    setPage(`trip-${tab}` as WorkspacePage);
    setMobileMenuOpen(false);
  };

  const handleTripUpdated = (next: TripFullDetails) => {
    setTripDetails(next);
    void loadDashboardAndProfile();
  };

  const handleDeleteCurrentTrip = async () => {
    if (!selectedTripId) return;
    const res = await apiFetch(`/api/trips/${selectedTripId}`, { method: 'DELETE' });
    if (res.ok) {
      setSelectedTripId(null);
      setTripDetails(null);
      await loadDashboardAndProfile();
      setPage('dashboard');
    }
  };

  const handleLoadSampleTrip = async () => {
    const res = await apiFetch('/api/trips/sample', { method: 'POST' });
    if (res.ok) {
      const created = (await res.json()) as TripFullDetails;
      await loadDashboardAndProfile();
      setSelectedTripId(created.trip.id);
      setTripDetails(created);
      setPage('trip-overview');
    }
  };

  const isTripWorkspacePage =
    page === 'trip-overview' ||
    page === 'trip-route' ||
    page === 'trip-budget' ||
    page === 'trip-expenses' ||
    page === 'trip-settlement' ||
    page === 'edit-trip';

  const pageTitleMap: Record<WorkspacePage, string> = {
    dashboard: 'Dashboard',
    trips: 'All Trips',
    'create-trip': 'Create New Trip',
    'edit-trip': 'Edit Trip',
    'trip-overview': tripDetails?.trip.title ?? 'Trip Details',
    'trip-route': 'Route Planner & Fuel Calculator',
    'trip-budget': 'Trip Budget Planner',
    'trip-expenses': 'Actual Expense Tracker',
    'trip-settlement': 'Group Expense Settlement',
    profile: 'User Profile & Vehicles',
  };

  const navItems: Array<{
    id: WorkspacePage;
    label: string;
    icon: React.ReactNode;
    requiresTrip?: boolean;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'trips', label: 'My Trips', icon: <MapIcon className="w-4 h-4" /> },
    { id: 'create-trip', label: 'Create Trip', icon: <Plus className="w-4 h-4" /> },
    {
      id: 'trip-overview',
      label: 'Trip Details',
      icon: <Compass className="w-4 h-4" />,
      requiresTrip: true,
    },
    {
      id: 'trip-route',
      label: 'Route & Fuel',
      icon: <Navigation className="w-4 h-4" />,
      requiresTrip: true,
    },
    {
      id: 'trip-budget',
      label: 'Budget Planner',
      icon: <Wallet className="w-4 h-4" />,
      requiresTrip: true,
    },
    {
      id: 'trip-expenses',
      label: 'Expense Tracker',
      icon: <Receipt className="w-4 h-4" />,
      requiresTrip: true,
    },
    {
      id: 'trip-settlement',
      label: 'Group Settlement',
      icon: <Users className="w-4 h-4" />,
      requiresTrip: true,
    },
    { id: 'profile', label: 'Profile & Vehicles', icon: <UserIcon className="w-4 h-4" /> },
  ];

  const allTripsList = dashboard?.trips ?? [];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 space-y-6 overflow-y-auto">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setPage('dashboard');
                setMobileMenuOpen(false);
              }}
              className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap cursor-pointer"
            >
              TripMate
            </button>
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {allTripsList.length > 0 && (
            <div>
              <label
                htmlFor="active-trip-select"
                className="block text-[11px] font-medium text-slate-400 mb-1"
              >
                Active Trip
              </label>
              <select
                id="active-trip-select"
                value={selectedTripId ?? ''}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  if (id) {
                    setSelectedTripId(id);
                    if (!isTripWorkspacePage) {
                      setPage('trip-overview');
                    }
                  }
                }}
                className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-[#F8FAFC] text-slate-800 truncate"
              >
                {allTripsList.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <nav className="space-y-1">
            {navItems.map((item) => {
              const disabled = Boolean(item.requiresTrip && !selectedTripId);
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setPage(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-teal-50 text-teal-900 border border-teal-200'
                      : disabled
                        ? 'text-slate-300 cursor-not-allowed'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                  }`}
                >
                  <span className={active ? 'text-teal-700' : 'text-slate-400'}>{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setPage('profile');
                setMobileMenuOpen(false);
              }}
              className="min-w-0 text-left cursor-pointer"
            >
              <p className="text-xs font-semibold text-slate-900 truncate">{user.fullName}</p>
              <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
            </button>
            <button
              type="button"
              aria-label="Sign out"
              onClick={() => void logout()}
              className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] text-slate-400 truncate">
                TripMate / {isTripWorkspacePage && tripDetails ? tripDetails.trip.title : 'Workspace'}
              </p>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 truncate">
                {pageTitleMap[page]}
              </h1>
            </div>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setPage('create-trip')}
              className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Trip</span>
            </button>
          </div>
        </header>

        {/* Sub-navigation bar when inside a trip */}
        {isTripWorkspacePage && tripDetails && page !== 'edit-trip' && (
          <div className="bg-white border-b border-slate-200 px-6 py-2 overflow-x-auto">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'trip-overview', label: 'Overview' },
                  { id: 'trip-route', label: 'Route & Fuel' },
                  { id: 'trip-budget', label: 'Budget Plan' },
                  { id: 'trip-expenses', label: 'Expenses & Comparison' },
                  { id: 'trip-settlement', label: 'Settlement' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPage(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    page === tab.id
                      ? 'bg-teal-50 text-teal-900 border border-teal-200'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
          {page === 'dashboard' && (
            <DashboardView
              data={dashboard}
              loading={dashLoading}
              error={dashError}
              currency={currency}
              onRetry={() => void loadDashboardAndProfile()}
              onCreateTrip={() => setPage('create-trip')}
              onLoadSampleTrip={handleLoadSampleTrip}
              onSelectTrip={openTripModule}
            />
          )}

          {page === 'trips' && (
            <TripsListView
              trips={allTripsList}
              currency={currency}
              onCreateTrip={() => setPage('create-trip')}
              onSelectTrip={openTripModule}
            />
          )}

          {page === 'create-trip' && (
            <TripFormView
              mode="create"
              vehicles={vehicles}
              onCancel={() => setPage(allTripsList.length > 0 ? 'trips' : 'dashboard')}
              onSaved={(newId) => {
                void loadDashboardAndProfile();
                setSelectedTripId(newId);
                setPage('trip-route');
              }}
              apiFetch={apiFetch}
            />
          )}

          {page === 'edit-trip' && tripDetails && (
            <TripFormView
              mode="edit"
              initialDetails={tripDetails}
              vehicles={vehicles}
              onCancel={() => setPage('trip-overview')}
              onSaved={(updatedId) => {
                void loadDashboardAndProfile();
                void loadTripDetails(updatedId);
                setPage('trip-overview');
              }}
              apiFetch={apiFetch}
            />
          )}

          {isTripWorkspacePage && page !== 'edit-trip' && (
            <>
              {tripLoading && !tripDetails && (
                <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
              )}
              {tripError && (
                <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-800">
                  {tripError}
                </div>
              )}
              {tripDetails && (
                <>
                  {page === 'trip-overview' && (
                    <TripDetailsView
                      details={tripDetails}
                      currency={currency}
                      onNavigateTab={(tab) => setPage(`trip-${tab}` as WorkspacePage)}
                      onEditTrip={() => setPage('edit-trip')}
                      onDeleteTrip={handleDeleteCurrentTrip}
                    />
                  )}
                  {page === 'trip-route' && (
                    <RoutePlannerView
                      details={tripDetails}
                      currency={currency}
                      hasMapsKey={Boolean(GOOGLE_MAPS_API_KEY)}
                      onUpdated={handleTripUpdated}
                      apiFetch={apiFetch}
                    />
                  )}
                  {page === 'trip-budget' && (
                    <BudgetPlannerView
                      details={tripDetails}
                      currency={currency}
                      onUpdated={handleTripUpdated}
                      apiFetch={apiFetch}
                    />
                  )}
                  {page === 'trip-expenses' && (
                    <ExpenseTrackerView
                      details={tripDetails}
                      currency={currency}
                      onUpdated={handleTripUpdated}
                      apiFetch={apiFetch}
                    />
                  )}
                  {page === 'trip-settlement' && (
                    <SettlementView
                      details={tripDetails}
                      currency={currency}
                      onUpdated={handleTripUpdated}
                      apiFetch={apiFetch}
                    />
                  )}
                </>
              )}
            </>
          )}

          {page === 'profile' && (
            <ProfileView
              user={user}
              vehicles={vehicles}
              onProfileUpdated={async () => {
                await refreshUser();
              }}
              onVehiclesUpdated={setVehicles}
              apiFetch={apiFetch}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => {
      setMapsQuotaExceeded(true);
    };
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  const appTree = (
    <AuthProvider>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <TripMateShell />
    </AuthProvider>
  );

  if (GOOGLE_MAPS_API_KEY) {
    return (
      <APIProvider apiKey={GOOGLE_MAPS_API_KEY} libraries={['places', 'routes']}>
        {appTree}
      </APIProvider>
    );
  }

  return appTree;
}
