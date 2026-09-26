import type { createServiceClient } from '@/lib/supabase'

type ServiceClient = ReturnType<typeof createServiceClient>

/**
 * Claim-first idempotence pour les webhooks Stripe.
 *
 * Stripe garantit une livraison "at-least-once" : un même `event.id` peut être
 * envoyé plusieurs fois (retry réseau, timeout applicatif, etc.). Sans garde,
 * les crédits (jurispurama_wallet_transactions, commissions parrainage) de
 * `src/app/api/stripe/webhook/handlers.ts` sont additifs et se rejouent à
 * chaque livraison dupliquée. L'ancien `catch { // Never throw — Stripe
 * would retry infinitely and we want idempotency }` visait l'idempotence
 * mais l'atteignait par le mauvais moyen (force un 200, perd l'event en
 * silence au lieu de le déduper) — ce module fournit la vraie garde.
 *
 * `claimStripeEvent` tente un INSERT sur `jurispurama.stripe_events_processed`
 * (PK `event_id`). Le premier appel réussit et retourne `true` (traiter
 * l'event). Un rejeu viole la contrainte unique (Postgres 23505) et retourne
 * `false` (event déjà traité, ne rien créditer).
 *
 * Fail-open si la table n'existe pas encore (42P01) : la migration
 * `supabase/migrations/003_stripe_events_processed.sql` n'est PAS appliquée
 * en prod tant qu'elle n'a pas été poussée manuellement (gel déploiement
 * écosystème) — tant que la table est absente, le comportement reste
 * identique à avant ce correctif. Pattern identique à
 * bala/vida/akasha-ai/vida-assoc/src/lib/webhook-idempotency.ts.
 */
export async function claimStripeEvent(
  supabase: ServiceClient,
  eventId: string,
  eventType?: string,
): Promise<boolean> {
  const { error } = await (supabase as unknown as {
    from: (table: string) => {
      insert: (row: { event_id: string; event_type: string | null }) => Promise<{ error: { code?: string } | null }>
    }
  })
    .from('stripe_events_processed')
    .insert({ event_id: eventId, event_type: eventType ?? null })

  if (!error) return true

  if (error.code === '23505') return false
  if (error.code === '42P01') return true

  console.error('[jurispurama][webhook-idempotency] claim error, fail-open:', error)
  return true
}
