import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { hashPassword, signSessionJwt, verifyPassword } from './src/lib/auth-crypto.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  addTripExpense,
  addTripTraveller,
  createEmailUser,
  createSampleKeralaTrip,
  createTripWithDefaults,
  createVehicle,
  deleteTripExpense,
  deleteTripOwned,
  deleteTripSettlement,
  deleteTripTraveller,
  deleteVehicleOwned,
  findUserByEmail,
  getDashboardSummary,
  getExpenseCategories,
  getTripFullDetails,
  listUserTrips,
  listUserVehicles,
  recordTripSettlement,
  replaceTripRouteAndMetrics,
  updateTripDetails,
  updateTripExpense,
  updateUserProfile,
  upsertTripBudgets,
} from './src/db/queries.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// ============================================================================
// AUTHENTICATION ROUTES
// ============================================================================

app.post('/api/auth/register', async (req, res) => {
  try {
    const email = String(req.body?.email ?? '').toLowerCase().trim();
    const password = String(req.body?.password ?? '');
    const fullName = String(req.body?.fullName ?? '').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }

    const existing = await findUserByEmail(email);
    if (existing) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }

    const passwordHash = await hashPassword(password);
    const created = await createEmailUser({ email, passwordHash, fullName });
    const token = signSessionJwt(created.id, created.email);

    res.status(201).json({
      token,
      user: {
        id: created.id,
        email: created.email,
        fullName: created.fullName,
        defaultCurrency: created.defaultCurrency,
      },
    });
  } catch (error) {
    console.error('Register error:', error);
    const message = error instanceof Error ? error.message : 'Registration failed.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = String(req.body?.email ?? '').toLowerCase().trim();
    const password = String(req.body?.password ?? '');

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = await findUserByEmail(email);
    if (!user || !user.passwordHash) {
      res.status(401).json({
        error: user && !user.passwordHash
          ? 'This account uses Google Sign-In. Please continue with Google.'
          : 'Invalid email or password.',
      });
      return;
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signSessionJwt(user.id, user.email);
    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        defaultCurrency: user.defaultCurrency,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    const message = error instanceof Error ? error.message : 'Login failed.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  res.json({ user: req.authUser });
});

// ============================================================================
// PROFILE & VEHICLES
// ============================================================================

app.get('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const vehicles = await listUserVehicles(req.authUser!.id);
    res.json({ user: req.authUser, vehicles });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load profile.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const fullName = String(req.body?.fullName ?? '').trim();
    const defaultCurrency = String(req.body?.defaultCurrency ?? 'INR').trim().toUpperCase();
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    const updated = await updateUserProfile(req.authUser!.id, {
      fullName,
      defaultCurrency: defaultCurrency === 'USD' || defaultCurrency === 'EUR' ? defaultCurrency : 'INR',
    });
    res.json({ user: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update profile.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/vehicles', requireAuth, async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    const vehicleType = String(req.body?.vehicleType ?? 'car').trim();
    const fuelType = String(req.body?.fuelType ?? 'petrol').trim();
    const mileageKmPerLitre = Number(req.body?.mileageKmPerLitre);
    const defaultFuelPrice = Number(req.body?.defaultFuelPrice);

    if (!name) {
      res.status(400).json({ error: 'Vehicle name is required.' });
      return;
    }
    if (!Number.isFinite(mileageKmPerLitre) || mileageKmPerLitre <= 0) {
      res.status(400).json({ error: 'Vehicle mileage must be a positive number.' });
      return;
    }
    if (!Number.isFinite(defaultFuelPrice) || defaultFuelPrice < 0) {
      res.status(400).json({ error: 'Fuel price must be zero or greater.' });
      return;
    }

    const vehicle = await createVehicle(req.authUser!.id, {
      name,
      vehicleType,
      fuelType,
      mileageKmPerLitre,
      defaultFuelPrice,
    });
    res.status(201).json({ vehicle });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to add vehicle.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/vehicles/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const vehicleId = Number(req.params['id']);
    if (!Number.isInteger(vehicleId) || vehicleId <= 0) {
      res.status(400).json({ error: 'Invalid vehicle ID.' });
      return;
    }
    const removed = await deleteVehicleOwned(req.authUser!.id, vehicleId);
    if (!removed) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete vehicle.';
    res.status(500).json({ error: message });
  }
});

