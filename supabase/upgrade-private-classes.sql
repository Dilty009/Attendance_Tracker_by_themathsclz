-- ============================================================
-- Upgrade: Individual & Group (private) classes
-- Run once in Supabase -> SQL Editor. Safe to run again.
-- Existing classes, students, attendance and payments are kept as they are.
-- ============================================================

-- 1. Allow a third section ("Private") and classes without a grade
ALTER TABLE public.classes DROP CONSTRAINT IF EXISTS classes_town_check;
ALTER TABLE public.classes DROP CONSTRAINT IF EXISTS classes_grade_check;
ALTER TABLE public.classes
  ADD CONSTRAINT classes_town_check CHECK (town IN ('Ja-Ela', 'Welipillewa', 'Private'));
ALTER TABLE public.classes
  ADD CONSTRAINT classes_grade_check CHECK (grade = 0 OR grade BETWEEN 6 AND 13);

-- 2. New class fields
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'institute';
ALTER TABLE public.classes DROP CONSTRAINT IF EXISTS classes_kind_check;
ALTER TABLE public.classes
  ADD CONSTRAINT classes_kind_check CHECK (kind IN ('institute', 'private'));
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS daily_fee INTEGER; -- fee per class day

-- 3. Fee charged for each day attended (private classes; can differ day to day)
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS fee INTEGER;

-- 4. Classes that were on the timetable but not held (e.g. teacher unavailable)
CREATE TABLE IF NOT EXISTS public.cancelled_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id TEXT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  date TEXT NOT NULL, -- Format: YYYY-MM-DD
  reason TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(class_id, date)
);
ALTER TABLE public.cancelled_classes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated full access to cancelled_classes" ON public.cancelled_classes;
CREATE POLICY "Authenticated full access to cancelled_classes"
  ON public.cancelled_classes FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Individual & Group classes are paid per class day: their payments use the
-- class date (YYYY-MM-DD) in the "month" column, so no change is needed there.
