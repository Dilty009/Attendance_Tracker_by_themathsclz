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
  /** Display name for private classes, e.g. "Ayashi G11" or "GROUP CS - CM27". */
  name?: string | null;
  /** Rs. per student per hour (private classes). */
  hourly_rate?: number | null;
  /** Usual session length in hours, used when the calendar has no event that day. */
  default_hours?: number | null;
}

export interface Student {
  id: string;
  student_code: string;
  name: string;
  class_id: string;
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
  /** Hours attended (private classes only). */
  hours?: number | null;
}

export interface PaymentRecord {
  id: string;
  student_id: string;
  class_id: string;
  month: string; // YYYY-MM
  amount: number;
  card_type: FeeType;
  paid_at: string; // YYYY-MM-DD
  note?: string;
}

export type TabKey = 'dashboard' | 'attendance' | 'payments' | 'students';
