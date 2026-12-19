import { calculateExpectedFee } from '../data/defaultClasses';
import { AttendanceRecord, ClassGroup, Student, Town } from '../types';

/** Where each section's classes are held. */
export const SECTIONS: Record<Town, { title: string; subtitle: string }> = {
  'Ja-Ela': { title: 'SIP College', subtitle: 'Ja-Ela' },
  Welipillewa: { title: 'Bright Way', subtitle: 'Welipillewa' },
  Private: { title: 'Individual & Group', subtitle: 'My own classes' },
};

export const SECTION_ORDER: Town[] = ['Ja-Ela', 'Welipillewa', 'Private'];

export function isPrivateClass(c: ClassGroup | undefined | null): boolean {
  return !!c && (c.kind === 'private' || c.town === 'Private');
}

/** Short name for pills and lists: "Grade 10" or the private class name. */
export function classTitle(c: ClassGroup): string {
  return isPrivateClass(c) ? c.name || 'Private class' : `Grade ${c.grade}`;
}

/** Name with its place: "SIP College · Gr 10" or "Ayashi G11". */
export function classShortLabel(c: ClassGroup): string {
  return isPrivateClass(c) ? c.name || 'Private class' : `${SECTIONS[c.town].title} · Gr ${c.grade}`;
}

/** Full description: "SIP College (Ja-Ela) · Grade 10 Mathematics". */
export function classLongLabel(c: ClassGroup): string {
  if (isPrivateClass(c)) return `${c.name || 'Private class'} · ${c.subject}`;
  return `${SECTIONS[c.town].title} (${c.town}) · Grade ${c.grade} ${c.subject}`;
}

/** Sinhala description used in WhatsApp messages, without the word "පන්තිය". */
export function classDescriptorSi(c: ClassGroup): string {
  if (isPrivateClass(c)) return `${c.name ?? ''} ${c.subject_si}`.trim();
  return `${c.town_si} - ${c.grade} ශ්‍රේණිය ${c.subject_si}`;
}

const DEFAULT_SESSION_HOURS = 1;

/** Hours a student attended in a month (present days only). */
export function hoursInMonth(
  studentId: string,
  cls: ClassGroup,
  month: string,
  attendance: AttendanceRecord[]
): number {
  let total = 0;
  for (const a of attendance) {
    if (a.student_id !== studentId || a.status !== 'present' || !a.date.startsWith(month)) continue;
    total += a.hours ?? cls.default_hours ?? DEFAULT_SESSION_HOURS;
  }
  return Math.round(total * 100) / 100;
}

/**
 * Fee due for a month. Institute classes: the monthly fee.
 * Private classes: hours attended × hourly rate. Half / free cards apply to both.
 */
export function expectedFeeFor(
  student: Student,
  cls: ClassGroup,
  month: string,
  attendance: AttendanceRecord[]
): number {
  if (isPrivateClass(cls)) {
    const hours = hoursInMonth(student.id, cls, month, attendance);
    return calculateExpectedFee(Math.round(hours * (cls.hourly_rate ?? 0)), student.fee_type);
  }
  return calculateExpectedFee(cls.monthly_fee, student.fee_type);
}

export function formatHours(h: number): string {
  const rounded = Math.round(h * 100) / 100;
  return `${rounded} ${rounded === 1 ? 'hr' : 'hrs'}`;
}

/** Turns a class name into a URL-safe id: "GROUP CS - CM27" -> "pv-group-cs-cm27-x8f2". */
export function makePrivateClassId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 30);
  return `pv-${slug || 'class'}-${Math.random().toString(36).slice(2, 6)}`;
}
