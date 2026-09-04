-- Couche sociale transverse ENTRAIDE — mise en relation + missions collectives + contact sécurisé
-- @purama/entraide MOULE-ENTRAIDE.md §7 (schéma jurispurama)

-- Profils de mise en relation (opt-in, 1 ligne par user qui active l'entraide).
CREATE TABLE IF NOT EXISTS jurispurama.entraide_profils (
  user_id            uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  skills_offered     text[] NOT NULL DEFAULT '{}',
  skills_needed      text[] NOT NULL DEFAULT '{}',
  availability_days  text[] NOT NULL DEFAULT '{}',
  radius_km          integer,
  location_lat       double precision,
  location_lng       double precision,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE jurispurama.entraide_profils ENABLE ROW LEVEL SECURITY;

-- Blocage unilatéral (n'implique jamais la personne bloquée).
CREATE TABLE IF NOT EXISTS jurispurama.entraide_blocages (
  blocker_id  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id)
);
ALTER TABLE jurispurama.entraide_blocages ENABLE ROW LEVEL SECURITY;

-- Missions COLLECTIVES — table séparée de toute mission solo existante (≥2 participants requis).
CREATE TABLE IF NOT EXISTS jurispurama.missions_collectives (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title             text NOT NULL,
  description       text NOT NULL DEFAULT '',
  min_participants  integer NOT NULL CHECK (min_participants >= 2),
  max_participants  integer,
  status            text NOT NULL DEFAULT 'ouverte'
                     CHECK (status IN ('ouverte','prete','en_cours','terminee','annulee')),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (max_participants IS NULL OR max_participants >= min_participants)
);
CREATE TABLE IF NOT EXISTS jurispurama.missions_collectives_participants (
  mission_id  uuid NOT NULL REFERENCES jurispurama.missions_collectives(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (mission_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_missions_collectives_status ON jurispurama.missions_collectives(status);
ALTER TABLE jurispurama.missions_collectives ENABLE ROW LEVEL SECURITY;
ALTER TABLE jurispurama.missions_collectives_participants ENABLE ROW LEVEL SECURITY;

-- Demandes de contact — jamais de PII stockée, uniquement le workflow d'autorisation.
CREATE TABLE IF NOT EXISTS jurispurama.entraide_contact_requests (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status        text NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','accepted','declined','expired','blocked')),
  message       text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  responded_at  timestamptz
);
CREATE INDEX IF NOT EXISTS idx_entraide_contact_requester_day
  ON jurispurama.entraide_contact_requests(requester_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_entraide_contact_one_pending
  ON jurispurama.entraide_contact_requests(requester_id, recipient_id)
  WHERE status = 'pending';
ALTER TABLE jurispurama.entraide_contact_requests ENABLE ROW LEVEL SECURITY;

-- Signalements — lecture réservée admin/service_role.
CREATE TABLE IF NOT EXISTS jurispurama.entraide_signalements (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id   uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason        text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE jurispurama.entraide_signalements ENABLE ROW LEVEL SECURITY;

-- Policies (lecture publique profils/missions, écriture service_role, pas de policies DELETE/INSERT/UPDATE authenticated — transitions passent par les fonctions pures).
DO $$ BEGIN
  CREATE POLICY entraide_profils_read_all ON jurispurama.entraide_profils
    FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY entraide_profils_write_self ON jurispurama.entraide_profils
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY entraide_blocages_self ON jurispurama.entraide_blocages
    FOR ALL USING (auth.uid() = blocker_id) WITH CHECK (auth.uid() = blocker_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY missions_collectives_read_all ON jurispurama.missions_collectives
    FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY missions_collectives_participants_read_all ON jurispurama.missions_collectives_participants
    FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY entraide_contact_requests_parties ON jurispurama.entraide_contact_requests
    FOR SELECT USING (auth.uid() IN (requester_id, recipient_id));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY entraide_signalements_insert_self ON jurispurama.entraide_signalements
    FOR INSERT WITH CHECK (auth.uid() = reporter_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- GRANTs (authenticated lit, service_role écrit).
GRANT SELECT, INSERT, UPDATE, DELETE ON jurispurama.entraide_profils TO authenticated;
GRANT ALL ON jurispurama.entraide_profils TO service_role;

GRANT SELECT, INSERT, DELETE ON jurispurama.entraide_blocages TO authenticated;
GRANT ALL ON jurispurama.entraide_blocages TO service_role;

GRANT SELECT ON jurispurama.missions_collectives, jurispurama.missions_collectives_participants TO authenticated;
GRANT ALL ON jurispurama.missions_collectives, jurispurama.missions_collectives_participants TO service_role;

GRANT SELECT ON jurispurama.entraide_contact_requests TO authenticated;
GRANT ALL ON jurispurama.entraide_contact_requests TO service_role;

GRANT INSERT ON jurispurama.entraide_signalements TO authenticated;
GRANT ALL ON jurispurama.entraide_signalements TO service_role;
