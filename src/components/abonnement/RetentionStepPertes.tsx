'use client'

import Button from '@/components/ui/Button'

export interface Losses {
  walletBalance: number
  streakDays: number
  multiplier: number
  referralsCount: number
}

interface Props {
  losses: Losses | null
  onStay: () => void
  onNext: () => void
}

/** Étape 1 — pertes réelles (RETENTION-BRIEF.md §2.1). */
export function RetentionStepPertes({ losses, onStay, onNext }: Props) {
  return (
    <>
      <h2 className="font-serif text-2xl font-semibold text-[var(--justice)] mb-2">
        Avant de partir…
      </h2>
      <p className="text-sm text-[var(--text-secondary)] mb-4">
        Voici ce que tu vas perdre si tu résilies :
      </p>
      <ul className="space-y-3 mb-6">
        {losses?.walletBalance && losses.walletBalance > 0 ? (
          <li className="flex items-start gap-3 p-3 bg-red-50 rounded-lg">
            <span className="text-xl">💰</span>
            <div>
              <p className="font-semibold text-red-900 text-sm">
                {(losses.walletBalance / 100).toLocaleString('fr-FR', {
                  style: 'currency',
                  currency: 'EUR',
                })}{' '}
                en attente sur ton wallet
              </p>
              <p className="text-xs text-red-700">
                Accessible au retrait après 30 jours. Annulation avant J+30 = prime déduite.
              </p>
            </div>
          </li>
        ) : null}
        {losses?.streakDays && losses.streakDays > 0 ? (
          <li className="flex items-start gap-3 p-3 bg-orange-50 rounded-lg">
            <span className="text-xl">🔥</span>
            <div>
              <p className="font-semibold text-orange-900 text-sm">
                {losses.streakDays} jours de streak
              </p>
              <p className="text-xs text-orange-700">
                Tu perds ton multiplicateur ×{losses.multiplier.toFixed(1)}.
              </p>
            </div>
          </li>
        ) : null}
        {losses?.referralsCount && losses.referralsCount > 0 ? (
          <li className="flex items-start gap-3 p-3 bg-purple-50 rounded-lg">
            <span className="text-xl">👥</span>
            <div>
              <p className="font-semibold text-purple-900 text-sm">
                {losses.referralsCount} filleul{losses.referralsCount > 1 ? 's' : ''} actif
                {losses.referralsCount > 1 ? 's' : ''}
              </p>
              <p className="text-xs text-purple-700">Commissions récurrentes 10% à vie perdues.</p>
            </div>
          </li>
        ) : null}
        <li className="flex items-start gap-3 p-3 bg-[var(--justice)]/5 rounded-lg">
          <span className="text-xl">⚖️</span>
          <div>
            <p className="font-semibold text-[var(--justice)] text-sm">Accès illimité à JurisIA</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Tu reviens au plan gratuit (3 consultations/mois).
            </p>
          </div>
        </li>
      </ul>
      <div className="flex gap-2">
        <Button variant="ghost" onClick={onStay} fullWidth>
          Annuler, je reste
        </Button>
        <Button variant="secondary" onClick={onNext} fullWidth>
          Continuer →
        </Button>
      </div>
    </>
  )
}
