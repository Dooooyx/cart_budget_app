export const SCHEMA_VERSION = 1;

export type ItemSource = 'scan' | 'manual';

export interface CartItem {
  id: string;
  name: string;
  unitPriceMinor: number;
  quantity: number;
  createdAt: number;
  source: ItemSource;
}

export interface ActiveTrip {
  id: string;
  startedAt: number;
  currencyCode: string;
  budgetMinor: number;
  items: CartItem[];
}

export interface CompletedTrip {
  id: string;
  completedAt: number;
  currencyCode: string;
  budgetMinor: number;
  totalSpentMinor: number;
  itemCount: number;
  items: CartItem[];
}

export interface UndoSnapshot {
  previousItems: CartItem[];
  label: string;
  createdAt: number;
}

export interface Preferences {
  currencyCode: string;
}

export interface PersistedState {
  schemaVersion: number;
  activeTrip: ActiveTrip | null;
  undoSnapshot: UndoSnapshot | null;
  history: CompletedTrip[];
  preferences: Preferences;
}
