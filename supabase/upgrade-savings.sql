-- ============================================================
-- Upgrade: savings put aside from each institute's income
-- Run once in Supabase -> SQL Editor. Safe to run again.
-- Only adds a new table; existing data is not touched.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.savings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  town TEXT NOT NULL CHECK (town IN ('Ja-Ela', 'Welipillewa', 'Private')),
  month TEXT NOT NULL, -- Income it came from. Format: YYYY-MM (Individual & Group: class day YYYY-MM-DD)
  amount INTEGER NOT NULL CHECK (amount > 0),
  saved_at TEXT NOT NULL, -- Format: YYYY-MM-DD
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.savings ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.savings TO authenticated;
DROP POLICY IF EXISTS "Authenticated full access to savings" ON public.savings;
CREATE POLICY "Authenticated full access to savings"
  ON public.savings FOR ALL TO authenticated USING (true) WITH CHECK (true);
