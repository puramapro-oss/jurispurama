// GET /api/entraide/matches — liste des profils compatibles triés par score décroissant.
import { NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { getMutualAidProfile } from '@/lib/entraide'
import { computeMatchScore } from '@purama/entraide'

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
    }

    const myProfile = await getMutualAidProfile(user.id)
    if (!myProfile) {
      return NextResponse.json(
        { error: 'Profil de mise en relation introuvable. Créez-le d\'abord.' },
        { status: 404 }
      )
    }

    // Récupère tous les autres profils actifs (sauf le mien).
    const { data: profiles, error } = await supabase
      .from('entraide_profils')
      .select('user_id')
      .neq('user_id', user.id)

    if (error) throw error

    const candidates = await Promise.all(
      (profiles ?? []).map(async (p) => {
        const profile = await getMutualAidProfile(p.user_id)
        if (!profile) return null
        const { score, reasons } = computeMatchScore(myProfile, profile)
        return score > 0 ? { profile, score, reasons } : null
      })
    )

    const matches = candidates.filter((c) => c !== null).sort((a, b) => b.score - a.score)

    return NextResponse.json({ matches })
  } catch (err) {
    console.error('[GET /api/entraide/matches]', err)
    return NextResponse.json(
      { error: 'Erreur lors du calcul des compatibilités' },
      { status: 500 }
    )
  }
}
