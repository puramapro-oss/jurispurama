import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase'
import { sendEmail, FROM_NOTIFS } from '@/lib/email/send'
import {
  WelcomeEmail,
  Day1TipEmail,
  Day7UpgradeEmail,
  WinbackEmail,
  RetentionFollowupJ7Email,
  RetentionFollowupJ30Email,
} from '@/lib/email/marketing'
import { APP_DOMAIN } from '@/lib/constants'
import { isJ30SameOfferWindow } from '@purama/retention'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

function authorize(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  // R1 Red Team : CRON_SECRET absent = jamais autoriser (fail-closed). L'ancien
  // `return true // dev mode` ouvrait ce cron (déclenche des emails marketing réels
  // à TOUS les users — winback/relance J7/J30) à n'importe quel appelant anonyme
  // si la variable d'env était simplement absente en production.
  if (!secret) return false
  const auth = request.headers.get('authorization') ?? ''
  return auth === `Bearer ${secret}`
}

interface UserRow {
  id: string
  email: string
  full_name: string | null
  created_at: string
}

const BASE_URL = `https://${APP_DOMAIN}`

async function alreadySent(
  admin: ReturnType<typeof createServiceClient>,
  userId: string,
  type: string
): Promise<boolean> {
  const { data } = await admin
    .from('jurispurama_email_sequences')
    .select('id')
    .eq('user_id', userId)
    .eq('email_type', type)
    .maybeSingle()
  return Boolean(data)
}

async function markSent(
  admin: ReturnType<typeof createServiceClient>,
  userId: string,
  type: string
): Promise<void> {
  await admin.from('jurispurama_email_sequences').insert({
    user_id: userId,
    email_type: type,
  })
}

function daysSince(dateIso: string): number {
  const then = new Date(dateIso).getTime()
  const now = Date.now()
  return Math.floor((now - then) / (1000 * 60 * 60 * 24))
}

