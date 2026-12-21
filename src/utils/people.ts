import { Student } from '../types';
import { formatSriLankaWhatsAppNumber, phoneContacts } from './whatsapp';

/*
 * A row in "students" is one student in one class, with that class's fee card, attendance
 * and payments. A student who attends several classes has one row per class, and the rows
 * share the same card code, so one QR works in all of them.
 */

/** The code on the student's QR card, the same in every class they attend. */
export function cardCode(s: Student): string {
  return s.qr_code || s.student_code;
}

/** All of this student's rows, one per class. Includes the given one. */
export function enrolmentsOf(s: Student, students: Student[]): Student[] {
  const code = cardCode(s);
  return students.filter((x) => cardCode(x) === code);
}

/** The row the card was first made for; the given one if that class was removed. */
export function homeEnrolment(s: Student, students: Student[]): Student {
  const code = cardCode(s);
  return students.find((x) => x.student_code === code) ?? s;
}

/** Rows for a scanned or typed code. Codes from before two entries were joined still work. */
export function findByCode(rawCode: string, students: Student[]): Student[] {
  const code = rawCode.trim().toUpperCase();
  const match =
    students.find((s) => s.student_code.toUpperCase() === code) ??
    students.find((s) => cardCode(s).toUpperCase() === code);
  return match ? enrolmentsOf(match, students) : [];
}

/** Rows grouped by student, in the order given. */
export function groupPeople(students: Student[]): Student[][] {
  const map = new Map<string, Student[]>();
  for (const s of students) {
    const rows = map.get(cardCode(s));
    if (rows) rows.push(s);
    else map.set(cardCode(s), [s]);
  }
  return [...map.values()];
}

/** Two separate entries that look like the same student. */
export interface DuplicatePair {
  key: string;
  a: Student[];
  b: Student[];
}

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

/**
 * Finds students who were added again for a second class. Either the full name is the same
 * (and the phone numbers don't disagree), or a phone number and the first name are the same.
 * Brothers and sisters share a parent's number but not a first name.
 */
export function findDuplicates(students: Student[]): DuplicatePair[] {
  const people = groupPeople(students).map((rows) => {
    const name = normalizeName(rows[0].name);
    return {
      rows,
      name,
      first: name.split(' ')[0],
      phones: new Set(
        rows.flatMap((r) => phoneContacts(r).map((c) => formatSriLankaWhatsAppNumber(c.phone)))
      ),
      classIds: new Set(rows.map((r) => r.class_id)),
    };
  });

  const pairs: DuplicatePair[] = [];
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const a = people[i];
      const b = people[j];
      if (!a.first || a.first !== b.first) continue;
      if ([...a.classIds].some((id) => b.classIds.has(id))) continue;
      const samePhone = [...a.phones].some((p) => b.phones.has(p));
      const phoneMissing = a.phones.size === 0 || b.phones.size === 0;
      if (samePhone || (a.name === b.name && phoneMissing)) {
        pairs.push({
          key: [cardCode(a.rows[0]), cardCode(b.rows[0])].sort().join('|'),
          a: a.rows,
          b: b.rows,
        });
      }
    }
  }
  return pairs;
}
