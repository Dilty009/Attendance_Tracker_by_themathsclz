import React, { useEffect, useMemo } from 'react';
import { ArrowLeft, ChevronRight, PiggyBank } from 'lucide-react';
import { SavingRecord, Town } from '../types';
import { SECTIONS, SECTION_ORDER } from '../utils/classes';
import { formatMonthEnglish } from '../utils/whatsapp';

interface SavingsViewProps {
  savings: SavingRecord[];
  onBack: () => void;
  /** Opens the section's page, where savings are added and removed. */
  onOpenSection: (town: Town) => void;
}

type TownTotals = Record<Town, number>;

function totalsByTown(savings: SavingRecord[]): TownTotals {
  const totals: TownTotals = { 'Ja-Ela': 0, Welipillewa: 0, Private: 0 };
  for (const s of savings) totals[s.town] += s.amount;
  return totals;
}

const sumOf = (totals: TownTotals) => SECTION_ORDER.reduce((sum, town) => sum + totals[town], 0);

/** How much was saved from each institute's income: in total, and month by month. */
export const SavingsView: React.FC<SavingsViewProps> = ({ savings, onBack, onOpenSection }) => {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const totals = useMemo(() => totalsByTown(savings), [savings]);
  const months = useMemo(
    () =>
      [...new Set(savings.map((s) => s.month.slice(0, 7)))]
        .sort((a, b) => b.localeCompare(a))
        .map((month) => ({ month, totals: totalsByTown(savings.filter((s) => s.month.slice(0, 7) === month)) })),
    [savings]
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Home"
          className="h-10 w-10 shrink-0 flex items-center justify-center rounded-xl bg-surface border border-slate-200 text-slate-700 active:scale-95"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold text-slate-900">Total Savings</h2>
          <p className="text-xs text-slate-500">All months</p>
        </div>
      </div>

      <section className="bg-surface rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-4 py-4 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
          <span className="text-lg text-red-600">Rs.</span> {sumOf(totals).toLocaleString()}
        </div>
        <ul className="border-t border-slate-200/80 divide-y divide-slate-100">
          {SECTION_ORDER.map((town) => (
            <li key={town}>
              <button
                type="button"
                onClick={() => onOpenSection(town)}
                className="w-full min-h-14 flex items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50 transition"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-slate-900">{SECTIONS[town].title}</span>
                  <span className="block text-[11px] text-slate-500">{SECTIONS[town].subtitle}</span>
                </span>
                <span className="flex items-center gap-1 text-sm font-bold text-slate-900 whitespace-nowrap tabular-nums">
                  Rs. {totals[town].toLocaleString()}
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {months.length === 0 ? (
        <div className="bg-surface rounded-2xl border border-dashed border-slate-300 p-8 text-center">
          <PiggyBank className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No savings yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Open an institute above and tap Add to Savings.
          </p>
        </div>
      ) : (
        <>
          <h3 className="text-sm font-bold text-slate-900 pt-1">By month</h3>
          {months.map(({ month, totals: monthTotals }) => (
            <section
              key={month}
              className="bg-surface rounded-2xl border border-slate-200/80 shadow-xs px-4 py-3"
            >
              <div className="flex items-center justify-between gap-3 text-sm font-bold text-slate-900">
                <span>{formatMonthEnglish(month)}</span>
                <span className="whitespace-nowrap tabular-nums">
                  Rs. {sumOf(monthTotals).toLocaleString()}
                </span>
              </div>
              <ul className="mt-2 space-y-1">
                {SECTION_ORDER.filter((town) => monthTotals[town] > 0).map((town) => (
                  <li key={town} className="flex items-center justify-between gap-3 text-xs text-slate-600">
                    <span>{SECTIONS[town].title}</span>
                    <span className="whitespace-nowrap tabular-nums">
                      Rs. {monthTotals[town].toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
};
