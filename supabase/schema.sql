-- ============================================================
-- Maths Class Attendance & Fee Tracker — Supabase SQL Schema
-- Run this entire script in your Supabase Project -> SQL Editor
-- ============================================================

-- 1. Classes Table (14 pre-seeded classes)
CREATE TABLE IF NOT EXISTS public.classes (
  id TEXT PRIMARY KEY,
  town TEXT NOT NULL CHECK (town IN ('Ja-Ela', 'Welipillewa', 'Private')),
  town_si TEXT NOT NULL,
  grade INTEGER NOT NULL CHECK (grade = 0 OR grade BETWEEN 6 AND 13),
  subject TEXT NOT NULL CHECK (subject IN ('Mathematics', 'Combined Mathematics')),
  subject_si TEXT NOT NULL,
  monthly_fee INTEGER NOT NULL DEFAULT 2000,
  day_of_week TEXT DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'institute' CHECK (kind IN ('institute', 'private')),
  name TEXT,                 -- private classes, e.g. 'GROUP CS - CM27'
  daily_fee INTEGER,         -- private classes: fee per class day agreed with parents
  whatsapp_group_link TEXT   -- invite link of the class's WhatsApp group
);

-- 2. Students Table
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_code TEXT UNIQUE NOT NULL,
  qr_code TEXT, -- code on the QR card, shared by the student's rows in other classes; empty = student_code
  name TEXT NOT NULL,
  class_id TEXT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_whatsapp TEXT NOT NULL DEFAULT '', -- student's own number (optional)
  parent_whatsapp TEXT NOT NULL DEFAULT '',  -- parent's number (optional)
  fee_type TEXT NOT NULL DEFAULT 'full' CHECK (fee_type IN ('full', 'half', 'free')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Attendance Table
CREATE TABLE IF NOT EXISTS public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  date TEXT NOT NULL, -- Format: YYYY-MM-DD
  status TEXT NOT NULL CHECK (status IN ('present', 'absent')),
  marked_via TEXT NOT NULL DEFAULT 'tap' CHECK (marked_via IN ('tap', 'qr')),
  marked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  fee INTEGER, -- private classes: fee for this day
  UNIQUE(student_id, date)
);

-- 4. Payments Table
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  month TEXT NOT NULL, -- Format: YYYY-MM (Individual & Group: class day YYYY-MM-DD)
  amount INTEGER NOT NULL DEFAULT 0,
  card_type TEXT NOT NULL DEFAULT 'full' CHECK (card_type IN ('full', 'half', 'free')),
  paid_at TEXT NOT NULL, -- Format: YYYY-MM-DD
  note TEXT DEFAULT '',
  UNIQUE(student_id, month)
);

-- Indexes for fast mobile queries
-- Classes that were on the timetable but not held
CREATE TABLE IF NOT EXISTS public.cancelled_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id TEXT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  date TEXT NOT NULL, -- Format: YYYY-MM-DD
  reason TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(class_id, date)
);

-- Part of the teacher's income from each section put into savings
CREATE TABLE IF NOT EXISTS public.savings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  town TEXT NOT NULL CHECK (town IN ('Ja-Ela', 'Welipillewa', 'Private')),
  month TEXT NOT NULL, -- Income it came from. Format: YYYY-MM (Individual & Group: class day YYYY-MM-DD)
  amount INTEGER NOT NULL CHECK (amount > 0),
  saved_at TEXT NOT NULL, -- Format: YYYY-MM-DD
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_students_class_id ON public.students(class_id);
CREATE INDEX IF NOT EXISTS idx_students_qr_code ON public.students(qr_code);
CREATE INDEX IF NOT EXISTS idx_attendance_class_date ON public.attendance(class_id, date);
CREATE INDEX IF NOT EXISTS idx_payments_class_month ON public.payments(class_id, month);

-- Enable Row Level Security (Only authenticated teacher can read/write)
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cancelled_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.savings TO authenticated;

CREATE POLICY "Authenticated full access to classes"
  ON public.classes FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access to students"
  ON public.students FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access to attendance"
  ON public.attendance FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access to payments"
  ON public.payments FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access to cancelled_classes"
  ON public.cancelled_classes FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access to savings"
  ON public.savings FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Seed the 14 default classes
INSERT INTO public.classes (id, town, town_si, grade, subject, subject_si, monthly_fee) VALUES
  ('ja-ela-g6', 'Ja-Ela', 'ජා-ඇළ', 6, 'Mathematics', 'ගණිතය', 1500),
  ('ja-ela-g7', 'Ja-Ela', 'ජා-ඇළ', 7, 'Mathematics', 'ගණිතය', 1500),
  ('ja-ela-g8', 'Ja-Ela', 'ජා-ඇළ', 8, 'Mathematics', 'ගණිතය', 1500),
  ('ja-ela-g9', 'Ja-Ela', 'ජා-ඇළ', 9, 'Mathematics', 'ගණිතය', 2000),
  ('ja-ela-g10', 'Ja-Ela', 'ජා-ඇළ', 10, 'Mathematics', 'ගණිතය', 2000),
  ('ja-ela-g11', 'Ja-Ela', 'ජා-ඇළ', 11, 'Mathematics', 'ගණිතය', 2500),
  ('ja-ela-g12', 'Ja-Ela', 'ජා-ඇළ', 12, 'Combined Mathematics', 'සංයුක්ත ගණිතය', 3500),
  ('ja-ela-g13', 'Ja-Ela', 'ජා-ඇළ', 13, 'Combined Mathematics', 'සංයුක්ත ගණිතය', 3500),
  ('welipillewa-g6', 'Welipillewa', 'වැලිපිල්ලෑව', 6, 'Mathematics', 'ගණිතය', 1500),
  ('welipillewa-g7', 'Welipillewa', 'වැලිපිල්ලෑව', 7, 'Mathematics', 'ගණිතය', 1500),
  ('welipillewa-g8', 'Welipillewa', 'වැලිපිල්ලෑව', 8, 'Mathematics', 'ගණිතය', 1500),
  ('welipillewa-g9', 'Welipillewa', 'වැලිපිල්ලෑව', 9, 'Mathematics', 'ගණිතය', 2000),
  ('welipillewa-g10', 'Welipillewa', 'වැලිපිල්ලෑව', 10, 'Mathematics', 'ගණිතය', 2000),
  ('welipillewa-g11', 'Welipillewa', 'වැලිපිල්ලෑව', 11, 'Mathematics', 'ගණිතය', 2500)
ON CONFLICT (id) DO NOTHING;
