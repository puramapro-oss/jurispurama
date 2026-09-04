// GET /api/entraide/profil — charge le profil de mise en relation de l'utilisateur courant
// PUT /api/entraide/profil — crée ou met à jour le profil
import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { createServiceClient } from '@/lib/supabase'
import { getMutualAidProfile } from '@/lib/entraide'
import { z } from 'zod'

const ProfilSchema = z.object({
  skills_offered: z.array(z.string()).default([]),
  skills_needed: z.array(z.string()).default([]),
  availability_days: z
    .array(z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']))
    .default([]),
  radius_km: z.number().int().nullable().optional(),
  location_lat: z.number().nullable().optional(),
  location_lng: z.number().nullable().optional(),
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

    const profile = await getMutualAidProfile(user.id)

    if (!profile) {
      return NextResponse.json({ error: 'Profil introuvable' }, { status: 404 })
    }

    return NextResponse.json({ profile })
  } catch (err) {
    console.error('[GET /api/entraide/profil]', err)
    return NextResponse.json(
      { error: 'Erreur lors de la récupération du profil' },
      { status: 500 }
    )
  }
}

export async function PUT(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
    }

    const body = await req.json()
    const parsed = ProfilSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Données invalides', details: parsed.error.issues },
        { status: 400 }
      )
    }

    const { skills_offered, skills_needed, availability_days, radius_km, location_lat, location_lng } =
      parsed.data

    // Upsert (insert or update).
    const { error } = await createServiceClient()
      .from('entraide_profils')
      .upsert(
        {
          user_id: user.id,
          skills_offered,
          skills_needed,
          availability_days,
          radius_km: radius_km ?? null,
          location_lat: location_lat ?? null,
          location_lng: location_lng ?? null,
        },
        { onConflict: 'user_id' }
      )

    if (error) throw error

    // Recharge le profil complet pour retourner l'état final.
    const profile = await getMutualAidProfile(user.id)

    return NextResponse.json({ profile })
  } catch (err) {
    console.error('[PUT /api/entraide/profil]', err)
    return NextResponse.json(
      { error: 'Erreur lors de la mise à jour du profil' },
      { status: 500 }
    )
  }
}
