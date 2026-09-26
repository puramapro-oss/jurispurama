// POST /api/entraide/missions/[id]?action=join|leave|start|complete|cancel
import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { createServiceClient } from '@/lib/supabase'
import { persistMissionCollective, removeMissionParticipant } from '@/lib/entraide'
import {
  joinMission,
  leaveMission,
  startMission,
  completeMission,
  cancelMission,
} from '@purama/entraide'
import type { MissionCollective } from '@purama/entraide'

async function loadMission(id: string): Promise<(MissionCollective & { organizerId: string }) | null> {
  const { data: mission, error } = await createServiceClient()
    .from('missions_collectives')
    .select('*, missions_collectives_participants(user_id)')
    .eq('id', id)
    .single()

  if (error || !mission) return null

  return {
    id: mission.id,
    minParticipants: mission.min_participants,
    maxParticipants: mission.max_participants,
    participantIds: (mission.missions_collectives_participants ?? []).map((p: { user_id: string }) => p.user_id),
    status: mission.status as MissionCollective['status'],
    organizerId: mission.organizer_id,
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
    }

    const { id } = await params
    const action = req.nextUrl.searchParams.get('action')

    if (!action || !['join', 'leave', 'start', 'complete', 'cancel'].includes(action)) {
      return NextResponse.json(
        { error: 'Action invalide. Utilisez ?action=join|leave|start|complete|cancel' },
        { status: 400 }
      )
    }

    const mission = await loadMission(id)
    if (!mission) {
      return NextResponse.json({ error: 'Mission introuvable' }, { status: 404 })
    }

    // R1 Red Team : start/complete/cancel changent le statut d'une mission
    // COLLECTIVE pour tout le monde — le package @purama/entraide documente
    // explicitement (missions.ts:98-100) que c'est à l'app de restreindre ces
    // actions à l'organisateur (`organizer_id`, cf migration 001_entraide.sql) ;
    // ce garde manquait, un utilisateur authentifié quelconque (jamais rejoint
    // la mission) pouvait annuler/démarrer/terminer la mission de n'importe qui.
    if (['start', 'complete', 'cancel'].includes(action) && mission.organizerId !== user.id) {
      return NextResponse.json({ error: "Seul l'organisateur peut effectuer cette action" }, { status: 403 })
    }

    let result
    switch (action) {
      case 'join':
        result = joinMission(mission, user.id)
        break
      case 'leave':
        result = leaveMission(mission, user.id)
        break
      case 'start':
        result = startMission(mission)
        break
      case 'complete':
        result = completeMission(mission)
        break
      case 'cancel':
        result = cancelMission(mission)
        break
      default:
        return NextResponse.json({ error: 'Action non reconnue' }, { status: 400 })
    }

    if (!result.ok) {
      return NextResponse.json(
        { error: `Action refusée : ${result.reason}` },
        { status: 409 }
      )
    }

    await persistMissionCollective(result.mission)
    // persistMissionCollective() est insert-only (upsert idempotent) — le retrait
    // effectif du participant sur "leave" doit être fait explicitement.
    if (action === 'leave') {
      await removeMissionParticipant(id, user.id)
    }

    return NextResponse.json({ mission: result.mission })
  } catch (err) {
    console.error(`[POST /api/entraide/missions/[id]]`, err)
    return NextResponse.json(
      { error: 'Erreur lors de l\'action sur la mission' },
      { status: 500 }
    )
  }
}
