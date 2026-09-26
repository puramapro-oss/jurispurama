'use client'

import Button from '@/components/ui/Button'

const REASONS = [
  { value: 'too_expensive', label: 'Trop cher' },
  { value: 'not_enough_earnings', label: 'Pas assez de gains' },
  { value: 'other_app', label: "J'utilise une autre app" },
  { value: 'no_need', label: "Je n'ai plus besoin" },
  { value: 'other', label: 'Autre raison' },
]

interface Props {
  reason: string
  setReason: (v: string) => void
  reasonDetail: string
  setReasonDetail: (v: string) => void
  onStay: () => void
  onConfirm: () => void
  submitting: boolean
}

/** Étape 6 — feedback 1 tap + confirmation (RETENTION-BRIEF.md §2.6). */
export function RetentionStepFeedback({
  reason,
  setReason,
  reasonDetail,
  setReasonDetail,
  onStay,
  onConfirm,
  submitting,
}: Props) {
  return (
    <>
      <h2 className="font-serif text-2xl font-semibold text-[var(--justice)] mb-2">
        Dis-nous pourquoi
      </h2>
      <p className="text-sm text-[var(--text-secondary)] mb-4">
        Ton retour nous aide à améliorer JurisPurama.
      </p>
      <div className="space-y-2 mb-4">
        {REASONS.map((r) => (
          <label
            key={r.value}
            className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
              reason === r.value
                ? 'border-[var(--justice)] bg-[var(--justice)]/5'
                : 'border-[var(--border)] hover:bg-[var(--surface-alt)]'
            }`}
          >
            <input
              type="radio"
              name="reason"
              value={r.value}
              checked={reason === r.value}
              onChange={(e) => setReason(e.target.value)}
              className="accent-[var(--justice)]"
            />
            <span className="text-sm">{r.label}</span>
          </label>
        ))}
      </div>
      {reason === 'other' && (
        <textarea aria-label="Précise (optionnel)…"
          value={reasonDetail}
          onChange={(e) => setReasonDetail(e.target.value)}
          placeholder="Précise (optionnel)…"
          maxLength={500}
          className="w-full rounded-lg border border-[var(--border)] p-3 text-sm mb-4 resize-none"
          rows={3}
        />
      )}
      <div className="flex gap-2">
        <Button variant="ghost" onClick={onStay} fullWidth>
          ← Je reste finalement
        </Button>
        <Button
          variant="secondary"
          onClick={onConfirm}
          loading={submitting}
          disabled={!reason}
          fullWidth
          className="!bg-red-600 !text-white hover:!bg-red-700"
        >
          Confirmer la résiliation
        </Button>
      </div>
      <p className="mt-3 text-[10px] text-[var(--text-muted)] text-center">
        Effective fin de période. Wallet + données conservés selon CGV.
      </p>
    </>
  )
}
