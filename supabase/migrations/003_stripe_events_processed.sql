-- T4 Claude — 2026-09-26
-- Idempotence webhook Stripe : Stripe garantit une livraison "at-least-once", un même
-- event.id peut être rejoué. Sans garde, checkout.session.completed/invoice.payment_succeeded
-- double-créditent jurispurama_wallet_transactions/commissions parrainage à chaque rejeu.
-- Table de claim-first : un INSERT réussi = premier traitement, une violation de contrainte
-- unique = rejeu déjà traité (skip). Pattern identique à bala/vida/akasha-ai/vida-assoc.
CREATE TABLE IF NOT EXISTS jurispurama.stripe_events_processed (
  event_id text PRIMARY KEY,
  event_type text,
  processed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE jurispurama.stripe_events_processed ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_only" ON jurispurama.stripe_events_processed;
CREATE POLICY "service_role_only" ON jurispurama.stripe_events_processed
  FOR ALL
  USING (false)
  WITH CHECK (false);
