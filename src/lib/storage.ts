import { get, set } from 'idb-keyval';
import { detectDefaultCurrency } from './money';
import { PersistedState, SCHEMA_VERSION } from './types';

const DB_KEY = 'cart-budget-state-v1';
const FALLBACK_LS_KEY = 'cart-budget-state-v1-fallback';

export function createInitialState(): PersistedState {
  return {
    schemaVersion: SCHEMA_VERSION,
    activeTrip: null,
    undoSnapshot: null,
    history: [],
    preferences: {
      currencyCode: detectDefaultCurrency(),
    },
  };
}

/**
 * Migration hook for future schema changes.
 */
function migrateState(raw: unknown): PersistedState {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  const candidate = raw as Partial<PersistedState>;
  const version = typeof candidate.schemaVersion === 'number' ? candidate.schemaVersion : 0;

  if (version > SCHEMA_VERSION) {
    return base;
  }

  // Schema v1 normalization
  const currencyCode =
    typeof candidate.preferences?.currencyCode === 'string' &&
    candidate.preferences.currencyCode.length === 3
      ? candidate.preferences.currencyCode.toUpperCase()
      : base.preferences.currencyCode;

  return {
    schemaVersion: SCHEMA_VERSION,
    activeTrip: candidate.activeTrip ?? null,
    undoSnapshot: candidate.undoSnapshot ?? null,
    history: Array.isArray(candidate.history) ? candidate.history : [],
    preferences: { currencyCode },
  };
}

export async function loadPersistedState(): Promise<PersistedState> {
  try {
    const stored = await get<unknown>(DB_KEY);
    if (stored !== undefined) {
      return migrateState(stored);
    }
  } catch {
    // IndexedDB unavailable (e.g. strict private browsing); check localStorage fallback
  }

  try {
    const raw = window.localStorage.getItem(FALLBACK_LS_KEY);
    if (raw) {
      return migrateState(JSON.parse(raw));
    }
  } catch {
    // Ignore storage read errors
  }

  return createInitialState();
}

export async function savePersistedState(state: PersistedState): Promise<void> {
  const payload: PersistedState = {
    ...state,
    schemaVersion: SCHEMA_VERSION,
  };

  try {
    await set(DB_KEY, payload);
  } catch {
    try {
      window.localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota / private-mode write errors
    }
  }
}

let persistRequested = false;

/**
 * Requests durable storage from the browser after the user starts their first trip
 * so iOS Safari / Chromium are less likely to evict trip history.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (persistRequested) return true;
  persistRequested = true;
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      const already =
        typeof navigator.storage.persisted === 'function'
          ? await navigator.storage.persisted()
          : false;
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported environments
  }
  return false;
}
