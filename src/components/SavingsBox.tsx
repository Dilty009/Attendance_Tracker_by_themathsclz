import React, { useState } from 'react';
import { PiggyBank, Plus, Trash2 } from 'lucide-react';
import { SavingRecord } from '../types';
import { formatReadableDate } from '../utils/dates';
import { formatMonthEnglish } from '../utils/whatsapp';

const sumOf = (entries: SavingRecord[]) => entries.reduce((sum, e) => sum + e.amount, 0);

interface CardProps {
  month: string;
  saved: number;
  children: React.ReactNode;
}

const SavingsCard: React.FC<CardProps> = ({ month, saved, children }) => (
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
    {children}
  </section>
);

interface EntriesProps {
  entries: SavingRecord[];
  label: (entry: SavingRecord) => string;
  onRemove: (id: string) => Promise<boolean>;
}

/** Saved amounts, each with a remove button that asks once more before removing. */
const SavingEntries: React.FC<EntriesProps> = ({ entries, label, onRemove }) => {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    <ul className="divide-y divide-slate-100">
      {entries.map((entry) => (
        <li key={entry.id} className="flex items-center justify-between gap-3 py-1.5">
          <span className="text-xs text-slate-500">{label(entry)}</span>
          <span className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-slate-900 whitespace-nowrap tabular-nums">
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
  );
};

interface FormProps {
  /** The most that can still be saved. */
  left: number;
  /** Where the money comes from, e.g. "this month's income". */
  source: string;
  onAdd: (amount: number) => Promise<boolean>;
  onClose: () => void;
}

const SavingForm: React.FC<FormProps> = ({ left, source, onAdd, onClose }) => {
  const [amountText, setAmountText] = useState('');
  const [busy, setBusy] = useState(false);
  const amount = Math.round(Number(amountText) || 0);
  const tooMuch = amount > left;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || amount <= 0 || tooMuch) return;
    setBusy(true);
    const ok = await onAdd(amount);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <form onSubmit={handleSubmit}>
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
        placeholder="e.g. 500"
        aria-describedby="saving-hint"
        aria-invalid={tooMuch}
        className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-surface focus:border-blue-500 outline-none text-base font-bold"
      />
      <p
        id="saving-hint"
        className={`text-[11px] mt-1 ${tooMuch ? 'text-red-600 font-semibold' : 'text-slate-500'}`}
      >
        {tooMuch ? 'Too much. ' : ''}You can save up to Rs. {left.toLocaleString()} from {source}.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onClose}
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
  );
};

interface MonthlySavingsBoxProps {
  month: string;
  /** The teacher's income from this section in this month, after the institute's share. */
  income: number;
  /** What was saved from this section in this month. */
  entries: SavingRecord[];
  onAdd: (amount: number) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
}

/** Institutes, paid by the month: savings come out of the whole month's income. */
export const MonthlySavingsBox: React.FC<MonthlySavingsBoxProps> = ({
  month,
  income,
  entries,
  onAdd,
  onRemove,
}) => {
  const [adding, setAdding] = useState(false);
  const saved = sumOf(entries);
  const left = Math.max(0, income - saved);

  return (
    <SavingsCard month={month} saved={saved}>
      {entries.length > 0 && (
        <div className="mt-3 border-t border-slate-100">
          <SavingEntries
            entries={entries}
            label={(e) => formatReadableDate(e.saved_at)}
            onRemove={onRemove}
          />
        </div>
      )}
      {adding ? (
        <div className="mt-3 pt-3 border-t border-slate-100">
          <SavingForm
            left={left}
            source="this month's income"
            onAdd={onAdd}
            onClose={() => setAdding(false)}
          />
        </div>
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
    </SavingsCard>
  );
};

interface DailySavingsBoxProps {
  month: string;
  /** Fees collected for each class day (YYYY-MM-DD) in this month. */
  incomeByDay: Map<string, number>;
  /** What was saved in this month: per class day, or from the whole month (YYYY-MM). */
  entries: SavingRecord[];
  onAdd: (day: string, amount: number) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
}

const DAYS_SHOWN = 5;

/** Individual & Group classes, paid by the class day: savings come out of each day's fees. */
export const DailySavingsBox: React.FC<DailySavingsBoxProps> = ({
  month,
  incomeByDay,
  entries,
  onAdd,
  onRemove,
}) => {
  const [addingDay, setAddingDay] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const saved = sumOf(entries);
  const income = [...incomeByDay.values()].reduce((sum, amount) => sum + amount, 0);
  const monthLeft = Math.max(0, income - saved);
  const wholeMonth = entries.filter((e) => e.month.length === 7);
  // A day stays listed while it has savings, even if its payment was removed later.
  const days = [
    ...new Set([
      ...incomeByDay.keys(),
      ...entries.filter((e) => e.month.length === 10).map((e) => e.month),
    ]),
  ].sort((a, b) => b.localeCompare(a));
  const visibleDays = showAll ? days : days.slice(0, DAYS_SHOWN);

  return (
    <SavingsCard month={month} saved={saved}>
      {wholeMonth.length > 0 && (
        <div className="mt-3 border-t border-slate-100">
          <SavingEntries entries={wholeMonth} label={() => 'From the whole month'} onRemove={onRemove} />
        </div>
      )}
      {days.length === 0 ? (
        <p className="mt-3 text-[11px] text-slate-500">
          Each class day appears here once its fee is collected.
        </p>
      ) : (
        <ul className="mt-3 border-t border-slate-100 divide-y divide-slate-100">
          {visibleDays.map((day) => {
            const dayIncome = incomeByDay.get(day) ?? 0;
            const dayEntries = entries.filter((e) => e.month === day);
            const left = Math.max(0, Math.min(dayIncome - sumOf(dayEntries), monthLeft));
            const label = formatReadableDate(day);
            return (
              <li key={day} className="py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">{label}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      Fees collected Rs. {dayIncome.toLocaleString()}
                    </div>
                  </div>
                  {left > 0 && addingDay !== day && (
                    <button
                      type="button"
                      onClick={() => setAddingDay(day)}
                      aria-label={`Add to savings from ${label}`}
                      className="h-10 shrink-0 px-3 rounded-xl bg-red-50 text-red-700 hover:bg-red-100 font-bold text-xs flex items-center gap-1"
                    >
                      <Plus className="w-4 h-4" />
                      Save
                    </button>
                  )}
                </div>
                {dayEntries.length > 0 && (
                  <SavingEntries entries={dayEntries} label={() => 'Saved'} onRemove={onRemove} />
                )}
                {addingDay === day && (
                  <div className="mt-3">
                    <SavingForm
                      left={left}
                      source="this day's fees"
                      onAdd={(amount) => onAdd(day, amount)}
                      onClose={() => setAddingDay(null)}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {days.length > DAYS_SHOWN && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="mt-1 w-full py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
        >
          {showAll ? 'Show fewer days' : `Show all ${days.length} days`}
        </button>
      )}
    </SavingsCard>
  );
};
