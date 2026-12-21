-- ============================================================
-- Upgrade: the student's own WhatsApp number
-- Run once in Supabase -> SQL Editor. Safe to run again.
-- Numbers already saved stay as the parent's number (parent_whatsapp).
-- Both numbers are optional; an empty value means "no number".
-- ============================================================

ALTER TABLE public.students ADD COLUMN IF NOT EXISTS student_whatsapp TEXT NOT NULL DEFAULT '';
