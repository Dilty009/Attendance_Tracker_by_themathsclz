import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarX2,
  Check,
  CheckCircle2,
  MessageCircle,
  QrCode,
  RotateCcw,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { expectedFeeFor, isPrivateClass, isWaived, paymentKeyFor } from '../utils/classes';
import { calculateExpectedFee } from '../data/defaultClasses';
import {
  AttendanceRecord,
  AttendanceStatus,
  CancelledClass,
  ClassGroup,
  FeeType,
  MarkedVia,
  PaymentRecord,
  Student,
  Town,
} from '../types';
import { formatReadableDate, getTodayISO } from '../utils/dates';
import { cardCode } from '../utils/people';
import { buildAbsentMessage, openWhatsApp, parentPhone } from '../utils/whatsapp';
import { ClassSelector } from './ClassSelector';
import { ScheduleStrip } from './ScheduleStrip';
import { CalendarSchedule, pickCurrentSession } from '../hooks/useCalendarSchedule';
import { CalendarSession } from '../lib/calendar';
import { QRScannerModal } from './QRScannerModal';

interface AttendanceViewProps {
  classes: ClassGroup[];
  students: Student[];
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  selectedTown: Town;
  onSelectTown: (town: Town) => void;
  selectedClassId: string;
  onSelectClassId: (classId: string) => void;
  onMarkAttendance: (
    studentId: string,
    classId: string,
    date: string,
    status: AttendanceStatus,
    via?: MarkedVia,
    fee?: number | null
  ) => Promise<void>;
  onClearAttendance: (studentId: string, date: string) => Promise<void>;
  onRecordPayment: (
    studentId: string,
    classId: string,
    month: string,
    amount: number,
    cardType: FeeType
  ) => Promise<void>;
  schedule: CalendarSchedule;
  onOpenCalendarSettings: () => void;
  onAddPrivateClass: () => void;
  onEditPrivateClass: (classId: string) => void;
  onRemovePayment: (studentId: string, month: string) => Promise<void>;
  cancelled: CancelledClass[];
  onCancelClass: (classId: string, date: string, reason?: string) => Promise<boolean>;
  onRestoreClass: (classId: string, date: string) => Promise<void>;
  /** True when the teacher opened a specific class (e.g. from Home), so don't auto-switch. */
  keepSelection?: boolean;
}

