'use client'

import { useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { Eye, EyeOff } from 'lucide-react'

export default function PasswordChangeForm() {
  const { updatePassword } = useAuth()
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setMessage(null)

    if (newPassword.length < 6) {
      setMessage({ type: 'error', text: 'Le mot de passe doit contenir au moins 6 caractères' })
      return
    }

    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: 'Les mots de passe ne correspondent pas' })
      return
    }

    setUpdating(true)
    const { error } = await updatePassword(newPassword)
    setUpdating(false)

    if (error) {
      setMessage({
        type: 'error',
        text: error.message || 'Impossible de mettre à jour le mot de passe — reconnecte-toi et réessaie',
      })
      return
    }

    setMessage({ type: 'success', text: 'Mot de passe mis à jour' })
    setNewPassword('')
    setConfirmPassword('')
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor="new-password" className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
          Nouveau mot de passe
        </label>
        <div className="relative">
          <input
            id="new-password"
            data-testid="new-password-input"
            type={showNew ? 'text' : 'password'}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="h-11 w-full rounded-xl border px-4 pr-11 text-sm outline-none transition-all focus:border-[var(--gold)]"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.7)',
              borderColor: 'var(--border)',
              color: 'var(--text-primary)',
            }}
            placeholder="6 caractères minimum"
            disabled={updating}
          />
          <button
            type="button"
            onClick={() => setShowNew(!showNew)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--justice)] transition-colors"
            aria-label={showNew ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          >
            {showNew ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="confirm-password" className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
          Confirmer le nouveau mot de passe
        </label>
        <div className="relative">
          <input
            id="confirm-password"
            data-testid="confirm-password-input"
            type={showConfirm ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="h-11 w-full rounded-xl border px-4 pr-11 text-sm outline-none transition-all focus:border-[var(--gold)]"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.7)',
              borderColor: 'var(--border)',
              color: 'var(--text-primary)',
            }}
            placeholder="Répète le mot de passe"
            disabled={updating}
          />
          <button
            type="button"
            onClick={() => setShowConfirm(!showConfirm)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--justice)] transition-colors"
            aria-label={showConfirm ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          >
            {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>

      {message && (
        <div
          className="rounded-lg px-4 py-2.5 text-sm"
          style={{
            backgroundColor: message.type === 'error' ? 'rgba(220, 38, 38, 0.1)' : 'rgba(34, 197, 94, 0.1)',
            color: message.type === 'error' ? '#DC2626' : '#16A34A',
          }}
          role="alert"
        >
          {message.text}
        </div>
      )}

      <button
        type="submit"
        disabled={updating || !newPassword || !confirmPassword}
        className="h-11 rounded-xl font-medium text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          backgroundColor: 'var(--justice)',
          color: 'var(--text-on-justice)',
        }}
      >
        {updating ? 'Mise à jour…' : 'Mettre à jour le mot de passe'}
      </button>
    </form>
  )
}
