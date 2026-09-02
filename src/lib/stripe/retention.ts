// Adapter JurisPurama pour @purama/retention (MOULE-RETENTION.md).
// Décision pure = @purama/retention. Ici : branchement réel sur le schéma
// jurispurama.jurispurama_users + Stripe. Jamais un palier/price_id inventé.

import { getStripe, JURIS_PLANS, resolvePriceId, type PlanSlug } from '@/lib/stripe'
import { createServiceClient } from '@/lib/supabase'
import {
  isEligibleForDiscount50,
  buildLadderSteps,
  buildDiscount50CouponParams,
  type RetentionStep,
} from '@purama/retention'

const RETENTION_COUPON_ID = 'retention_save50_jurispurama'
const TIER_ORDER: PlanSlug[] = ['essentiel', 'pro', 'avocat_virtuel']

interface ProfileRow {
  id: string
  stripe_customer_id: string | null
  stripe_subscription_id: string | null
  subscription_plan: string
  created_at: string
  subscription_started_at: string | null
  retention_offer_used_at: string | null
}

export async function getProfileForRetention(authUserId: string): Promise<ProfileRow | null> {
  const admin = createServiceClient()
  const { data } = await admin
    .from('jurispurama_users')
    .select(
      'id, stripe_customer_id, stripe_subscription_id, subscription_plan, created_at, subscription_started_at, retention_offer_used_at'
    )
    .eq('auth_user_id', authUserId)
    .maybeSingle()
  return (data as ProfileRow) ?? null
}

export function computeEligibility(profile: ProfileRow) {
  return isEligibleForDiscount50({
    accountCreatedAt: new Date(profile.created_at),
    offerUsedAt: profile.retention_offer_used_at ? new Date(profile.retention_offer_used_at) : null,
    activeSince: profile.subscription_started_at ? new Date(profile.subscription_started_at) : null,
    now: new Date(),
  })
}

export function ladderStepsFor(profile: ProfileRow): RetentionStep[] {
  return buildLadderSteps(computeEligibility(profile).eligible)
}

export async function logRetentionEvent(
  profileId: string,
  step: RetentionStep,
  action: 'viewed' | 'accepted' | 'declined',
  metadata: Record<string, unknown> = {}
): Promise<void> {
  const admin = createServiceClient()
  await admin.from('retention_events').insert({ user_id: profileId, step, action, metadata })
}

async function getOrCreateDiscount50Coupon(): Promise<string> {
  const stripe = getStripe()
  try {
    const existing = await stripe.coupons.retrieve(RETENTION_COUPON_ID)
    if (existing?.id && !existing.deleted) return existing.id
  } catch {
    // n'existe pas encore, créé ci-dessous
  }
  const params = buildDiscount50CouponParams()
  const coupon = await stripe.coupons.create({
    id: RETENTION_COUPON_ID,
    percent_off: 50,
    duration: params.duration,
    duration_in_months: params.duration_in_months,
    max_redemptions: params.max_redemptions,
    name: 'Offre de fidélité JurisPurama (-50% x 3 mois)',
  })
  return coupon.id
}

export async function applyDiscount50(
  authUserId: string
): Promise<{ applied: boolean; message: string }> {
  const profile = await getProfileForRetention(authUserId)
  if (!profile?.stripe_subscription_id) {
    return { applied: false, message: 'Aucun abonnement actif trouvé.' }
  }
  const eligibility = computeEligibility(profile)
  if (!eligibility.eligible) {
    return { applied: false, message: eligibility.reason }
  }

  const admin = createServiceClient()
  const couponId = await getOrCreateDiscount50Coupon()

  // Verrou atomique AVANT tout appel Stripe (UPDATE conditionnel, jamais un simple
  // check Stripe metadata seul — racy sous double-clic/retry réseau).
  const { data: locked } = await admin
    .from('jurispurama_users')
    .update({
      retention_offer_used_at: new Date().toISOString(),
      retention_offer_coupon_id: couponId,
      retention_offer_source: 'flow',
    })
    .eq('id', profile.id)
    .is('retention_offer_used_at', null)
    .select('id')
    .maybeSingle()

  if (!locked) {
    return { applied: false, message: 'Tu as déjà profité de cette offre.' }
  }

  try {
    const stripe = getStripe()
    await stripe.subscriptions.update(profile.stripe_subscription_id, {
      discounts: [{ coupon: couponId }],
    })
  } catch (err) {
    // Stripe a échoué après la pose du verrou : on le libère (incident transitoire,
    // jamais bloquer le user).
    await admin
      .from('jurispurama_users')
      .update({ retention_offer_used_at: null, retention_offer_coupon_id: null, retention_offer_source: null })
      .eq('id', profile.id)
    throw err
  }

  await logRetentionEvent(profile.id, 'discount50', 'accepted')
  return {
    applied: true,
    message: 'Offre appliquée — ton prochain prélèvement sera à -50% pendant 3 mois.',
  }
}

