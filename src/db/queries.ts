import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import {
  expenseCategories,
  expenseSettlements,
  expenses,
  travellers,
  tripBudgets,
  tripDestinations,
  trips,
  users,
  vehicles,
} from './schema.ts';
import {
  calculateBudgetComparison,
  calculateFuelMetrics,
  calculateSettlements,
} from '../lib/calculations.ts';

const DEFAULT_CATEGORIES = [
  { slug: 'fuel', label: 'Fuel', displayOrder: 1 },
  { slug: 'food', label: 'Food', displayOrder: 2 },
  { slug: 'accommodation', label: 'Accommodation', displayOrder: 3 },
  { slug: 'toll', label: 'Toll Charges', displayOrder: 4 },
  { slug: 'parking', label: 'Parking Charges', displayOrder: 5 },
  { slug: 'shopping', label: 'Shopping', displayOrder: 6 },
  { slug: 'misc', label: 'Miscellaneous', displayOrder: 7 },
];

let categoriesSeeded = false;

export async function ensureCategoriesSeeded() {
  if (categoriesSeeded) return;
  try {
    await db
      .insert(expenseCategories)
      .values(DEFAULT_CATEGORIES)
      .onConflictDoNothing({ target: expenseCategories.slug });
    categoriesSeeded = true;
  } catch (error) {
    console.error('Failed seeding expense categories:', error);
    throw new Error('Database initialization failed. Please try again.', { cause: error });
  }
}

export async function getExpenseCategories() {
  await ensureCategoriesSeeded();
  try {
    return await db
      .select()
      .from(expenseCategories)
      .orderBy(asc(expenseCategories.displayOrder));
  } catch (error) {
    console.error('Failed loading expense categories:', error);
    throw new Error('Unable to load expense categories.', { cause: error });
  }
}

// ============================================================================
// USERS & PROFILE
// ============================================================================

export async function findUserByEmail(email: string) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase().trim()))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database user lookup failed:', error);
    throw new Error('Unable to verify account details.', { cause: error });
  }
}

export async function findUserById(id: number) {
  try {
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database user lookup by ID failed:', error);
    throw new Error('Unable to load user profile.', { cause: error });
  }
}

