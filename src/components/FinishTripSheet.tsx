import React, { useEffect } from 'react';
import { computeTripTotals, formatMinor } from '../lib/money';
import type { ActiveTrip } from '../lib/types';

interface FinishTripSheetProps {
  trip: ActiveTrip;
  onConfirm: () => void;
  onCancel: () => void;
}

export const FinishTripSheet: React.FC<FinishTripSheetProps> = ({
  trip,
  onConfirm,
  onCancel,
}) => {
  const totals = computeTripTotals(trip.budgetMinor, trip.items);
  const diffAbs = Math.abs(totals.remainingMinor);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/55 animate-scrim-enter"
      role="dialog"
      aria-modal="true"
      aria-label="Finish trip"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-[440px] bg-background border-t border-border rounded-t-[6px] animate-sheet-enter px-4 pt-5 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold text-foreground">Finish this trip</h2>

        <dl className="mt-4 divide-y divide-dashed divide-border border-y border-dashed border-border text-sm">
          <div className="py-3 flex justify-between">
            <dt className="text-muted">Budget</dt>
            <dd className="font-mono tabular-nums font-medium text-foreground">
              {formatMinor(trip.budgetMinor, trip.currencyCode)}
            </dd>
          </div>
          <div className="py-3 flex justify-between">
            <dt className="text-muted">Total spent</dt>
            <dd className="font-mono tabular-nums font-semibold text-foreground">
              {formatMinor(totals.totalSpentMinor, trip.currencyCode)}
            </dd>
          </div>
          <div className="py-3 flex justify-between">
            <dt className="text-muted">
              {totals.isOverBudget ? 'Over budget by' : 'Left unspent'}
            </dt>
            <dd
              className={`font-mono tabular-nums font-semibold ${
                totals.isOverBudget ? 'text-over' : 'text-safe'
              }`}
            >
              {totals.isOverBudget ? '-' : ''}
              {formatMinor(diffAbs, trip.currencyCode)}
            </dd>
          </div>
          <div className="py-3 flex justify-between">
            <dt className="text-muted">Items</dt>
            <dd className="font-mono tabular-nums text-foreground">
              {totals.itemCount}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onConfirm}
            className="w-full h-14 rounded-[6px] bg-accent text-on-accent font-semibold text-base active:opacity-85 cursor-pointer"
          >
            {totals.lineCount > 0 ? 'Save and finish' : 'End trip'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="w-full min-h-[48px] text-sm font-medium text-muted hover:text-foreground cursor-pointer"
          >
            Keep shopping
          </button>
        </div>
      </div>
    </div>
  );
};