// Remembered across tab switches, so the app only auto-opens a class once per
// date and never undoes a class the teacher picked by hand.
const lastAutoPick: { date: string | null } = { date: null };

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  classes,
  students,
  attendance,
  payments,
  selectedTown,
  onSelectTown,
  selectedClassId,
  onSelectClassId,
  onMarkAttendance,
  onClearAttendance,
  onRecordPayment,
  schedule,
  onOpenCalendarSettings,
  onAddPrivateClass,
  onEditPrivateClass,
  onRemovePayment,
  cancelled,
  onCancelClass,
  onRestoreClass,
  keepSelection = false,
}) => {
  const [date, setDate] = useState<string>(getTodayISO());
  const [scannerOpen, setScannerOpen] = useState(false);

  // Classes marked as "not held" on the chosen date
  const notHeldIds = useMemo(
    () => new Set(cancelled.filter((c) => c.date === date).map((c) => c.class_id)),
    [cancelled, date]
  );

  // Classes on the chosen date, from the teacher's calendar
  const daySessions = useMemo(() => schedule.sessionsOn(date), [schedule, date]);
  // Only classes that are taking place, for opening the right class automatically
  const heldSessions = useMemo(
    () => daySessions.filter((s) => !s.classId || !notHeldIds.has(s.classId)),
    [daySessions, notHeldIds]
  );

  const pickSession = (session: CalendarSession) => {
    const cls = classes.find((c) => c.id === session.classId);
    if (!cls) return;
    onSelectTown(cls.town);
    onSelectClassId(cls.id);
  };

  // Open the right class automatically: the one on now (or next) for today,
  // the first one for other days. Runs once per date, and never overrides a
  // class the teacher already chose that is on the timetable for that day.
  useEffect(() => {
    if (lastAutoPick.date === date || heldSessions.length === 0) return;
    const firstRun = lastAutoPick.date === null;
    lastAutoPick.date = date;
    const now = new Date();
    const live = heldSessions.find((s) => s.classId && s.start <= now && s.end >= now);
    if (keepSelection && firstRun) return;
    if (date === getTodayISO() && live) {
      if (live.classId !== selectedClassId) pickSession(live);
      return;
    }
    if (heldSessions.some((s) => s.classId === selectedClassId)) return;
    const target =
      date === getTodayISO()
        ? pickCurrentSession(heldSessions)
        : heldSessions.find((s) => s.classId) ?? null;
    if (target) pickSession(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, heldSessions]);

  const currentMonth = date.slice(0, 7); // YYYY-MM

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

  const attendanceByStudent = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const a of attendance) {
      if (a.date === date) map.set(a.student_id, a);
    }
    return map;
  }, [attendance, date]);

  // Institute classes are paid monthly; Individual & Group classes per class day.
  const payKey = paymentKeyFor(currentClass, date);
  const paidByStudent = useMemo(() => {
    const map = new Map<string, PaymentRecord>();
    for (const p of payments) {
      if (p.month === payKey) map.set(p.student_id, p);
    }
    return map;
  }, [payments, payKey]);

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    for (const s of classStudents) {
      const rec = attendanceByStudent.get(s.id);
      if (rec?.status === 'present') present++;
      else if (rec?.status === 'absent') absent++;
    }
    return { present, absent, unmarked: classStudents.length - present - absent };
  }, [classStudents, attendanceByStudent]);

  // ---- Day fee for Individual / Group classes ----
  const isPrivate = isPrivateClass(currentClass);
  const [feeOverride, setFeeOverride] = useState<Record<string, number>>({});
  const [editingDayFee, setEditingDayFee] = useState(false);
  const [dayFeeInput, setDayFeeInput] = useState('');

  /** Fee for a class on the chosen date: a change made today, else what was saved, else the class fee. */
  const dayFeeFor = (classId: string): number => {
    const key = `${date}|${classId}`;
    if (feeOverride[key] !== undefined) return feeOverride[key];
    const saved = attendance.find(
      (a) => a.class_id === classId && a.date === date && a.status === 'present' && a.fee != null
    );
    if (saved?.fee != null) return saved.fee;
    return classes.find((c) => c.id === classId)?.daily_fee ?? 0;
  };

  const currentDayFee = currentClass ? dayFeeFor(currentClass.id) : 0;
  const usualFee = currentClass?.daily_fee ?? 0;

  /** Fee to save with a present mark, or undefined for institute classes. */
  const feeForStudent = (s: Student): number | undefined => {
    const cls = classes.find((c) => c.id === s.class_id);
    return isPrivateClass(cls) ? dayFeeFor(s.class_id) : undefined;
  };

  const saveDayFee = async (value: number) => {
    if (!currentClass) return;
    const next = Math.max(0, Math.round(value));
    setFeeOverride((prev) => ({ ...prev, [`${date}|${currentClass.id}`]: next }));
    setEditingDayFee(false);
    // Update students already marked present on this day.
    for (const st of classStudents) {
      const rec = attendanceByStudent.get(st.id);
      if (rec?.status === 'present') {
        await onMarkAttendance(st.id, st.class_id, date, 'present', rec.marked_via, next);
      }
    }
  };

  const handleTogglePresent = async (s: Student) => {
    const rec = attendanceByStudent.get(s.id);
    if (rec?.status === 'present') {
      await onClearAttendance(s.id, date);
    } else {
      await onMarkAttendance(s.id, s.class_id, date, 'present', 'tap', feeForStudent(s));
    }
  };

  const handleMarkAbsent = async (s: Student) => {
    const rec = attendanceByStudent.get(s.id);
    if (rec?.status === 'absent') {
      await onClearAttendance(s.id, date);
    } else {
      await onMarkAttendance(s.id, s.class_id, date, 'absent', 'tap');
    }
  };

  const handleMarkRemainingAbsent = async () => {
    for (const s of classStudents) {
      if (!attendanceByStudent.has(s.id)) {
        await onMarkAttendance(s.id, s.class_id, date, 'absent', 'tap');
      }
    }
  };

  /** Fee to collect now: this class day's fee (Individual & Group) or the month's fee. */
  const feeDueNow = (s: Student, cls: ClassGroup | undefined = currentClass): number => {
    if (!cls) return 0;
    if (isPrivateClass(cls)) return calculateExpectedFee(dayFeeFor(cls.id), s.fee_type);
    return expectedFeeFor(s, cls, currentMonth, attendance);
  };

  const handleQuickPay = async (s: Student) => {
    const expected = feeDueNow(s);
    if (isPrivate) {
      // Daily fee collected at the class: one tap, undo by tapping again.
      await onRecordPayment(s.id, s.class_id, date, expected, s.fee_type);
      return;
    }
    const confirmMsg = `Mark ${s.name} as PAID for ${currentMonth} (Rs. ${expected.toLocaleString()})?`;
    if (window.confirm(confirmMsg)) {
      await onRecordPayment(s.id, s.class_id, currentMonth, expected, s.fee_type);
    }
  };

  // ---- Class not held ----
  const isNotHeld = !!currentClass && notHeldIds.has(currentClass.id);
  const notHeldRecord = cancelled.find((c) => c.class_id === currentClass?.id && c.date === date);
  const [askNotHeld, setAskNotHeld] = useState(false);
  const [notHeldReason, setNotHeldReason] = useState('');
  const markedCount = classStudents.filter((s) => attendanceByStudent.has(s.id)).length;
  const paidCountToday = isPrivate ? classStudents.filter((s) => paidByStudent.has(s.id)).length : 0;

  const confirmNotHeld = async () => {
    if (!currentClass) return;
    const ok = await onCancelClass(currentClass.id, date, notHeldReason.trim());
    if (!ok) return;
    // Nobody attended a class that didn't happen.
    for (const s of classStudents) {
      if (attendanceByStudent.has(s.id)) await onClearAttendance(s.id, date);
      // Individual & Group: no fee for a class day that didn't happen.
      if (isPrivate && paidByStudent.has(s.id)) await onRemovePayment(s.id, date);
    }
    setAskNotHeld(false);
    setNotHeldReason('');
  };

  const handleSendAbsentWA = (s: Student) => {
    const msg = buildAbsentMessage(s, currentClass, date);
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

      {/* Date Picker + QR Scanner Trigger */}
      <div className="flex gap-2.5">
        <div className="flex-1 bg-surface rounded-2xl border border-slate-200 px-3.5 py-2.5 flex items-center gap-2.5 shadow-xs">
          <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Class Date
            </div>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full text-sm font-bold text-slate-800 bg-transparent outline-none"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="px-4 py-2.5 rounded-2xl bg-contrast text-on-contrast active:scale-95 font-bold text-sm shadow-md shadow-black/15 flex items-center gap-2 shrink-0 transition"
        >
          <QrCode className="w-5 h-5" />
          <span>Scan QR</span>
        </button>
      </div>

      <ScheduleStrip
        sessions={daySessions}
        status={schedule.status}
        isConnected={schedule.isConnected}
        classes={classes}
        students={students}
        attendance={attendance}
        date={date}
        selectedClassId={selectedClassId}
        notHeldClassIds={notHeldIds}
        onPick={pickSession}
        onOpenSettings={onOpenCalendarSettings}
      />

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

      {/* Class not held (teacher unavailable etc.) */}
      {isNotHeld ? (
        <div className="bg-surface rounded-2xl border border-slate-300 p-5 text-center shadow-xs">
          <span className="mx-auto h-12 w-12 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center">
            <CalendarX2 className="w-6 h-6" />
          </span>
          <p className="mt-3 text-base font-extrabold text-slate-900">Class not held</p>
          <p className="text-xs text-slate-500 mt-0.5">
            {formatReadableDate(date)}
            {notHeldRecord?.reason ? ` · ${notHeldRecord.reason}` : ''}
          </p>
          <p className="text-[11px] text-slate-500 mt-2">
            No attendance or fee is counted for this class on this day.
          </p>
          <button
            type="button"
            onClick={() => currentClass && onRestoreClass(currentClass.id, date)}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold active:scale-95 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Undo · class was held
          </button>
        </div>
      ) : (
      <>
      {askNotHeld ? (
        <div className="bg-surface rounded-2xl border border-slate-300 p-4 shadow-xs space-y-3">
          <div className="flex items-start gap-2.5">
            <CalendarX2 className="w-5 h-5 text-slate-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">
                Mark this class as not held on {formatReadableDate(date)}?
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {markedCount > 0
                  ? `The ${markedCount} attendance ${markedCount === 1 ? 'mark' : 'marks'}${
                      isPrivate && paidCountToday > 0 ? ' and day payments' : ''
                    } for this day will be removed.`
                  : 'You can undo this later.'}
              </p>
            </div>
          </div>
          <input
            type="text"
            value={notHeldReason}
            onChange={(e) => setNotHeldReason(e.target.value)}
            placeholder="Reason (optional), e.g. Personal leave"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:bg-surface focus:border-blue-500"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setAskNotHeld(false);
                setNotHeldReason('');
              }}
              className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmNotHeld}
              className="flex-1 py-2.5 rounded-xl bg-contrast text-on-contrast text-sm font-bold"
            >
              Mark not held
            </button>
          </div>
        </div>
      ) : (
        <div className="flex justify-end -mt-1">
          <button
            type="button"
            onClick={() => setAskNotHeld(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
          >
            <CalendarX2 className="w-3.5 h-3.5" />
            Class not held?
          </button>
        </div>
      )}

      {/* Fee for this day (Individual / Group classes are charged per class day) */}
      {isPrivate && currentClass && (
        <div className="bg-surface rounded-2xl border border-slate-200 px-4 py-3 shadow-xs">
          {editingDayFee ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveDayFee(Number(dayFeeInput) || 0);
              }}
              className="flex items-center gap-2"
            >
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Fee for {formatReadableDate(date)}
                </div>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={100}
                  autoFocus
                  value={dayFeeInput}
                  onChange={(e) => setDayFeeInput(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-surface focus:border-blue-500 outline-none text-base font-bold"
                />
              </div>
              <button
                type="button"
                onClick={() => setEditingDayFee(false)}
                className="self-end px-3 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="self-end px-4 py-2.5 rounded-xl bg-red-600 text-white text-sm font-bold"
              >
                Save
              </button>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Fee for this day
                </div>
                <div className="text-lg font-extrabold text-slate-900 leading-tight">
                  Rs. {currentDayFee.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500">
                  {currentDayFee === usualFee
                    ? 'Usual agreed fee'
                    : `Changed for today · usual Rs. ${usualFee.toLocaleString()}`}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {currentDayFee !== usualFee && (
                  <button
                    type="button"
                    onClick={() => saveDayFee(usualFee)}
                    className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setDayFeeInput(String(currentDayFee));
                    setEditingDayFee(true);
                  }}
                  className="px-3 py-2 rounded-xl bg-red-50 text-red-700 text-xs font-bold"
                >
                  Change
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Live Attendance Summary Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-emerald-50 border border-emerald-200/70 rounded-2xl p-3 text-center">
          <div className="text-xl font-extrabold text-emerald-700">{summary.present}</div>
          <div className="text-[11px] font-semibold text-emerald-600">Present</div>
        </div>
        <div className="bg-red-50 border border-red-200/70 rounded-2xl p-3 text-center">
          <div className="text-xl font-extrabold text-red-700">{summary.absent}</div>
          <div className="text-[11px] font-semibold text-red-600">Absent</div>
        </div>
        <div className="bg-slate-100 border border-slate-200/70 rounded-2xl p-3 text-center">
          <div className="text-xl font-extrabold text-slate-700">{summary.unmarked}</div>
          <div className="text-[11px] font-semibold text-slate-500">Unmarked</div>
        </div>
      </div>

      {/* Checklist Header */}
      <div className="flex items-center justify-between px-1">
        <span className="text-xs font-semibold text-slate-500">
          {formatReadableDate(date)} · Tap student to mark Present
        </span>
        {summary.unmarked > 0 && classStudents.length > 0 && (
          <button
            type="button"
            onClick={handleMarkRemainingAbsent}
            className="text-xs font-semibold text-red-600 hover:text-red-700"
          >
            Mark rest absent
          </button>
        )}
      </div>

      {/* Student Checklist */}
      {classStudents.length === 0 ? (
        <div className="bg-surface rounded-2xl border border-dashed border-slate-300 p-8 text-center">
          <UserCheck className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No students in this class</p>
          <p className="text-xs text-slate-500 mt-1">
            Add students in the "Students" tab first to take attendance.
          </p>
        </div>
      ) : (
        <div className="grid gap-2.5 md:grid-cols-2">
          {classStudents.map((s) => {
            const rec = attendanceByStudent.get(s.id);
            const isPresent = rec?.status === 'present';
            const isAbsent = rec?.status === 'absent';
            const payment = paidByStudent.get(s.id);
            const isPaid = Boolean(payment) || s.fee_type === 'free';

            return (
              <div
                key={s.id}
                className={`rounded-2xl border p-3.5 transition shadow-xs ${
                  isPresent
                    ? 'bg-emerald-50/70 border-emerald-300'
                    : isAbsent
                      ? 'bg-red-50/60 border-red-200'
                      : 'bg-surface border-slate-200/80'
                }`}
              >
                <div className="flex items-center gap-3">
                  {/* Main 1-Tap Present Area */}
                  <button
                    type="button"
                    onClick={() => handleTogglePresent(s)}
                    className="flex-1 flex items-center gap-3 text-left min-w-0 active:opacity-75"
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition ${
                        isPresent
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : isAbsent
                            ? 'bg-red-100 text-red-600'
                            : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {isPresent ? (
                        <Check className="w-5 h-5 stroke-[3]" />
                      ) : isAbsent ? (
                        <UserX className="w-5 h-5" />
                      ) : (
                        <CheckCircle2 className="w-5 h-5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900 text-sm truncate">{s.name}</span>
                        {rec?.marked_via === 'qr' && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">
                            QR
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="text-[11px] font-mono text-slate-500">
                          {cardCode(s)}
                        </span>
                        {isPrivate ? (
                          s.fee_type === 'free' ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                              Free Card
                            </span>
                          ) : payment ? (
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                onRemovePayment(s.id, date);
                              }}
                              title="Tap to undo"
                              className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 cursor-pointer"
                            >
                              Paid Rs. {payment.amount.toLocaleString()} today ✓
                            </span>
                          ) : isPresent ? (
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                handleQuickPay(s);
                              }}
                              className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 cursor-pointer hover:bg-red-200"
                            >
                              Rs. {feeDueNow(s).toLocaleString()} unpaid · Tap to Pay
                            </span>
                          ) : null
                        ) : isWaived(payment) ? (
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              handleQuickPay(s);
                            }}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 cursor-pointer hover:bg-slate-300"
                          >
                            No fee this month · Tap to Pay
                          </span>
                        ) : isPaid ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            {s.fee_type === 'free' ? 'Free Card' : 'Fee Paid ✓'}
                          </span>
                        ) : (
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              handleQuickPay(s);
                            }}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 cursor-pointer hover:bg-red-200"
                          >
                            Fee Unpaid · Tap to Pay
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Quick Actions: Absent Toggle + WhatsApp Alert if Absent */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isAbsent && (
                      <button
                        type="button"
                        onClick={() => handleSendAbsentWA(s)}
                        title="Send Sinhala Absent Alert on WhatsApp"
                        className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95 transition shadow-xs"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleMarkAbsent(s)}
                      title="Mark Absent"
                      className={`p-2.5 rounded-xl active:scale-95 transition ${
                        isAbsent
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-100 text-slate-500 hover:bg-red-50 hover:text-red-600'
                      }`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      </>
      )}

      {/* QR Scanner Modal */}
      {scannerOpen && (
        <QRScannerModal
          students={students}
          classes={classes}
          payments={payments}
          attendance={attendance}
          selectedClassId={selectedClassId}
          date={date}
          month={currentMonth}
          paymentKeyFor={(cls) => paymentKeyFor(cls, date)}
          feeDueFor={(stu, cls) => feeDueNow(stu, cls)}
          onMarkPresent={async (stu) => {
            await onMarkAttendance(stu.id, stu.class_id, date, 'present', 'qr', feeForStudent(stu));
          }}
          onQuickPay={async (stu, cls, amount, cardType) => {
            await onRecordPayment(stu.id, cls.id, paymentKeyFor(cls, date), amount, cardType);
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
};
