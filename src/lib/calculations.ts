export interface FuelCalculationInput {
  totalDistanceKm: number;
  vehicleMileage: number;
  fuelPricePerLitre: number;
  travellerCount: number;
}

export interface FuelCalculationResult {
  totalDistanceKm: number;
  fuelRequiredLitres: number;
  estimatedFuelCost: number;
  fuelCostPerPerson: number;
}

export function calculateFuelMetrics(input: FuelCalculationInput): FuelCalculationResult {
  const distance = Math.max(0, Number(input.totalDistanceKm) || 0);
  const mileage = Math.max(0, Number(input.vehicleMileage) || 0);
  const price = Math.max(0, Number(input.fuelPricePerLitre) || 0);
  const travellers = Math.max(1, Math.floor(Number(input.travellerCount) || 1));

  const fuelRequiredLitres = mileage > 0 ? distance / mileage : 0;
  const estimatedFuelCost = fuelRequiredLitres * price;
  const fuelCostPerPerson = estimatedFuelCost / travellers;

  return {
    totalDistanceKm: round2(distance),
    fuelRequiredLitres: round2(fuelRequiredLitres),
    estimatedFuelCost: round2(estimatedFuelCost),
    fuelCostPerPerson: round2(fuelCostPerPerson),
  };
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

export function calculateBudgetComparison(params: {
  categories: Array<{ id: number; slug: string; label: string; displayOrder: number }>;
  budgets: Array<{ categoryId: number; estimatedAmount: number; isAutoFuelSynced: boolean }>;
  expenses: Array<{ categoryId: number; amount: number }>;
  travellerCount: number;
}): BudgetComparisonSummary {
  const travellers = Math.max(1, Math.floor(params.travellerCount || 1));
  const sortedCategories = [...params.categories].sort((a, b) => a.displayOrder - b.displayOrder);

  const budgetByCat: Record<number, { estimatedAmount: number; isAutoFuelSynced: boolean }> = {};
  for (const b of params.budgets) {
    budgetByCat[b.categoryId] = {
      estimatedAmount: Number(b.estimatedAmount) || 0,
      isAutoFuelSynced: Boolean(b.isAutoFuelSynced),
    };
  }

  const actualByCat: Record<number, number> = {};
  for (const e of params.expenses) {
    actualByCat[e.categoryId] = (actualByCat[e.categoryId] ?? 0) + (Number(e.amount) || 0);
  }

  const rows: CategorySummaryRow[] = sortedCategories.map((cat) => {
    const budgetEntry = budgetByCat[cat.id];
    const estimated = round2(budgetEntry?.estimatedAmount ?? 0);
    const actual = round2(actualByCat[cat.id] ?? 0);
    const variance = round2(estimated - actual);
    const percentUsed = estimated > 0 ? round2((actual / estimated) * 100) : actual > 0 ? 100 : 0;
    return {
      categoryId: cat.id,
      slug: cat.slug,
      label: cat.label,
      estimated,
      actual,
      variance,
      percentUsed,
      isAutoFuelSynced: Boolean(budgetEntry?.isAutoFuelSynced),
    };
  });

  const totalEstimated = round2(rows.reduce((sum, r) => sum + r.estimated, 0));
  const totalActual = round2(rows.reduce((sum, r) => sum + r.actual, 0));
  const diff = round2(totalEstimated - totalActual);
  const remainingBudget = diff > 0 ? diff : 0;
  const overspendingAmount = diff < 0 ? round2(Math.abs(diff)) : 0;

  return {
    categories: rows,
    totalEstimated,
    totalActual,
    remainingBudget,
    overspendingAmount,
    perPersonEstimated: round2(totalEstimated / travellers),
    perPersonActual: round2(totalActual / travellers),
  };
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

export function calculateSettlements(params: {
  travellers: Array<{ id: number; name: string; email: string | null; isOwner: boolean }>;
  expenses: Array<{ paidByTravellerId: number; amount: number }>;
  recordedSettlements: Array<{
    fromTravellerId: number;
    toTravellerId: number;
    amount: number;
    status: string;
  }>;
}): SettlementSummary {
  const { travellers, expenses, recordedSettlements } = params;
  const count = travellers.length;
  const totalSpent = round2(expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0));

  if (count === 0) {
    return {
      totalSpent,
      travellerCount: 0,
      fairSharePerPerson: 0,
      balances: [],
      suggestedTransfers: [],
    };
  }

  const fairShare = totalSpent / count;
  const paidMap: Record<number, number> = {};
  const settledOutMap: Record<number, number> = {};
  const settledInMap: Record<number, number> = {};

  for (const exp of expenses) {
    paidMap[exp.paidByTravellerId] = (paidMap[exp.paidByTravellerId] ?? 0) + (Number(exp.amount) || 0);
  }

  for (const st of recordedSettlements) {
    if (st.status === 'settled') {
      const amt = Number(st.amount) || 0;
      settledOutMap[st.fromTravellerId] = (settledOutMap[st.fromTravellerId] ?? 0) + amt;
      settledInMap[st.toTravellerId] = (settledInMap[st.toTravellerId] ?? 0) + amt;
    }
  }

  const balances: TravellerBalance[] = travellers.map((t) => {
    const totalPaid = round2(paidMap[t.id] ?? 0);
    const settledPaidOut = round2(settledOutMap[t.id] ?? 0);
    const settledReceivedIn = round2(settledInMap[t.id] ?? 0);
    // Net positive => owed money; Net negative => owes money
    const net = round2(totalPaid - fairShare + settledPaidOut - settledReceivedIn);
    return {
      travellerId: t.id,
      name: t.name,
      email: t.email,
      isOwner: t.isOwner,
      totalPaid,
      fairShare: round2(fairShare),
      settledPaidOut,
      settledReceivedIn,
      netBalance: Math.abs(net) < 0.01 ? 0 : net,
    };
  });

  // Greedy minimum-transfer matching
  const debtors = balances
    .filter((b) => b.netBalance < -0.01)
    .map((b) => ({ id: b.travellerId, name: b.name, remaining: Math.abs(b.netBalance) }))
    .sort((a, b) => b.remaining - a.remaining);

  const creditors = balances
    .filter((b) => b.netBalance > 0.01)
    .map((b) => ({ id: b.travellerId, name: b.name, remaining: b.netBalance }))
    .sort((a, b) => b.remaining - a.remaining);

  const suggestedTransfers: SuggestedTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transfer = round2(Math.min(debtor.remaining, creditor.remaining));

    if (transfer >= 0.01) {
      suggestedTransfers.push({
        fromTravellerId: debtor.id,
        fromName: debtor.name,
        toTravellerId: creditor.id,
        toName: creditor.name,
        amount: transfer,
      });
    }

    debtor.remaining = round2(debtor.remaining - transfer);
    creditor.remaining = round2(creditor.remaining - transfer);

    if (debtor.remaining < 0.01) i++;
    if (creditor.remaining < 0.01) j++;
  }

  return {
    totalSpent,
    travellerCount: count,
    fairSharePerPerson: round2(fairShare),
    balances,
    suggestedTransfers,
  };
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
