import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  MessageCircle,
  RotateCcw,
  UserX,
  Wallet,
  X,
} from 'lucide-react';
import {
  ClassDay,
  WAIVED_PAYMENT,
  expectedFeeFor,
  isPrivateClass,
  isWaived,
  privateMonthDays,
} from '../utils/classes';
import { AttendanceRecord, ClassGroup, FeeType, PaymentRecord, Student, Town } from '../types';
import { getCurrentMonthISO, shiftMonth } from '../utils/dates';
import { cardCode } from '../utils/people';
import {
  buildDayReminderMessage,
  buildFeeReminderMessage,
  formatMonthEnglish,
  openWhatsApp,
  parentPhone,
} from '../utils/whatsapp';
import { dayReceipt, monthReceipt, Receipt } from '../utils/receipt';
import { ClassSelector } from './ClassSelector';
import { ReceiptModal } from './ReceiptModal';

interface PaymentsViewProps {
  classes: ClassGroup[];
  students: Student[];
  payments: PaymentRecord[];
  attendance: AttendanceRecord[];
  selectedTown: Town;
  onSelectTown: (town: Town) => void;
  selectedClassId: string;
  onSelectClassId: (classId: string) => void;
  onRecordPayment: (
    studentId: string,
    classId: string,
    month: string,
    amount: number,
    cardType: FeeType,
    note?: string
  ) => Promise<void>;
  onRemovePayment: (studentId: string, month: string) => Promise<void>;
  onAddPrivateClass: () => void;
  onEditPrivateClass: (classId: string) => void;
  /** Month to start on; the current month when omitted. */
  initialMonth?: string;
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({
  classes,
  students,
  payments,
  attendance,
  selectedTown,
  onSelectTown,
  selectedClassId,
  onSelectClassId,
  onRecordPayment,
  onRemovePayment,
  onAddPrivateClass,
  onEditPrivateClass,
  initialMonth,
}) => {
  const [month, setMonth] = useState<string>(initialMonth ?? getCurrentMonthISO());
  const [filter, setFilter] = useState<'all' | 'unpaid' | 'paid' | 'waived'>('all');
  const [openReceipt, setOpenReceipt] = useState<{ student: Student; receipt: Receipt } | null>(null);
  const [payingStudent, setPayingStudent] = useState<Student | null>(null);
  const [payCardType, setPayCardType] = useState<FeeType>('full');
  const [payAmount, setPayAmount] = useState<string>('');
  const [payNote, setPayNote] = useState<string>('');

  const feeFor = (s: Student, type: FeeType = s.fee_type) =>
    expectedFeeFor({ ...s, fee_type: type }, currentClass, month, attendance);

  const currentClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) ?? classes[0],
    [classes, selectedClassId]
  );

  const studentCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of students) map[s.class_id] = (map[s.class_id] ?? 0) + 1;
    return map;
  }, [students]);

  const classStudents = useMemo(
    () => students.filter((s) => s.class_id === selectedClassId),
    [students, selectedClassId]
  );

  const isPrivate = isPrivateClass(currentClass);

  // Individual & Group classes: each class day is paid separately.
  const dayInfo = useMemo(() => {
    const map = new Map<string, ReturnType<typeof privateMonthDays>>();
    if (!isPrivate || !currentClass) return map;
    for (const s of classStudents) {
      map.set(s.id, privateMonthDays(s, currentClass, month, attendance, payments));
    }
    return map;
  }, [isPrivate, currentClass, classStudents, month, attendance, payments]);

  const isSettled = (s: Student): boolean => {
    if (s.fee_type === 'free') return true;
    if (isPrivate) return (dayInfo.get(s.id)?.due ?? 0) === 0;
    return paymentByStudent.has(s.id);
  };

  const paymentByStudent = useMemo(() => {
    const map = new Map<string, PaymentRecord>();
    for (const p of payments) {
      if (p.month === month) map.set(p.student_id, p);
    }
    return map;
  }, [payments, month]);

  const stats = useMemo(() => {
    let collected = 0;
    let pending = 0;
    let paidCount = 0;
    let waivedCount = 0;
    for (const s of classStudents) {
      if (isPrivate) {
        const info = dayInfo.get(s.id);
        collected += info?.paid ?? 0;
        pending += s.fee_type === 'free' ? 0 : info?.due ?? 0;
        if (isSettled(s)) paidCount++;
        continue;
      }
      const rec = paymentByStudent.get(s.id);
      if (isWaived(rec)) {
        waivedCount++;
      } else if (rec) {
        collected += rec.amount;
        paidCount++;
      } else if (s.fee_type === 'free') {
        paidCount++;
      } else {
        pending += feeFor(s);
      }
    }
    return { collected, pending, paidCount, waivedCount, total: classStudents.length };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classStudents, paymentByStudent, currentClass, attendance, month, dayInfo]);

  const visibleStudents = useMemo(() => {
    return classStudents.filter((s) => {
      const isPaid = isSettled(s);
      const waived = isWaived(paymentByStudent.get(s.id));
      if (filter === 'waived') return waived;
      if (filter === 'paid') return isPaid && !waived;
      if (filter === 'unpaid') return !isPaid;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classStudents, paymentByStudent, filter, dayInfo]);

  const openPayModal = (s: Student) => {
    setPayingStudent(s);
    setPayCardType(s.fee_type);
    setPayAmount(String(feeFor(s)));
    setPayNote('');
  };

  const handleCardTypeChange = (type: FeeType) => {
    setPayCardType(type);
    if (payingStudent) setPayAmount(String(feeFor(payingStudent, type)));
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingStudent) return;
    const amt = parseInt(payAmount, 10) || 0;
    await onRecordPayment(
      payingStudent.id,
      payingStudent.class_id,
      month,
      amt,
      payCardType,
      payNote.trim()
    );
    setPayingStudent(null);
  };

  const handleUndoPayment = async (s: Student) => {
    if (window.confirm(`Undo ${formatMonthEnglish(month)} payment for ${s.name}?`)) {
      await onRemovePayment(s.id, month);
    }
  };

  const handleWaive = async (s: Student) => {
    const daysPresent = attendance.filter(
      (a) => a.student_id === s.id && a.status === 'present' && a.date.startsWith(month)
    ).length;
    const cameNote =
      daysPresent > 0
        ? `\n\nNote: ${s.name} was marked present on ${daysPresent} ${daysPresent === 1 ? 'day' : 'days'} this month.`
        : '';
    if (
      window.confirm(
        `No fee from ${s.name} for ${formatMonthEnglish(month)}? It will no longer count as pending. You can undo this.${cameNote}`
      )
    ) {
      const { amount, note } = WAIVED_PAYMENT;
      await onRecordPayment(s.id, s.class_id, month, amount, s.fee_type, note);
    }
  };

  const handleSendReceipt = (s: Student, rec: PaymentRecord) => {
    setOpenReceipt({ student: s, receipt: monthReceipt(s, currentClass, rec) });
  };

  // ---- Per-day payments (Individual & Group) ----
  const payDays = async (s: Student, days: ClassDay[]) => {
    for (const d of days) {
      await onRecordPayment(s.id, s.class_id, d.date, d.fee, s.fee_type);
    }
  };

  const undoDay = async (s: Student, d: ClassDay) => {
    if (window.confirm(`Undo the ${d.date} payment for ${s.name}?`)) {
      await onRemovePayment(s.id, d.date);
    }
  };

  const sendDayReceipt = (s: Student, days: ClassDay[]) => {
    const paid = days.flatMap((d) => (d.payment ? [d.payment] : []));
    setOpenReceipt({ student: s, receipt: dayReceipt(s, currentClass, month, paid) });
  };

  const sendDayReminder = (s: Student, unpaid: ClassDay[]) => {
    const amount = unpaid.reduce((sum, d) => sum + d.fee, 0);
    openWhatsApp(
      parentPhone(s),
      buildDayReminderMessage(s, currentClass, unpaid.map((d) => d.date), amount)
    );
  };

  const handleSendReminder = (s: Student) => {
    const expected = feeFor(s);
    const msg = buildFeeReminderMessage(s, currentClass, month, expected);
    openWhatsApp(parentPhone(s), msg);
  };

  // Nothing to show yet in this section (e.g. no Individual & Group classes)
  if (!classes.some((c) => c.town === selectedTown) || currentClass?.town !== selectedTown) {
    return (
      <div className="space-y-4">
      <ClassSelector
        classes={classes}
        selectedTown={selectedTown}
        onSelectTown={onSelectTown}
        selectedClassId={selectedClassId}
        onSelectClassId={onSelectClassId}
        studentCounts={studentCounts}
        onAddPrivateClass={onAddPrivateClass}
        onEditPrivateClass={onEditPrivateClass}
      />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ClassSelector
        classes={classes}
        selectedTown={selectedTown}
        onSelectTown={onSelectTown}
        selectedClassId={selectedClassId}
        onSelectClassId={onSelectClassId}
        studentCounts={studentCounts}
        onAddPrivateClass={onAddPrivateClass}
        onEditPrivateClass={onEditPrivateClass}
      />

      {/* Month Picker */}
      <div className="bg-surface rounded-2xl border border-slate-200 px-3 py-2.5 flex items-center justify-between shadow-xs">
        <button
          type="button"
          onClick={() => setMonth((m) => shiftMonth(m, -1))}
          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-95"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="text-center">
          <div className="text-sm font-bold text-slate-900">{formatMonthEnglish(month)}</div>
          <div className="text-[11px] text-slate-500">
            {stats.paidCount + stats.waivedCount} / {stats.total} settled
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMonth((m) => shiftMonth(m, 1))}
          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-95"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Collection Summary */}
      <div className="grid grid-cols-2 gap-2.5 md:gap-4">
        <div className="bg-emerald-50 border border-emerald-200/70 rounded-2xl p-3.5">
          <div className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
            Collected
          </div>
          <div className="text-lg font-extrabold text-emerald-800 mt-0.5">
            Rs. {stats.collected.toLocaleString()}
          </div>
        </div>
        <div className="bg-amber-50 border border-amber-200/70 rounded-2xl p-3.5">
          <div className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider">
            Pending
          </div>
          <div className="text-lg font-extrabold text-amber-800 mt-0.5">
            Rs. {stats.pending.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex gap-1.5 bg-slate-200/70 p-1 rounded-xl">
        {(
          [
            { key: 'all', label: `All (${classStudents.length})` },
            {
              key: 'unpaid',
              label: `Unpaid (${stats.total - stats.paidCount - stats.waivedCount})`,
            },
            { key: 'paid', label: `Paid (${stats.paidCount})` },
            ...(stats.waivedCount > 0 || filter === 'waived'
              ? [{ key: 'waived', label: `No fee (${stats.waivedCount})` } as const]
              : []),
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
              filter === tab.key ? 'bg-surface text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Payment List */}
      {visibleStudents.length === 0 ? (
        <div className="bg-surface rounded-2xl border border-dashed border-slate-300 p-8 text-center">
          <Wallet className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No students in this list</p>
        </div>
      ) : (
        <div className="grid gap-2.5 md:grid-cols-2">
          {visibleStudents.map((s) => {
            if (isPrivate) {
              const info = dayInfo.get(s.id);
              if (!info) return null;
              return (
                <PrivateDaysCard
                  key={s.id}
                  student={s}
                  info={info}
                  onPayDays={(days) => payDays(s, days)}
                  onUndoDay={(d) => undoDay(s, d)}
                  onReceipt={() => sendDayReceipt(s, info.days)}
                  onReminder={() => sendDayReminder(s, info.unpaid)}
                />
              );
            }
            const rec = paymentByStudent.get(s.id);
            const waived = isWaived(rec);
            const isFree = s.fee_type === 'free';
            const expected = feeFor(s);

            return (
              <div
                key={s.id}
                className={`rounded-2xl border p-3.5 shadow-xs ${
                  waived
                    ? 'bg-slate-50 border-slate-200'
                    : rec || isFree
                    ? 'bg-emerald-50/50 border-emerald-200'
                    : 'bg-surface border-slate-200/80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 text-sm truncate">{s.name}</span>
                      {s.fee_type === 'half' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          Half Card
                        </span>
                      )}
                      {isFree && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                          Free Card
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      <span className="font-mono text-slate-600">{cardCode(s)}</span>
                      {' · '}
                      {waived ? (
                        <span className="text-slate-600 font-semibold">
                          No fee this month · Did not attend
                        </span>
                      ) : rec ? (
                        <span className="text-emerald-700 font-semibold">
                          Paid Rs. {rec.amount.toLocaleString()} on {rec.paid_at}
                        </span>
                      ) : isFree ? (
                        <span className="text-purple-700 font-semibold">Exempt (Free Card)</span>
                      ) : (
                        <span className="text-red-600 font-semibold">
                          Due: Rs. {expected.toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>

                  {rec && !waived ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : null}
                </div>

                {/* Action Row */}
                <div className="mt-3 pt-2.5 border-t border-slate-200/60 flex items-center gap-2">
                  {waived ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openPayModal(s)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-surface hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold active:scale-95 transition"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Mark Paid</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemovePayment(s.id, month)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold active:scale-95 transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Undo No Fee</span>
                      </button>
                    </>
                  ) : rec ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSendReceipt(s, rec)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-contrast text-on-contrast text-xs font-semibold active:scale-95 transition"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp Receipt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUndoPayment(s)}
                        className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Undo</span>
                      </button>
                    </>
                  ) : isFree ? (
                    <span className="text-xs text-purple-700 font-medium">
                      No payment required for Free Card
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => openPayModal(s)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold active:scale-95 transition"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Mark Paid</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendReminder(s)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-surface hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold active:scale-95 transition"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Fee Reminder</span>
                      </button>
                    </>
                  )}
                </div>
                {!rec && !isFree && (
                  <button
                    type="button"
                    onClick={() => handleWaive(s)}
                    className="mt-2 w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold active:scale-95 transition"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>Didn't attend · No fee this month</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {openReceipt && (
        <ReceiptModal
          student={openReceipt.student}
          receipt={openReceipt.receipt}
          onClose={() => setOpenReceipt(null)}
        />
      )}

      {/* Record Payment Modal */}
      {payingStudent && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-surface rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden safe-bottom">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900">Record Fee Payment</h3>
                <p className="text-xs text-slate-500">
                  {payingStudent.name} · {formatMonthEnglish(month)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingStudent(null)}
                className="p-2 rounded-full bg-slate-100 text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPayment} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Card Type
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: 'full', label: 'Full Fee' },
                      { value: 'half', label: 'Half Card' },
                      { value: 'free', label: 'Free Card' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleCardTypeChange(opt.value)}
                      className={`py-2.5 rounded-xl border text-xs font-semibold transition ${
                        payCardType === opt.value
                          ? 'bg-contrast border-contrast text-on-contrast'
                          : 'bg-surface border-slate-200 text-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Amount (Rs.)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-lg font-bold text-slate-900 outline-none focus:bg-surface focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="e.g., Paid via bank transfer"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:bg-surface focus:border-blue-500"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm shadow-md transition"
              >
                Confirm Payment (Rs. {(parseInt(payAmount, 10) || 0).toLocaleString()})
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

function formatDay(date: string): string {
  const d = new Date(`${date}T00:00:00`);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** Individual & Group student: each class day this month, paid or not. */
const PrivateDaysCard: React.FC<{
  student: Student;
  info: ReturnType<typeof privateMonthDays>;
  onPayDays: (days: ClassDay[]) => Promise<void>;
  onUndoDay: (day: ClassDay) => Promise<void>;
  onReceipt: () => void;
  onReminder: () => void;
}> = ({ student: s, info, onPayDays, onUndoDay, onReceipt, onReminder }) => {
  const isFree = s.fee_type === 'free';
  const settled = isFree || info.due === 0;
  const paidDays = info.days.filter((d) => d.payment);

  return (
    <div
      className={`rounded-2xl border p-3.5 shadow-xs ${
        settled && info.days.length > 0
          ? 'bg-emerald-50/50 border-emerald-200'
          : 'bg-surface border-slate-200/80'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-slate-900 text-sm truncate">{s.name}</span>
            {s.fee_type === 'half' && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                Half Card
              </span>
            )}
            {isFree && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                Free Card
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            <span className="font-mono text-slate-600">{cardCode(s)}</span>
            {' · '}
            {info.days.length === 0 ? (
              <span>No class days this month</span>
            ) : isFree ? (
              <span className="text-purple-700 font-semibold">Exempt (Free Card)</span>
            ) : info.due > 0 ? (
              <span className="text-red-600 font-semibold">
                Due: Rs. {info.due.toLocaleString()}
              </span>
            ) : (
              <span className="text-emerald-700 font-semibold">All class days paid</span>
            )}
          </div>
          {info.days.length > 0 && (
            <div className="text-[11px] text-slate-500 mt-0.5">
              {info.days.length} {info.days.length === 1 ? 'class day' : 'class days'} · Paid Rs.{' '}
              {info.paid.toLocaleString()}
            </div>
          )}
        </div>
        {settled && info.days.length > 0 && (
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        )}
      </div>

      {info.days.length > 0 && !isFree && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {info.days.map((d) => (
            <button
              key={d.date}
              type="button"
              onClick={() => (d.payment ? onUndoDay(d) : onPayDays([d]))}
              title={d.payment ? 'Paid · tap to undo' : 'Tap to mark this day paid'}
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1 transition active:scale-95 ${
                d.payment
                  ? 'bg-emerald-100 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
              }`}
            >
              {d.payment ? <CheckCircle2 className="w-3.5 h-3.5" /> : <CreditCard className="w-3.5 h-3.5" />}
              <span>{formatDay(d.date)}</span>
              <span className="opacity-70">
                Rs. {(d.payment?.amount ?? d.fee).toLocaleString()}
              </span>
            </button>
          ))}
        </div>
      )}

      {info.days.length > 0 && !isFree && (
        <div className="mt-3 pt-2.5 border-t border-slate-200/60 flex items-center gap-2">
          {info.unpaid.length > 0 ? (
            <>
              <button
                type="button"
                onClick={() => onPayDays(info.unpaid)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold active:scale-95 transition"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>
                  {info.unpaid.length === 1 ? 'Mark Paid' : `Mark all ${info.unpaid.length} paid`} (Rs.{' '}
                  {info.due.toLocaleString()})
                </span>
              </button>
              <button
                type="button"
                onClick={onReminder}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-surface hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold active:scale-95 transition"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Fee Reminder</span>
              </button>
            </>
          ) : (
            paidDays.length > 0 && (
              <button
                type="button"
                onClick={onReceipt}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-contrast text-on-contrast text-xs font-semibold active:scale-95 transition"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp Receipt</span>
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
};
