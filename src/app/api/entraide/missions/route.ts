// GET /api/entraide/missions — liste missions ouvertes/prêtes
// POST /api/entraide/missions — créer mission collective
import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { createServiceClient } from '@/lib/supabase'
import { persistMissionCollective } from '@/lib/entraide'
import { createMissionCollective } from '@purama/entraide'
import { z } from 'zod'

const CreateMissionSchema = z.object({
  title: z.string().min(3, 'Titre trop court (min 3 caractères)'),
  description: z.string().default(''),
  min_participants: z.number().int().min(2, 'Minimum 2 participants requis'),
  max_participants: z.number().int().nullable().optional(),
})

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
    }

    // Liste missions ouvertes + prêtes (en_cours/terminee/annulee hors liste).
    const { data: missions, error } = await supabase
      .from('missions_collectives')
      .select('*, missions_collectives_participants(user_id)')
      .in('status', ['ouverte', 'prete'])
      .order('created_at', { ascending: false })

    if (error) throw error

    return NextResponse.json({ missions: missions ?? [] })
  } catch (err) {
    console.error('[GET /api/entraide/missions]', err)
    return NextResponse.json(
      { error: 'Erreur lors de la récupération des missions' },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
    }

    const body = await req.json()
    const parsed = CreateMissionSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Données invalides', details: parsed.error.issues },
        { status: 400 }
      )
    }

    const { title, description, min_participants, max_participants } = parsed.data

    // Génère un UUID pour la mission.
    const id = crypto.randomUUID()

    const result = createMissionCollective({
      id,
      organizerId: user.id,
      minParticipants: min_participants,
      maxParticipants: max_participants ?? null,
    })

    if (!result.ok) {
      return NextResponse.json(
        { error: `Impossible de créer la mission: ${result.reason}` },
        { status: 400 }
      )
    }

    // Insert dans la DB.
    const { error: insertError } = await createServiceClient()
      .from('missions_collectives')
      .insert({
        id: result.mission.id,
        organizer_id: user.id,
        title,
        description,
        min_participants: result.mission.minParticipants,
        max_participants: result.mission.maxParticipants,
        status: result.mission.status,
      })

    if (insertError) throw insertError

    // Insert l'organisateur comme premier participant.
    await persistMissionCollective(result.mission)

    return NextResponse.json({ mission: result.mission }, { status: 201 })
  } catch (err) {
    console.error('[POST /api/entraide/missions]', err)
    return NextResponse.json(
      { error: 'Erreur lors de la création de la mission' },
      { status: 500 }
    )
  }
}
