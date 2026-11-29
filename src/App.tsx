import { useCallback, useEffect, useRef, useState } from 'react';
import { CameraScanner } from './components/CameraScanner';
import { FinishTripSheet } from './components/FinishTripSheet';
import { HistoryScreen } from './components/HistoryScreen';
import { ItemSheet, type ItemSheetMode } from './components/ItemSheet';
import { ShoppingScreen } from './components/ShoppingScreen';
import { StartScreen } from './components/StartScreen';
import { useOfflineStatus } from './hooks/useOfflineStatus';
import { computeTripTotals } from './lib/money';
import type { PriceCandidate } from './lib/priceParser';
import {
  createInitialState,
  loadPersistedState,
  requestPersistentStorage,
  savePersistedState,
} from './lib/storage';
import type {
  ActiveTrip,
  CartItem,
  CompletedTrip,
  ItemSource,
  PersistedState,
  UndoSnapshot,
} from './lib/types';

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const UNDO_TIMEOUT_MS = 6000;

export default function App() {
  const [state, setState] = useState<PersistedState>(createInitialState);
  const [hydrated, setHydrated] = useState(false);

  const [viewHistory, setViewHistory] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState<ItemSheetMode | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);

  const [undoVisible, setUndoVisible] = useState(false);
  const [latestItemId, setLatestItemId] = useState<string | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const { readiness: offlineReadiness, isOnline } = useOfflineStatus();

  const scheduleUndoHide = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoVisible(true);
    undoTimerRef.current = window.setTimeout(() => {
      setUndoVisible(false);
      undoTimerRef.current = null;
    }, UNDO_TIMEOUT_MS);
  }, []);

  // Load persisted IndexedDB state on launch
  useEffect(() => {
    let mounted = true;
    loadPersistedState().then((loaded) => {
      if (!mounted) return;
      setState(loaded);
      setHydrated(true);
      if (loaded.activeTrip && loaded.undoSnapshot) {
        scheduleUndoHide();
      }
    });
    return () => {
      mounted = false;
    };
  }, [scheduleUndoHide]);

  // Clear timer on unmount
  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  // Commit state immediately to IndexedDB on every change
  const updateState = useCallback(
    (updater: (prev: PersistedState) => PersistedState) => {
      setState((prev) => {
        const next = updater(prev);
        void savePersistedState(next);
        return next;
      });
    },
    []
  );

  const handleCurrencyChange = useCallback(
    (currencyCode: string) => {
      updateState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, currencyCode },
      }));
    },
    [updateState]
  );

  const handleStartTrip = useCallback(
    (budgetMinor: number, currencyCode: string) => {
      const trip: ActiveTrip = {
        id: createId(),
        startedAt: Date.now(),
        currencyCode,
        budgetMinor,
        items: [],
      };
      updateState((prev) => ({
        ...prev,
        activeTrip: trip,
        undoSnapshot: null,
        preferences: { ...prev.preferences, currencyCode },
      }));
      setUndoVisible(false);
      setLatestItemId(null);
      setViewHistory(false);
      void requestPersistentStorage();
    },
    [updateState]
  );

  const handleSaveItem = useCallback(
    (payload: {
      id?: string;
      unitPriceMinor: number;
      name: string;
      quantity: number;
      source: ItemSource;
    }) => {
      let createdId: string | null = null;

      updateState((prev) => {
        if (!prev.activeTrip) return prev;
        const previousItems = prev.activeTrip.items;
        let nextItems: CartItem[];
        let undoLabel: string;

        if (payload.id) {
          nextItems = previousItems.map((item) =>
            item.id === payload.id
              ? {
                  ...item,
                  unitPriceMinor: payload.unitPriceMinor,
                  name: payload.name,
                  quantity: payload.quantity,
                }
              : item
          );
          undoLabel = 'Item updated';
        } else {
          const newItem: CartItem = {
            id: createId(),
            name: payload.name,
            unitPriceMinor: payload.unitPriceMinor,
            quantity: payload.quantity,
            createdAt: Date.now(),
            source: payload.source,
          };
          createdId = newItem.id;
          nextItems = [...previousItems, newItem];
          undoLabel = 'Item added';
        }

        const undoSnapshot: UndoSnapshot = {
          previousItems,
          label: undoLabel,
          createdAt: Date.now(),
        };

        return {
          ...prev,
          activeTrip: {
            ...prev.activeTrip,
            items: nextItems,
          },
          undoSnapshot,
        };
      });

      setLatestItemId(createdId);
      setSheetMode(null);
      scheduleUndoHide();
    },
    [scheduleUndoHide, updateState]
  );

  const handleDeleteItem = useCallback(
    (id: string) => {
      updateState((prev) => {
        if (!prev.activeTrip) return prev;
        const previousItems = prev.activeTrip.items;
        const nextItems = previousItems.filter((item) => item.id !== id);
        const undoSnapshot: UndoSnapshot = {
          previousItems,
          label: 'Item removed',
          createdAt: Date.now(),
        };

        return {
          ...prev,
          activeTrip: {
            ...prev.activeTrip,
            items: nextItems,
          },
          undoSnapshot,
        };
      });

      setLatestItemId(null);
      setSheetMode(null);
      scheduleUndoHide();
    },
    [scheduleUndoHide, updateState]
  );

  const handleUndo = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoVisible(false);
    setLatestItemId(null);

    updateState((prev) => {
      if (!prev.activeTrip || !prev.undoSnapshot) return prev;
      return {
        ...prev,
        activeTrip: {
          ...prev.activeTrip,
          items: prev.undoSnapshot.previousItems,
        },
        undoSnapshot: null,
      };
    });
  }, [updateState]);

  const handleConfirmFinish = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoVisible(false);
    setFinishOpen(false);
    setLatestItemId(null);

    updateState((prev) => {
      if (!prev.activeTrip) return prev;
      const trip = prev.activeTrip;
      const totals = computeTripTotals(trip.budgetMinor, trip.items);

      let nextHistory = prev.history;
      if (trip.items.length > 0) {
        const completed: CompletedTrip = {
          id: trip.id,
          completedAt: Date.now(),
          currencyCode: trip.currencyCode,
          budgetMinor: trip.budgetMinor,
          totalSpentMinor: totals.totalSpentMinor,
          itemCount: totals.itemCount,
          items: trip.items,
        };
        nextHistory = [completed, ...prev.history];
      }

      return {
        ...prev,
        activeTrip: null,
        undoSnapshot: null,
        history: nextHistory,
      };
    });
  }, [updateState]);

  const handleDeleteHistoryTrip = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        history: prev.history.filter((t) => t.id !== id),
      }));
    },
    [updateState]
  );

  const handleScanComplete = useCallback((candidates: PriceCandidate[]) => {
    setScannerOpen(false);
    setSheetMode({ kind: 'scan', candidates });
  }, []);

  const handleFallbackManual = useCallback((notice?: string) => {
    setScannerOpen(false);
    setSheetMode({ kind: 'manual', notice });
  }, []);

  if (!hydrated) {
    return (
      <div className="min-h-dvh bg-background max-w-[440px] mx-auto px-4 flex items-center justify-center">
        <span className="text-sm text-muted">Loading…</span>
      </div>
    );
  }

  // Screen 4: History (accessible from Start screen)
  if (!state.activeTrip && viewHistory) {
    return (
      <HistoryScreen
        trips={state.history}
        onBack={() => setViewHistory(false)}
        onDeleteTrip={handleDeleteHistoryTrip}
      />
    );
  }

  // Screen 1: Start screen (zero-state)
  if (!state.activeTrip) {
    return (
      <StartScreen
        currencyCode={state.preferences.currencyCode}
        historyCount={state.history.length}
        offlineReadiness={offlineReadiness}
        isOnline={isOnline}
        onCurrencyChange={handleCurrencyChange}
        onStartTrip={handleStartTrip}
        onOpenHistory={() => setViewHistory(true)}
      />
    );
  }

  // Screen 2: Active Shopping screen + Screen 3 (ItemSheet) + CameraScanner + FinishTripSheet
  return (
    <>
      <ShoppingScreen
        trip={state.activeTrip}
        undoSnapshot={state.undoSnapshot}
        undoVisible={undoVisible}
        latestItemId={latestItemId}
        onScanPrice={() => setScannerOpen(true)}
        onTypePrice={() => setSheetMode({ kind: 'manual' })}
        onEditItem={(item) => setSheetMode({ kind: 'edit', item })}
        onUndo={handleUndo}
        onFinishTrip={() => setFinishOpen(true)}
      />

      {scannerOpen && (
        <CameraScanner
          currencyCode={state.activeTrip.currencyCode}
          onScanComplete={handleScanComplete}
          onFallbackManual={handleFallbackManual}
          onClose={() => setScannerOpen(false)}
        />
      )}

      {sheetMode && (
        <ItemSheet
          mode={sheetMode}
          currencyCode={state.activeTrip.currencyCode}
          onClose={() => setSheetMode(null)}
          onSave={handleSaveItem}
          onDelete={handleDeleteItem}
        />
      )}

      {finishOpen && (
        <FinishTripSheet
          trip={state.activeTrip}
          onConfirm={handleConfirmFinish}
          onCancel={() => setFinishOpen(false)}
        />
      )}
    </>
  );
}
