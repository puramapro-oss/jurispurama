// POST /api/entraide/contact/[id]?action=accept|decline|block
import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { createServiceClient } from '@/lib/supabase'
import { resolveContactChannel } from '@/lib/entraide'
import {
  respondToContactRequest,
  canRevealContactChannel,
  type ContactRequestStatus,
} from '@purama/entraide'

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

    if (!action || !['accept', 'decline', 'block'].includes(action)) {
      return NextResponse.json(
        { error: 'Action invalide. Utilisez ?action=accept|decline|block' },
        { status: 400 }
      )
    }

    // Charge la demande (vérifie que l'utilisateur est bien le destinataire).
    const { data: request, error: loadError } = await createServiceClient()
      .from('entraide_contact_requests')
      .select('id, requester_id, recipient_id, status')
      .eq('id', id)
      .single()

    if (loadError || !request) {
      return NextResponse.json({ error: 'Demande introuvable' }, { status: 404 })
    }

    if (request.recipient_id !== user.id) {
      return NextResponse.json(
        { error: 'Vous n\'êtes pas autorisé à répondre à cette demande' },
        { status: 403 }
      )
    }

    const result = respondToContactRequest(
      request.status as ContactRequestStatus,
      action as 'accept' | 'decline' | 'block'
    )

    if (!result.ok) {
      return NextResponse.json(
        { error: `Action refusée: ${result.reason}` },
        { status: 409 }
      )
    }

    // Update la demande.
    const { error: updateError } = await createServiceClient()
      .from('entraide_contact_requests')
      .update({ status: result.status, responded_at: new Date().toISOString() })
      .eq('id', id)

    if (updateError) throw updateError

    // Si action=block, ajoute le blocage.
    if (action === 'block') {
      await createServiceClient()
        .from('entraide_blocages')
        .insert({ blocker_id: user.id, blocked_id: request.requester_id })
    }

    // Révèle uniquement le canal interne opaque après acceptation.
    let contactChannel: string | null = null
    if (canRevealContactChannel(result.status)) {
      contactChannel = await resolveContactChannel(id)
    }

    return NextResponse.json({ status: result.status, contact_channel: contactChannel })
  } catch (err) {
    console.error(`[POST /api/entraide/contact/[id]]`, err)
    return NextResponse.json(
      { error: 'Erreur lors de la réponse à la demande de contact' },
      { status: 500 }
    )
  }
}
