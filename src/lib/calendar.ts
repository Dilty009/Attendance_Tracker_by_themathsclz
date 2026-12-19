import ICAL from 'ical.js';
import { ClassGroup, Town } from '../types';

/** One class session taken from the teacher's calendar. */
export interface CalendarSession {
  key: string; // stable per occurrence
  title: string;
  location: string;
  start: Date;
  end: Date;
  date: string; // YYYY-MM-DD (local)
  classId: string | null; // matched class, or null if we couldn't tell
  ignored: boolean; // teacher marked this event title as "not a class"
}

/** Manual link value meaning "this event is not a class, hide it". */
export const IGNORE = '__ignore__';

const URL_KEY = 'tmc-calendar-url';
const CACHE_KEY = 'tmc-calendar-cache';
const LINKS_KEY = 'tmc-calendar-links';

// ---------- Settings stored on this device ----------

export function getSavedCalendarUrl(): string {
  return localStorage.getItem(URL_KEY) ?? '';
}

export function saveCalendarUrl(url: string) {
  if (url.trim()) localStorage.setItem(URL_KEY, url.trim());
  else localStorage.removeItem(URL_KEY);
  localStorage.removeItem(CACHE_KEY);
}

/** Manual "this event title = this class" links the teacher made. */
export function getManualLinks(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(LINKS_KEY) ?? '{}');
  } catch {
    return {};
  }
}

export function saveManualLink(title: string, classId: string | null) {
  const links = getManualLinks();
  const key = normaliseTitle(title);
  if (classId) links[key] = classId;
  else delete links[key];
  localStorage.setItem(LINKS_KEY, JSON.stringify(links));
}

export function getCachedCalendar(): { text: string; fetchedAt: number } | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// ---------- Fetching ----------

/**
 * Downloads the calendar feed through our /api/calendar proxy.
 * With no URL saved on this device, the proxy falls back to the
 * CALENDAR_ICS_URL environment variable on Vercel (shared by all devices).
 */
export async function fetchCalendarText(url: string): Promise<string> {
  const endpoint = url ? `/api/calendar?url=${encodeURIComponent(url)}` : '/api/calendar';
  const res = await fetch(endpoint, { cache: 'no-store' });
  if (res.status === 404 && !url) throw new NotConfiguredError();
  if (!res.ok) throw new Error((await res.text()) || `Calendar error ${res.status}`);
  const text = await res.text();
  if (!text.includes('BEGIN:VCALENDAR')) {
    if (!url) throw new NotConfiguredError();
    throw new Error('That link did not return a calendar');
  }
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ text, fetchedAt: Date.now() }));
  } catch {
    // storage full: ignore, we just won't have an offline copy
  }
  return text;
}

export class NotConfiguredError extends Error {
  constructor() {
    super('Calendar not connected');
  }
}

// ---------- Parsing ----------

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

/** Expands the feed (including weekly repeats) into sessions between `from` and `to`. */
export function parseSessions(
  icsText: string,
  from: Date,
  to: Date,
  classes: ClassGroup[]
): CalendarSession[] {
  const root = new ICAL.Component(ICAL.parse(icsText));

  for (const tz of root.getAllSubcomponents('vtimezone')) {
    try {
      ICAL.TimezoneService.register(tz);
    } catch {
      // already registered
    }
  }

  const vevents = root.getAllSubcomponents('vevent');
  const masters = new Map<string, ICAL.Event>();
  const exceptions: ICAL.Event[] = [];
  for (const ve of vevents) {
    const ev = new ICAL.Event(ve);
    if (ev.isRecurrenceException()) exceptions.push(ev);
    else masters.set(ev.uid, ev);
  }
  for (const ex of exceptions) {
    const master = masters.get(ex.uid);
    if (master) master.relateException(ex);
    else masters.set(`${ex.uid}-${ex.recurrenceId?.toString()}`, ex);
  }

  const links = getManualLinks();
  const sessions: CalendarSession[] = [];
  const push = (title: string, location: string, start: Date, end: Date, key: string) => {
    if (end < from || start > to) return;
    sessions.push({
      key,
      title,
      location,
      start,
      end,
      date: toISODate(start),
      classId: matchClass(title, location, classes, links),
      ignored: links[normaliseTitle(title)] === IGNORE,
    });
  };

  for (const ev of masters.values()) {
    if (ev.startDate?.isDate) continue; // skip all-day events (holidays etc.)
    if (ev.isRecurring()) {
      const it = ev.iterator();
      let next: ICAL.Time | null;
      let guard = 0;
      while ((next = it.next()) && guard++ < 2000) {
        const occ = ev.getOccurrenceDetails(next);
        const start = occ.startDate.toJSDate();
        if (start > to) break;
        const item = occ.item;
        if ((item.component.getFirstPropertyValue('status') as string)?.toUpperCase() === 'CANCELLED') continue;
        push(item.summary ?? '', item.location ?? '', start, occ.endDate.toJSDate(), `${ev.uid}@${start.getTime()}`);
      }
    } else {
      const start = ev.startDate.toJSDate();
      push(ev.summary ?? '', ev.location ?? '', start, ev.endDate.toJSDate(), `${ev.uid}@${start.getTime()}`);
    }
  }

  return sessions.sort((a, b) => a.start.getTime() - b.start.getTime());
}

