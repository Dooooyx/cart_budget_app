import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { computeLineTotalMinor, formatMinor } from '../lib/money';
import type { CompletedTrip } from '../lib/types';

interface HistoryScreenProps {
  trips: CompletedTrip[];
  onBack: () => void;
  onDeleteTrip: (id: string) => void;
}

function formatTripDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleDateString();
  }
}

export const HistoryScreen: React.FC<HistoryScreenProps> = ({
  trips,
  onBack,
  onDeleteTrip,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <div className="min-h-dvh flex flex-col max-w-[440px] mx-auto px-4 pt-safe pb-safe bg-background">
      <header className="pt-3 pb-3 border-b border-dashed border-border flex items-center justify-between">
        <h1 className="text-lg font-semibold text-foreground">Past trips</h1>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[48px] px-2 text-sm font-medium text-foreground underline underline-offset-4 decoration-border hover:decoration-foreground cursor-pointer"
        >
          Back
        </button>
      </header>

      <main className="flex-1 py-2">
        {trips.length === 0 ? (
          <p className="py-12 text-base text-muted">No finished trips yet.</p>
        ) : (
          <ul className="divide-y divide-dashed divide-border">
            {trips.map((trip) => {
              const diff = trip.budgetMinor - trip.totalSpentMinor;
              const isOver = diff < 0;
              const isExpanded = expandedId === trip.id;
              const isConfirmingDelete = confirmDeleteId === trip.id;

              return (
                <li key={trip.id} className="py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setExpandedId(isExpanded ? null : trip.id);
                      if (confirmDeleteId === trip.id) setConfirmDeleteId(null);
                    }}
                    aria-expanded={isExpanded}
                    className="w-full min-h-[60px] py-3 flex items-baseline justify-between gap-4 text-left active:bg-surface cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-base font-medium text-foreground">
                        {formatTripDate(trip.completedAt)}
                      </div>
                      <div className="mt-0.5 text-xs font-mono tabular-nums text-muted">
                        Budget {formatMinor(trip.budgetMinor, trip.currencyCode)}
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        {trip.itemCount === 1 ? '1 item' : `${trip.itemCount} items`}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono tabular-nums text-base font-semibold text-foreground">
                        {formatMinor(trip.totalSpentMinor, trip.currencyCode)}
                      </div>
                      <div
                        className={`mt-0.5 text-xs font-mono tabular-nums ${
                          isOver ? 'text-over' : 'text-safe'
                        }`}
                      >
                        {isOver
                          ? `Over ${formatMinor(Math.abs(diff), trip.currencyCode)}`
                          : `Left ${formatMinor(diff, trip.currencyCode)}`}
                      </div>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="pb-3 pt-1">
                      <ul className="border-t border-dashed border-border divide-y divide-dashed divide-border">
                        {trip.items.map((item, idx) => {
                          const label = item.name.trim() || `Item ${idx + 1}`;
                          const lineTotal = computeLineTotalMinor(
                            item.unitPriceMinor,
                            item.quantity
                          );
                          return (
                            <li
                              key={item.id}
                              className="py-2 flex items-baseline justify-between gap-3 text-sm"
                            >
                              <div className="min-w-0">
                                <span className="text-foreground">{label}</span>
                                {item.quantity > 1 && (
                                  <span className="ml-2 text-xs font-mono tabular-nums text-muted">
                                    {item.quantity} ×{' '}
                                    {formatMinor(item.unitPriceMinor, trip.currencyCode)}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono tabular-nums text-foreground shrink-0">
                                {formatMinor(lineTotal, trip.currencyCode)}
                              </span>
                            </li>
                          );
                        })}
                      </ul>

                      <div className="mt-3 flex items-center justify-end gap-4">
                        {isConfirmingDelete ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[48px] px-3 text-sm text-muted hover:text-foreground cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteTrip(trip.id);
                                setConfirmDeleteId(null);
                                setExpandedId(null);
                              }}
                              className="min-h-[48px] px-3 text-sm font-semibold text-over underline underline-offset-4 cursor-pointer"
                            >
                              Delete trip
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(trip.id)}
                            className="min-h-[48px] px-2 flex items-center gap-1.5 text-sm text-over hover:underline underline-offset-4 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
};
