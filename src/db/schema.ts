import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  fullName: text('full_name').notNull(),
  defaultCurrency: text('default_currency').notNull().default('INR'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const vehicles = pgTable('vehicles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  vehicleType: text('vehicle_type').notNull().default('car'),
  fuelType: text('fuel_type').notNull().default('petrol'),
  mileageKmPerLitre: doublePrecision('mileage_km_per_litre').notNull().default(16),
  defaultFuelPrice: doublePrecision('default_fuel_price').notNull().default(105.5),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const trips = pgTable('trips', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  vehicleId: integer('vehicle_id').references(() => vehicles.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  startLocation: text('start_location').notNull(),
  startPlaceId: text('start_place_id'),
  startLat: doublePrecision('start_lat'),
  startLng: doublePrecision('start_lng'),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  transportType: text('transport_type').notNull().default('car'),
  travellerCount: integer('traveller_count').notNull().default(1),
  status: text('status').notNull().default('planned'),
  totalDistanceKm: doublePrecision('total_distance_km').notNull().default(0),
  totalDurationMin: integer('total_duration_min').notNull().default(0),
  selectedRouteIndex: integer('selected_route_index').notNull().default(0),
  vehicleMileage: doublePrecision('vehicle_mileage').notNull().default(16),
  fuelType: text('fuel_type').notNull().default('petrol'),
  fuelPricePerLitre: doublePrecision('fuel_price_per_litre').notNull().default(105.5),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const tripDestinations = pgTable('trip_destinations', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  stopOrder: integer('stop_order').notNull(),
  locationName: text('location_name').notNull(),
  placeId: text('place_id'),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  segmentDistanceKm: doublePrecision('segment_distance_km').notNull().default(0),
  segmentDurationMin: integer('segment_duration_min').notNull().default(0),
  isFinalReturn: boolean('is_final_return').notNull().default(false),
});

export const expenseCategories = pgTable('expense_categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  label: text('label').notNull(),
  displayOrder: integer('display_order').notNull().default(0),
});

export const tripBudgets = pgTable(
  'trip_budgets',
  {
    id: serial('id').primaryKey(),
    tripId: integer('trip_id')
      .references(() => trips.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: integer('category_id')
      .references(() => expenseCategories.id, { onDelete: 'restrict' })
      .notNull(),
    estimatedAmount: doublePrecision('estimated_amount').notNull().default(0),
    isAutoFuelSynced: boolean('is_auto_fuel_synced').notNull().default(false),
  },
  (table) => [uniqueIndex('trip_budgets_trip_category_idx').on(table.tripId, table.categoryId)],
);

export const travellers = pgTable('travellers', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  email: text('email'),
  isOwner: boolean('is_owner').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const expenses = pgTable('expenses', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  categoryId: integer('category_id')
    .references(() => expenseCategories.id, { onDelete: 'restrict' })
    .notNull(),
  paidByTravellerId: integer('paid_by_traveller_id')
    .references(() => travellers.id, { onDelete: 'cascade' })
    .notNull(),
  amount: doublePrecision('amount').notNull(),
  description: text('description').notNull(),
  expenseDate: text('expense_date').notNull(),
  splitType: text('split_type').notNull().default('equal'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const expenseSettlements = pgTable('expense_settlements', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  fromTravellerId: integer('from_traveller_id')
    .references(() => travellers.id, { onDelete: 'cascade' })
    .notNull(),
  toTravellerId: integer('to_traveller_id')
    .references(() => travellers.id, { onDelete: 'cascade' })
    .notNull(),
  amount: doublePrecision('amount').notNull(),
  status: text('status').notNull().default('pending'),
  settledAt: timestamp('settled_at'),
  note: text('note'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  vehicles: many(vehicles),
  trips: many(trips),
}));

export const vehiclesRelations = relations(vehicles, ({ one, many }) => ({
  owner: one(users, { fields: [vehicles.userId], references: [users.id] }),
  trips: many(trips),
}));

export const tripsRelations = relations(trips, ({ one, many }) => ({
  owner: one(users, { fields: [trips.userId], references: [users.id] }),
  vehicle: one(vehicles, { fields: [trips.vehicleId], references: [vehicles.id] }),
  destinations: many(tripDestinations),
  budgets: many(tripBudgets),
  travellers: many(travellers),
  expenses: many(expenses),
  settlements: many(expenseSettlements),
}));

export const tripDestinationsRelations = relations(tripDestinations, ({ one }) => ({
  trip: one(trips, { fields: [tripDestinations.tripId], references: [trips.id] }),
}));

export const expenseCategoriesRelations = relations(expenseCategories, ({ many }) => ({
  budgets: many(tripBudgets),
  expenses: many(expenses),
}));

export const tripBudgetsRelations = relations(tripBudgets, ({ one }) => ({
  trip: one(trips, { fields: [tripBudgets.tripId], references: [trips.id] }),
  category: one(expenseCategories, {
    fields: [tripBudgets.categoryId],
    references: [expenseCategories.id],
  }),
}));

export const travellersRelations = relations(travellers, ({ one, many }) => ({
  trip: one(trips, { fields: [travellers.tripId], references: [trips.id] }),
  paidExpenses: many(expenses),
  outgoingSettlements: many(expenseSettlements, { relationName: 'fromTraveller' }),
  incomingSettlements: many(expenseSettlements, { relationName: 'toTraveller' }),
}));

export const expensesRelations = relations(expenses, ({ one }) => ({
  trip: one(trips, { fields: [expenses.tripId], references: [trips.id] }),
  category: one(expenseCategories, {
    fields: [expenses.categoryId],
    references: [expenseCategories.id],
  }),
  paidBy: one(travellers, {
    fields: [expenses.paidByTravellerId],
    references: [travellers.id],
  }),
}));

export const expenseSettlementsRelations = relations(expenseSettlements, ({ one }) => ({
  trip: one(trips, { fields: [expenseSettlements.tripId], references: [trips.id] }),
  fromTraveller: one(travellers, {
    fields: [expenseSettlements.fromTravellerId],
    references: [travellers.id],
    relationName: 'fromTraveller',
  }),
  toTraveller: one(travellers, {
    fields: [expenseSettlements.toTravellerId],
    references: [travellers.id],
    relationName: 'toTraveller',
  }),
}));
