import { DEFAULT_CLASSES, calculateExpectedFee } from '../data/defaultClasses';
import { AttendanceRecord, ClassGroup, PaymentRecord, Student, Town } from '../types';

/** Where each section's classes are held. */
export const SECTIONS: Record<Town, { title: string; subtitle: string }> = {
  'Ja-Ela': { title: 'SIP College', subtitle: 'Ja-Ela' },
  Welipillewa: { title: 'Bright Way', subtitle: 'Welipillewa' },
  Private: { title: 'Individual & Group', subtitle: 'My own classes' },
};

/** Share of the class fees each institute keeps (%). The teacher's own classes have none. */
export const INSTITUTE_FEE_PERCENT: Record<Town, number> = {
  'Ja-Ela': 25,
  Welipillewa: 20,
  Private: 0,
};

/** What the teacher receives from the fees collected in a section, after the institute's share. */
export function teacherShare(town: Town, collected: number): number {
  return collected - Math.round((collected * INSTITUTE_FEE_PERCENT[town]) / 100);
}

export const SECTION_ORDER: Town[] = ['Ja-Ela', 'Welipillewa', 'Private'];

export function isPrivateClass(c: ClassGroup | undefined | null): boolean {
  return !!c && (c.kind === 'private' || c.town === 'Private');
}

const STANDARD_IDS = new Set(DEFAULT_CLASSES.map((c) => c.id));

/** A class the teacher added at an institute, next to its standard grade classes. Has no grade (0). */
export function isAddedInstituteClass(c: ClassGroup): boolean {
  return !isPrivateClass(c) && !STANDARD_IDS.has(c.id);
}

/** Institute classes by grade, then the added ones by name. Individual & Group keeps its order. */
export function orderClasses(classes: ClassGroup[]): ClassGroup[] {
  return SECTION_ORDER.flatMap((town) => {
    const list = classes.filter((c) => c.town === town);
    return town === 'Private' ? list : list.sort(compareInstituteClasses);
  });
}

export function compareInstituteClasses(a: ClassGroup, b: ClassGroup): number {
  return (
    (a.grade || 99) - (b.grade || 99) ||
    classTitle(a).localeCompare(classTitle(b), undefined, { numeric: true })
  );
}

/** Short name for pills and lists: "Grade 10", or the name given to the class. */
export function classTitle(c: ClassGroup): string {
  return isPrivateClass(c) ? c.name || 'Private class' : c.name || `Grade ${c.grade}`;
}

/** Name with its place: "SIP College · Gr 10" or "Ayashi G11". */
export function classShortLabel(c: ClassGroup): string {
  return isPrivateClass(c) ? c.name || 'Private class' : `${SECTIONS[c.town].title} · ${c.name || `Gr ${c.grade}`}`;
}

/** Full description: "SIP College (Ja-Ela) · Grade 10 Mathematics". */
export function classLongLabel(c: ClassGroup): string {
  if (isPrivateClass(c)) return `${c.name || 'Private class'} · ${c.subject}`;
  const what = c.name ? `${c.name} · ${c.subject}` : `Grade ${c.grade} ${c.subject}`;
  return `${SECTIONS[c.town].title} (${c.town}) · ${what}`;
}

/** Sinhala description with the institute: "SIP College (ජා-ඇළ) - 6 ශ්‍රේණිය ගණිතය". */
export function classDescriptorWithInstituteSi(c: ClassGroup): string {
  if (isPrivateClass(c)) return classDescriptorSi(c);
  return `${SECTIONS[c.town].title} (${c.town_si}) - ${c.name || `${c.grade} ශ්‍රේණිය`} ${c.subject_si}`;
}

/** Sinhala description used in WhatsApp messages, without the word "පන්තිය". */
export function classDescriptorSi(c: ClassGroup): string {
  if (isPrivateClass(c)) return `${c.name ?? ''} ${c.subject_si}`.trim();
  return `${c.town_si} - ${c.name || `${c.grade} ශ්‍රේණිය`} ${c.subject_si}`;
}

