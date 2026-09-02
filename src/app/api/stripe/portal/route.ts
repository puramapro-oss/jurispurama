import { NextResponse, type NextRequest } from 'next/server'
import { getStripe } from '@/lib/stripe'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { APP_DOMAIN } from '@/lib/constants'
import {
  getProfileForRetention,
  computeEligibility,
  ladderStepsFor,
  logRetentionEvent,
  applyDiscount50,
  pauseSubscriptionRetention,
  downgradeTierRetention,
  applyAnnualDiscountRetention,
  cancelWithFeedback,
} from '@/lib/stripe/retention'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET ?action=status → renvoie info subscription (plan, status, period_end, started_at, amount,
 *   échelle anti-résiliation : ladderSteps + discount50Eligible/reason — RETENTION-BRIEF.md §2/§3)
 * POST {action: 'portal' (default)} → crée billing portal session
 * POST {action: 'pause', months?: 1|2|3} → pause 1/2/3 mois (défaut 1)
 * POST {action: 'downgrade'} → descend au palier payant inférieur réel
 * POST {action: 'annual'} → bascule sur le tarif annuel -30% déjà gravé
 * POST {action: 'discount50'} → applique le coupon -50%x3 (1 seule fois dans la vie du compte)
 * POST {action: 'cancel', reason, reason_detail} → cancel_at_period_end=true + log raison
 * POST {action: 'log', step, ladderAction} → journalise 'viewed'/'declined' sur un écran de l'échelle
 */