// ============================================================================
// DASHBOARD & CATEGORIES
// ============================================================================

app.get('/api/categories', requireAuth, async (_req, res) => {
  try {
    const categories = await getExpenseCategories();
    res.json({ categories });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load categories.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const summary = await getDashboardSummary(req.authUser!.id);
    res.json(summary);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load dashboard.';
    res.status(500).json({ error: message });
  }
});

// ============================================================================
// TRIPS CRUD & SAMPLE SEED
// ============================================================================

app.get('/api/trips', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripsList = await listUserTrips(req.authUser!.id);
    res.json({ trips: tripsList });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load trips.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/trips/sample', requireAuth, async (req: AuthRequest, res) => {
  try {
    const details = await createSampleKeralaTrip(
      req.authUser!.id,
      req.authUser!.fullName,
      req.authUser!.email,
    );
    res.status(201).json(details);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create sample trip.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/trips', requireAuth, async (req: AuthRequest, res) => {
  try {
    const title = String(req.body?.title ?? '').trim();
    const startLocation = String(req.body?.startLocation ?? '').trim();
    const startDate = String(req.body?.startDate ?? '').trim();
    const endDate = String(req.body?.endDate ?? '').trim();
    const transportType = String(req.body?.transportType ?? 'car').trim();
    const travellerCount = Number(req.body?.travellerCount ?? 1);
    const vehicleMileage = Number(req.body?.vehicleMileage ?? 16);
    const fuelType = String(req.body?.fuelType ?? 'petrol').trim();
    const fuelPricePerLitre = Number(req.body?.fuelPricePerLitre ?? 105.5);

    if (!title || !startLocation || !startDate || !endDate) {
      res.status(400).json({
        error: 'Trip title, starting location, start date, and end date are required.',
      });
      return;
    }
    if (endDate < startDate) {
      res.status(400).json({ error: 'End date cannot be earlier than start date.' });
      return;
    }
    if (!Number.isInteger(travellerCount) || travellerCount < 1 || travellerCount > 100) {
      res.status(400).json({ error: 'Traveller count must be between 1 and 100.' });
      return;
    }

    const rawDestinations = Array.isArray(req.body?.destinations) ? req.body.destinations : [];
    const destinations = rawDestinations
      .map((d: Record<string, unknown>) => ({
        locationName: String(d?.['locationName'] ?? '').trim(),
        placeId: d?.['placeId'] ? String(d['placeId']) : null,
        lat: typeof d?.['lat'] === 'number' ? d['lat'] : null,
        lng: typeof d?.['lng'] === 'number' ? d['lng'] : null,
        segmentDistanceKm: Number(d?.['segmentDistanceKm'] ?? 0) || 0,
        segmentDurationMin: Number(d?.['segmentDurationMin'] ?? 0) || 0,
        isFinalReturn: Boolean(d?.['isFinalReturn']),
      }))
      .filter((d: { locationName: string }) => d.locationName.length > 0);

    const travellerNames = Array.isArray(req.body?.travellerNames)
      ? req.body.travellerNames.map((n: unknown) => String(n ?? '').trim()).filter(Boolean)
      : [];

    const created = await createTripWithDefaults({
      userId: req.authUser!.id,
      ownerName: req.authUser!.fullName,
      ownerEmail: req.authUser!.email,
      title,
      startLocation,
      startPlaceId: req.body?.startPlaceId ? String(req.body.startPlaceId) : null,
      startLat: typeof req.body?.startLat === 'number' ? req.body.startLat : null,
      startLng: typeof req.body?.startLng === 'number' ? req.body.startLng : null,
      startDate,
      endDate,
      transportType,
      travellerCount,
      status: String(req.body?.status ?? 'planned'),
      vehicleMileage: Number.isFinite(vehicleMileage) && vehicleMileage > 0 ? vehicleMileage : 16,
      fuelType,
      fuelPricePerLitre:
        Number.isFinite(fuelPricePerLitre) && fuelPricePerLitre >= 0 ? fuelPricePerLitre : 105.5,
      totalDistanceKm: Number(req.body?.totalDistanceKm ?? 0) || 0,
      totalDurationMin: Number(req.body?.totalDurationMin ?? 0) || 0,
      notes: req.body?.notes ? String(req.body.notes) : null,
      destinations,
      travellerNames,
    });

    const fullDetails = await getTripFullDetails(req.authUser!.id, created.id);
    res.status(201).json(fullDetails);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create trip.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/trips/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params['id']);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return;
    }
    const details = await getTripFullDetails(req.authUser!.id, tripId);
    if (!details) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json(details);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load trip.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/trips/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params['id']);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return;
    }

    const patch: Record<string, unknown> = {};
    if (req.body?.title !== undefined) patch['title'] = String(req.body.title).trim();
    if (req.body?.startDate !== undefined) patch['startDate'] = String(req.body.startDate).trim();
    if (req.body?.endDate !== undefined) patch['endDate'] = String(req.body.endDate).trim();
    if (req.body?.transportType !== undefined)
      patch['transportType'] = String(req.body.transportType).trim();
    if (req.body?.travellerCount !== undefined) {
      const cnt = Number(req.body.travellerCount);
      if (!Number.isInteger(cnt) || cnt < 1) {
        res.status(400).json({ error: 'Traveller count must be at least 1.' });
        return;
      }
      patch['travellerCount'] = cnt;
    }
    if (req.body?.status !== undefined) {
      const st = String(req.body.status);
      if (st === 'planned' || st === 'ongoing' || st === 'completed') patch['status'] = st;
    }
    if (req.body?.vehicleMileage !== undefined) {
      const m = Number(req.body.vehicleMileage);
      if (!Number.isFinite(m) || m <= 0) {
        res.status(400).json({ error: 'Vehicle mileage must be greater than 0.' });
        return;
      }
      patch['vehicleMileage'] = m;
    }
    if (req.body?.fuelType !== undefined) patch['fuelType'] = String(req.body.fuelType).trim();
    if (req.body?.fuelPricePerLitre !== undefined) {
      const p = Number(req.body.fuelPricePerLitre);
      if (!Number.isFinite(p) || p < 0) {
        res.status(400).json({ error: 'Fuel price cannot be negative.' });
        return;
      }
      patch['fuelPricePerLitre'] = p;
    }
    if (req.body?.notes !== undefined) patch['notes'] = req.body.notes ? String(req.body.notes) : null;

    const updated = await updateTripDetails(req.authUser!.id, tripId, patch);
    if (!updated) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    const details = await getTripFullDetails(req.authUser!.id, tripId);
    res.json(details);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update trip.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/trips/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params['id']);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return;
    }
    const deleted = await deleteTripOwned(req.authUser!.id, tripId);
    if (!deleted) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete trip.';
    res.status(500).json({ error: message });
  }
});

