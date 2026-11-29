import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import {
  computeLineTotalMinor,
  formatMinor,
  getCurrencyInfo,
  minorToInputString,
  parseInputToMinor,
} from '../lib/money';
import type { PriceCandidate } from '../lib/priceParser';
import type { CartItem, ItemSource } from '../lib/types';

export type ItemSheetMode =
  | { kind: 'manual'; notice?: string }
  | { kind: 'scan'; candidates: PriceCandidate[] }
  | { kind: 'edit'; item: CartItem };

interface ItemSheetProps {
  mode: ItemSheetMode;
  currencyCode: string;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    unitPriceMinor: number;
    name: string;
    quantity: number;
    source: ItemSource;
  }) => void;
  onDelete?: (id: string) => void;
}

export const ItemSheet: React.FC<ItemSheetProps> = ({
  mode,
  currencyCode,
  onClose,
  onSave,
  onDelete,
}) => {
  const currency = getCurrencyInfo(currencyCode);

  const initialPrice = (() => {
    if (mode.kind === 'edit') {
      return minorToInputString(mode.item.unitPriceMinor, currencyCode);
    }
    if (mode.kind === 'scan' && mode.candidates.length > 0) {
      return minorToInputString(mode.candidates[0].minorValue, currencyCode);
    }
    return '';
  })();

  const [rawPrice, setRawPrice] = useState(initialPrice);
  const [name, setName] = useState(mode.kind === 'edit' ? mode.item.name : '');
  const [quantity, setQuantity] = useState(mode.kind === 'edit' ? mode.item.quantity : 1);
  const priceInputRef = useRef<HTMLInputElement>(null);

  const candidates = mode.kind === 'scan' ? mode.candidates : [];
  const noScanMatch = mode.kind === 'scan' && candidates.length === 0;
  const noticeMessage =
    mode.kind === 'manual' && mode.notice
      ? mode.notice
      : noScanMatch
        ? 'No price found. Type it below.'
        : null;

  useEffect(() => {
    // Open keypad immediately for manual entry or failed scan
    if (mode.kind === 'manual' || noScanMatch) {
      const id = window.setTimeout(() => {
        priceInputRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(id);
    }
  }, [mode.kind, noScanMatch]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const parsedMinor = parseInputToMinor(rawPrice, currencyCode);
  const canSubmit = parsedMinor !== null && parsedMinor > 0;
  const lineTotal =
    parsedMinor !== null && parsedMinor > 0
      ? computeLineTotalMinor(parsedMinor, quantity)
      : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || parsedMinor === null) return;
    onSave({
      id: mode.kind === 'edit' ? mode.item.id : undefined,
      unitPriceMinor: parsedMinor,
      name: name.trim(),
      quantity,
      source: mode.kind === 'edit' ? mode.item.source : mode.kind === 'scan' ? 'scan' : 'manual',
    });
  };

  const title =
    mode.kind === 'edit'
      ? 'Edit item'
      : mode.kind === 'scan' && candidates.length > 0
        ? 'Confirm price'
        : 'Add item';

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/55 animate-scrim-enter"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] max-h-[92dvh] overflow-y-auto bg-background border-t border-border rounded-t-[6px] animate-sheet-enter pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2 border-b border-dashed border-border">
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[48px] min-w-[48px] -mr-2 flex items-center justify-center text-muted hover:text-foreground cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-4 pt-4 pb-2 flex flex-col gap-5" noValidate>
          {noticeMessage && (
            <p className="text-sm text-foreground bg-surface border border-border rounded-[6px] px-3 py-2.5">
              {noticeMessage}
            </p>
          )}

          {/* Price field */}
          <div className="flex flex-col gap-2">
            <label htmlFor="item-price-input" className="text-xs font-medium text-muted">
              Price
            </label>
            <div className="flex items-baseline gap-2 border-b-2 border-foreground pb-2">
              <span
                className="font-mono text-2xl text-muted select-none shrink-0"
                aria-hidden="true"
              >
                {currency.symbol}
              </span>
              <input
                ref={priceInputRef}
                id="item-price-input"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                enterKeyHint="done"
                placeholder={currency.exponent === 0 ? '250' : '0.00'}
                value={rawPrice}
                onChange={(e) => setRawPrice(e.target.value)}
                className="w-full min-w-0 bg-transparent font-mono tabular-nums text-[36px] leading-none font-bold text-foreground placeholder:text-border focus:outline-none"
              />
            </div>
          </div>

          {/* Candidate chips when OCR detected multiple numbers */}
          {candidates.length > 1 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted">
                Other numbers on tag
              </span>
              <div className="flex flex-wrap gap-2">
                {candidates.map((cand) => {
                  const isSelected = parsedMinor === cand.minorValue;
                  return (
                    <button
                      key={cand.minorValue}
                      type="button"
                      onClick={() =>
                        setRawPrice(minorToInputString(cand.minorValue, currencyCode))
                      }
                      className={`min-h-[48px] px-3.5 rounded-[6px] font-mono tabular-nums text-sm border transition-colors duration-100 cursor-pointer ${
                        isSelected
                          ? 'border-foreground bg-surface text-foreground font-semibold'
                          : 'border-border bg-background text-muted hover:text-foreground'
                      }`}
                    >
                      {cand.formatted}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional item name */}
          <div className="flex flex-col gap-2">
            <label htmlFor="item-name-input" className="text-xs font-medium text-muted">
              Item name (optional)
            </label>
            <input
              id="item-name-input"
              type="text"
              autoComplete="off"
              maxLength={60}
              placeholder="Milk, bread, eggs"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-12 px-3 rounded-[6px] bg-surface border border-border text-base text-foreground placeholder:text-muted/70"
            />
          </div>

          {/* Quantity stepper + live line total */}
          <div className="flex items-center justify-between gap-4 pt-1 border-t border-dashed border-border">
            <div className="flex items-center gap-2 pt-3">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                aria-label="Decrease quantity"
                className="w-12 h-12 rounded-[6px] border border-border bg-surface text-foreground flex items-center justify-center disabled:opacity-40 active:opacity-80 cursor-pointer disabled:cursor-not-allowed"
              >
                <Minus className="w-5 h-5" strokeWidth={1.75} />
              </button>

              <span
                className="w-10 text-center font-mono tabular-nums text-lg font-semibold text-foreground"
                aria-label={`Quantity ${quantity}`}
              >
                {quantity}
              </span>

              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                aria-label="Increase quantity"
                className="w-12 h-12 rounded-[6px] border border-border bg-surface text-foreground flex items-center justify-center active:opacity-80 cursor-pointer"
              >
                <Plus className="w-5 h-5" strokeWidth={1.75} />
              </button>
            </div>

            <div className="pt-3 text-right">
              <div className="text-xs text-muted">Line total</div>
              <div className="font-mono tabular-nums text-xl font-bold text-foreground">
                {formatMinor(lineTotal, currencyCode)}
              </div>
            </div>
          </div>

          {/* Primary action */}
          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full h-14 rounded-[6px] bg-accent text-on-accent font-semibold text-base transition-opacity duration-150 disabled:opacity-40 active:opacity-85 cursor-pointer disabled:cursor-not-allowed"
          >
            {mode.kind === 'edit' ? 'Save changes' : 'Add to cart'}
          </button>

          {/* Delete action in edit mode */}
          {mode.kind === 'edit' && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(mode.item.id)}
              className="w-full min-h-[48px] flex items-center justify-center gap-2 text-sm font-medium text-over hover:underline underline-offset-4 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.75} />
              <span>Remove item</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
