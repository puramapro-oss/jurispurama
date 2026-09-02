'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { RetentionStep } from '@purama/retention'
import { RetentionStepPertes, type Losses } from './RetentionStepPertes'
import {
  RetentionStepPause,
  RetentionStepPalier,
  RetentionStepAnnuel,
  RetentionStepDiscount50,
} from './RetentionOfferSteps'
import { RetentionStepFeedback } from './RetentionStepFeedback'

interface Props {
  onClose: () => void
  subscriptionInfo: {
    plan: string
    daysActive: number
    amount: number // cents
    billingInterval: 'month' | 'year' | null
  }
  /** Calculées côté serveur (GET /api/stripe/portal?action=status) — discount50 déjà filtré §3 */
  ladderSteps: RetentionStep[]
}

const PLAN_ORDER = ['essentiel', 'pro', 'avocat_virtuel'] as const
const PLAN_LABELS: Record<string, string> = {
  essentiel: 'Essentiel',
  pro: 'Pro',
  avocat_virtuel: 'Premium',
}

function lowerPlanLabel(plan: string): string | null {
  const idx = PLAN_ORDER.indexOf(plan as (typeof PLAN_ORDER)[number])
  if (idx <= 0) return null
  return PLAN_LABELS[PLAN_ORDER[idx - 1]]
}

async function postAction(action: string, extra: Record<string, unknown> = {}) {
  const res = await fetch('/api/stripe/portal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...extra }),
  })
  const data = (await res.json()) as {
    ok?: boolean
    applied?: boolean
    message?: string
    error?: string
  }
  return { res, data }
}

/**
 * Résiliation — échelle 6 étapes (RETENTION-BRIEF.md §2, moule @purama/retention).
 * Ordre strict : pertes → pause → palier → annuel → discount50 (si éligible) → feedback.
 * « Résilier quand même » toujours visible, saute directement à feedback.
 */
export default function CancelFlow({ onClose, subscriptionInfo, ladderSteps }: Props) {
  const downgradeLabel = lowerPlanLabel(subscriptionInfo.plan)
  const annualAvailable = subscriptionInfo.billingInterval !== 'year'
  const discount50Available = ladderSteps.includes('discount50')

  const screens: RetentionStep[] = [
    'pertes',
    'pause',
    ...(downgradeLabel ? (['palier'] as const) : []),
    ...(annualAvailable ? (['annuel'] as const) : []),
    ...(discount50Available ? (['discount50'] as const) : []),
    'feedback',
  ]

  const [screenIndex, setScreenIndex] = useState(0)
  const [losses, setLosses] = useState<Losses | null>(null)
  const [reason, setReason] = useState('')
  const [reasonDetail, setReasonDetail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [cancelled, setCancelled] = useState(false)

  const step = screens[screenIndex]

  useEffect(() => {
    fetch('/api/wallet', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return
        setLosses({
          walletBalance: data.balance ?? 0,
          streakDays: data.streak ?? 0,
          multiplier: data.multiplier ?? 1,
          referralsCount: data.referrals_count ?? 0,
        })
      })
      .catch(() => setLosses({ walletBalance: 0, streakDays: 0, multiplier: 1, referralsCount: 0 }))
  }, [])

  useEffect(() => {
    postAction('log', { step, ladderAction: 'viewed' }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])

  function next() {
    setScreenIndex((i) => Math.min(i + 1, screens.length - 1))
  }

  function goToFeedback() {
    setScreenIndex(screens.indexOf('feedback'))
  }

  async function runAction(action: string, extra: Record<string, unknown> = {}) {
    setSubmitting(true)
    try {
      const { res, data } = await postAction(action, extra)
      if (!res.ok || data.error || data.applied === false) {
        toast.error(data.error ?? data.message ?? 'Une erreur est survenue. Réessaie.')
        return
      }
      toast.success(data.message ?? 'Fait.')
      setTimeout(() => window.location.reload(), 1500)
    } catch {
      toast.error('Erreur réseau. Réessaie.')
    } finally {
      setSubmitting(false)
    }
  }

  async function confirmCancel() {
    if (!reason) {
      toast.error("Merci d'indiquer une raison avant de résilier.")
      return
    }
    setSubmitting(true)
    try {
      const { res, data } = await postAction('cancel', {
        reason,
        reason_detail: reasonDetail.slice(0, 500),
      })
      if (!res.ok || data.error) {
        toast.error(data.error ?? 'Impossible de résilier. Contacte le support.')
        return
      }
      toast.success(
        "Ton abonnement est résilié. Tu gardes l'accès jusqu'à la fin de ta période en cours."
      )
      setCancelled(true)
      setTimeout(() => {
        onClose()
        window.location.reload()
      }, 1500)
    } catch {
      toast.error('Erreur réseau. Réessaie.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => e.target === e.currentTarget && !cancelled && onClose()}
    >
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
        <div className="flex">
          {screens.map((s) => (
            <div
              key={s}
              className={`flex-1 h-1 ${
                screens.indexOf(s) <= screenIndex ? 'bg-[var(--justice)]' : 'bg-[var(--border)]'
              }`}
            />
          ))}
        </div>

        <div className="p-6">
          {step === 'pertes' && <RetentionStepPertes losses={losses} onStay={onClose} onNext={next} />}

          {step === 'pause' && (
            <RetentionStepPause
              submitting={submitting}
              onNext={next}
              onPause={(months) => runAction('pause', { months })}
            />
          )}

          {step === 'palier' && downgradeLabel && (
            <RetentionStepPalier
              submitting={submitting}
              onNext={next}
              onDowngrade={() => runAction('downgrade')}
              targetLabel={downgradeLabel}
            />
          )}

          {step === 'annuel' && annualAvailable && (
            <RetentionStepAnnuel
              submitting={submitting}
              onNext={next}
              onAnnual={() => runAction('annual')}
            />
          )}

          {step === 'discount50' && discount50Available && (
            <RetentionStepDiscount50
              submitting={submitting}
              onNext={next}
              onAccept={() => runAction('discount50')}
            />
          )}

          {step === 'feedback' && (
            <RetentionStepFeedback
              reason={reason}
              setReason={setReason}
              reasonDetail={reasonDetail}
              setReasonDetail={setReasonDetail}
              onStay={onClose}
              onConfirm={confirmCancel}
              submitting={submitting}
            />
          )}

          {step !== 'feedback' && (
            <button
              type="button"
              onClick={goToFeedback}
              className="mt-4 w-full text-center text-xs text-[var(--text-muted)] hover:text-[var(--text-secondary)] underline underline-offset-2"
            >
              Résilier quand même
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
