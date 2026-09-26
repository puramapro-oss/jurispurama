// Adapter @purama/entraide pour jurispurama — MOULE-ENTRAIDE.md §1
// Implémente les fonctions adapter contre le schéma jurispurama.

import type {
  MutualAidProfile,
  MissionCollective,
} from '@purama/entraide'
import { createServiceClient } from './supabase'

const supabase = createServiceClient()

// §1 Lecture profil — table jurispurama.entraide_profils.
export async function getMutualAidProfile(userId: string): Promise<MutualAidProfile | null> {
  const [profileResult, blockedResult] = await Promise.all([
    supabase.from('entraide_profils').select('*').eq('user_id', userId).single(),
    supabase.from('entraide_blocages').select('blocked_id').eq('blocker_id', userId),
  ])

  if (profileResult.error || !profileResult.data) return null

  const p = profileResult.data
  return {
    userId,
    skillsOffered: p.skills_offered ?? [],
    skillsNeeded: p.skills_needed ?? [],
    availabilityDays: (p.availability_days ?? []) as Array<
      'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'
    >,
    radiusKm: p.radius_km ?? null,
    location:
      p.location_lat !== null && p.location_lng !== null
        ? { lat: p.location_lat, lng: p.location_lng }
        : null,
    blockedUserIds: blockedResult.data?.map((r) => r.blocked_id) ?? [],
  }
}

// §1 Liste des users bloqués par ce profil.
export async function getBlockedUserIds(userId: string): Promise<string[]> {
  const { data } = await supabase.from('entraide_blocages').select('blocked_id').eq('blocker_id', userId)
  return data?.map((r) => r.blocked_id) ?? []
}

// §1 Persiste l'état d'une mission collective après transition (machine à états pure).
export async function persistMissionCollective(mission: MissionCollective): Promise<void> {
  const { id, participantIds, status } = mission
  const { error: missionError } = await supabase
    .from('missions_collectives')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)

  if (missionError) throw new Error(`Failed to persist mission: ${missionError.message}`)

  // INSERT ciblé et idempotent (ON CONFLICT DO NOTHING) — JAMAIS un DELETE-all puis
  // re-INSERT du snapshot complet. Ce dernier pattern est un lost-update réel sous
  // concurrence : 2 join/create simultanés sur la même mission s'écrasent
  // mutuellement (reproduit sur PostgreSQL local réel, cf HANDOFF-R1.md). Le
  // retrait (leave) est géré à part par removeMissionParticipant() (DELETE ciblé
  // par clé primaire, jamais un DELETE de toute la mission).
  if (participantIds.length > 0) {
    const { error: insertError } = await supabase.from('missions_collectives_participants').upsert(
      participantIds.map((user_id) => ({ mission_id: id, user_id })),
      { onConflict: 'mission_id,user_id', ignoreDuplicates: true }
    )
    if (insertError) throw new Error(`Failed to insert participants: ${insertError.message}`)
  }
}

// Retire UN participant précis (action "leave") — DELETE ciblé par clé primaire,
// ne touche jamais les lignes des autres participants.
export async function removeMissionParticipant(missionId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('missions_collectives_participants')
    .delete()
    .eq('mission_id', missionId)
    .eq('user_id', userId)
  if (error) throw new Error(`Failed to remove participant: ${error.message}`)
}

// §1 Compteur anti-spam demandes de contact envoyées aujourd'hui.
export async function getContactRequestsSentToday(userId: string): Promise<number> {
  const today = new Date().toISOString().slice(0, 10)
  const { count } = await supabase
    .from('entraide_contact_requests')
    .select('*', { count: 'exact', head: true })
    .eq('requester_id', userId)
    .gte('created_at', `${today}T00:00:00Z`)

  return count ?? 0
}

// §1 Vérifie s'il existe une demande `pending` vers ce destinataire.
export async function getPendingRequestToRecipient(
  requesterId: string,
  recipientId: string
): Promise<boolean> {
  const { count } = await supabase
    .from('entraide_contact_requests')
    .select('*', { count: 'exact', head: true })
    .eq('requester_id', requesterId)
    .eq('recipient_id', recipientId)
    .eq('status', 'pending')

  return (count ?? 0) > 0
}

// §1 Date du dernier refus/expiration vers ce destinataire (cooldown).
export async function getLastDeclineOrExpiry(
  requesterId: string,
  recipientId: string
): Promise<Date | null> {
  const { data } = await supabase
    .from('entraide_contact_requests')
    .select('created_at')
    .eq('requester_id', requesterId)
    .eq('recipient_id', recipientId)
    .in('status', ['declined', 'expired'])
    .order('created_at', { ascending: false })
    .limit(1)

  return data?.[0]?.created_at ? new Date(data[0].created_at) : null
}

// §1 Résolution du canal de contact (messagerie interne) — NE s'exécute QUE si status='accepted'.
// Le canal reste interne et opaque : aucune coordonnée personnelle n'est révélée.
export async function resolveContactChannel(requestId: string): Promise<string> {
  const { data: request } = await supabase
    .from('entraide_contact_requests')
    .select('recipient_id, status')
    .eq('id', requestId)
    .single()

  if (!request || request.status !== 'accepted') {
    throw new Error('Contact channel cannot be revealed (request not accepted)')
  }

  // Le canal reste dans JURISPURAMA et ne révèle aucune coordonnée personnelle.
  return `/reseau?contact_request=${encodeURIComponent(requestId)}`
}

// §1 Incrémente le compteur de signalements actifs.
export async function reportProfile(reporterId: string, targetId: string, reason: string): Promise<void> {
  const { error } = await supabase.from('entraide_signalements').insert({
    reporter_id: reporterId,
    target_id: targetId,
    reason,
  })

  if (error) throw new Error(`Failed to report profile: ${error.message}`)
}

// §1 Compte les signalements actifs sur un profil (pour shouldAutoSuspendProfile).
export async function getActiveReportCount(userId: string): Promise<number> {
  const { count } = await supabase
    .from('entraide_signalements')
    .select('*', { count: 'exact', head: true })
    .eq('target_id', userId)

  return count ?? 0
}
