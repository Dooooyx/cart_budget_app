import React from 'react';
import { Camera, Undo2 } from 'lucide-react';
import {
  computeLineTotalMinor,
  computeTripTotals,
  formatMinor,
} from '../lib/money';
import type { ActiveTrip, CartItem, UndoSnapshot } from '../lib/types';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface ShoppingScreenProps {
  trip: ActiveTrip;
  undoSnapshot: UndoSnapshot | null;
  undoVisible: boolean;
  latestItemId: string | null;
  onScanPrice: () => void;
  onTypePrice: () => void;
  onEditItem: (item: CartItem) => void;
  onUndo: () => void;
  onFinishTrip: () => void;
}

export const ShoppingScreen: React.FC<ShoppingScreenProps> = ({
  trip,
  undoSnapshot,
  undoVisible,
  latestItemId,
  onScanPrice,
  onTypePrice,
  onEditItem,
  onUndo,
  onFinishTrip,
}) => {
  const totals = computeTripTotals(trip.budgetMinor, trip.items);
  const animatedRemaining = useAnimatedNumber(totals.remainingMinor, 180);

  // Display newest items at the top of the receipt tape while keeping stable chronological fallback names
  const orderedWithIndex = trip.items
    .map((item, idx) => ({ item, number: idx + 1 }))
    .reverse();

  const heroColorClass = totals.isOverBudget
    ? 'text-over'
    : totals.lineCount > 0
      ? 'text-safe'
      : 'text-foreground';

  const itemCountLabel =
    totals.itemCount === 1 ? '1 item' : `${totals.itemCount} items`;

  return (
    <div className="min-h-dvh flex flex-col max-w-[440px] mx-auto bg-background">
      {/* Hero balance anchor */}
      <header className="px-4 pt-safe">
        <div className="pt-4 pb-5 border-b border-dashed border-border">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-medium text-muted">Left to spend</span>
            {totals.isOverBudget && (
              <span
                className="text-sm font-semibold text-over"
                role="status"
                aria-live="polite"
              >
                Over budget
              </span>
            )}
          </div>

          <div
            className={`mt-1 font-mono tabular-nums font-bold leading-[1.05] tracking-tight break-all ${heroColorClass}`}
            style={{ fontSize: 'clamp(3.25rem, 12vw, 4.5rem)' }}
            aria-label={`Left to spend ${formatMinor(totals.remainingMinor, trip.currencyCode)}`}
          >
            {formatMinor(animatedRemaining, trip.currencyCode)}
          </div>

          <p className="mt-3 text-xs text-muted font-mono tabular-nums">
            <span>Spent {formatMinor(totals.totalSpentMinor, trip.currencyCode)}</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>Budget {formatMinor(trip.budgetMinor, trip.currencyCode)}</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>{itemCountLabel}</span>
          </p>
        </div>
      </header>

      {/* Receipt item list */}
      <main className="flex-1 px-4 pb-36">
        {orderedWithIndex.length === 0 ? (
          <div className="py-12">
            <p className="text-base text-muted leading-relaxed">
              Scan a price tag or type a price to begin.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-dashed divide-border" aria-label="Cart items">
            {orderedWithIndex.map(({ item, number }) => {
              const lineTotal = computeLineTotalMinor(
                item.unitPriceMinor,
                item.quantity
              );
              const label = item.name.trim() || `Item ${number}`;
              const isNew = item.id === latestItemId;

              return (
                <li key={item.id} className={isNew ? 'animate-row-enter' : undefined}>
                  <button
                    type="button"
                    onClick={() => onEditItem(item)}
                    className="w-full min-h-[56px] py-3 flex items-baseline justify-between gap-4 text-left active:bg-surface transition-colors duration-100 cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-base font-medium text-foreground truncate">
                        {label}
                      </div>
                      {item.quantity > 1 && (
                        <div className="mt-0.5 text-xs font-mono tabular-nums text-muted">
                          {item.quantity} ×{' '}
                          {formatMinor(item.unitPriceMinor, trip.currencyCode)}
                        </div>
                      )}
                    </div>
                    <div className="font-mono tabular-nums text-base font-semibold text-foreground shrink-0">
                      {formatMinor(lineTotal, trip.currencyCode)}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {/* Low-frequency Finish trip text button at end of receipt list */}
        <div className="pt-6 pb-4 border-t border-dashed border-border mt-2 flex justify-center">
          <button
            type="button"
            onClick={onFinishTrip}
            className="min-h-[48px] px-4 text-sm font-medium text-muted underline underline-offset-4 decoration-border hover:text-foreground hover:decoration-foreground cursor-pointer"
          >
            Finish trip
          </button>
        </div>
      </main>

      {/* Slim Undo bar + 2-button Thumb Dock */}
      <div className="fixed bottom-0 left-0 right-0 z-30">
        <div className="max-w-[440px] mx-auto px-4">
          {undoVisible && undoSnapshot && (
            <div
              role="status"
              aria-live="polite"
              className="mb-2 px-3 min-h-[48px] flex items-center justify-between bg-foreground text-background rounded-[6px] animate-row-enter"
            >
              <span className="text-sm font-medium">{undoSnapshot.label}</span>
              <button
                type="button"
                onClick={onUndo}
                className="min-h-[48px] pl-4 pr-1 flex items-center gap-1.5 text-sm font-semibold underline underline-offset-4 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" strokeWidth={1.75} />
                <span>Undo</span>
              </button>
            </div>
          )}
        </div>

        <div className="bg-background border-t border-border">
          <div className="max-w-[440px] mx-auto px-4 pt-3 pb-safe flex items-center gap-3">
            <button
              type="button"
              onClick={onScanPrice}
              className="flex-1 h-14 px-4 rounded-[6px] bg-accent text-on-accent font-semibold text-base flex items-center justify-center gap-2 whitespace-nowrap active:opacity-85 transition-opacity duration-100 cursor-pointer"
            >
              <Camera className="w-5 h-5 shrink-0" strokeWidth={1.75} />
              <span>Scan price</span>
            </button>

            <button
              type="button"
              onClick={onTypePrice}
              className="h-14 px-5 rounded-[6px] border border-foreground bg-background text-foreground font-medium text-base whitespace-nowrap shrink-0 active:bg-surface transition-colors duration-100 cursor-pointer"
            >
              Type price
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