/** Days a student attended in a month and the total of those days' fees (private classes). */
export function daysInMonth(
  studentId: string,
  cls: ClassGroup,
  month: string,
  attendance: AttendanceRecord[]
): { days: number; total: number } {
  let days = 0;
  let total = 0;
  for (const a of attendance) {
    if (a.student_id !== studentId || a.status !== 'present' || !a.date.startsWith(month)) continue;
    days++;
    total += a.fee ?? cls.daily_fee ?? 0;
  }
  return { days, total };
}

/** Payment key: the month for institute classes, the class day for Individual & Group. */
export function paymentKeyFor(cls: ClassGroup | undefined, date: string): string {
  return isPrivateClass(cls) ? date : date.slice(0, 7);
}

const WAIVED_NOTE = 'No fee: did not attend';

/**
 * A month the student did not attend, so no fee is expected. Saved as a Rs. 0 payment with a
 * fixed note: it adds nothing to income, needs no database change, and older versions of the
 * app also stop counting the month as pending.
 */
export const WAIVED_PAYMENT = { amount: 0, note: WAIVED_NOTE } as const;

export function isWaived(payment: PaymentRecord | undefined): boolean {
  return payment?.amount === WAIVED_PAYMENT.amount && payment.note === WAIVED_NOTE;
}

export interface ClassDay {
  date: string; // YYYY-MM-DD
  fee: number; // after half / free card
  attended: boolean;
  payment?: PaymentRecord;
}

/**
 * Individual & Group classes are paid per class day. Lists the days in a month a student
 * attended (or paid for), with each day's fee and payment, and the totals.
 */
export function privateMonthDays(
  student: Student,
  cls: ClassGroup,
  month: string,
  attendance: AttendanceRecord[],
  payments: PaymentRecord[]
): { days: ClassDay[]; total: number; paid: number; due: number; unpaid: ClassDay[] } {
  const byDate = new Map<string, ClassDay>();
  for (const a of attendance) {
    if (a.student_id !== student.id || a.status !== 'present' || !a.date.startsWith(month)) continue;
    byDate.set(a.date, {
      date: a.date,
      fee: calculateExpectedFee(a.fee ?? cls.daily_fee ?? 0, student.fee_type),
      attended: true,
    });
  }
  for (const p of payments) {
    if (p.student_id !== student.id || p.month.length !== 10 || !p.month.startsWith(month)) continue;
    const day = byDate.get(p.month) ?? { date: p.month, fee: p.amount, attended: false };
    day.payment = p;
    byDate.set(p.month, day);
  }
  const days = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const unpaid = days.filter((d) => !d.payment && d.fee > 0);
  return {
    days,
    total: days.reduce((s, d) => s + (d.attended ? d.fee : 0), 0),
    paid: days.reduce((s, d) => s + (d.payment?.amount ?? 0), 0),
    due: unpaid.reduce((s, d) => s + d.fee, 0),
    unpaid,
  };
}

/**
 * Fee due for a month. Institute classes: the monthly fee.
 * Private classes: the sum of the day fees for days attended. Half / free cards apply to both.
 */
export function expectedFeeFor(
  student: Student,
  cls: ClassGroup,
  month: string,
  attendance: AttendanceRecord[]
): number {
  if (isPrivateClass(cls)) {
    const { total } = daysInMonth(student.id, cls, month, attendance);
    return calculateExpectedFee(total, student.fee_type);
  }
  return calculateExpectedFee(cls.monthly_fee, student.fee_type);
}


/** Turns a class name into a URL-safe id: "GROUP CS - CM27" -> "pv-group-cs-cm27-x8f2". */
export function makeClassId(town: Town, name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 30);
  const prefix = town === 'Private' ? 'pv' : `${town.toLowerCase()}-x`;
  return `${prefix}-${slug || 'class'}-${Math.random().toString(36).slice(2, 6)}`;
}