export async function createEmailUser(params: {
  email: string;
  passwordHash: string;
  fullName: string;
}) {
  try {
    const rows = await db
      .insert(users)
      .values({
        email: params.email.toLowerCase().trim(),
        passwordHash: params.passwordHash,
        fullName: params.fullName.trim(),
        defaultCurrency: 'INR',
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Database user creation failed:', error);
    throw new Error('Could not register account. Please try again.', { cause: error });
  }
}

export async function upsertFirebaseUser(uid: string, email: string, fullName: string) {
  const normalizedEmail = email.toLowerCase().trim();
  try {
    const byUid = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (byUid[0]) {
      if (byUid[0].email !== normalizedEmail) {
        const updated = await db
          .update(users)
          .set({ email: normalizedEmail })
          .where(eq(users.id, byUid[0].id))
          .returning();
        return updated[0];
      }
      return byUid[0];
    }

    const byEmail = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
    if (byEmail[0]) {
      const linked = await db
        .update(users)
        .set({
          uid,
          fullName: byEmail[0].fullName || fullName,
        })
        .where(eq(users.id, byEmail[0].id))
        .returning();
      return linked[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        fullName,
        defaultCurrency: 'INR',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: normalizedEmail },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database Firebase user upsert failed:', error);
    throw new Error('Authentication sync failed. Please try again.', { cause: error });
  }
}

export async function updateUserProfile(
  userId: number,
  data: { fullName: string; defaultCurrency: string },
) {
  try {
    const rows = await db
      .update(users)
      .set({
        fullName: data.fullName.trim(),
        defaultCurrency: data.defaultCurrency,
      })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        defaultCurrency: users.defaultCurrency,
        createdAt: users.createdAt,
      });
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed updating user profile:', error);
    throw new Error('Unable to update profile settings.', { cause: error });
  }
}

// ============================================================================
// VEHICLES
// ============================================================================

export async function listUserVehicles(userId: number) {
  try {
    return await db
      .select()
      .from(vehicles)
      .where(eq(vehicles.userId, userId))
      .orderBy(desc(vehicles.createdAt));
  } catch (error) {
    console.error('Failed listing vehicles:', error);
    throw new Error('Unable to load saved vehicles.', { cause: error });
  }
}

export async function createVehicle(
  userId: number,
  data: {
    name: string;
    vehicleType: string;
    fuelType: string;
    mileageKmPerLitre: number;
    defaultFuelPrice: number;
  },
) {
  try {
    const rows = await db
      .insert(vehicles)
      .values({
        userId,
        name: data.name.trim(),
        vehicleType: data.vehicleType,
        fuelType: data.fuelType,
        mileageKmPerLitre: data.mileageKmPerLitre,
        defaultFuelPrice: data.defaultFuelPrice,
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Failed creating vehicle:', error);
    throw new Error('Unable to save vehicle.', { cause: error });
  }
}

export async function deleteVehicleOwned(userId: number, vehicleId: number) {
  try {
    const deleted = await db
      .delete(vehicles)
      .where(and(eq(vehicles.id, vehicleId), eq(vehicles.userId, userId)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed deleting vehicle:', error);
    throw new Error('Unable to remove vehicle.', { cause: error });
  }
}

// ============================================================================
// TRIPS & DASHBOARD
// ============================================================================

async function getOwnedTrip(userId: number, tripId: number) {
  try {
    const rows = await db
      .select()
      .from(trips)
      .where(and(eq(trips.id, tripId), eq(trips.userId, userId)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed verifying trip ownership:', error);
    throw new Error('Unable to load trip record.', { cause: error });
  }
}

export async function listUserTrips(userId: number) {
  await ensureCategoriesSeeded();
  try {
    const userTrips = await db
      .select()
      .from(trips)
      .where(eq(trips.userId, userId))
      .orderBy(desc(trips.startDate), desc(trips.createdAt));

    if (userTrips.length === 0) return [];

    const tripIds = userTrips.map((t) => t.id);
    const [allDestinations, allBudgets, allExpenses, allTravellers] = await Promise.all([
      db
        .select()
        .from(tripDestinations)
        .where(inArray(tripDestinations.tripId, tripIds))
        .orderBy(asc(tripDestinations.stopOrder)),
      db.select().from(tripBudgets).where(inArray(tripBudgets.tripId, tripIds)),
      db.select().from(expenses).where(inArray(expenses.tripId, tripIds)),
      db.select().from(travellers).where(inArray(travellers.tripId, tripIds)),
    ]);

    return userTrips.map((trip) => {
      const dests = allDestinations.filter((d) => d.tripId === trip.id);
      const budgets = allBudgets.filter((b) => b.tripId === trip.id);
      const exps = allExpenses.filter((e) => e.tripId === trip.id);
      const travs = allTravellers.filter((tr) => tr.tripId === trip.id);
      const totalEstimatedBudget = budgets.reduce((s, b) => s + Number(b.estimatedAmount || 0), 0);
      const totalActualSpent = exps.reduce((s, e) => s + Number(e.amount || 0), 0);
      const fuel = calculateFuelMetrics({
        totalDistanceKm: trip.totalDistanceKm,
        vehicleMileage: trip.vehicleMileage,
        fuelPricePerLitre: trip.fuelPricePerLitre,
        travellerCount: Math.max(trip.travellerCount, travs.length || 1),
      });
      return {
        ...trip,
        destinations: dests,
        totalEstimatedBudget,
        totalActualSpent,
        travellersCountActual: travs.length,
        fuelMetrics: fuel,
      };
    });
  } catch (error) {
    console.error('Failed listing trips:', error);
    throw new Error('Unable to load your trips.', { cause: error });
  }
}

export async function getDashboardSummary(userId: number) {
  await ensureCategoriesSeeded();
  try {
    const [categories, tripSummaries] = await Promise.all([
      getExpenseCategories(),
      listUserTrips(userId),
    ]);

    const tripIds = tripSummaries.map((t) => t.id);
    const recentExpensesRows =
      tripIds.length > 0
        ? await db
            .select({
              id: expenses.id,
              tripId: expenses.tripId,
              tripTitle: trips.title,
              amount: expenses.amount,
              description: expenses.description,
              expenseDate: expenses.expenseDate,
              categoryId: expenses.categoryId,
              categoryLabel: expenseCategories.label,
              categorySlug: expenseCategories.slug,
              paidByName: travellers.name,
            })
            .from(expenses)
            .innerJoin(trips, eq(expenses.tripId, trips.id))
            .innerJoin(expenseCategories, eq(expenses.categoryId, expenseCategories.id))
            .innerJoin(travellers, eq(expenses.paidByTravellerId, travellers.id))
            .where(eq(trips.userId, userId))
            .orderBy(desc(expenses.expenseDate), desc(expenses.id))
            .limit(8)
        : [];

    const allUserExpenses =
      tripIds.length > 0
        ? await db
            .select({
              categoryId: expenses.categoryId,
              amount: expenses.amount,
            })
            .from(expenses)
            .innerJoin(trips, eq(expenses.tripId, trips.id))
            .where(eq(trips.userId, userId))
        : [];

    const allUserBudgets =
      tripIds.length > 0
        ? await db
            .select({
              categoryId: tripBudgets.categoryId,
              estimatedAmount: tripBudgets.estimatedAmount,
            })
            .from(tripBudgets)
            .innerJoin(trips, eq(tripBudgets.tripId, trips.id))
            .where(eq(trips.userId, userId))
        : [];

    const categoryTotals = categories.map((cat) => {
      const estimated = allUserBudgets
        .filter((b) => b.categoryId === cat.id)
        .reduce((s, b) => s + Number(b.estimatedAmount || 0), 0);
      const actual = allUserExpenses
        .filter((e) => e.categoryId === cat.id)
        .reduce((s, e) => s + Number(e.amount || 0), 0);
      return {
        categoryId: cat.id,
        slug: cat.slug,
        label: cat.label,
        estimated,
        actual,
      };
    });

    const totalTrips = tripSummaries.length;
    const upcomingTrips = tripSummaries.filter(
      (t) => t.status === 'planned' || t.status === 'ongoing',
    ).length;
    const completedTrips = tripSummaries.filter((t) => t.status === 'completed').length;
    const totalEstimatedBudgets = tripSummaries.reduce((s, t) => s + t.totalEstimatedBudget, 0);
    const totalMoneySpent = tripSummaries.reduce((s, t) => s + t.totalActualSpent, 0);

    return {
      metrics: {
        totalTrips,
        upcomingTrips,
        completedTrips,
        totalMoneySpent,
        totalEstimatedBudgets,
      },
      trips: tripSummaries,
      recentExpenses: recentExpensesRows,
      categoryTotals,
    };
  } catch (error) {
    console.error('Failed building dashboard summary:', error);
    throw new Error('Unable to load dashboard analytics.', { cause: error });
  }
}

export async function getTripFullDetails(userId: number, tripId: number) {
  await ensureCategoriesSeeded();
  const trip = await getOwnedTrip(userId, tripId);
  if (!trip) return null;

  try {
    const [categories, destinations, budgets, tripTravellers, tripExpenses, settlements] =
      await Promise.all([
        getExpenseCategories(),
        db
          .select()
          .from(tripDestinations)
          .where(eq(tripDestinations.tripId, tripId))
          .orderBy(asc(tripDestinations.stopOrder)),
        db.select().from(tripBudgets).where(eq(tripBudgets.tripId, tripId)),
        db
          .select()
          .from(travellers)
          .where(eq(travellers.tripId, tripId))
          .orderBy(desc(travellers.isOwner), asc(travellers.id)),
        db
          .select()
          .from(expenses)
          .where(eq(expenses.tripId, tripId))
          .orderBy(desc(expenses.expenseDate), desc(expenses.id)),
        db
          .select()
          .from(expenseSettlements)
          .where(eq(expenseSettlements.tripId, tripId))
          .orderBy(desc(expenseSettlements.createdAt)),
      ]);

    const effectiveTravellerCount = Math.max(trip.travellerCount, tripTravellers.length || 1);
    const fuelMetrics = calculateFuelMetrics({
      totalDistanceKm: trip.totalDistanceKm,
      vehicleMileage: trip.vehicleMileage,
      fuelPricePerLitre: trip.fuelPricePerLitre,
      travellerCount: effectiveTravellerCount,
    });

    const budgetSummary = calculateBudgetComparison({
      categories,
      budgets,
      expenses: tripExpenses,
      travellerCount: effectiveTravellerCount,
    });

    const settlementSummary = calculateSettlements({
      travellers: tripTravellers,
      expenses: tripExpenses,
      recordedSettlements: settlements,
    });

    return {
      trip,
      categories,
      destinations,
      budgets,
      travellers: tripTravellers,
      expenses: tripExpenses,
      settlements,
      fuelMetrics,
      budgetSummary,
      settlementSummary,
    };
  } catch (error) {
    console.error('Failed loading trip details:', error);
    throw new Error('Unable to load trip details.', { cause: error });
  }
}

export async function createTripWithDefaults(params: {
  userId: number;
  ownerName: string;
  ownerEmail: string;
  title: string;
  startLocation: string;
  startPlaceId?: string | null;
  startLat?: number | null;
  startLng?: number | null;
  startDate: string;
  endDate: string;
  transportType: string;
  travellerCount: number;
  status?: string;
  vehicleMileage?: number;
  fuelType?: string;
  fuelPricePerLitre?: number;
  totalDistanceKm?: number;
  totalDurationMin?: number;
  notes?: string | null;
  destinations?: Array<{
    locationName: string;
    placeId?: string | null;
    lat?: number | null;
    lng?: number | null;
    segmentDistanceKm?: number;
    segmentDurationMin?: number;
    isFinalReturn?: boolean;
  }>;
  travellerNames?: string[];
}) {
  const categories = await getExpenseCategories();
  try {
    const createdTrip = await db.transaction(async (tx) => {
      const totalDistanceKm = params.totalDistanceKm ?? 0;
      const vehicleMileage = params.vehicleMileage ?? 16;
      const fuelPricePerLitre = params.fuelPricePerLitre ?? 105.5;

      const [trip] = await tx
        .insert(trips)
        .values({
          userId: params.userId,
          title: params.title.trim(),
          startLocation: params.startLocation.trim(),
          startPlaceId: params.startPlaceId ?? null,
          startLat: params.startLat ?? null,
          startLng: params.startLng ?? null,
          startDate: params.startDate,
          endDate: params.endDate,
          transportType: params.transportType,
          travellerCount: Math.max(1, params.travellerCount),
          status: params.status ?? 'planned',
          totalDistanceKm,
          totalDurationMin: params.totalDurationMin ?? 0,
          vehicleMileage,
          fuelType: params.fuelType ?? 'petrol',
          fuelPricePerLitre,
          notes: params.notes ?? null,
        })
        .returning();

      if (params.destinations && params.destinations.length > 0) {
        await tx.insert(tripDestinations).values(
          params.destinations.map((d, idx) => ({
            tripId: trip.id,
            stopOrder: idx + 1,
            locationName: d.locationName.trim(),
            placeId: d.placeId ?? null,
            lat: d.lat ?? null,
            lng: d.lng ?? null,
            segmentDistanceKm: d.segmentDistanceKm ?? 0,
            segmentDurationMin: d.segmentDurationMin ?? 0,
            isFinalReturn: Boolean(d.isFinalReturn),
          })),
        );
      }

      const fuelMetrics = calculateFuelMetrics({
        totalDistanceKm,
        vehicleMileage,
        fuelPricePerLitre,
        travellerCount: Math.max(1, params.travellerCount),
      });

      await tx.insert(tripBudgets).values(
        categories.map((cat) => ({
          tripId: trip.id,
          categoryId: cat.id,
          estimatedAmount: cat.slug === 'fuel' ? fuelMetrics.estimatedFuelCost : 0,
          isAutoFuelSynced: cat.slug === 'fuel',
        })),
      );

      const initialTravellers = [
        {
          tripId: trip.id,
          name: params.ownerName.trim() || 'Trip Organizer',
          email: params.ownerEmail,
          isOwner: true,
        },
        ...(params.travellerNames ?? [])
          .map((n) => n.trim())
          .filter((n) => n.length > 0 && n.toLowerCase() !== params.ownerName.trim().toLowerCase())
          .map((n) => ({
            tripId: trip.id,
            name: n,
            email: null,
            isOwner: false,
          })),
      ];

      await tx.insert(travellers).values(initialTravellers);

      return trip;
    });

    return createdTrip;
  } catch (error) {
    console.error('Failed creating trip:', error);
    throw new Error('Unable to create trip. Please try again.', { cause: error });
  }
}

export async function updateTripDetails(
  userId: number,
  tripId: number,
  patch: Partial<{
    title: string;
    startLocation: string;
    startPlaceId: string | null;
    startLat: number | null;
    startLng: number | null;
    startDate: string;
    endDate: string;
    transportType: string;
    travellerCount: number;
    status: string;
    totalDistanceKm: number;
    totalDurationMin: number;
    selectedRouteIndex: number;
    vehicleMileage: number;
    fuelType: string;
    fuelPricePerLitre: number;
    notes: string | null;
  }>,
) {
  const existing = await getOwnedTrip(userId, tripId);
  if (!existing) return null;

  try {
    const updated = await db.transaction(async (tx) => {
      const [nextTrip] = await tx
        .update(trips)
        .set({
          ...patch,
          updatedAt: new Date(),
        })
        .where(and(eq(trips.id, tripId), eq(trips.userId, userId)))
        .returning();

      // Keep auto-synced fuel budget aligned when distance/mileage/price updates
      const fuelCat = await tx
        .select()
        .from(expenseCategories)
        .where(eq(expenseCategories.slug, 'fuel'))
        .limit(1);

      if (fuelCat[0]) {
        const fuelBudgetRow = await tx
          .select()
          .from(tripBudgets)
          .where(and(eq(tripBudgets.tripId, tripId), eq(tripBudgets.categoryId, fuelCat[0].id)))
          .limit(1);

        if (fuelBudgetRow[0]?.isAutoFuelSynced) {
          const fuelMetrics = calculateFuelMetrics({
            totalDistanceKm: nextTrip.totalDistanceKm,
            vehicleMileage: nextTrip.vehicleMileage,
            fuelPricePerLitre: nextTrip.fuelPricePerLitre,
            travellerCount: nextTrip.travellerCount,
          });
          await tx
            .update(tripBudgets)
            .set({ estimatedAmount: fuelMetrics.estimatedFuelCost })
            .where(eq(tripBudgets.id, fuelBudgetRow[0].id));
        }
      }

      return nextTrip;
    });

    return updated;
  } catch (error) {
    console.error('Failed updating trip:', error);
    throw new Error('Unable to update trip settings.', { cause: error });
  }
}

export async function deleteTripOwned(userId: number, tripId: number) {
  try {
    const deleted = await db
      .delete(trips)
      .where(and(eq(trips.id, tripId), eq(trips.userId, userId)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed deleting trip:', error);
    throw new Error('Unable to delete trip.', { cause: error });
  }
}

export async function replaceTripRouteAndMetrics(
  userId: number,
  tripId: number,
  payload: {
    startLocation: string;
    startPlaceId?: string | null;
    startLat?: number | null;
    startLng?: number | null;
    totalDistanceKm: number;
    totalDurationMin: number;
    selectedRouteIndex: number;
    destinations: Array<{
      locationName: string;
      placeId?: string | null;
      lat?: number | null;
      lng?: number | null;
      segmentDistanceKm: number;
      segmentDurationMin: number;
      isFinalReturn?: boolean;
    }>;
  },
) {
  const existing = await getOwnedTrip(userId, tripId);
  if (!existing) return null;

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(trips)
        .set({
          startLocation: payload.startLocation.trim(),
          startPlaceId: payload.startPlaceId ?? null,
          startLat: payload.startLat ?? null,
          startLng: payload.startLng ?? null,
          totalDistanceKm: payload.totalDistanceKm,
          totalDurationMin: payload.totalDurationMin,
          selectedRouteIndex: payload.selectedRouteIndex,
          updatedAt: new Date(),
        })
        .where(and(eq(trips.id, tripId), eq(trips.userId, userId)));

      await tx.delete(tripDestinations).where(eq(tripDestinations.tripId, tripId));

      if (payload.destinations.length > 0) {
        await tx.insert(tripDestinations).values(
          payload.destinations.map((d, idx) => ({
            tripId,
            stopOrder: idx + 1,
            locationName: d.locationName.trim(),
            placeId: d.placeId ?? null,
            lat: d.lat ?? null,
            lng: d.lng ?? null,
            segmentDistanceKm: d.segmentDistanceKm,
            segmentDurationMin: d.segmentDurationMin,
            isFinalReturn: Boolean(d.isFinalReturn),
          })),
        );
      }

      const fuelCat = await tx
        .select()
        .from(expenseCategories)
        .where(eq(expenseCategories.slug, 'fuel'))
        .limit(1);

      if (fuelCat[0]) {
        const fuelBudgetRow = await tx
          .select()
          .from(tripBudgets)
          .where(and(eq(tripBudgets.tripId, tripId), eq(tripBudgets.categoryId, fuelCat[0].id)))
          .limit(1);

        if (fuelBudgetRow[0]?.isAutoFuelSynced) {
          const fuelMetrics = calculateFuelMetrics({
            totalDistanceKm: payload.totalDistanceKm,
            vehicleMileage: existing.vehicleMileage,
            fuelPricePerLitre: existing.fuelPricePerLitre,
            travellerCount: existing.travellerCount,
          });
          await tx
            .update(tripBudgets)
            .set({ estimatedAmount: fuelMetrics.estimatedFuelCost })
            .where(eq(tripBudgets.id, fuelBudgetRow[0].id));
        }
      }
    });

    return await getTripFullDetails(userId, tripId);
  } catch (error) {
    console.error('Failed saving trip route:', error);
    throw new Error('Unable to save route details.', { cause: error });
  }
}

// ============================================================================
// BUDGETS, TRAVELLERS, EXPENSES, SETTLEMENTS
// ============================================================================

export async function upsertTripBudgets(
  userId: number,
  tripId: number,
  items: Array<{ categoryId: number; estimatedAmount: number; isAutoFuelSynced?: boolean }>,
) {
  const existing = await getOwnedTrip(userId, tripId);
  if (!existing) return null;

  try {
    await db.transaction(async (tx) => {
      for (const item of items) {
        await tx
          .insert(tripBudgets)
          .values({
            tripId,
            categoryId: item.categoryId,
            estimatedAmount: Math.max(0, Number(item.estimatedAmount) || 0),
            isAutoFuelSynced: Boolean(item.isAutoFuelSynced),
          })
          .onConflictDoUpdate({
            target: [tripBudgets.tripId, tripBudgets.categoryId],
            set: {
              estimatedAmount: Math.max(0, Number(item.estimatedAmount) || 0),
              isAutoFuelSynced: Boolean(item.isAutoFuelSynced),
            },
          });
      }
      await tx.update(trips).set({ updatedAt: new Date() }).where(eq(trips.id, tripId));
    });

    return await getTripFullDetails(userId, tripId);
  } catch (error) {
    console.error('Failed updating budgets:', error);
    throw new Error('Unable to update trip budgets.', { cause: error });
  }
}

export async function addTripTraveller(
  userId: number,
  tripId: number,
  data: { name: string; email?: string | null },
) {
  const existing = await getOwnedTrip(userId, tripId);
  if (!existing) return null;

  try {
    const [created] = await db
      .insert(travellers)
      .values({
        tripId,
        name: data.name.trim(),
        email: data.email?.trim() || null,
        isOwner: false,
      })
      .returning();

    const allTravs = await db.select().from(travellers).where(eq(travellers.tripId, tripId));
    if (allTravs.length > existing.travellerCount) {
      await db
        .update(trips)
        .set({ travellerCount: allTravs.length, updatedAt: new Date() })
        .where(eq(trips.id, tripId));
    }
    return created;
  } catch (error) {
    console.error('Failed adding traveller:', error);
    throw new Error('Unable to add traveller to trip.', { cause: error });
  }
}

export async function deleteTripTraveller(userId: number, tripId: number, travellerId: number) {
  const existing = await getOwnedTrip(userId, tripId);
  if (!existing) return { ok: false as const, reason: 'not_found' as const };

  try {
    const target = await db
      .select()
      .from(travellers)
      .where(and(eq(travellers.id, travellerId), eq(travellers.tripId, tripId)))
      .limit(1);
    if (!target[0]) return { ok: false as const, reason: 'not_found' as const };
    if (target[0].isOwner) return { ok: false as const, reason: 'owner_protected' as const };

    await db
      .delete(travellers)
      .where(and(eq(travellers.id, travellerId), eq(travellers.tripId, tripId)));

    return { ok: true as const };
  } catch (error) {
    console.error('Failed deleting traveller:', error);
    throw new Error('Unable to remove traveller.', { cause: error });
  }
}

export async function addTripExpense(
  userId: number,
  tripId: number,
  data: {
    categoryId: number;
    paidByTravellerId: number;
    amount: number;
    description: string;
    expenseDate: string;
  },
) {
  const existing = await getOwnedTrip(userId, tripId);
  if (!existing) return null;

  try {
    const [travellerCheck] = await db
      .select()
      .from(travellers)
      .where(and(eq(travellers.id, data.paidByTravellerId), eq(travellers.tripId, tripId)))
      .limit(1);
    if (!travellerCheck) {
      throw new Error('Selected payer does not belong to this trip.');
    }

    const [created] = await db
      .insert(expenses)
      .values({
        tripId,
        categoryId: data.categoryId,
        paidByTravellerId: data.paidByTravellerId,
        amount: Math.max(0.01, Number(data.amount)),
        description: data.description.trim(),
        expenseDate: data.expenseDate,
        splitType: 'equal',
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Failed adding expense:', error);
    if (error instanceof Error && error.message.includes('payer')) throw error;
    throw new Error('Unable to record expense.', { cause: error });
  }
}

export async function updateTripExpense(
  userId: number,
  tripId: number,
  expenseId: number,
  data: {
    categoryId: number;
    paidByTravellerId: number;
    amount: number;
    description: string;
    expenseDate: string;
  },
) {
  const existing = await getOwnedTrip(userId, tripId);
  if (!existing) return null;

  try {
    const [travellerCheck] = await db
      .select()
      .from(travellers)
      .where(and(eq(travellers.id, data.paidByTravellerId), eq(travellers.tripId, tripId)))
      .limit(1);
    if (!travellerCheck) {
      throw new Error('Selected payer does not belong to this trip.');
    }

    const updated = await db
      .update(expenses)
      .set({
        categoryId: data.categoryId,
        paidByTravellerId: data.paidByTravellerId,
        amount: Math.max(0.01, Number(data.amount)),
        description: data.description.trim(),
        expenseDate: data.expenseDate,
      })
      .where(and(eq(expenses.id, expenseId), eq(expenses.tripId, tripId)))
      .returning();

    return updated[0] ?? null;
  } catch (error) {
    console.error('Failed updating expense:', error);
    if (error instanceof Error && error.message.includes('payer')) throw error;
    throw new Error('Unable to update expense.', { cause: error });
  }
}

export async function deleteTripExpense(userId: number, tripId: number, expenseId: number) {
  const existing = await getOwnedTrip(userId, tripId);
  if (!existing) return false;

  try {
    const deleted = await db
      .delete(expenses)
      .where(and(eq(expenses.id, expenseId), eq(expenses.tripId, tripId)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed deleting expense:', error);
    throw new Error('Unable to delete expense.', { cause: error });
  }
}

export async function recordTripSettlement(
  userId: number,
  tripId: number,
  data: {
    fromTravellerId: number;
    toTravellerId: number;
    amount: number;
    note?: string | null;
  },
) {
  const existing = await getOwnedTrip(userId, tripId);
  if (!existing) return null;

  try {
    const tripTravs = await db.select().from(travellers).where(eq(travellers.tripId, tripId));
    const validIds = new Set(tripTravs.map((t) => t.id));
    if (!validIds.has(data.fromTravellerId) || !validIds.has(data.toTravellerId)) {
      throw new Error('Both travellers must belong to this trip.');
    }

    const [created] = await db
      .insert(expenseSettlements)
      .values({
        tripId,
        fromTravellerId: data.fromTravellerId,
        toTravellerId: data.toTravellerId,
        amount: Math.max(0.01, Number(data.amount)),
        status: 'settled',
        settledAt: new Date(),
        note: data.note?.trim() || null,
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Failed recording settlement:', error);
    if (error instanceof Error && error.message.includes('travellers')) throw error;
    throw new Error('Unable to record settlement.', { cause: error });
  }
}

export async function deleteTripSettlement(userId: number, tripId: number, settlementId: number) {
  const existing = await getOwnedTrip(userId, tripId);
  if (!existing) return false;

  try {
    const deleted = await db
      .delete(expenseSettlements)
      .where(and(eq(expenseSettlements.id, settlementId), eq(expenseSettlements.tripId, tripId)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed removing settlement:', error);
    throw new Error('Unable to remove settlement record.', { cause: error });
  }
}

// ============================================================================
// SAMPLE KERALA CIRCUIT TRIP CREATOR (User-Triggered Demo)
// ============================================================================

export async function createSampleKeralaTrip(
  userId: number,
  ownerName: string,
  ownerEmail: string,
) {
  const categories = await getExpenseCategories();
  const catBySlug: Record<string, number> = {};
  for (const c of categories) catBySlug[c.slug] = c.id;

  const today = new Date();
  const start = new Date(today.getTime() + 7 * 86400000);
  const end = new Date(today.getTime() + 10 * 86400000);
  const startDate = start.toISOString().slice(0, 10);
  const endDate = end.toISOString().slice(0, 10);

  try {
    const tripId = await db.transaction(async (tx) => {
      const [trip] = await tx
        .insert(trips)
        .values({
          userId,
          title: 'Malabar to High Ranges Circuit',
          startLocation: 'Tirur, Kerala',
          startLat: 10.9167,
          startLng: 75.9245,
          startDate,
          endDate,
          transportType: 'car',
          travellerCount: 4,
          status: 'ongoing',
          totalDistanceKm: 672,
          totalDurationMin: 915,
          vehicleMileage: 16.5,
          fuelType: 'petrol',
          fuelPricePerLitre: 105.5,
          notes: 'Tirur → Kozhikode → Wayanad → Munnar → Tirur mountain and tea estate road trip.',
        })
        .returning();

      await tx.insert(tripDestinations).values([
        {
          tripId: trip.id,
          stopOrder: 1,
          locationName: 'Kozhikode, Kerala',
          lat: 11.2588,
          lng: 75.7804,
          segmentDistanceKm: 48,
          segmentDurationMin: 75,
          isFinalReturn: false,
        },
        {
          tripId: trip.id,
          stopOrder: 2,
          locationName: 'Wayanad (Kalpetta), Kerala',
          lat: 11.6103,
          lng: 76.0828,
          segmentDistanceKm: 74,
          segmentDurationMin: 120,
          isFinalReturn: false,
        },
        {
          tripId: trip.id,
          stopOrder: 3,
          locationName: 'Munnar, Kerala',
          lat: 10.0889,
          lng: 77.0595,
          segmentDistanceKm: 335,
          segmentDurationMin: 450,
          isFinalReturn: false,
        },
        {
          tripId: trip.id,
          stopOrder: 4,
          locationName: 'Tirur, Kerala',
          lat: 10.9167,
          lng: 75.9245,
          segmentDistanceKm: 215,
          segmentDurationMin: 270,
          isFinalReturn: true,
        },
      ]);

      const fuelCost = Math.round(((672 / 16.5) * 105.5) * 100) / 100;
      const presetBudgets: Record<string, number> = {
        fuel: fuelCost,
        food: 6000,
        accommodation: 12000,
        toll: 800,
        parking: 400,
        shopping: 2500,
        misc: 1200,
      };

      await tx.insert(tripBudgets).values(
        categories.map((cat) => ({
          tripId: trip.id,
          categoryId: cat.id,
          estimatedAmount: presetBudgets[cat.slug] ?? 0,
          isAutoFuelSynced: cat.slug === 'fuel',
        })),
      );

      const insertedTravellers = await tx
        .insert(travellers)
        .values([
          { tripId: trip.id, name: ownerName.trim() || 'Safvan', email: ownerEmail, isOwner: true },
          { tripId: trip.id, name: 'Arjun Menon', email: null, isOwner: false },
          { tripId: trip.id, name: 'Nikhil Thomas', email: null, isOwner: false },
          { tripId: trip.id, name: 'Riyas Khan', email: null, isOwner: false },
        ])
        .returning();

      const t0 = insertedTravellers[0].id;
      const t1 = insertedTravellers[1].id;
      const t2 = insertedTravellers[2].id;
      const t3 = insertedTravellers[3].id;

      await tx.insert(expenses).values([
        {
          tripId: trip.id,
          categoryId: catBySlug['fuel'],
          paidByTravellerId: t0,
          amount: 2800,
          description: 'Full tank petrol refill at Tirur highway pump',
          expenseDate: startDate,
        },
        {
          tripId: trip.id,
          categoryId: catBySlug['food'],
          paidByTravellerId: t1,
          amount: 1450,
          description: 'Kozhikode Paragon lunch for four',
          expenseDate: startDate,
        },
        {
          tripId: trip.id,
          categoryId: catBySlug['accommodation'],
          paidByTravellerId: t0,
          amount: 6400,
          description: 'Wayanad misty hills cottage stay (1 night)',
          expenseDate: startDate,
        },
        {
          tripId: trip.id,
          categoryId: catBySlug['toll'],
          paidByTravellerId: t2,
          amount: 420,
          description: 'Highway FASTag toll charges',
          expenseDate: startDate,
        },
        {
          tripId: trip.id,
          categoryId: catBySlug['food'],
          paidByTravellerId: t3,
          amount: 1850,
          description: 'Munnar tea estate dinner & breakfast',
          expenseDate: endDate,
        },
        {
          tripId: trip.id,
          categoryId: catBySlug['accommodation'],
          paidByTravellerId: t2,
          amount: 5800,
          description: 'Munnar valley homestay',
          expenseDate: endDate,
        },
      ]);

      return trip.id;
    });

    return await getTripFullDetails(userId, tripId);
  } catch (error) {
    console.error('Failed creating sample trip:', error);
    throw new Error('Unable to create sample trip.', { cause: error });
  }
}
