'use client'

import Button from '@/components/ui/Button'

interface StepProps {
  submitting: boolean
  onNext: () => void
}

/** Étape 2 — pause 1/2/3 mois (RETENTION-BRIEF.md §2.2). */
export function RetentionStepPause({
  submitting,
  onNext,
  onPause,
}: StepProps & { onPause: (months: 1 | 2 | 3) => void }) {
  return (
    <>
      <h2 className="font-serif text-2xl font-semibold text-[var(--justice)] mb-2">
        Et si tu mettais en pause ?
      </h2>
      <div className="rounded-xl bg-gradient-to-br from-[var(--gold)]/10 to-[var(--justice)]/5 p-5 mb-4">
        <p className="text-sm text-[var(--text-primary)] mb-2">
          <strong>Pause 1, 2 ou 3 mois.</strong> Tu gardes :
        </p>
        <ul className="text-xs text-[var(--text-secondary)] space-y-1">
          <li>✓ Ton wallet + primes en attente</li>
          <li>✓ Ta streak et ton multiplicateur</li>
          <li>✓ Tes filleuls et commissions récurrentes</li>
          <li>✓ L&apos;historique de tes dossiers</li>
        </ul>
      </div>
      <p className="text-xs text-[var(--text-muted)] mb-5">
        Pendant la pause : pas de prélèvement. Ton accès premium revient automatiquement.
      </p>
      <div className="grid grid-cols-3 gap-2 mb-3">
        {([1, 2, 3] as const).map((m) => (
          <Button key={m} variant="primary" disabled={submitting} onClick={() => onPause(m)} fullWidth>
            {m} mois
          </Button>
        ))}
      </div>
      <Button variant="ghost" onClick={onNext} fullWidth>
        Continuer →
      </Button>
    </>
  )
}

/** Étape 3 — descente de palier réel (RETENTION-BRIEF.md §2.3, adaptation D-R : pas de palier gratuit ici). */
export function RetentionStepPalier({
  submitting,
  onNext,
  onDowngrade,
  targetLabel,
}: StepProps & { onDowngrade: () => void; targetLabel: string }) {
  return (
    <>
      <h2 className="font-serif text-2xl font-semibold text-[var(--justice)] mb-2">
        Un palier plus léger ?
      </h2>
      <p className="text-sm text-[var(--text-secondary)] mb-4">
        Tu gardes ton compte, ton KARMA et ton historique — seul le tarif change.
      </p>
      <div className="rounded-xl bg-[var(--justice)]/5 p-5 mb-5">
        <p className="text-sm text-[var(--text-primary)]">
          Passer au palier <strong>{targetLabel}</strong>
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="primary" disabled={submitting} onClick={onDowngrade} fullWidth>
          Passer à {targetLabel}
        </Button>
        <Button variant="ghost" onClick={onNext} fullWidth>
          Continuer →
        </Button>
      </div>
    </>
  )
}

/** Étape 4 — annuel -30% déjà gravé (RETENTION-BRIEF.md §2.4). */
export function RetentionStepAnnuel({ submitting, onNext, onAnnual }: StepProps & { onAnnual: () => void }) {
  return (
    <>
      <h2 className="font-serif text-2xl font-semibold text-[var(--justice)] mb-2">
        Passe à l&apos;annuel, économise 30%
      </h2>
      <p className="text-sm text-[var(--text-secondary)] mb-5">
        Même plan, même accès — juste facturé une fois par an, 12 mois verrouillés.
      </p>
      <div className="flex gap-2">
        <Button variant="primary" disabled={submitting} onClick={onAnnual} fullWidth>
          Passer à l&apos;annuel (-30%)
        </Button>
        <Button variant="ghost" onClick={onNext} fullWidth>
          Continuer →
        </Button>
      </div>
    </>
  )
}

/** Étape 5 — offre -50% x 3 mois, unique dans la vie du compte (RETENTION-BRIEF.md §1/§2.5/§3). */
export function RetentionStepDiscount50({
  submitting,
  onNext,
  onAccept,
}: StepProps & { onAccept: () => void }) {
  return (
    <>
      <h2 className="font-serif text-2xl font-semibold text-[var(--justice)] mb-2">
        Une dernière offre, pour toi
      </h2>
      <div className="rounded-xl bg-gradient-to-br from-[var(--gold)]/15 to-[var(--justice)]/5 p-5 mb-5">
        <p className="text-sm text-[var(--text-primary)] mb-1">
          <strong className="text-[var(--justice)]">-50%</strong> pendant 3 mois, puis retour au
          tarif plein.
        </p>
        <p className="text-xs text-[var(--text-muted)]">
          Offre unique, jamais rejouable. Tu gardes tout (quota IA, KARMA, filleuls).
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="primary" disabled={submitting} onClick={onAccept} fullWidth>
          Profiter de -50%
        </Button>
        <Button variant="ghost" onClick={onNext} fullWidth>
          Continuer →
        </Button>
      </div>
    </>
  )
}
