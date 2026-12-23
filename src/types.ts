/** 'Private' = the teacher's own individual & group classes (not at an institute). */
export type Town = 'Ja-Ela' | 'Welipillewa' | 'Private';
export type ClassKind = 'institute' | 'private';
export type Subject = 'Mathematics' | 'Combined Mathematics';
export type FeeType = 'full' | 'half' | 'free';
export type AttendanceStatus = 'present' | 'absent';
export type MarkedVia = 'tap' | 'qr';

export interface ClassGroup {
  id: string;
  town: Town;
  town_si: string;
  grade: number;
  subject: Subject;
  subject_si: string;
  monthly_fee: number;
  day_of_week?: string;
  /** 'private' classes are named freely and charged by the hour. */
  kind?: ClassKind | null;
  /**
   * Display name, e.g. "Ayashi G11" or "GROUP CS - CM27". Optional for institute classes,
   * where it replaces "Grade 13" (e.g. "CM27 Theory").
   */
  name?: string | null;
  /** Private classes: fee per class day agreed with parents (Rs.). */
  daily_fee?: number | null;
  /** Invite link of the class's WhatsApp group, e.g. https://chat.whatsapp.com/AbC123. */
  whatsapp_group_link?: string | null;
}

/** One student in one class. See utils/people.ts for students who attend several classes. */
export interface Student {
  id: string;
  student_code: string;
  /** Code on the QR card, shared by the student's rows in other classes. Empty = student_code. */
  qr_code?: string | null;
  name: string;
  class_id: string;
  /** Student's own number; '' when they have no phone. Missing before the database upgrade. */
  student_whatsapp?: string | null;
  /** Parent's number; '' when they have no phone. */
  parent_whatsapp: string;
  fee_type: FeeType;
  active: boolean;
  created_at: string;
}

export interface AttendanceRecord {
  id: string;
  student_id: string;
  class_id: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  marked_via: MarkedVia;
  marked_at: string;
  /** Private classes: fee for this day, when it differs from the class's daily fee. */
  fee?: number | null;
}

/** A class that was on the timetable but did not take place on a date. */
export interface CancelledClass {
  id: string;
  class_id: string;
  date: string; // YYYY-MM-DD
  reason?: string;
}

/**
 * Institute classes: one payment per month (month = YYYY-MM).
 * Individual & Group classes: one payment per class day (month = YYYY-MM-DD).
 */
export interface PaymentRecord {
  id: string;
  student_id: string;
  class_id: string;
  month: string; // YYYY-MM, or YYYY-MM-DD for a class-day payment
  amount: number;
  card_type: FeeType;
  paid_at: string; // YYYY-MM-DD
  note?: string;
}

/** Part of the teacher's income from one section that was put into savings. */
export interface SavingRecord {
  id: string;
  town: Town;
  /** Income the money came from: a month (YYYY-MM), or a class day (YYYY-MM-DD) for Individual & Group. */
  month: string;
  amount: number;
  saved_at: string; // YYYY-MM-DD
}

export type TabKey = 'dashboard' | 'attendance' | 'payments' | 'students';
