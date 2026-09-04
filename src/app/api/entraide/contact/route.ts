// GET /api/entraide/contact — liste des demandes de contact reçues et envoyées
// POST /api/entraide/contact — envoyer une demande de contact
import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { createServiceClient } from '@/lib/supabase'
import {
  getContactRequestsSentToday,
  getPendingRequestToRecipient,
  getLastDeclineOrExpiry,
  getBlockedUserIds,
} from '@/lib/entraide'
import { canSendContactRequest } from '@purama/entraide'
import { z } from 'zod'

const ContactRequestSchema = z.object({
  recipient_id: z.string().uuid('ID destinataire invalide'),
  message: z.string().max(500, 'Message trop long (max 500 caractères)').optional(),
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

    // Récupère les demandes reçues ET envoyées.
    const [receivedResult, sentResult] = await Promise.all([
      createServiceClient()
        .from('entraide_contact_requests')
        .select('*')
        .eq('recipient_id', user.id)
        .order('created_at', { ascending: false }),
      createServiceClient()
        .from('entraide_contact_requests')
        .select('*')
        .eq('requester_id', user.id)
        .order('created_at', { ascending: false }),
    ])

    if (receivedResult.error) throw receivedResult.error
    if (sentResult.error) throw sentResult.error

    return NextResponse.json({
      received: receivedResult.data ?? [],
      sent: sentResult.data ?? [],
    })
  } catch (err) {
    console.error('[GET /api/entraide/contact]', err)
    return NextResponse.json(
      { error: 'Erreur lors de la récupération des demandes de contact' },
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
    const parsed = ContactRequestSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Données invalides', details: parsed.error.issues },
        { status: 400 }
      )
    }

    const { recipient_id, message } = parsed.data

    // Vérifie si le demandeur est bloqué par le destinataire.
    const recipientBlockedIds = await getBlockedUserIds(recipient_id)
    const isBlockedByRecipient = recipientBlockedIds.includes(user.id)

    const decision = canSendContactRequest({
      requesterId: user.id,
      recipientId: recipient_id,
      isBlockedByRecipient,
      requesterRequestsSentToday: await getContactRequestsSentToday(user.id),
      hasPendingRequestToSameRecipient: await getPendingRequestToRecipient(user.id, recipient_id),
      lastDeclineOrExpiryToSameRecipient: await getLastDeclineOrExpiry(user.id, recipient_id),
      now: new Date(),
    })

    if (!decision.allowed) {
      const reasons: Record<string, string> = {
        self_contact: 'Vous ne pouvez pas vous envoyer une demande de contact à vous-même.',
        blocked_by_recipient: 'Cette personne vous a bloqué.',
        already_pending: 'Une demande est déjà en attente pour cette personne.',
        daily_limit_reached: 'Limite quotidienne atteinte (10 demandes/jour).',
        cooldown_active: 'Vous devez attendre 7 jours après un refus avant de renvoyer une demande.',
      }
      return NextResponse.json(
        { error: reasons[decision.reason] ?? `Demande refusée : ${decision.reason}` },
        { status: 403 }
      )
    }

    // Insert la demande (verrou anti-doublon = index unique sur requester_id+recipient_id WHERE status='pending').
    const { data, error } = await createServiceClient()
      .from('entraide_contact_requests')
      .insert({
        requester_id: user.id,
        recipient_id,
        message: message ?? null,
      })
      .select('id')
      .single()

    if (error) {
      // 23505 = violation unique constraint → probablement une double soumission.
      if (error.code === '23505') {
        return NextResponse.json(
          { error: 'Une demande est déjà en attente pour cette personne.' },
          { status: 409 }
        )
      }
      throw error
    }

    return NextResponse.json({ request_id: data.id }, { status: 201 })
  } catch (err) {
    console.error('[POST /api/entraide/contact]', err)
    return NextResponse.json(
      { error: 'Erreur lors de l\'envoi de la demande de contact' },
      { status: 500 }
    )
  }
}
