import React, { useState } from 'react';
import { ArrowRight, Compass, Eye, EyeOff, Fuel, MapPin, Receipt, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export type PublicView = 'landing' | 'login' | 'register';

interface LandingAndAuthProps {
  initialView?: PublicView;
}

export function LandingAndAuth({ initialView = 'landing' }: LandingAndAuthProps) {
  const [view, setView] = useState<PublicView>(initialView);
  const { loginWithEmail, registerWithEmail, loginWithGoogle, authError, clearAuthError } =
    useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const switchView = (next: PublicView) => {
    clearAuthError();
    setLocalError(null);
    setView(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (view === 'register' && fullName.trim().length < 2) {
      setLocalError('Please enter your full name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (password.length < (view === 'register' ? 8 : 1)) {
      setLocalError(
        view === 'register'
          ? 'Password must be at least 8 characters.'
          : 'Please enter your password.',
      );
      return;
    }

    setSubmitting(true);
    try {
      if (view === 'register') {
        await registerWithEmail(fullName.trim(), email.trim(), password);
      } else {
        await loginWithEmail(email.trim(), password);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    clearAuthError();
    setSubmitting(true);
    try {
      await loginWithGoogle();
    } finally {
      setSubmitting(false);
    }
  };

  const displayedError = localError || authError;

  if (view === 'login' || view === 'register') {
    const isRegister = view === 'register';
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
        <header className="w-full border-b border-slate-200 bg-white">
          <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
            <button
              type="button"
              onClick={() => switchView('landing')}
              className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              TripMate
            </button>
            <div className="flex items-center gap-6 text-sm text-slate-600">
              <button
                type="button"
                onClick={() => switchView('landing')}
                className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Back to overview
              </button>
            </div>
            <button
              type="button"
              onClick={() => switchView(isRegister ? 'login' : 'register')}
              className="px-4 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isRegister ? 'Sign In' : 'Create Account'}
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
            <div className="mb-6">
              <p className="text-xs font-medium text-teal-700 mb-1.5">
                {isRegister ? 'New traveller workspace' : 'Welcome back'}
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {isRegister ? 'Create your TripMate account' : 'Sign in to TripMate'}
              </h1>
              <p className="text-sm text-slate-600 mt-1.5">
                {isRegister
                  ? 'Plan multi-stop routes, estimate fuel costs, and settle group trip expenses.'
                  : 'Access your saved road trips, fuel estimates, and group settlements.'}
              </p>
            </div>

            {displayedError && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
              >
                {displayedError}
              </div>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogleSignIn}
              className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>

            <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
              <div className="flex-1 h-px bg-slate-200" />
              <span>or with email</span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {isRegister && (
                <div>
                  <label
                    htmlFor="auth-fullname"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Full name
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Safvan Muhammed"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isRegister ? 'Minimum 8 characters' : 'Enter your password'}
                    className="w-full px-3.5 py-2.5 pr-10 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? isRegister
                    ? 'Creating account...'
                    : 'Signing in...'
                  : isRegister
                    ? 'Create Account'
                    : 'Sign In'}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-slate-600">
              {isRegister ? 'Already have an account?' : "Don't have an account yet?"}{' '}
              <button
                type="button"
                onClick={() => switchView(isRegister ? 'login' : 'register')}
                className="font-semibold text-teal-700 hover:underline underline-offset-2 cursor-pointer"
              >
                {isRegister ? 'Sign in' : 'Register free'}
              </button>
            </p>
          </div>
        </main>
      </div>
    );
  }

  // Landing Page
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            TripMate
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#capabilities"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#routes"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Route Engine
            </a>
            <a
              href="#budgets"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Budgets
            </a>
            <a
              href="#splitting"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Group Splits
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => switchView('register')}
              className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
        <div className="grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold text-teal-700 tracking-wide mb-3">
              Multi-Stop Road Trip Operations
            </p>
            <h1
              className="font-bold tracking-tight text-slate-900 leading-[1.08] mb-5"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
            >
              Plan every highway leg, fuel fill, and group split in one place.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl mb-8">
              Build multi-destination itineraries with live Google Maps routing, estimate exact fuel
              spend by vehicle mileage, compare category budgets against actual receipts, and settle
              who owes whom in seconds.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => switchView('register')}
                className="px-6 py-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Plan Your First Trip</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => switchView('login')}
                className="px-5 py-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            </div>
            <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
              <span>Google Maps Routes &amp; Places</span>
              <span aria-hidden="true">·</span>
              <span>Real-time Fuel Costing in ₹</span>
              <span aria-hidden="true">·</span>
              <span>PostgreSQL Cloud Persistence</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[340px] lg:min-h-[440px] rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
              <div className="absolute inset-0 bg-gradient-to-br from-teal-900 via-slate-800 to-slate-900 flex items-center justify-center">
                <Compass className="w-12 h-12 text-teal-400/40" />
              </div>
              <img
                src="/src/assets/images/hero_kerala_roadtrip_1797429899349.jpg"
                alt="Touring SUV driving along winding Munnar tea estate mountain highway at golden hour"
                referrerPolicy="no-referrer"
                className="relative z-10 w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/80 via-black/45 to-transparent p-6 text-white">
                <p className="text-xs text-teal-200 font-medium mb-1">
                  Sample Route · 4 Travellers · Petrol SUV
                </p>
                <p className="text-lg font-semibold">
                  Tirur → Kozhikode → Wayanad → Munnar → Tirur
                </p>
                <p className="text-xs text-slate-200 mt-1 font-mono tabular-nums">
                  672 km total · 40.7 L fuel · ₹4,297 est. fuel · ₹1,074 per person
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Section */}
      <section id="capabilities" className="border-t border-slate-200 bg-white py-16">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold text-teal-700 mb-2">01. Core Capabilities</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Built for road-trip clarity from route planning to final settlement.
            </h2>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div id="routes" className="p-6 rounded-xl border border-slate-200 bg-[#F8FAFC]">
              <MapPin className="w-5 h-5 text-teal-700 mb-4" />
              <h3 className="text-base font-semibold text-slate-900 mb-2">
                Multi-Stop Route Maps
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Search stops with Google Places Autocomplete, compare alternative paths, and inspect
                distance and duration for every leg.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 bg-[#F8FAFC]">
              <Fuel className="w-5 h-5 text-teal-700 mb-4" />
              <h3 className="text-base font-semibold text-slate-900 mb-2">
                Fuel Cost Calculator
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Set vehicle mileage, petrol or diesel price per litre, and immediately compute total
                litres, total fuel cost, and cost per traveller.
              </p>
            </div>

            <div id="budgets" className="p-6 rounded-xl border border-slate-200 bg-[#F8FAFC]">
              <Receipt className="w-5 h-5 text-teal-700 mb-4" />
              <h3 className="text-base font-semibold text-slate-900 mb-2">
                Budget vs. Actual Ledger
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Plan Fuel, Food, Stay, Tolls, Parking, Shopping, and Misc budgets, then track live
                receipts and overspending alerts.
              </p>
            </div>

            <div id="splitting" className="p-6 rounded-xl border border-slate-200 bg-[#F8FAFC]">
              <Users className="w-5 h-5 text-teal-700 mb-4" />
              <h3 className="text-base font-semibold text-slate-900 mb-2">
                Group Settlement Engine
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Record who paid each expense, calculate individual balances, and generate the
                fewest transfers needed to settle up.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Showcase Section */}
      <section className="max-w-7xl mx-auto px-6 py-16">
        <div className="grid lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
            <div className="relative h-56 bg-slate-800">
              <img
                src="/src/assets/images/feature_coastal_highway_1797429897925.jpg"
                alt="Malabar coastal road with coconut palms and sea view"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs text-slate-500 mb-2">
                  Coastal &amp; Highway Legs · Segment Precision
                </p>
                <h3 className="text-lg font-semibold text-slate-900 mb-2">
                  Every intermediate stop broken down cleanly
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Instead of a single opaque distance number, inspect exact km and travel time
                  between every consecutive waypoint before you hit the road.
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-mono tabular-nums text-slate-600">
                <span>Tirur → Kozhikode</span>
                <span>48 km · 1 hr 15 min</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
            <div className="relative h-56 bg-slate-800">
              <img
                src="/src/assets/images/feature_wayanad_forest_1797429896604.jpg"
                alt="Winding forest road through misty Wayanad coffee hills at dawn"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs text-slate-500 mb-2">
                  Hill Station &amp; Group Trips · Transparent Accounting
                </p>
                <h3 className="text-lg font-semibold text-slate-900 mb-2">
                  Zero confusion when four friends share bills
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Log hotel check-ins, FASTag tolls, and tea-estate dinners as they happen. TripMate
                  tracks who paid and computes exact settlement transfers.
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-mono tabular-nums text-slate-600">
                <span>Fair Share / Traveller</span>
                <span>₹4,680 settled cleanly</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} TripMate. Smart Trip Planner &amp; Expense Manager.</p>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => switchView('login')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchView('register')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Create Account
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
