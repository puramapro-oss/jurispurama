import { NextResponse, type NextRequest } from 'next/server'
import type Stripe from 'stripe'
import { getStripe } from '@/lib/stripe'
import { createServiceClient } from '@/lib/supabase'
import { claimStripeEvent } from '@/lib/webhook-idempotency'
import {
  handleCheckoutCompleted,
  handleSubscriptionCreatedOrUpdated,
  handleSubscriptionDeleted,
  handleInvoicePaymentSucceeded,
  handleInvoicePaymentFailed,
  handleChargeRefunded,
} from './handlers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const signature = req.headers.get('stripe-signature')
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!signature || !secret) {
    return NextResponse.json(
      { received: true, warning: 'missing_signature_or_secret' },
      { status: 200 }
    )
  }

  let raw: string
  try {
    raw = await req.text()
  } catch {
    return NextResponse.json({ received: true }, { status: 200 })
  }

  let stripe
  try {
    stripe = getStripe()
  } catch {
    return NextResponse.json({ received: true }, { status: 200 })
  }

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(raw, signature, secret)
  } catch (err) {
    return NextResponse.json(
      {
        received: true,
        error: err instanceof Error ? err.message : 'invalid_signature',
      },
      { status: 400 }
    )
  }

  // Stripe livre en "at-least-once" : un même event.id peut être rejoué (retry
  // réseau, timeout, replay manuel). Sans garde, les crédits wallet/commission
  // ci-dessous sont additifs et se rejouent à chaque livraison dupliquée.
  const claimService = createServiceClient()
  const claimed = await claimStripeEvent(claimService, event.id, event.type)
  if (!claimed) {
    return NextResponse.json({ received: true, duplicate: true }, { status: 200 })
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        await handleCheckoutCompleted(session)
        break
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        const sub = event.data.object as Stripe.Subscription
        await handleSubscriptionCreatedOrUpdated(sub, event.type)
        break
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription
        await handleSubscriptionDeleted(sub)
        break
      }

      case 'invoice.payment_succeeded': {
        const invoice = event.data.object as Stripe.Invoice
        await handleInvoicePaymentSucceeded(invoice)
        break
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice
        await handleInvoicePaymentFailed(invoice)
        break
      }

      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge
        await handleChargeRefunded(charge)
        break
      }

      default:
        break
    }
  } catch (err) {
    // L'idempotence réelle vient du claim ci-dessus (event.id), pas d'un 200
    // forcé : un 200 ici ferait croire à Stripe qu'un event potentiellement
    // partiellement traité (crédit échoué en cours de route) est terminé,
    // alors qu'il faut au contraire pouvoir le retenter (5xx = retry standard).
    console.error('[stripe/webhook] Event handling error, event potentiellement partiel', {
      eventId: event.id,
      eventType: event.type,
      err,
    })
    return NextResponse.json({ error: 'webhook_processing_failed' }, { status: 500 })
  }

  return NextResponse.json({ received: true }, { status: 200 })
}
