import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Wallet } from 'lucide-react';
import { AttendanceRecord, ClassGroup, PaymentRecord, SavingRecord, Student, Town } from '../types';
import {
  INSTITUTE_FEE_PERCENT,
  SECTIONS,
  classTitle,
  expectedFeeFor,
  isPrivateClass,
  isWaived,
  privateMonthDays,
  teacherShare,
} from '../utils/classes';
import { getCurrentMonthISO, shiftMonth } from '../utils/dates';
import { formatMonthEnglish } from '../utils/whatsapp';
import { DailySavingsBox, MonthlySavingsBox } from './SavingsBox';

interface IncomeViewProps {
  town: Town;
  classes: ClassGroup[];
  students: Student[];
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  savings: SavingRecord[];
  onAddSaving: (town: Town, month: string, amount: number) => Promise<boolean>;
  onRemoveSaving: (id: string) => Promise<boolean>;
  onBack: () => void;
  backLabel: string;
  /** Opens the class in Fees, on the month shown here. */
  onOpenFees: (classId: string, month: string) => void;
}

type Filter = 'all' | 'unpaid' | 'paid';

interface Row {
  student: Student;
  /** 'none' = nothing to pay this month (free card, did not attend, or no class days yet). */
  status: 'paid' | 'unpaid' | 'none';
  paid: number;
  due: number;
  detail: string;
}

function monthRow(
  s: Student,
  cls: ClassGroup,
  month: string,
  attendance: AttendanceRecord[],
  payments: PaymentRecord[]
): Row {
  const isFree = s.fee_type === 'free';

  if (isPrivateClass(cls)) {
    const info = privateMonthDays(s, cls, month, attendance, payments);
    const due = isFree ? 0 : info.due;
    const paidDays = info.days.filter((d) => d.payment).length;
    const status = due > 0 ? 'unpaid' : paidDays > 0 ? 'paid' : 'none';
    const detail =
      isFree && paidDays === 0
        ? 'Free Card'
        : info.days.length === 0
          ? 'No class days this month'
          : `${paidDays} of ${info.days.length} class days paid`;
    return { student: s, status, paid: info.paid, due, detail };
  }

  const payment = payments.find((p) => p.student_id === s.id && p.month === month);
  if (isWaived(payment)) {
    return { student: s, status: 'none', paid: 0, due: 0, detail: 'No fee · Did not attend' };
  }
  if (payment) {
    return {
      student: s,
      status: 'paid',
      paid: payment.amount,
      due: 0,
      detail: `Paid on ${payment.paid_at}`,
    };
  }
  if (isFree) return { student: s, status: 'none', paid: 0, due: 0, detail: 'Free Card' };
  return {
    student: s,
    status: 'unpaid',
    paid: 0,
    due: expectedFeeFor(s, cls, month, attendance),
    detail: s.fee_type === 'half' ? 'Not paid · Half Card' : 'Not paid',
  };
}

