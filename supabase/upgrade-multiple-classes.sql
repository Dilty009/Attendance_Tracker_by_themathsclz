-- ============================================================
-- Upgrade: one student in several classes with one QR code
-- Run once in Supabase -> SQL Editor. Safe to run again.
-- Nothing already saved is changed, and every QR code already sent keeps working.
--
-- A row in "students" is one student in one class. A student who attends more classes gets
-- one row per class, all with the same qr_code. Empty = the student's own student_code.
-- ============================================================

ALTER TABLE public.students ADD COLUMN IF NOT EXISTS qr_code TEXT;
CREATE INDEX IF NOT EXISTS idx_students_qr_code ON public.students(qr_code);
