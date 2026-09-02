-- JurisPurama — Échelle anti-résiliation (RETENTION-BRIEF.md, moule @purama/retention)
-- Run: docker exec psql jurispurama < schema-retention.sql

-- 1. Verrou anti-doublon -50%x3 (offre 1 seule fois dans la vie du compte)
ALTER TABLE jurispurama.jurispurama_users
  ADD COLUMN IF NOT EXISTS retention_offer_used_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS retention_offer_coupon_id TEXT,
  ADD COLUMN IF NOT EXISTS retention_offer_source TEXT,
  ADD COLUMN IF NOT EXISTS retention_canceled_at TIMESTAMPTZ;

DO $$ BEGIN
  ALTER TABLE jurispurama.jurispurama_users
    ADD CONSTRAINT jurispurama_users_retention_offer_source_check
    CHECK (retention_offer_source IS NULL OR retention_offer_source IN ('flow', 'email_j30'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMENT ON COLUMN jurispurama.jurispurama_users.retention_offer_used_at IS
  'RETENTION-BRIEF.md §3 — posé une seule fois, jamais réinitialisé. Sert de verrou atomique via UPDATE ... WHERE retention_offer_used_at IS NULL.';
COMMENT ON COLUMN jurispurama.jurispurama_users.retention_canceled_at IS
  'Date de déclenchement de l''étape feedback (cancel_at_period_end posé). Pilote les emails J+7/J+30 du cron email-sequences.';

-- 2. Journal §3 (anonymisable, taux de rétention par étape)
CREATE TABLE IF NOT EXISTS jurispurama.retention_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES jurispurama.jurispurama_users(id) ON DELETE CASCADE,
  step TEXT NOT NULL,
  action TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT retention_events_step_check CHECK (
    step IN ('pertes', 'pause', 'palier', 'annuel', 'discount50', 'feedback')
  ),
  CONSTRAINT retention_events_action_check CHECK (
    action IN ('viewed', 'accepted', 'declined')
  )
);

CREATE INDEX IF NOT EXISTS retention_events_user_idx
  ON jurispurama.retention_events (user_id, created_at DESC);

ALTER TABLE jurispurama.retention_events ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'jurispurama'
      AND tablename = 'retention_events'
      AND policyname = 'retention_events_own_read'
  ) THEN
    CREATE POLICY retention_events_own_read ON jurispurama.retention_events
      FOR SELECT
      USING (
        user_id IN (
          SELECT id FROM jurispurama.jurispurama_users WHERE auth_user_id = auth.uid()
        )
      );
  END IF;
END $$;

-- 3. Emails de suivi J+7/J+30 post-résiliation (cron email-sequences existant, jamais un nouveau cron)
ALTER TABLE jurispurama.jurispurama_email_sequences
  DROP CONSTRAINT IF EXISTS jurispurama_email_sequences_type_check;

ALTER TABLE jurispurama.jurispurama_email_sequences
  ADD CONSTRAINT jurispurama_email_sequences_type_check CHECK (
    email_type IN (
      'welcome','day1_tip','day3','day7_upgrade','day14','day21','day30_winback',
      'referral_success','palier','concours',
      'retention_followup_j7','retention_followup_j30'
    )
  );