export async function GET(req: NextRequest) {
  const action = req.nextUrl.searchParams.get('action')
  if (action !== 'status') {
    return NextResponse.json({ error: 'Action inconnue.' }, { status: 400 })
  }

  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Auth requise' }, { status: 401 })

  const { data: profile } = await supabase
    .from('jurispurama_users')
    .select(
      'id, stripe_customer_id, stripe_subscription_id, subscription_plan, subscription_started_at'
    )
    .eq('auth_user_id', user.id)
    .maybeSingle()

  if (!profile?.stripe_subscription_id) {
    return NextResponse.json({
      plan: profile?.subscription_plan ?? 'free',
      status: 'inactive',
      current_period_end: null,
      subscription_started_at: profile?.subscription_started_at ?? null,
      cancel_at_period_end: false,
      amount_cents: 0,
      billing_interval: null,
    })
  }

  try {
    const stripe = getStripe()
    const sub = await stripe.subscriptions.retrieve(profile.stripe_subscription_id, {
      expand: ['items.data.price.product'],
    })
    const item = sub.items.data[0]
    const price = item?.price
    // Stripe type-narrow: period_end is on the subscription's first item.current_period_end,
    // but historically it was on the sub itself. We try both.
    const periodEndTs =
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (item as any)?.current_period_end ?? (sub as any).current_period_end ?? null

    const retentionProfile = await getProfileForRetention(user.id)
    const eligibility = retentionProfile ? computeEligibility(retentionProfile) : null
    const ladderSteps = retentionProfile ? ladderStepsFor(retentionProfile) : []

    return NextResponse.json({
      plan: profile.subscription_plan,
      status: sub.status,
      current_period_end: periodEndTs ? new Date(periodEndTs * 1000).toISOString() : null,
      subscription_started_at: profile.subscription_started_at,
      cancel_at_period_end: sub.cancel_at_period_end,
      amount_cents: price?.unit_amount ?? 0,
      billing_interval: price?.recurring?.interval ?? null,
      ladder_steps: ladderSteps,
      discount50_eligible: eligibility?.eligible ?? false,
      discount50_reason: eligibility?.reason ?? null,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Stripe error' },
      { status: 502 }
    )
  }
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json(
      { error: 'Connecte-toi pour gérer ton abonnement.' },
      { status: 401 }
    )
  }

  const { data: profile } = await supabase
    .from('jurispurama_users')
    .select('id, stripe_customer_id, stripe_subscription_id')
    .eq('auth_user_id', user.id)
    .maybeSingle()

  if (!profile?.stripe_customer_id) {
    return NextResponse.json(
      { error: 'Aucun abonnement Stripe actif.' },
      { status: 400 }
    )
  }

  let body: {
    action?: string
    reason?: string
    reason_detail?: string
    months?: 1 | 2 | 3
    step?: 'pertes' | 'pause' | 'palier' | 'annuel' | 'discount50' | 'feedback'
    ladderAction?: 'viewed' | 'accepted' | 'declined'
  } = {}
  try {
    body = await req.json()
  } catch {
    body = {}
  }
  const action = body.action ?? 'portal'

  // Journalisation seule (viewed/declined sur un écran de l'échelle) — pas d'appel Stripe
  if (action === 'log') {
    const step = body.step as
      | 'pertes'
      | 'pause'
      | 'palier'
      | 'annuel'
      | 'discount50'
      | 'feedback'
      | undefined
    const ladderAction = body.ladderAction as 'viewed' | 'accepted' | 'declined' | undefined
    if (!step || !ladderAction) {
      return NextResponse.json({ error: 'step et ladderAction requis.' }, { status: 400 })
    }
    await logRetentionEvent(profile.id, step, ladderAction)
    return NextResponse.json({ ok: true })
  }

  // PAUSE 1/2/3 mois
  if (action === 'pause') {
    const months = body.months && [1, 2, 3].includes(body.months) ? body.months : 1
    try {
      const result = await pauseSubscriptionRetention(user.id, months)
      if (!result.ok) return NextResponse.json({ error: result.message }, { status: 400 })
      return NextResponse.json({ ok: true, message: result.message })
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Pause échouée' },
        { status: 502 }
      )
    }
  }

  // PALIER — descend au palier payant inférieur réel (D-Rxx : essentiel = plancher)
  if (action === 'downgrade') {
    try {
      const result = await downgradeTierRetention(user.id)
      if (!result.ok) return NextResponse.json({ error: result.message }, { status: 400 })
      return NextResponse.json({ ok: true, message: result.message, newPlan: result.newPlan })
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Changement de palier échoué' },
        { status: 502 }
      )
    }
  }

  // ANNUEL -30% déjà gravé
  if (action === 'annual') {
    try {
      const result = await applyAnnualDiscountRetention(user.id)
      if (!result.ok) return NextResponse.json({ error: result.message }, { status: 400 })
      return NextResponse.json({ ok: true, message: result.message })
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Bascule annuelle échouée' },
        { status: 502 }
      )
    }
  }

  // -50% x 3 MOIS — 1 seule fois dans la vie du compte (RETENTION-BRIEF.md §1/§3)
  if (action === 'discount50') {
    try {
      const result = await applyDiscount50(user.id)
      return NextResponse.json({ applied: result.applied, message: result.message })
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Offre -50% échouée' },
        { status: 502 }
      )
    }
  }

  // CANCEL end of period
  if (action === 'cancel') {
    if (!body.reason) {
      return NextResponse.json({ error: 'Indique une raison avant de résilier.' }, { status: 400 })
    }
    try {
      const result = await cancelWithFeedback(
        user.id,
        user.email ?? null,
        body.reason,
        body.reason_detail ?? ''
      )
      if (!result.ok) return NextResponse.json({ error: result.message }, { status: 400 })
      return NextResponse.json({ ok: true, message: result.message })
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Résiliation échouée' },
        { status: 502 }
      )
    }
  }

  // DEFAULT → Billing Portal Stripe
  try {
    const stripe = getStripe()
    const origin = req.nextUrl.origin || `https://${APP_DOMAIN}`
    const session = await stripe.billingPortal.sessions.create({
      customer: profile.stripe_customer_id,
      return_url: `${origin}/settings/abonnement`,
    })
    return NextResponse.json({ url: session.url })
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Portail Stripe indisponible. Réessaie.',
      },
      { status: 502 }
    )
  }
}
