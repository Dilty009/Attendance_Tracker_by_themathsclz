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
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS hourly_rate INTEGER;
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS default_hours NUMERIC(4,2);

-- 3. Hours attended per day (used to work out hourly fees)
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS hours NUMERIC(4,2);