// ---------- Matching events to classes ----------

export function normaliseTitle(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

const TOWN_PATTERNS: Array<[Town, RegExp]> = [
  ['Ja-Ela', /ja[\s\-.]*ela|jaela|ජා[\s\-]*ඇ[ළල]|ජාඇල/i],
  ['Welipillewa', /\bweli\b|weli[\s\-]*pill?[ae]wa|welipillewa|වැලිපිල්ලෑව|වැලිපිල්ලැව/i],
];

function findTown(text: string): Town | null {
  for (const [town, re] of TOWN_PATTERNS) if (re.test(text)) return town;
  return null;
}

function findGrade(text: string): number | null {
  const t = text.toLowerCase();
  // "Grade 10", "Gr 10", "G10", "10 ශ්‍රේණිය", "10 වසර", "grade10"
  const explicit =
    t.match(/\b(?:grade|gr|g)\s*\.?\s*(1[0-3]|[6-9])\b/) ||
    t.match(/\b(1[0-3]|[6-9])\s*(?:ශ්‍රේණිය|ශ්රේණිය|වසර|th|st|nd|rd)/);
  if (explicit) return Number(explicit[1]);
  if (/\bo\/?l\b/.test(t)) return 11;
  // Any lone number 6-13 (ignore years like 2026 and times like 4.30)
  const nums = [...t.matchAll(/(?<![\d.:])(1[0-3]|[6-9])(?![\d.:])/g)].map((m) => Number(m[1]));
  const uniq = [...new Set(nums)];
  return uniq.length === 1 ? uniq[0] : null;
}

/**
 * Works out which class an event belongs to from its title (and location).
 * A link the teacher set by hand always wins.
 */
export function matchClass(
  title: string,
  location: string,
  classes: ClassGroup[],
  links: Record<string, string> = getManualLinks()
): string | null {
  const manual = links[normaliseTitle(title)];
  if (manual === IGNORE) return null;
  if (manual && classes.some((c) => c.id === manual)) return manual;

  // Private (individual / group) classes: the event title is the class name.
  const norm = normaliseTitle(title);
  const named = classes.find(
    (c) => (c.kind === 'private' || c.town === 'Private') && c.name && normaliseTitle(c.name) === norm
  );
  if (named) return named.id;

  // Group / individual events never auto-match an institute class.
  if (/\b(group|individual|indiv|personal)\b/i.test(title)) return null;

  const text = `${title} ${location}`;

  // "CM27" = Combined Maths, 2027 A/L batch -> SIP College (Ja-Ela) Grade 13 / 12
  const cm = title.match(/\bcm\s*'?(\d{2})\b/i);
  if (cm) {
    const grade = alBatchToGrade(2000 + Number(cm[1]));
    const al = classes.filter(
      (c) => c.grade === grade && c.subject === 'Combined Mathematics' && c.kind !== 'private'
    );
    if (al.length === 1) return al[0].id;
  }

  const grade = findGrade(title) ?? findGrade(location);
  if (!grade) return null;
  const town = findTown(text);
  const candidates = classes.filter((c) => c.grade === grade && (!town || c.town === town));
  return candidates.length === 1 ? candidates[0].id : null;
}

/**
 * A/L exam year -> current grade. The 2027 batch is in Grade 13 from about
 * September 2026 until their exam, and the 2028 batch is in Grade 12.
 */
export function alBatchToGrade(examYear: number, today = new Date()): number {
  const schoolYear = today.getMonth() >= 8 ? today.getFullYear() + 1 : today.getFullYear();
  return 13 - (examYear - schoolYear);
}

export function formatTime(d: Date): string {
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function formatTimeRange(s: CalendarSession): string {
  return `${formatTime(s.start)} – ${formatTime(s.end)}`;
}
