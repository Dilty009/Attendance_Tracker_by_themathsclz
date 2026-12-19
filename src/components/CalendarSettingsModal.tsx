import React, { useMemo, useState } from 'react';
import { CalendarDays, Check, Link2, Loader2, Plus, RefreshCw, Unlink, X } from 'lucide-react';
import { classLongLabel, SECTIONS, SECTION_ORDER } from '../utils/classes';
import { CalendarSchedule } from '../hooks/useCalendarSchedule';
import { IGNORE, normaliseTitle } from '../lib/calendar';
import { ClassGroup } from '../types';

interface Props {
  schedule: CalendarSchedule;
  classes: ClassGroup[];
  onClose: () => void;
  /** Make a new Individual / Group class from an event title (and link it). */
  onCreateClassFromTitle: (title: string) => void;
}


export const CalendarSettingsModal: React.FC<Props> = ({
  schedule,
  classes,
  onClose,
  onCreateClassFromTitle,
}) => {
  const [link, setLink] = useState(schedule.url);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // One row per distinct event title, so the teacher can fix any that didn't match.
  const titles = useMemo(() => {
    const map = new Map<
      string,
      { title: string; classId: string | null; ignored: boolean; count: number }
    >();
    for (const s of schedule.sessions) {
      const key = normaliseTitle(s.title);
      const row = map.get(key);
      if (row) row.count++;
      else map.set(key, { title: s.title, classId: s.classId, ignored: s.ignored, count: 1 });
    }
    const rank = (t: { classId: string | null; ignored: boolean }) => (t.classId ? 2 : t.ignored ? 1 : 0);
    return [...map.values()].sort((a, b) => rank(a) - rank(b));
  }, [schedule.sessions]);

  const matchedCount = titles.filter((t) => t.classId).length;
  const needsLink = titles.filter((t) => !t.classId && !t.ignored).length;

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!link.trim()) return;
    setSaving(true);
    setMessage(null);
    try {
      await schedule.connect(link.trim());
      setMessage({ ok: true, text: 'Calendar connected.' });
    } catch (err) {
      setMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not read that link.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-lg max-h-[92dvh] flex flex-col bg-surface rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden safe-bottom">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-red-50 text-red-700 flex items-center justify-center">
              <CalendarDays className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-bold text-slate-900">Class Calendar</h3>
              <p className="text-xs text-slate-500">Use your iPhone calendar as the timetable</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5">
          {/* How-to */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700 space-y-2">
            <p className="font-bold text-slate-900">iPhone එකෙන් link එක ගන්න විදිය</p>
            <ol className="list-decimal pl-5 space-y-1 text-[13px]">
              <li>
                <b>Calendar</b> app → පහළ <b>Calendars</b> ඔබන්න.
              </li>
              <li>
                පන්ති තියෙන calendar එක ළඟ <b>ⓘ</b> ඔබන්න.
              </li>
              <li>
                <b>Public Calendar</b> on කරලා <b>Share Link…</b> → <b>Copy</b>.
              </li>
              <li>ඒ link එක පහළ paste කරලා <b>Connect</b> ඔබන්න.</li>
            </ol>
            <p className="text-[12px] text-slate-500">
              The link is only saved on this device. Anyone with the link can view that calendar,
              so keep your classes in their own calendar.
            </p>
          </div>

          <form onSubmit={handleConnect} className="space-y-2.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Calendar link
            </label>
            <div className="relative">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                inputMode="url"
                autoCapitalize="off"
                autoCorrect="off"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="webcal://p00-caldav.icloud.com/published/2/…"
                className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none text-base"
              />
            </div>
            <button
              type="submit"
              disabled={saving || !link.trim()}
              className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {schedule.url ? 'Update & Test Link' : 'Connect'}
            </button>
            {message && (
              <p
                className={`text-xs font-semibold ${
                  message.ok ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {message.text}
              </p>
            )}
          </form>

          {schedule.isConnected && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Class events found</h4>
                  <p className="text-xs text-slate-500">
                    {matchedCount} linked to a class
                    {needsLink > 0 && ` · ${needsLink} need a class`}
                    {schedule.fetchedAt &&
                      ` · updated ${new Date(schedule.fetchedAt).toLocaleTimeString('en-US', {
                        hour: 'numeric',
                        minute: '2-digit',
                      })}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => schedule.refresh().catch(() => undefined)}
                  className="p-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
                  aria-label="Refresh calendar"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>

              {titles.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No timed events in the next 6 weeks. Check that you shared the right calendar.
                </p>
              ) : (
                <ul className="space-y-2">
                  {titles.map((t) => (
                    <li
                      key={t.title}
                      className={`rounded-xl border p-3 ${
                        t.classId || t.ignored ? 'border-slate-200' : 'border-amber-200 bg-amber-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {t.title || '(no title)'}
                        </span>
                        <span className="text-[11px] text-slate-500 shrink-0">{t.count}×</span>
                      </div>
                      <select
                        value={t.classId ?? (t.ignored ? IGNORE : '')}
                        onChange={(e) => schedule.linkTitle(t.title, e.target.value || null)}
                        className="mt-2 w-full px-3 py-2 rounded-lg border border-slate-200 bg-surface text-sm text-slate-800"
                      >
                        <option value="">Choose a class…</option>
                        <option value={IGNORE}>Not a class (hide it)</option>
                        {SECTION_ORDER.map((town) => {
                          const list = classes.filter((c) => c.town === town);
                          if (list.length === 0) return null;
                          return (
                            <optgroup key={town} label={SECTIONS[town].title}>
                              {list.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {classLongLabel(c)}
                                </option>
                              ))}
                            </optgroup>
                          );
                        })}
                      </select>
                      {!t.classId && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onCreateClassFromTitle(t.title);
                          }}
                          className="mt-2 w-full py-2 rounded-lg border border-dashed border-slate-300 text-xs font-bold text-slate-700 hover:border-red-300 hover:text-red-700 flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          New Individual / Group class “{t.title}”
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {schedule.url && (
                <button
                  type="button"
                  onClick={() => {
                    schedule.disconnect();
                    setLink('');
                  }}
                  className="w-full py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-slate-50"
                >
                  <Unlink className="w-4 h-4" />
                  Disconnect from this device
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
