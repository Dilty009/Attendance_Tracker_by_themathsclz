import React, { useState } from 'react';
import { PiggyBank, Plus, Trash2 } from 'lucide-react';
import { SavingRecord } from '../types';
import { formatReadableDate } from '../utils/dates';
import { formatMonthEnglish } from '../utils/whatsapp';

interface SavingsBoxProps {
  month: string;
  /** The teacher's income from this section in this month, after the institute's share. */
  income: number;
  /** What was saved from this section in this month. */
  entries: SavingRecord[];
  onAdd: (amount: number) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
}

/** Puts part of one section's income for a month into savings, in one or more amounts. */
export const SavingsBox: React.FC<SavingsBoxProps> = ({
  month,
  income,
  entries,
  onAdd,
  onRemove,
}) => {
  const [adding, setAdding] = useState(false);
  const [amountText, setAmountText] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const saved = entries.reduce((sum, e) => sum + e.amount, 0);
  const left = Math.max(0, income - saved);
  const amount = Math.round(Number(amountText) || 0);
  const tooMuch = amount > left;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || amount <= 0 || tooMuch) return;
    setBusy(true);
    const ok = await onAdd(amount);
    setBusy(false);
    if (ok) {
      setAmountText('');
      setAdding(false);
    }
  };

  const handleRemove = async (id: string) => {
    if (busy) return;
    if (confirmId !== id) {
      setConfirmId(id);
      return;
    }
    setBusy(true);
    await onRemove(id);
    setBusy(false);
    setConfirmId(null);
  };

  return (
    <section className="bg-surface rounded-2xl border border-slate-200 p-3.5 shadow-xs">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-9 w-9 shrink-0 rounded-xl bg-red-50 text-red-700 flex items-center justify-center">
            <PiggyBank className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">Savings</h3>
            <p className="text-[11px] text-slate-500">From {formatMonthEnglish(month)} income</p>
          </div>
        </div>
        <div className="text-lg font-extrabold text-slate-900 whitespace-nowrap tabular-nums">
          Rs. {saved.toLocaleString()}
        </div>
      </div>

      {entries.length > 0 && (
        <ul className="mt-3 border-t border-slate-100 divide-y divide-slate-100">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between gap-3 py-1.5">
              <span className="text-xs text-slate-500">{formatReadableDate(entry.saved_at)}</span>
              <span className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-slate-900 tabular-nums">
                  Rs. {entry.amount.toLocaleString()}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRemove(entry.id)}
                  aria-label={
                    confirmId === entry.id
                      ? `Confirm removing Rs. ${entry.amount} from savings`
                      : `Remove Rs. ${entry.amount} from savings`
                  }
                  className={`h-10 min-w-10 px-2 flex items-center justify-center gap-1 rounded-xl text-xs font-bold disabled:opacity-50 ${
                    confirmId === entry.id
                      ? 'bg-red-600 text-white'
                      : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  {confirmId === entry.id && 'Remove?'}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <form onSubmit={handleSubmit} className="mt-3 pt-3 border-t border-slate-100">
          <label htmlFor="saving-amount" className="block text-xs font-semibold text-slate-600 mb-1.5">
            Amount to save (Rs.)
          </label>
          <input
            id="saving-amount"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            autoFocus
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            placeholder="e.g. 2000"
            aria-describedby="saving-hint"
            aria-invalid={tooMuch}
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-surface focus:border-blue-500 outline-none text-base font-bold"
          />
          <p
            id="saving-hint"
            className={`text-[11px] mt-1 ${tooMuch ? 'text-red-600 font-semibold' : 'text-slate-500'}`}
          >
            {tooMuch ? 'Too much. ' : ''}You can save up to Rs. {left.toLocaleString()} from this
            month's income.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                setAmountText('');
              }}
              className="py-3 rounded-xl border border-slate-200 text-slate-700 font-bold text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || amount <= 0 || tooMuch}
              className="py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      ) : left > 0 ? (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-3 w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          Add to Savings
        </button>
      ) : (
        <p className="mt-3 text-[11px] text-slate-500">
          {saved > 0
            ? "All of this month's income is in savings."
            : 'You can add savings once fees are collected for this month.'}
        </p>
      )}
    </section>
  );
};
