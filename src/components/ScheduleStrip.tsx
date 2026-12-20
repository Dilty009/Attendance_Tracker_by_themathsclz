import React from 'react';
import { CalendarDays, Settings2 } from 'lucide-react';
import { CalendarStatus } from '../hooks/useCalendarSchedule';
import { CalendarSession, formatTimeRange } from '../lib/calendar';
import { AttendanceRecord, ClassGroup, Student } from '../types';
import { classShortLabel } from '../utils/classes';

interface Props {
  sessions: CalendarSession[];
  status: CalendarStatus;
  isConnected: boolean;
  classes: ClassGroup[];
  students: Student[];
  attendance: AttendanceRecord[];
  date: string;
  selectedClassId: string;
  /** Classes marked as not held on this date. */
  notHeldClassIds: Set<string>;
  onPick: (session: CalendarSession) => void;
  onOpenSettings: () => void;
}

/** "Classes on this day" from the teacher's calendar, shown above the attendance list. */
export const ScheduleStrip: React.FC<Props> = ({
  sessions,
  status,
  isConnected,
  classes,
  students,
  attendance,
  date,
  selectedClassId,
  notHeldClassIds,
  onPick,
  onOpenSettings,
}) => {
  if (!isConnected) {
    if (status === 'loading') return null;
    return (
      <button
        type="button"
        onClick={onOpenSettings}
        className="w-full flex items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-surface px-4 py-3 text-left hover:border-red-300 transition"
      >
        <span className="h-9 w-9 shrink-0 rounded-xl bg-red-50 text-red-700 flex items-center justify-center">
          <CalendarDays className="w-5 h-5" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-bold text-slate-900">Connect your class calendar</span>
          <span className="block text-xs text-slate-500">
            See each day's classes here and open the right class automatically.
          </span>
        </span>
      </button>
    );
  }

  const now = new Date();
  const classMap = new Map(classes.map((c) => [c.id, c]));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
          <CalendarDays className="w-4 h-4 text-red-600" />
          <span>
            {sessions.length > 0
              ? `${sessions.length} ${sessions.length === 1 ? 'class' : 'classes'} on this day`
              : 'No classes in your calendar on this day'}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Calendar settings"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
        >
          <Settings2 className="w-4 h-4" />
        </button>
      </div>

      {sessions.length > 0 && (
        <div className="flex gap-2 overflow-x-auto md:flex-wrap md:overflow-visible no-scrollbar pb-1">
          {sessions.map((s) => {
            const cls = s.classId ? classMap.get(s.classId) : undefined;
            const active = !!cls && cls.id === selectedClassId;
            const notHeld = !!cls && notHeldClassIds.has(cls.id);
            const live = !notHeld && s.start <= now && s.end >= now;
            const done = notHeld || s.end < now;
            const total = cls ? students.filter((st) => st.class_id === cls.id).length : 0;
            const marked = cls
              ? attendance.filter((a) => a.class_id === cls.id && a.date === date).length
              : 0;

            return (
              <button
                key={s.key}
                type="button"
                onClick={() => (cls ? onPick(s) : onOpenSettings())}
                className={`shrink-0 min-w-[9.5rem] text-left rounded-2xl border px-3.5 py-2.5 transition active:scale-95 ${
                  active
                    ? 'bg-contrast border-contrast text-on-contrast shadow-md shadow-black/15'
                    : cls
                      ? 'bg-surface border-slate-200 text-slate-800 hover:border-slate-300'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                } ${done && !active ? 'opacity-70' : ''}`}
              >
                <div className="flex items-center gap-1.5">
                  {live && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide text-white bg-red-600 rounded-full px-1.5 py-0.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                      Now
                    </span>
                  )}
                  <span className={`text-[11px] font-semibold ${active ? 'opacity-70' : 'text-slate-500'}`}>
                    {formatTimeRange(s)}
                  </span>
                </div>
                <div
                  className={`text-sm font-extrabold mt-0.5 truncate max-w-[12rem] ${notHeld ? 'line-through' : ''}`}
                >
                  {cls ? classShortLabel(cls) : s.title || '(no title)'}
                </div>
                <div
                  className={`text-[11px] font-semibold mt-0.5 ${
                    active ? 'opacity-70' : cls ? 'text-slate-500' : 'text-amber-800'
                  }`}
                >
                  {notHeld ? 'Not held' : cls ? `${marked}/${total} marked` : 'Tap to link a class'}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
