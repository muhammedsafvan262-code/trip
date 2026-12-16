import React, { useState } from 'react';
import { Car, Check, Plus, Trash2, User } from 'lucide-react';
import { formatCurrency } from '../lib/format.ts';
import type { AuthUser, Vehicle } from '../types/tripmate.ts';

interface ProfileViewProps {
  user: AuthUser;
  vehicles: Vehicle[];
  onProfileUpdated: () => Promise<void>;
  onVehiclesUpdated: (next: Vehicle[]) => void;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

export function ProfileView({
  user,
  vehicles,
  onProfileUpdated,
  onVehiclesUpdated,
  apiFetch,
}: ProfileViewProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [defaultCurrency, setDefaultCurrency] = useState(user.defaultCurrency || 'INR');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Add Vehicle state
  const [vehicleName, setVehicleName] = useState('');
  const [vehicleType, setVehicleType] = useState('car');
  const [fuelType, setFuelType] = useState('petrol');
  const [mileageKmPerLitre, setMileageKmPerLitre] = useState('16');
  const [defaultFuelPrice, setDefaultFuelPrice] = useState('105.5');
  const [addingVehicle, setAddingVehicle] = useState(false);
  const [vehicleError, setVehicleError] = useState<string | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice(null);
    setProfileError(null);
    try {
      const res = await apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, defaultCurrency }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProfileError(body.error || 'Unable to update profile.');
        return;
      }
      await onProfileUpdated();
      setProfileNotice('Profile preferences saved.');
    } catch {
      setProfileError('Network error while saving profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setVehicleError(null);
    if (!vehicleName.trim()) {
      setVehicleError('Vehicle name is required.');
      return;
    }

    setAddingVehicle(true);
    try {
      const res = await apiFetch('/api/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          name: vehicleName.trim(),
          vehicleType,
          fuelType,
          mileageKmPerLitre: Number(mileageKmPerLitre) || 16,
          defaultFuelPrice: Number(defaultFuelPrice) || 105.5,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setVehicleError(body.error || 'Unable to save vehicle.');
        return;
      }
      onVehiclesUpdated([body.vehicle, ...vehicles]);
      setVehicleName('');
    } catch {
      setVehicleError('Network error while adding vehicle.');
    } finally {
      setAddingVehicle(false);
    }
  };

  const handleDeleteVehicle = async (id: number) => {
    try {
      const res = await apiFetch(`/api/vehicles/${id}`, { method: 'DELETE' });
      if (res.ok) {
        onVehiclesUpdated(vehicles.filter((v) => v.id !== id));
      }
    } catch {
      setVehicleError('Unable to remove vehicle.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Account Settings */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
      >
        <div className="flex items-center gap-2.5 pb-4 border-b border-slate-200">
          <User className="w-5 h-5 text-teal-700" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Account Profile</h2>
            <p className="text-xs text-slate-500">Manage your display name and default currency</p>
          </div>
        </div>

        {profileNotice && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            {profileNotice}
          </div>
        )}
        {profileError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {profileError}
          </div>
        )}

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Currency
            </label>
            <select
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
            >
              <option value="INR">Indian Rupee (₹ INR)</option>
              <option value="USD">US Dollar ($ USD)</option>
              <option value="EUR">Euro (€ EUR)</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingProfile}
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
          </button>
        </div>
      </form>

      {/* Saved Vehicles Garage */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex items-center gap-2.5 pb-4 border-b border-slate-200">
          <Car className="w-5 h-5 text-teal-700" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Saved Vehicles</h2>
            <p className="text-xs text-slate-500">
              Store vehicle mileage and fuel defaults for faster trip creation
            </p>
          </div>
        </div>

        {vehicleError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {vehicleError}
          </div>
        )}

        <form onSubmit={handleAddVehicle} className="grid sm:grid-cols-6 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Vehicle Name</label>
            <input
              type="text"
              required
              value={vehicleName}
              onChange={(e) => setVehicleName(e.target.value)}
              placeholder="e.g., Innova Hycross"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
            <select
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
            >
              <option value="car">Car</option>
              <option value="suv">SUV</option>
              <option value="bike">Bike</option>
              <option value="van">Van</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Fuel</label>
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
            <label className="block text-xs font-medium text-slate-700 mb-1">km/L</label>
            <input
              type="number"
              step="0.5"
              min={1}
              value={mileageKmPerLitre}
              onChange={(e) => setMileageKmPerLitre(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 bg-white text-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={addingVehicle}
            className="py-2 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>

        {vehicles.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            No saved vehicles yet. Add your car or bike above to reuse mileage presets.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {vehicles.map((v) => (
              <div key={v.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div>
                  <p className="font-medium text-slate-900">{v.name}</p>
                  <p className="text-xs text-slate-500 capitalize">
                    {v.vehicleType} · {v.fuelType} · {v.mileageKmPerLitre} km/L ·{' '}
                    {formatCurrency(v.defaultFuelPrice, defaultCurrency)}/L
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${v.name}`}
                  onClick={() => void handleDeleteVehicle(v.id)}
                  className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
