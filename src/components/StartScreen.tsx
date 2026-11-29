import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  formatMinor,
  getCurrencyInfo,
  parseInputToMinor,
  SUPPORTED_CURRENCIES,
} from '../lib/money';
import type { OfflineReadiness } from '../hooks/useOfflineStatus';

interface StartScreenProps {
  currencyCode: string;
  historyCount: number;
  offlineReadiness: OfflineReadiness;
  isOnline: boolean;
  onCurrencyChange: (code: string) => void;
  onStartTrip: (budgetMinor: number, currencyCode: string) => void;
  onOpenHistory: () => void;
}

export const StartScreen: React.FC<StartScreenProps> = ({
  currencyCode,
  historyCount,
  offlineReadiness,
  isOnline,
  onCurrencyChange,
  onStartTrip,
  onOpenHistory,
}) => {
  const [rawBudget, setRawBudget] = useState('');
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const currency = getCurrencyInfo(currencyCode);
  const parsedMinor = parseInputToMinor(rawBudget, currencyCode);
  const canStart = parsedMinor !== null && parsedMinor > 0;

  useEffect(() => {
    // Focus numeric input gently on mount when currency picker isn't open
    if (!currencyOpen) {
      inputRef.current?.focus();
    }
  }, [currencyOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canStart || parsedMinor === null) return;
    onStartTrip(parsedMinor, currencyCode);
  };

  return (
    <div className="min-h-dvh flex flex-col max-w-[440px] mx-auto px-4 pt-safe pb-safe">
      <header className="pt-4 pb-6 flex items-baseline justify-between border-b border-dashed border-border">
        <h1 className="text-base font-semibold tracking-tight text-foreground">
          Cart Budget
        </h1>
        {!isOnline && (
          <span className="text-xs text-muted">Offline</span>
        )}
      </header>

      <main className="flex-1 flex flex-col justify-center py-10">
        <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
          <div className="flex flex-col gap-2">
            <label
              htmlFor="budget-input"
              className="text-2xl font-semibold leading-snug tracking-tight text-foreground"
            >
              How much are you spending today?
            </label>
          </div>

          <div className="flex items-stretch gap-3 border-b-2 border-foreground pb-2">
            <button
              type="button"
              onClick={() => setCurrencyOpen(true)}
              aria-label={`Change currency, currently ${currency.code}`}
              className="min-h-[48px] px-3 flex items-center gap-1.5 bg-surface border border-border rounded-[6px] text-foreground font-mono text-base font-semibold shrink-0 active:opacity-80"
            >
              <span>{currency.code}</span>
              <ChevronDown className="w-4 h-4 text-muted" strokeWidth={1.75} />
            </button>

            <div className="flex-1 flex items-baseline gap-1 min-w-0">
              <span
                className="font-mono text-2xl text-muted select-none shrink-0"
                aria-hidden="true"
              >
                {currency.symbol}
              </span>
              <input
                ref={inputRef}
                id="budget-input"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                enterKeyHint="go"
                placeholder={currency.exponent === 0 ? '5000' : '100.00'}
                value={rawBudget}
                onChange={(e) => setRawBudget(e.target.value)}
                className="w-full min-w-0 bg-transparent font-mono tabular-nums text-[40px] leading-none font-bold text-foreground placeholder:text-border focus:outline-none"
              />
            </div>
          </div>

          <div className="min-h-[20px] text-sm text-muted font-mono tabular-nums">
            {canStart && parsedMinor !== null
              ? `Trip limit ${formatMinor(parsedMinor, currencyCode)}`
              : 'Enter your spending limit for this trip'}
          </div>

          <button
            type="submit"
            disabled={!canStart}
            className="w-full h-14 rounded-[6px] bg-accent text-on-accent font-semibold text-base tracking-tight transition-opacity duration-150 disabled:opacity-40 active:opacity-85 cursor-pointer disabled:cursor-not-allowed"
          >
            Start trip
          </button>
        </form>
      </main>

      <footer className="pt-4 pb-2 border-t border-dashed border-border flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onOpenHistory}
          className="min-h-[48px] px-1 text-sm font-medium text-foreground underline underline-offset-4 decoration-border hover:decoration-foreground cursor-pointer"
        >
          {historyCount > 0 ? `History · ${historyCount}` : 'History'}
        </button>

        <span className="text-xs text-muted">
          {offlineReadiness === 'ready'
            ? 'Ready offline'
            : offlineReadiness === 'preparing'
              ? 'Getting ready for offline use'
              : 'Local storage active'}
        </span>
      </footer>

      {currencyOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 animate-scrim-enter"
          role="dialog"
          aria-modal="true"
          aria-label="Choose currency"
          onClick={() => setCurrencyOpen(false)}
        >
          <div
            className="w-full max-w-[440px] max-h-[75dvh] flex flex-col bg-background border-t border-border rounded-t-[6px] animate-sheet-enter pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-dashed border-border">
              <h2 className="text-base font-semibold text-foreground">Currency</h2>
              <button
                type="button"
                onClick={() => setCurrencyOpen(false)}
                className="min-h-[48px] px-3 text-sm font-medium text-muted hover:text-foreground cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="overflow-y-auto px-4 divide-y divide-dashed divide-border">
              {SUPPORTED_CURRENCIES.map((item) => {
                const selected = item.code === currencyCode;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => {
                      onCurrencyChange(item.code);
                      setCurrencyOpen(false);
                    }}
                    className={`w-full min-h-[52px] py-2 flex items-center justify-between text-left cursor-pointer ${
                      selected ? 'font-semibold text-foreground' : 'text-foreground'
                    }`}
                  >
                    <div className="flex items-baseline gap-3">
                      <span className="font-mono text-sm font-semibold w-10">
                        {item.code}
                      </span>
                      <span className="text-sm text-muted">{item.name}</span>
                    </div>
                    <span className="font-mono text-sm tabular-nums text-foreground">
                      {item.symbol}
                      {selected ? ' · Active' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