// ============================================================================
// ROUTE & SEGMENTS SAVE
// ============================================================================

app.put('/api/trips/:id/route', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params['id']);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return;
    }
    const startLocation = String(req.body?.startLocation ?? '').trim();
    if (!startLocation) {
      res.status(400).json({ error: 'Starting location is required.' });
      return;
    }
    const rawDestinations = Array.isArray(req.body?.destinations) ? req.body.destinations : [];
    const destinations = rawDestinations.map((d: Record<string, unknown>) => ({
      locationName: String(d?.['locationName'] ?? '').trim(),
      placeId: d?.['placeId'] ? String(d['placeId']) : null,
      lat: typeof d?.['lat'] === 'number' ? d['lat'] : null,
      lng: typeof d?.['lng'] === 'number' ? d['lng'] : null,
      segmentDistanceKm: Math.max(0, Number(d?.['segmentDistanceKm'] ?? 0) || 0),
      segmentDurationMin: Math.max(0, Math.round(Number(d?.['segmentDurationMin'] ?? 0) || 0)),
      isFinalReturn: Boolean(d?.['isFinalReturn']),
    }));

    const result = await replaceTripRouteAndMetrics(req.authUser!.id, tripId, {
      startLocation,
      startPlaceId: req.body?.startPlaceId ? String(req.body.startPlaceId) : null,
      startLat: typeof req.body?.startLat === 'number' ? req.body.startLat : null,
      startLng: typeof req.body?.startLng === 'number' ? req.body.startLng : null,
      totalDistanceKm: Math.max(0, Number(req.body?.totalDistanceKm ?? 0) || 0),
      totalDurationMin: Math.max(0, Math.round(Number(req.body?.totalDurationMin ?? 0) || 0)),
      selectedRouteIndex: Math.max(0, Math.round(Number(req.body?.selectedRouteIndex ?? 0) || 0)),
      destinations,
    });

    if (!result) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to save route.';
    res.status(500).json({ error: message });
  }
});

