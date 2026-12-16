export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  defaultCurrency: string;
}

export interface Vehicle {
  id: number;
  userId: number;
  name: string;
  vehicleType: string;
  fuelType: string;
  mileageKmPerLitre: number;
  defaultFuelPrice: number;
  createdAt: string;
}

export interface ExpenseCategory {
  id: number;
  slug: string;
  label: string;
  displayOrder: number;
}

export interface TripDestination {
  id?: number;
  tripId?: number;
  stopOrder: number;
  locationName: string;
  placeId: string | null;
  lat: number | null;
  lng: number | null;
  segmentDistanceKm: number;
  segmentDurationMin: number;
  isFinalReturn: boolean;
}

export interface FuelMetrics {
  totalDistanceKm: number;
  fuelRequiredLitres: number;
  estimatedFuelCost: number;
  fuelCostPerPerson: number;
}

export interface TripRecord {
  id: number;
  userId: number;
  vehicleId: number | null;
  title: string;
  startLocation: string;
  startPlaceId: string | null;
  startLat: number | null;
  startLng: number | null;
  startDate: string;
  endDate: string;
  transportType: string;
  travellerCount: number;
  status: 'planned' | 'ongoing' | 'completed';
  totalDistanceKm: number;
  totalDurationMin: number;
  selectedRouteIndex: number;
  vehicleMileage: number;
  fuelType: string;
  fuelPricePerLitre: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TripSummary extends TripRecord {
  destinations: TripDestination[];
  totalEstimatedBudget: number;
  totalActualSpent: number;
  travellersCountActual: number;
  fuelMetrics: FuelMetrics;
}

export interface TripBudgetRow {
  id: number;
  tripId: number;
  categoryId: number;
  estimatedAmount: number;
  isAutoFuelSynced: boolean;
}

export interface Traveller {
  id: number;
  tripId: number;
  name: string;
  email: string | null;
  isOwner: boolean;
  createdAt: string;
}

export interface Expense {
  id: number;
  tripId: number;
  categoryId: number;
  paidByTravellerId: number;
  amount: number;
  description: string;
  expenseDate: string;
  splitType: string;
  createdAt: string;
}

export interface ExpenseSettlement {
  id: number;
  tripId: number;
  fromTravellerId: number;
  toTravellerId: number;
  amount: number;
  status: string;
  settledAt: string | null;
  note: string | null;
  createdAt: string;
}

export interface CategorySummaryRow {
  categoryId: number;
  slug: string;
  label: string;
  estimated: number;
  actual: number;
  variance: number;
  percentUsed: number;
  isAutoFuelSynced: boolean;
}

export interface BudgetComparisonSummary {
  categories: CategorySummaryRow[];
  totalEstimated: number;
  totalActual: number;
  remainingBudget: number;
  overspendingAmount: number;
  perPersonEstimated: number;
  perPersonActual: number;
}

export interface TravellerBalance {
  travellerId: number;
  name: string;
  email: string | null;
  isOwner: boolean;
  totalPaid: number;
  fairShare: number;
  settledPaidOut: number;
  settledReceivedIn: number;
  netBalance: number;
}

export interface SuggestedTransfer {
  fromTravellerId: number;
  fromName: string;
  toTravellerId: number;
  toName: string;
  amount: number;
}

export interface SettlementSummary {
  totalSpent: number;
  travellerCount: number;
  fairSharePerPerson: number;
  balances: TravellerBalance[];
  suggestedTransfers: SuggestedTransfer[];
}

export interface TripFullDetails {
  trip: TripRecord;
  categories: ExpenseCategory[];
  destinations: TripDestination[];
  budgets: TripBudgetRow[];
  travellers: Traveller[];
  expenses: Expense[];
  settlements: ExpenseSettlement[];
  fuelMetrics: FuelMetrics;
  budgetSummary: BudgetComparisonSummary;
  settlementSummary: SettlementSummary;
}

export interface DashboardSummary {
  metrics: {
    totalTrips: number;
    upcomingTrips: number;
    completedTrips: number;
    totalMoneySpent: number;
    totalEstimatedBudgets: number;
  };
  trips: TripSummary[];
  recentExpenses: Array<{
    id: number;
    tripId: number;
    tripTitle: string;
    amount: number;
    description: string;
    expenseDate: string;
    categoryId: number;
    categoryLabel: string;
    categorySlug: string;
    paidByName: string;
  }>;
  categoryTotals: Array<{
    categoryId: number;
    slug: string;
    label: string;
    estimated: number;
    actual: number;
  }>;
}