/** Everyone in one institute (or Individual & Group): who has paid and who hasn't, by month. */
export const IncomeView: React.FC<IncomeViewProps> = ({
  town,
  classes,
  students,
  attendance,
  payments,
  savings,
  onAddSaving,
  onRemoveSaving,
  onBack,
  backLabel,
  onOpenFees,
}) => {
  const [month, setMonth] = useState(getCurrentMonthISO());
  const [filter, setFilter] = useState<Filter>('all');
  const section = SECTIONS[town];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const groups = useMemo(
    () =>
      classes
        .filter((c) => c.town === town)
        .sort((a, b) => a.grade - b.grade || classTitle(a).localeCompare(classTitle(b)))
        .map((cls) => ({
          cls,
          rows: students
            .filter((s) => s.class_id === cls.id)
            .map((s) => monthRow(s, cls, month, attendance, payments)),
        }))
        .filter((g) => g.rows.length > 0),
    [classes, students, attendance, payments, town, month]
  );

  // Same rule as the Home box, so the two always show the same amount.
  const monthPayments = useMemo(() => {
    const ids = new Set(classes.filter((c) => c.town === town).map((c) => c.id));
    return payments.filter((p) => ids.has(p.class_id) && p.month.slice(0, 7) === month);
  }, [classes, payments, town, month]);
  const collected = monthPayments.reduce((sum, p) => sum + p.amount, 0);

  const monthSavings = savings.filter((s) => s.town === town && s.month.slice(0, 7) === month);
  const incomeByDay = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const p of monthPayments) {
      if (p.month.length === 10 && p.amount > 0) {
        byDay.set(p.month, (byDay.get(p.month) ?? 0) + p.amount);
      }
    }
    return byDay;
  }, [monthPayments]);

  const feePercent = INSTITUTE_FEE_PERCENT[town];
  const myIncome = teacherShare(town, collected);

  const rows = groups.flatMap((g) => g.rows);
  const pending = rows.reduce((sum, r) => sum + r.due, 0);
  const counts: Record<Filter, number> = {
    all: rows.length,
    unpaid: rows.filter((r) => r.status === 'unpaid').length,
    paid: rows.filter((r) => r.status === 'paid').length,
  };
  const visible = groups
    .map((g) => ({ ...g, rows: g.rows.filter((r) => filter === 'all' || r.status === filter) }))
    .filter((g) => g.rows.length > 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          className="h-10 w-10 shrink-0 flex items-center justify-center rounded-xl bg-surface border border-slate-200 text-slate-700 active:scale-95"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold text-slate-900 truncate">{section.title}</h2>
          <p className="text-xs text-slate-500">{section.subtitle}</p>
        </div>
      </div>

      {/* Month picker */}
      <div className="bg-surface rounded-2xl border border-slate-200 px-3 py-2.5 flex items-center justify-between shadow-xs">
        <button
          type="button"
          onClick={() => setMonth((m) => shiftMonth(m, -1))}
          aria-label="Previous month"
          className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-95"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="text-sm font-bold text-slate-900">{formatMonthEnglish(month)}</div>
        <button
          type="button"
          onClick={() => setMonth((m) => shiftMonth(m, 1))}
          aria-label="Next month"
          className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-95"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 md:gap-4">
        <div className="bg-emerald-50 border border-emerald-200/70 rounded-2xl p-3.5">
          <div className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
            Collected
          </div>
          <div className="text-lg font-extrabold text-emerald-800 mt-0.5">
            Rs. {collected.toLocaleString()}
          </div>
        </div>
        <div className="bg-amber-50 border border-amber-200/70 rounded-2xl p-3.5">
          <div className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider">
            Pending
          </div>
          <div className="text-lg font-extrabold text-amber-800 mt-0.5">
            Rs. {pending.toLocaleString()}
          </div>
        </div>
      </div>

      {feePercent > 0 && (
        <div className="bg-surface rounded-2xl border border-slate-200 p-3.5 shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900">My Income</div>
            <div className="text-[11px] text-slate-500">
              After {feePercent}% institute fee (Rs. {(collected - myIncome).toLocaleString()})
            </div>
          </div>
          <div className="text-lg font-extrabold text-slate-900 whitespace-nowrap tabular-nums">
            Rs. {myIncome.toLocaleString()}
          </div>
        </div>
      )}

      {town === 'Private' ? (
        <DailySavingsBox
          key={month}
          month={month}
          incomeByDay={incomeByDay}
          entries={monthSavings}
          onAdd={(day, amount) => onAddSaving(town, day, amount)}
          onRemove={onRemoveSaving}
        />
      ) : (
        <MonthlySavingsBox
          key={month}
          month={month}
          income={myIncome}
          entries={monthSavings}
          onAdd={(amount) => onAddSaving(town, month, amount)}
          onRemove={onRemoveSaving}
        />
      )}

      <div className="flex gap-1.5 bg-slate-200/70 p-1 rounded-xl">
        {(
          [
            { key: 'all', label: 'All' },
            { key: 'unpaid', label: 'Unpaid' },
            { key: 'paid', label: 'Paid' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            aria-pressed={filter === tab.key}
            className={`flex-1 py-2.5 rounded-lg text-xs font-semibold transition ${
              filter === tab.key ? 'bg-surface text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {tab.label} ({counts[tab.key]})
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="bg-surface rounded-2xl border border-dashed border-slate-300 p-8 text-center">
          <Wallet className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No students in this list</p>
        </div>
      ) : (
        visible.map(({ cls, rows: classRows }) => (
          <section
            key={cls.id}
            className="bg-surface rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden"
          >
            <button
              type="button"
              onClick={() => onOpenFees(cls.id, month)}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-slate-50 border-b border-slate-200/80 text-left hover:bg-slate-100 transition"
            >
              <span className="text-sm font-bold text-slate-900 truncate">
                {classTitle(cls)}
                <span className="font-medium text-slate-500"> ({classRows.length})</span>
              </span>
              <span className="flex items-center gap-0.5 text-xs font-semibold text-red-700 shrink-0">
                Open in Fees
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>
            <ul className="divide-y divide-slate-100">
              {classRows.map((r) => (
                <li key={r.student.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {r.student.name}
                    </div>
                    <div className="text-[11px] text-slate-500">{r.detail}</div>
                  </div>
                  <div className="shrink-0 text-right text-sm font-bold tabular-nums">
                    {r.paid > 0 && (
                      <div className="text-emerald-700">Paid Rs. {r.paid.toLocaleString()}</div>
                    )}
                    {r.status === 'unpaid' && (
                      <div className="text-red-600">Due Rs. {r.due.toLocaleString()}</div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
};