export async function GET(request: Request): Promise<Response> {
  if (!authorize(request)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized' },
      { status: 401 }
    )
  }

  const admin = createServiceClient()
  let welcome = 0
  let tip = 0
  let upgrade = 0
  let winback = 0
  let errors = 0

  try {
    const { data: users } = await admin
      .from('jurispurama_users')
      .select('id, email, full_name, created_at')
      .order('created_at', { ascending: false })
      .limit(500)

    if (!users || users.length === 0) {
      return NextResponse.json({ ok: true, welcome, tip, upgrade, winback })
    }

    for (const raw of users as UserRow[]) {
      if (!raw.email) continue
      const name = raw.full_name ?? raw.email.split('@')[0] ?? 'toi'
      const age = daysSince(raw.created_at)

      // eslint-disable-next-line react-hooks/error-boundaries
      const welcomeEmail = <WelcomeEmail userName={name} dashboardUrl={`${BASE_URL}/dashboard`} />
      // eslint-disable-next-line react-hooks/error-boundaries
      const day1TipEmail = <Day1TipEmail userName={name} dashboardUrl={`${BASE_URL}/dashboard`} />
      // eslint-disable-next-line react-hooks/error-boundaries
      const day7UpgradeEmail = <Day7UpgradeEmail userName={name} upgradeUrl={`${BASE_URL}/abonnement?promo=WELCOME20`} />
      // eslint-disable-next-line react-hooks/error-boundaries
      const winbackEmail = <WinbackEmail userName={name} dashboardUrl={`${BASE_URL}/dashboard`} />

      try {
        // D0 welcome
        if (age >= 0 && age <= 1 && !(await alreadySent(admin, raw.id, 'welcome'))) {
          const res = await sendEmail({
            from: FROM_NOTIFS,
            to: raw.email,
            subject: 'Bienvenue sur JurisPurama — ton avocat IA est prêt',
            react: welcomeEmail,
          })
          if (res.ok) {
            welcome++
            await markSent(admin, raw.id, 'welcome')
          } else {
            errors++
          }
        }

        // D1 tip
        if (age === 1 && !(await alreadySent(admin, raw.id, 'day1_tip'))) {
          const res = await sendEmail({
            from: FROM_NOTIFS,
            to: raw.email,
            subject: '💡 L\'astuce du jour — contester une amende',
            react: day1TipEmail,
          })
          if (res.ok) {
            tip++
            await markSent(admin, raw.id, 'day1_tip')
          } else {
            errors++
          }
        }

        // D7 upgrade
        if (age === 7 && !(await alreadySent(admin, raw.id, 'day7_upgrade'))) {
          const res = await sendEmail({
            from: FROM_NOTIFS,
            to: raw.email,
            subject: '🎁 -20 % sur ton premier mois (code WELCOME20)',
            react: day7UpgradeEmail,
          })
          if (res.ok) {
            upgrade++
            await markSent(admin, raw.id, 'day7_upgrade')
          } else {
            errors++
          }
        }

        // D30 winback
        if (age === 30 && !(await alreadySent(admin, raw.id, 'day30_winback'))) {
          const res = await sendEmail({
            from: FROM_NOTIFS,
            to: raw.email,
            subject: 'Tu nous as manqué — reprends un dossier en 3 minutes',
            react: winbackEmail,
          })
          if (res.ok) {
            winback++
            await markSent(admin, raw.id, 'day30_winback')
          } else {
            errors++
          }
        }
      } catch {
        errors++
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erreur inconnue'
    return NextResponse.json(
      { ok: false, error: msg },
      { status: 500 }
    )
  }

  // Suivi post-résiliation J+7/J+30 (RETENTION-BRIEF.md §2 dernière ligne) — même cron,
  // jamais un cron dédié en plus (moule @purama/retention, cf jurispurama/DECISIONS.md).
  let retentionJ7 = 0
  let retentionJ30 = 0
  try {
    const { data: canceledUsers } = await admin
      .from('jurispurama_users')
      .select('id, email, full_name, retention_canceled_at, retention_offer_used_at')
      .not('retention_canceled_at', 'is', null)
      .order('retention_canceled_at', { ascending: false })
      .limit(500)

    for (const raw of (canceledUsers ?? []) as Array<{
      id: string
      email: string
      full_name: string | null
      retention_canceled_at: string
      retention_offer_used_at: string | null
    }>) {
      if (!raw.email) continue
      const name = raw.full_name ?? raw.email.split('@')[0] ?? 'toi'
      const age = daysSince(raw.retention_canceled_at)

      try {
        if (age === 7 && !(await alreadySent(admin, raw.id, 'retention_followup_j7'))) {
          const res = await sendEmail({
            from: FROM_NOTIFS,
            to: raw.email,
            subject: 'Ton accès JurisPurama reste actif',
            // eslint-disable-next-line react-hooks/error-boundaries
            react: <RetentionFollowupJ7Email userName={name} dashboardUrl={`${BASE_URL}/dashboard`} />,
          })
          if (res.ok) {
            retentionJ7++
            await markSent(admin, raw.id, 'retention_followup_j7')
          } else {
            errors++
          }
        }

        if (age === 30 && !(await alreadySent(admin, raw.id, 'retention_followup_j30'))) {
          const offerAvailable = isJ30SameOfferWindow(
            raw.retention_offer_used_at ? new Date(raw.retention_offer_used_at) : null
          )
          const res = await sendEmail({
            from: FROM_NOTIFS,
            to: raw.email,
            subject: offerAvailable ? '-50% si tu reviens' : 'Reviens quand tu veux',
            react: (
              // eslint-disable-next-line react-hooks/error-boundaries
              <RetentionFollowupJ30Email
                userName={name}
                dashboardUrl={`${BASE_URL}/dashboard`}
                offerAvailable={offerAvailable}
              />
            ),
          })
          if (res.ok) {
            retentionJ30++
            await markSent(admin, raw.id, 'retention_followup_j30')
          } else {
            errors++
          }
        }
      } catch {
        errors++
      }
    }
  } catch {
    // Ne bloque jamais welcome/tip/upgrade/winback déjà envoyés au-dessus si ce bloc échoue.
    errors++
  }

  return NextResponse.json({
    ok: true,
    welcome,
    tip,
    upgrade,
    winback,
    retentionJ7,
    retentionJ30,
    errors,
  })
}
