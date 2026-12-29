import React, { useMemo } from 'react';
import {
  ArrowRight,
  ChevronRight,
  CalendarDays,
  Settings2,
  CalendarCheck,
  Cloud,
  HardDrive,
  MapPin,
  Plus,
  UsersRound,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import {
  INSTITUTE_FEE_PERCENT,
  SECTIONS,
  SECTION_ORDER,
  classShortLabel,
  classTitle,
  expectedFeeFor,
  isPrivateClass,
  privateMonthDays,
  teacherShare,
} from '../utils/classes';
import { isSupabaseConfigured } from '../lib/supabase';
import { AttendanceRecord, CancelledClass, ClassGroup, PaymentRecord, SavingRecord, Student, TabKey, Town } from '../types';
import { getCurrentMonthISO, getTodayISO } from '../utils/dates';
import { cardCode, groupPeople } from '../utils/people';
import { formatMonthEnglish } from '../utils/whatsapp';
import { CalendarSchedule } from '../hooks/useCalendarSchedule';
import { formatTime } from '../lib/calendar';

interface DashboardViewProps {
  classes: ClassGroup[];
  students: Student[];
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  cancelled: CancelledClass[];
  savings: SavingRecord[];
  onJumpToClass: (town: Town, classId: string, tab: TabKey) => void;
  /** Opens the list of who paid and who didn't for one section. */
  onOpenIncome: (town: Town) => void;
  /** Opens the list of how much was saved from each section. */
  onOpenSavings: () => void;
  onLoadSamples: () => Promise<void>;
  schedule: CalendarSchedule;
  onOpenCalendarSettings: () => void;
  onAddClass: (town: Town) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  classes,
  students,
  attendance,
  payments,
  cancelled,
  savings,
  onJumpToClass,
  onOpenIncome,
  onOpenSavings,
  onLoadSamples,
  schedule,
  onOpenCalendarSettings,
  onAddClass,
}) => {
  const today = getTodayISO();
  const currentMonth = getCurrentMonthISO();

  const stats = useMemo(() => {
    const classMap = new Map(classes.map((c) => [c.id, c]));
    // Monthly payments (YYYY-MM) plus class-day payments (YYYY-MM-DD) this month
    const monthPayments = payments.filter((p) => p.month.slice(0, 7) === currentMonth);
    const paidStudentIds = new Set(
      monthPayments.filter((p) => p.month.length === 7).map((p) => p.student_id)
    );

    const collected = monthPayments.reduce((sum, p) => sum + p.amount, 0);
    const collectedByTown: Record<Town, number> = { 'Ja-Ela': 0, Welipillewa: 0, Private: 0 };
    for (const p of monthPayments) {
      const cls = classMap.get(p.class_id);
      if (cls) collectedByTown[cls.town] += p.amount;
    }
    const myIncome = SECTION_ORDER.reduce(
      (sum, town) => sum + teacherShare(town, collectedByTown[town]),
      0
    );
    let pending = 0;
    let unpaidCount = 0;

    for (const s of students) {
      if (s.fee_type === 'free') continue;
      const cls = classMap.get(s.class_id);
      if (cls && isPrivateClass(cls)) {
        const { due } = privateMonthDays(s, cls, currentMonth, attendance, payments);
        pending += due;
        if (due > 0) unpaidCount++;
        continue;
      }
      if (paidStudentIds.has(s.id)) continue;
      if (cls) {
        const due = expectedFeeFor(s, cls, currentMonth, attendance);
        pending += due;
        if (due > 0 || !isPrivateClass(cls)) unpaidCount++;
      }
    }

    // Someone who came to two classes today is still one student.
    const codeById = new Map(students.map((s) => [s.id, cardCode(s)]));
    const todayPresent = new Set(
      attendance
        .filter((a) => a.date === today && a.status === 'present')
        .map((a) => codeById.get(a.student_id) ?? a.student_id)
    ).size;

    return {
      totalStudents: groupPeople(students).length,
      collected,
      collectedByTown,
      myIncome,
      pending,
      unpaidCount,
      todayPresent,
    };
  }, [classes, students, attendance, payments, today, currentMonth]);

  const totalSavings = useMemo(() => savings.reduce((sum, s) => sum + s.amount, 0), [savings]);

  const studentsByClass = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of students) map[s.class_id] = (map[s.class_id] ?? 0) + 1;
    return map;
  }, [students]);

  const now = new Date();
  const todaySessions = schedule.sessionsOn(today);


  return (
    <div className="space-y-5">
      {/* Sync Status Pill */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Overview</h2>
          <p className="text-xs text-slate-500">{formatMonthEnglish(currentMonth)}</p>
        </div>
        <div
          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
            isSupabaseConfigured
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}
        >
          {isSupabaseConfigured ? (
            <>
              <Cloud className="w-3.5 h-3.5" />
              <span>Cloud Sync</span>
            </>
          ) : (
            <>
              <HardDrive className="w-3.5 h-3.5" />
              <span>Local Mode</span>
            </>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <div className="relative overflow-hidden bg-[#111113] dark:bg-[#1c1c20] dark:border dark:border-white/10 text-white rounded-3xl p-5 shadow-lg shadow-black/10 col-span-2">
          {/* soft crimson glow */}
          <div className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-[#c8102e]/45 blur-3xl" />
          <div className="relative flex items-center justify-between">
            <span className="text-[11px] font-bold text-white/60 uppercase tracking-[0.14em]">
              {formatMonthEnglish(currentMonth)} · My Income
            </span>
            <span className="h-8 w-8 rounded-xl bg-white/10 flex items-center justify-center">
              <Wallet className="w-4 h-4 text-white" />
            </span>
          </div>
          <div className="relative text-[34px] leading-none font-extrabold mt-3 tracking-tight">
            <span className="text-[#f05a72] text-xl font-bold mr-1">Rs.</span>
            {stats.myIncome.toLocaleString()}
          </div>
          <div className="relative mt-2 text-[11px] text-white/60">After institute fees</div>
          <div className="relative mt-4 grid grid-cols-2 gap-2">
            <div className="min-w-0 rounded-2xl bg-white/10 px-3 py-3">
              <div className="text-[13px] font-bold text-white">Fees Collected</div>
              <div className="text-[11px] text-white/60">Before institute fees</div>
              <div className="mt-1.5 text-lg leading-tight font-extrabold text-white tabular-nums">
                <span className="text-xs font-bold">Rs.</span> {stats.collected.toLocaleString()}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenSavings}
              className="min-w-0 rounded-2xl bg-white/10 px-3 py-3 text-left hover:bg-white/15 active:bg-white/20 transition"
            >
              <span className="flex items-center justify-between gap-1 text-[13px] font-bold text-white">
                Total Savings
                <ChevronRight className="w-4 h-4 shrink-0 text-white/50" />
              </span>
              <span className="block text-[11px] text-white/60">All months</span>
              <span className="block mt-1.5 text-lg leading-tight font-extrabold text-white tabular-nums">
                <span className="text-xs font-bold">Rs.</span> {totalSavings.toLocaleString()}
              </span>
            </button>
          </div>
          {/* Collected per institute, and from Individual & Group classes */}
          <ul className="relative mt-4 pt-3 border-t border-white/10">
            {SECTION_ORDER.map((town) => (
              <li key={town}>
                <button
                  type="button"
                  onClick={() => onOpenIncome(town)}
                  className="w-[calc(100%+1rem)] -mx-2 px-2 py-1.5 min-h-11 flex items-center justify-between gap-3 rounded-xl text-left text-[13px] hover:bg-white/10 active:bg-white/15 transition"
                >
                  <span className="min-w-0">
                    <span className="font-semibold text-white/90">{SECTIONS[town].title}</span>
                    {town !== 'Private' && (
                      <span className="text-[11px] text-white/60"> · {SECTIONS[town].subtitle}</span>
                    )}
                    {INSTITUTE_FEE_PERCENT[town] > 0 && (
                      <span className="block text-[11px] text-white/60">
                        My income after {INSTITUTE_FEE_PERCENT[town]}% fee
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-1 whitespace-nowrap tabular-nums">
                    <span className="text-right">
                      <span className="block font-bold text-white">
                        Rs. {stats.collectedByTown[town].toLocaleString()}
                      </span>
                      {INSTITUTE_FEE_PERCENT[town] > 0 && (
                        <span className="block text-[11px] font-semibold text-white/80">
                          Rs. {teacherShare(town, stats.collectedByTown[town]).toLocaleString()}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="w-4 h-4 text-white/50" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="relative mt-3 pt-3 border-t border-white/10 text-xs text-white/70 flex items-center justify-between">
            <span>
              Pending <span className="font-bold text-white">Rs. {stats.pending.toLocaleString()}</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#c8102e] text-white font-bold text-[11px]">
              {stats.unpaidCount} unpaid
            </span>
          </div>
        </div>

        <div className="bg-surface rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <div className="flex items-center gap-2 text-slate-500">
            <Users className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-semibold">Total Students</span>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1.5">
            {stats.totalStudents}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Across {classes.length} classes</div>
        </div>

        <div className="bg-surface rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <div className="flex items-center gap-2 text-slate-500">
            <CalendarCheck className="w-4 h-4 text-emerald-600" />
            <span className="text-xs font-semibold">Today Present</span>
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1.5">
            {stats.todayPresent}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{today}</div>
        </div>
      </div>

      {/* Today's classes from the teacher's calendar */}
      {schedule.isConnected ? (
        <div className="bg-surface rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-red-600" />
              <h3 className="text-sm font-bold text-slate-900">Today's Classes</h3>
            </div>
            <button
              type="button"
              onClick={onOpenCalendarSettings}
              aria-label="Calendar settings"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>
          {todaySessions.length === 0 ? (
            <p className="px-4 pb-4 text-xs text-slate-500">No classes in your calendar today.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {todaySessions.map((s) => {
                const cls = s.classId ? classes.find((c) => c.id === s.classId) : undefined;
                const notHeld = !!cls && cancelled.some((c) => c.class_id === cls.id && c.date === today);
                const live = !notHeld && s.start <= now && s.end >= now;
                const done = notHeld || s.end < now;
                const marked = cls
                  ? attendance.filter((a) => a.class_id === cls.id && a.date === today).length
                  : 0;
                const total = cls ? studentsByClass[cls.id] ?? 0 : 0;
                return (
                  <li key={s.key}>
                    <button
                      type="button"
                      onClick={() =>
                        cls
                          ? onJumpToClass(cls.town, cls.id, 'attendance')
                          : onOpenCalendarSettings()
                      }
                      className={`w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 transition ${
                        done ? 'opacity-60' : ''
                      }`}
                    >
                      <div className="w-[4.5rem] shrink-0 text-[11px] font-bold text-slate-500 leading-tight">
                        <div>{formatTime(s.start)}</div>
                        <div className="font-medium text-slate-400">{formatTime(s.end)}</div>
                      </div>
                      <span
                        className={`w-1 self-stretch rounded-full ${
                          live ? 'bg-red-600' : cls ? 'bg-slate-200' : 'bg-amber-300'
                        }`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-sm font-bold text-slate-900 truncate ${notHeld ? 'line-through' : ''}`}
                          >
                            {cls ? classShortLabel(cls) : s.title}
                          </span>
                          {notHeld && (
                            <span className="text-[10px] font-extrabold uppercase text-slate-600 bg-slate-200 rounded-full px-1.5 py-0.5 shrink-0">
                              Not held
                            </span>
                          )}
                          {live && (
                            <span className="text-[10px] font-extrabold uppercase text-white bg-red-600 rounded-full px-1.5 py-0.5">
                              Now
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {notHeld
                            ? 'Marked as not held today'
                            : cls
                              ? `${marked}/${total} marked`
                              : 'Not linked to a class · tap to link'}
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : schedule.status !== 'loading' ? (
        <button
          type="button"
          onClick={onOpenCalendarSettings}
          className="w-full flex items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-surface px-4 py-3.5 text-left hover:border-red-300 transition"
        >
          <span className="h-10 w-10 shrink-0 rounded-xl bg-red-50 text-red-700 flex items-center justify-center">
            <CalendarDays className="w-5 h-5" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-bold text-slate-900">Connect your iPhone calendar</span>
            <span className="block text-xs text-slate-500">
              Show today's classes here and open the right class for attendance.
            </span>
          </span>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      ) : null}

      {/* Empty State Helper */}
      {students.length === 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Ready to start!</h3>
              <p className="text-xs text-slate-600 mt-0.5">
                All 14 classes (Ja-Ela & Welipillewa) are already set up. Add your students or load
                a few sample students to test QR codes, attendance, and Sinhala WhatsApp messages.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onJumpToClass('Ja-Ela', 'ja-ela-g10', 'students')}
              className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-semibold shadow-xs"
            >
              Add First Student
            </button>
            <button
              type="button"
              onClick={onLoadSamples}
              className="flex-1 py-2.5 rounded-xl bg-surface border border-blue-200 text-blue-700 text-xs font-semibold"
            >
              Load 6 Sample Students
            </button>
          </div>
        </div>
      )}

      {/* One block per section: SIP College, Bright Way, Individual & Group */}
      {SECTION_ORDER.map((town) => {
        const list = classes.filter((c) => c.town === town);
        const section = SECTIONS[town];
        const priv = town === 'Private';
        return (
          <div key={town} className="space-y-2.5">
            <div className="flex items-center gap-1.5 px-1">
              {priv ? (
                <UsersRound className="w-4 h-4 text-red-600" />
              ) : (
                <MapPin className="w-4 h-4 text-red-600" />
              )}
              <h3 className="text-sm font-bold text-slate-800">
                {section.title}
                <span className="font-medium text-slate-500">
                  {' '}
                  · {priv ? 'Individual & Group' : section.subtitle} ({list.length})
                </span>
              </h3>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
              {list.map((cls) => {
                const count = studentsByClass[cls.id] ?? 0;
                const isAL = !priv && cls.subject === 'Combined Mathematics';
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => onJumpToClass(town, cls.id, 'attendance')}
                    className="text-left p-3 rounded-2xl border border-slate-200/80 bg-surface hover:border-blue-300 active:scale-[0.98] transition shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-sm font-extrabold truncate ${
                          isAL ? 'text-indigo-700' : 'text-slate-900'
                        }`}
                      >
                        {classTitle(cls)}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 mt-0.5 truncate">
                      {priv
                        ? `Rs. ${(cls.daily_fee ?? 0).toLocaleString()}/day · ${cls.subject}`
                        : cls.subject}
                    </div>
                    <div className="text-[11px] font-semibold text-blue-700 mt-1.5">
                      {count} {count === 1 ? 'student' : 'students'}
                    </div>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => onAddClass(town)}
                aria-label={`New class in ${section.title}`}
                className="p-3 rounded-2xl border border-dashed border-slate-300 text-slate-600 hover:border-red-300 hover:text-red-700 flex flex-col items-center justify-center gap-1 min-h-[86px] transition active:scale-[0.98]"
              >
                <Plus className="w-5 h-5" />
                <span className="text-xs font-bold">New class</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