// ============================================================================
// BUDGETS, TRAVELLERS, EXPENSES & SETTLEMENTS
// ============================================================================

app.put('/api/trips/:id/budgets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params['id']);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return;
    }
    const items = Array.isArray(req.body?.budgets) ? req.body.budgets : [];
    const parsed = items
      .map((item: Record<string, unknown>) => ({
        categoryId: Number(item?.['categoryId']),
        estimatedAmount: Math.max(0, Number(item?.['estimatedAmount'] ?? 0) || 0),
        isAutoFuelSynced: Boolean(item?.['isAutoFuelSynced']),
      }))
      .filter((item: { categoryId: number }) => Number.isInteger(item.categoryId) && item.categoryId > 0);

    const updated = await upsertTripBudgets(req.authUser!.id, tripId, parsed);
    if (!updated) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json(updated);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to save budgets.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/trips/:id/travellers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params['id']);
    const name = String(req.body?.name ?? '').trim();
    if (!Number.isInteger(tripId) || tripId <= 0 || !name) {
      res.status(400).json({ error: 'Traveller name is required.' });
      return;
    }
    const created = await addTripTraveller(req.authUser!.id, tripId, {
      name,
      email: req.body?.email ? String(req.body.email) : null,
    });
    if (!created) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    const details = await getTripFullDetails(req.authUser!.id, tripId);
    res.status(201).json(details);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to add traveller.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/trips/:id/travellers/:travellerId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params['id']);
    const travellerId = Number(req.params['travellerId']);
    if (!Number.isInteger(tripId) || !Number.isInteger(travellerId)) {
      res.status(400).json({ error: 'Invalid identifier.' });
      return;
    }
    const result = await deleteTripTraveller(req.authUser!.id, tripId, travellerId);
    if (!result.ok) {
      res.status(result.reason === 'owner_protected' ? 400 : 404).json({
        error:
          result.reason === 'owner_protected'
            ? 'The trip organizer cannot be removed from travellers.'
            : 'Traveller not found.',
      });
      return;
    }
    const details = await getTripFullDetails(req.authUser!.id, tripId);
    res.json(details);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to remove traveller.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/trips/:id/expenses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params['id']);
    const categoryId = Number(req.body?.categoryId);
    const paidByTravellerId = Number(req.body?.paidByTravellerId);
    const amount = Number(req.body?.amount);
    const description = String(req.body?.description ?? '').trim();
    const expenseDate = String(req.body?.expenseDate ?? '').trim();

    if (
      !Number.isInteger(tripId) ||
      !Number.isInteger(categoryId) ||
      !Number.isInteger(paidByTravellerId) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !description ||
      !expenseDate
    ) {
      res.status(400).json({
        error: 'Category, payer, positive amount, description, and date are required.',
      });
      return;
    }

    const created = await addTripExpense(req.authUser!.id, tripId, {
      categoryId,
      paidByTravellerId,
      amount,
      description,
      expenseDate,
    });
    if (!created) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    const details = await getTripFullDetails(req.authUser!.id, tripId);
    res.status(201).json(details);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to add expense.';
    res.status(400).json({ error: message });
  }
});