export async function pauseSubscriptionRetention(
  authUserId: string,
  months: 1 | 2 | 3
): Promise<{ ok: boolean; message: string }> {
  const profile = await getProfileForRetention(authUserId)
  if (!profile?.stripe_subscription_id) {
    return { ok: false, message: 'Aucun abonnement à mettre en pause.' }
  }
  const stripe = getStripe()
  const resumesAt = Math.floor((Date.now() + months * 30 * 24 * 60 * 60 * 1000) / 1000)
  await stripe.subscriptions.update(profile.stripe_subscription_id, {
    pause_collection: { behavior: 'void', resumes_at: resumesAt },
  })
  await logRetentionEvent(profile.id, 'pause', 'accepted', { months })
  return {
    ok: true,
    message: `Abonnement en pause ${months} mois. Zéro prélèvement, tout est conservé.`,
  }
}

/**
 * D-R0x (documenté DECISIONS.md) : JurisPurama n'a que 3 paliers payants
 * (essentiel < pro < avocat_virtuel). "essentiel" est déjà le plus bas — pas de
 * palier payant inférieur, jamais un palier gratuit forcé dans cette étape (le
 * Gratuit reste l'issue de l'étape 6, pas un palier de l'étape 3).
 */
export function lowerTierFor(plan: PlanSlug): PlanSlug | null {
  const idx = TIER_ORDER.indexOf(plan)
  if (idx <= 0) return null
  return TIER_ORDER[idx - 1]
}

export async function downgradeTierRetention(
  authUserId: string
): Promise<{ ok: boolean; message: string; newPlan?: PlanSlug }> {
  const profile = await getProfileForRetention(authUserId)
  if (!profile?.stripe_subscription_id) return { ok: false, message: 'Aucun abonnement actif.' }
  const currentPlan = profile.subscription_plan
  if (!TIER_ORDER.includes(currentPlan as PlanSlug)) {
    return { ok: false, message: 'Aucun palier inférieur disponible pour ce plan.' }
  }
  const target = lowerTierFor(currentPlan as PlanSlug)
  if (!target) {
    return { ok: false, message: 'Tu es déjà sur le palier payant le plus bas.' }
  }

  const stripe = getStripe()
  const sub = await stripe.subscriptions.retrieve(profile.stripe_subscription_id)
  const item = sub.items.data[0]
  const billing = item?.price?.recurring?.interval === 'year' ? 'yearly' : 'monthly'
  const newPriceId = resolvePriceId(target, billing)

  await stripe.subscriptions.update(profile.stripe_subscription_id, {
    items: [{ id: item.id, price: newPriceId }],
    proration_behavior: 'none',
  })

  const admin = createServiceClient()
  await admin.from('jurispurama_users').update({ subscription_plan: target }).eq('id', profile.id)
  await logRetentionEvent(profile.id, 'palier', 'accepted', { from: currentPlan, to: target })
  return { ok: true, message: `Tu passes au palier ${JURIS_PLANS[target].name}.`, newPlan: target }
}

export async function applyAnnualDiscountRetention(
  authUserId: string
): Promise<{ ok: boolean; message: string }> {
  const profile = await getProfileForRetention(authUserId)
  if (!profile?.stripe_subscription_id) return { ok: false, message: 'Aucun abonnement actif.' }
  const currentPlan = profile.subscription_plan
  if (!TIER_ORDER.includes(currentPlan as PlanSlug)) return { ok: false, message: 'Palier inconnu.' }

  const stripe = getStripe()
  const sub = await stripe.subscriptions.retrieve(profile.stripe_subscription_id)
  const item = sub.items.data[0]
  if (item?.price?.recurring?.interval === 'year') {
    return { ok: false, message: 'Tu es déjà sur le tarif annuel.' }
  }
  const yearlyPriceId = resolvePriceId(currentPlan as PlanSlug, 'yearly')
  await stripe.subscriptions.update(profile.stripe_subscription_id, {
    items: [{ id: item.id, price: yearlyPriceId }],
    proration_behavior: 'none',
  })
  await logRetentionEvent(profile.id, 'annuel', 'accepted')
  return { ok: true, message: 'Basculé sur le tarif annuel (-30%), 12 mois verrouillés.' }
}

export async function cancelWithFeedback(
  authUserId: string,
  userEmail: string | null,
  reason: string,
  reasonDetail: string
): Promise<{ ok: boolean; message: string }> {
  const profile = await getProfileForRetention(authUserId)
  if (!profile?.stripe_subscription_id) return { ok: false, message: 'Aucun abonnement à résilier.' }

  const stripe = getStripe()
  await stripe.subscriptions.update(profile.stripe_subscription_id, {
    cancel_at_period_end: true,
    metadata: { cancel_reason: reason, cancel_reason_detail: reasonDetail.slice(0, 500) },
  })

  const admin = createServiceClient()
  await admin
    .from('jurispurama_users')
    .update({ retention_canceled_at: new Date().toISOString() })
    .eq('id', profile.id)
  // NB: jurispurama_contact_messages n'a PAS de colonne user_id (schema-p6.sql) — l'insert
  // existant de l'ancien /api/stripe/portal en écrivait un, ce qui échouait silencieusement
  // (erreur non vérifiée). Corrigé ici : plus de user_id, `category` NOT NULL fourni.
  await admin.from('jurispurama_contact_messages').insert({
    app_slug: 'jurispurama',
    name: 'Résiliation',
    email: userEmail,
    category: 'resiliation',
    subject: `Résiliation — raison : ${reason}`,
    message: reasonDetail,
  })
  await logRetentionEvent(profile.id, 'feedback', 'accepted', { reason })

  return {
    ok: true,
    message: "Abonnement résilié. Tu gardes l'accès jusqu'à la fin de ta période en cours.",
  }
}
