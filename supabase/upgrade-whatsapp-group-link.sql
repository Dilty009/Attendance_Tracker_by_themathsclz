-- ============================================================
-- Upgrade: WhatsApp group link for each class
-- Run once in Supabase -> SQL Editor. Safe to run again.
-- Nothing else changes; existing data is kept as it is.
-- ============================================================

ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS whatsapp_group_link TEXT;
