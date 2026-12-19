import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarSession,
  NotConfiguredError,
  fetchCalendarText,
  getCachedCalendar,
  getSavedCalendarUrl,
  parseSessions,
  saveCalendarUrl,
  saveManualLink,
} from '../lib/calendar';
import { ClassGroup } from '../types';

export type CalendarStatus = 'off' | 'loading' | 'ready' | 'error';

const REFRESH_MS = 15 * 60 * 1000;

function windowRange() {
  const from = new Date();
  from.setDate(from.getDate() - 14);
  from.setHours(0, 0, 0, 0);
  const to = new Date();
  to.setDate(to.getDate() + 45);
  return { from, to };
}

/**
 * Keeps the class timetable from the teacher's calendar (iCloud link) in sync.
 * Shared by Home and Attendance.
 */
export function useCalendarSchedule(classes: ClassGroup[]) {
  const [url, setUrl] = useState<string>(getSavedCalendarUrl);
  const [icsText, setIcsText] = useState<string | null>(() => getCachedCalendar()?.text ?? null);
  const [fetchedAt, setFetchedAt] = useState<number | null>(
    () => getCachedCalendar()?.fetchedAt ?? null
  );
  const [status, setStatus] = useState<CalendarStatus>(icsText ? 'ready' : 'loading');
  const [error, setError] = useState<string | null>(null);
  const [linksVersion, setLinksVersion] = useState(0);

  const refresh = useCallback(
    async (overrideUrl?: string) => {
      const target = overrideUrl ?? url;
      setError(null);
      setStatus((s) => (s === 'ready' ? s : 'loading'));
      try {
        const text = await fetchCalendarText(target);
        setIcsText(text);
        setFetchedAt(Date.now());
        setStatus('ready');
        return text;
      } catch (e) {
        if (e instanceof NotConfiguredError) {
          setStatus('off');
          setIcsText(null);
          return null;
        }
        setError(e instanceof Error ? e.message : 'Could not load calendar');
        setStatus(getCachedCalendar() ? 'ready' : 'error');
        throw e;
      }
    },
    [url]
  );

  useEffect(() => {
    refresh().catch(() => undefined);
    const id = window.setInterval(() => refresh().catch(() => undefined), REFRESH_MS);
    const onFocus = () => {
      if (document.visibilityState === 'visible') refresh().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [refresh]);

  const sessions: CalendarSession[] = useMemo(() => {
    if (!icsText) return [];
    try {
      const { from, to } = windowRange();
      return parseSessions(icsText, from, to, classes);
    } catch {
      return [];
    }
    // linksVersion: re-match after the teacher links an event to a class
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [icsText, classes, linksVersion]);

  const sessionsOn = useCallback(
    (date: string) => sessions.filter((s) => s.date === date && !s.ignored),
    [sessions]
  );

  const connect = useCallback(
    async (newUrl: string) => {
      const text = await fetchCalendarText(newUrl); // throws on a bad link
      saveCalendarUrl(newUrl);
      setUrl(newUrl);
      setIcsText(text);
      setFetchedAt(Date.now());
      setStatus('ready');
      setError(null);
    },
    []
  );

  const disconnect = useCallback(() => {
    saveCalendarUrl('');
    setUrl('');
    setIcsText(null);
    setStatus('loading');
  }, []);

  const linkTitle = useCallback((title: string, classId: string | null) => {
    saveManualLink(title, classId);
    setLinksVersion((v) => v + 1);
  }, []);

  return {
    url,
    status,
    error,
    fetchedAt,
    sessions,
    sessionsOn,
    refresh,
    connect,
    disconnect,
    linkTitle,
    isConnected: status === 'ready' && icsText !== null,
  };
}

export type CalendarSchedule = ReturnType<typeof useCalendarSchedule>;

/** The session happening now, or else the next one later today. */
export function pickCurrentSession(
  sessions: CalendarSession[],
  now = new Date()
): CalendarSession | null {
  const matched = sessions.filter((s) => s.classId);
  const live = matched.find((s) => s.start <= now && s.end >= now);
  if (live) return live;
  const soonestUpcoming = matched.find((s) => s.start > now);
  if (soonestUpcoming) return soonestUpcoming;
  return matched[matched.length - 1] ?? null;
}