app.patch('/api/trips/:id/expenses/:expenseId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params['id']);
    const expenseId = Number(req.params['expenseId']);
    const categoryId = Number(req.body?.categoryId);
    const paidByTravellerId = Number(req.body?.paidByTravellerId);
    const amount = Number(req.body?.amount);
    const description = String(req.body?.description ?? '').trim();
    const expenseDate = String(req.body?.expenseDate ?? '').trim();

    if (
      !Number.isInteger(tripId) ||
      !Number.isInteger(expenseId) ||
      !Number.isInteger(categoryId) ||
      !Number.isInteger(paidByTravellerId) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !description ||
      !expenseDate
    ) {
      res.status(400).json({ error: 'Invalid expense update details.' });
      return;
    }

    const updated = await updateTripExpense(req.authUser!.id, tripId, expenseId, {
      categoryId,
      paidByTravellerId,
      amount,
      description,
      expenseDate,
    });
    if (!updated) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    const details = await getTripFullDetails(req.authUser!.id, tripId);
    res.json(details);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update expense.';
    res.status(400).json({ error: message });
  }
});

app.delete('/api/trips/:id/expenses/:expenseId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params['id']);
    const expenseId = Number(req.params['expenseId']);
    if (!Number.isInteger(tripId) || !Number.isInteger(expenseId)) {
      res.status(400).json({ error: 'Invalid identifier.' });
      return;
    }
    const deleted = await deleteTripExpense(req.authUser!.id, tripId, expenseId);
    if (!deleted) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    const details = await getTripFullDetails(req.authUser!.id, tripId);
    res.json(details);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete expense.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/trips/:id/settlements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params['id']);
    const fromTravellerId = Number(req.body?.fromTravellerId);
    const toTravellerId = Number(req.body?.toTravellerId);
    const amount = Number(req.body?.amount);

    if (
      !Number.isInteger(tripId) ||
      !Number.isInteger(fromTravellerId) ||
      !Number.isInteger(toTravellerId) ||
      fromTravellerId === toTravellerId ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      res.status(400).json({ error: 'Valid payer, payee, and positive amount are required.' });
      return;
    }

    const created = await recordTripSettlement(req.authUser!.id, tripId, {
      fromTravellerId,
      toTravellerId,
      amount,
      note: req.body?.note ? String(req.body.note) : null,
    });
    if (!created) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    const details = await getTripFullDetails(req.authUser!.id, tripId);
    res.status(201).json(details);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to record settlement.';
    res.status(400).json({ error: message });
  }
});

app.delete('/api/trips/:id/settlements/:settlementId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params['id']);
    const settlementId = Number(req.params['settlementId']);
    if (!Number.isInteger(tripId) || !Number.isInteger(settlementId)) {
      res.status(400).json({ error: 'Invalid identifier.' });
      return;
    }
    const deleted = await deleteTripSettlement(req.authUser!.id, tripId, settlementId);
    if (!deleted) {
      res.status(404).json({ error: 'Settlement not found.' });
      return;
    }
    const details = await getTripFullDetails(req.authUser!.id, tripId);
    res.json(details);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to remove settlement.';
    res.status(500).json({ error: message });
  }
});

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING
// ============================================================================

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`TripMate server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TripMate server:', err);
  process.exit(1);
});
