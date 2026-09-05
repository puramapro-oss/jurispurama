'use client'

/* eslint-disable max-lines, react/no-unescaped-entities */

import { useState, useEffect } from 'react'
import { Users, Briefcase, MessageSquare, Loader2, AlertCircle, CheckCircle } from 'lucide-react'

type Tab = 'profil' | 'missions' | 'contacts'

export default function ReseauPage() {
  const [activeTab, setActiveTab] = useState<Tab>('profil')

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
      <header className="mb-6">
        <h1 className="text-[28px] font-serif font-semibold text-[var(--justice)] mb-2">
          Réseau juridique
        </h1>
        <p className="text-[var(--text-secondary)] text-[15px] max-w-2xl">
          Connectez-vous avec d'autres juristes, partagez votre expertise et collaborez sur des
          dossiers collectifs.
        </p>
      </header>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-[var(--border)] overflow-x-auto">
        <TabButton
          active={activeTab === 'profil'}
          Icon={Users}
          label="Mon profil"
          onClick={() => setActiveTab('profil')}
        />
        <TabButton
          active={activeTab === 'missions'}
          Icon={Briefcase}
          label="Missions collectives"
          onClick={() => setActiveTab('missions')}
        />
        <TabButton
          active={activeTab === 'contacts'}
          Icon={MessageSquare}
          label="Demandes de contact"
          onClick={() => setActiveTab('contacts')}
        />
      </div>

      {/* Content */}
      <div className="min-h-[400px]">
        {activeTab === 'profil' && <ProfilTab />}
        {activeTab === 'missions' && <MissionsTab />}
        {activeTab === 'contacts' && <ContactsTab />}
      </div>
    </div>
  )
}

function TabButton({
  active,
  Icon,
  label,
  onClick,
}: {
  active: boolean
  Icon: typeof Users
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-3 text-[14px] font-medium transition-all whitespace-nowrap border-b-2 ${
        active
          ? 'border-[var(--justice)] text-[var(--justice)]'
          : 'border-transparent text-[var(--text-muted)] hover:text-[var(--justice)]'
      }`}
      aria-current={active ? 'page' : undefined}
    >
      <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
      {label}
    </button>
  )
}

// ──────────────────────────────────────────────────────────────────────
// TAB PROFIL
// ──────────────────────────────────────────────────────────────────────

type ProfilData = {
  skills_offered: string[]
  skills_needed: string[]
  availability_days: Array<'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'>
  radius_km: number | null
}

function ProfilTab() {
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const [skillsOffered, setSkillsOffered] = useState('')
  const [skillsNeeded, setSkillsNeeded] = useState('')
  const [radiusKm, setRadiusKm] = useState('')
  const [selectedDays, setSelectedDays] = useState<Set<string>>(new Set())

  const dayMap: Record<string, 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'> = {
    Lun: 'mon',
    Mar: 'tue',
    Mer: 'wed',
    Jeu: 'thu',
    Ven: 'fri',
    Sam: 'sat',
    Dim: 'sun',
  }

  useEffect(() => {
    async function loadProfile() {
      try {
        const res = await fetch('/api/entraide/profil')
        if (res.status === 404) {
          // Profil n'existe pas encore → formulaire vierge.
          setLoading(false)
          return
        }
        if (!res.ok) throw new Error('Erreur lors du chargement du profil')
        const { profile } = await res.json()

        setSkillsOffered((profile.skillsOffered ?? []).join(', '))
        setSkillsNeeded((profile.skillsNeeded ?? []).join(', '))
        setRadiusKm(profile.radiusKm?.toString() ?? '')
        setSelectedDays(new Set(profile.availabilityDays ?? []))
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Erreur inconnue')
      } finally {
        setLoading(false)
      }
    }
    loadProfile()
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    setSuccess(false)

    try {
      const payload: ProfilData = {
        skills_offered: skillsOffered.split(',').map((s) => s.trim()).filter(Boolean),
        skills_needed: skillsNeeded.split(',').map((s) => s.trim()).filter(Boolean),
        availability_days: Array.from(selectedDays) as ProfilData['availability_days'],
        radius_km: radiusKm ? parseInt(radiusKm, 10) : null,
      }

      const res = await fetch('/api/entraide/profil', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const { error: err } = await res.json()
        throw new Error(err ?? 'Erreur lors de la sauvegarde')
      }

      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setSubmitting(false)
    }
  }

  function toggleDay(label: string) {
    const day = dayMap[label]
    setSelectedDays((prev) => {
      const next = new Set(prev)
      if (next.has(day)) next.delete(day)
      else next.add(day)
      return next
    })
  }

  if (loading) {
    return (
      <div className="bg-white/60 backdrop-blur-sm border border-[var(--border)] rounded-2xl p-6 flex items-center justify-center min-h-[300px]">
        <Loader2 className="animate-spin text-[var(--justice)]" size={32} />
      </div>
    )
  }

  return (
    <div className="bg-white/60 backdrop-blur-sm border border-[var(--border)] rounded-2xl p-6">
      <h2 className="text-[20px] font-serif font-semibold text-[var(--justice)] mb-4">
        Profil de mise en relation
      </h2>
      <p className="text-[var(--text-secondary)] mb-6">
        Renseignez vos compétences juridiques offertes et recherchées pour que le système propose
        des collaborateurs compatibles.
      </p>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2 text-red-800">
          <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
          <span className="text-[14px]">{error}</span>
        </div>
      )}

      {success && (
        <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-xl flex items-start gap-2 text-green-800">
          <CheckCircle size={18} className="flex-shrink-0 mt-0.5" />
          <span className="text-[14px]">Profil enregistré avec succès.</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label htmlFor="skills_offered" className="block text-[14px] font-medium text-[var(--justice)] mb-2">
            Compétences que j'offre
          </label>
          <input
            type="text"
            id="skills_offered"
            value={skillsOffered}
            onChange={(e) => setSkillsOffered(e.target.value)}
            placeholder="Ex: Droit du travail, Rédaction de contrats..."
            className="w-full px-4 py-3 rounded-xl border border-[var(--border)] bg-white/80 text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--justice)]"
          />
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            Séparez par des virgules (ex: Droit du travail, Droit commercial)
          </p>
        </div>

        <div>
          <label htmlFor="skills_needed" className="block text-[14px] font-medium text-[var(--justice)] mb-2">
            Compétences que je recherche
          </label>
          <input
            type="text"
            id="skills_needed"
            value={skillsNeeded}
            onChange={(e) => setSkillsNeeded(e.target.value)}
            placeholder="Ex: Droit fiscal, Arbitrage..."
            className="w-full px-4 py-3 rounded-xl border border-[var(--border)] bg-white/80 text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--justice)]"
          />
        </div>

        <div>
          <label className="block text-[14px] font-medium text-[var(--justice)] mb-2">
            Disponibilité (jours de la semaine)
          </label>
          <div className="flex flex-wrap gap-2">
            {Object.keys(dayMap).map((label) => {
              const day = dayMap[label]
              const isSelected = selectedDays.has(day)
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => toggleDay(label)}
                  className={`px-4 py-2 rounded-lg border transition-colors text-[14px] font-medium ${
                    isSelected
                      ? 'border-[var(--justice)] bg-[var(--justice)] text-white'
                      : 'border-[var(--border)] bg-white/80 text-[var(--text-secondary)] hover:border-[var(--justice)] hover:text-[var(--justice)]'
                  }`}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <label htmlFor="radius_km" className="block text-[14px] font-medium text-[var(--justice)] mb-2">
            Rayon de déplacement (km)
          </label>
          <input
            type="number"
            id="radius_km"
            value={radiusKm}
            onChange={(e) => setRadiusKm(e.target.value)}
            placeholder="Ex: 50"
            className="w-full px-4 py-3 rounded-xl border border-[var(--border)] bg-white/80 text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--justice)]"
          />
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            Laissez vide si vous ne proposez que de l'aide à distance
          </p>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[var(--justice)] text-white font-medium text-[15px] hover:bg-[var(--justice-dark)] transition-colors shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
        >
          {submitting ? (
            <>
              <Loader2 className="animate-spin" size={18} />
              Enregistrement...
            </>
          ) : (
            'Enregistrer mon profil'
          )}
        </button>
      </form>
    </div>
  )
}

// ──────────────────────────────────────────────────────────────────────
// TAB MISSIONS
// ──────────────────────────────────────────────────────────────────────

type Mission = {
  id: string
  title: string
  description: string
  status: 'ouverte' | 'prete' | 'en_cours' | 'terminee' | 'annulee'
  min_participants: number
  max_participants: number | null
  organizer_id: string
  missions_collectives_participants?: Array<{ user_id: string }>
  created_at: string
}

function MissionsTab() {
  const [missions, setMissions] = useState<Mission[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [creatingLoading, setCreatingLoading] = useState(false)
  const [creatingError, setCreatingError] = useState<string | null>(null)
  const [creatingSuccess, setCreatingSuccess] = useState(false)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [minParticipants, setMinParticipants] = useState('2')
  const [maxParticipants, setMaxParticipants] = useState('')

  async function loadMissions() {
    try {
      const res = await fetch('/api/entraide/missions')
      if (!res.ok) throw new Error('Erreur lors du chargement des missions')
      const { missions: data } = await res.json()
      setMissions(data ?? [])
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadMissions()
  }, [])

  async function handleCreateMission(e: React.FormEvent) {
    e.preventDefault()
    setCreatingLoading(true)
    setCreatingError(null)
    setCreatingSuccess(false)

    try {
      const payload = {
        title,
        description,
        min_participants: parseInt(minParticipants, 10),
        max_participants: maxParticipants ? parseInt(maxParticipants, 10) : null,
      }

      const res = await fetch('/api/entraide/missions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const { error: err } = await res.json()
        throw new Error(err ?? 'Erreur lors de la création')
      }

      setCreatingSuccess(true)
      setTitle('')
      setDescription('')
      setMinParticipants('2')
      setMaxParticipants('')
      setTimeout(() => setCreatingSuccess(false), 3000)

      // Rafraîchit la liste.
      await loadMissions()
    } catch (err: unknown) {
      setCreatingError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setCreatingLoading(false)
    }
  }

  async function handleMissionAction(missionId: string, action: string) {
    try {
      const res = await fetch(`/api/entraide/missions/${missionId}?action=${action}`, {
        method: 'POST',
      })

      if (!res.ok) {
        const { error: err } = await res.json()
        throw new Error(err ?? `Erreur lors de l'action ${action}`)
      }

      // Rafraîchit la liste.
      await loadMissions()
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur inconnue')
    }
  }

  if (loading) {
    return (
      <div className="bg-white/60 backdrop-blur-sm border border-[var(--border)] rounded-2xl p-6 flex items-center justify-center min-h-[300px]">
        <Loader2 className="animate-spin text-[var(--justice)]" size={32} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="bg-white/60 backdrop-blur-sm border border-[var(--border)] rounded-2xl p-6">
        <h2 className="text-[20px] font-serif font-semibold text-[var(--justice)] mb-4">
          Créer une mission collective
        </h2>
        <p className="text-[var(--text-secondary)] mb-6">
          Lancez un projet juridique nécessitant plusieurs experts (médiation, conseil collégial, formation...).
        </p>

        {creatingError && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2 text-red-800">
            <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
            <span className="text-[14px]">{creatingError}</span>
          </div>
        )}

        {creatingSuccess && (
          <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-xl flex items-start gap-2 text-green-800">
            <CheckCircle size={18} className="flex-shrink-0 mt-0.5" />
            <span className="text-[14px]">Mission créée avec succès.</span>
          </div>
        )}

        <form onSubmit={handleCreateMission} className="space-y-4">
          <div>
            <label htmlFor="mission_title" className="block text-[14px] font-medium text-[var(--justice)] mb-2">
              Titre de la mission
            </label>
            <input
              type="text"
              id="mission_title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="Ex: Médiation sur litige commercial"
              className="w-full px-4 py-3 rounded-xl border border-[var(--border)] bg-white/80 text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--justice)]"
            />
          </div>

          <div>
            <label htmlFor="mission_desc" className="block text-[14px] font-medium text-[var(--justice)] mb-2">
              Description
            </label>
            <textarea
              id="mission_desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Décrivez le contexte et les besoins..."
              className="w-full px-4 py-3 rounded-xl border border-[var(--border)] bg-white/80 text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--justice)] resize-none"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="min_participants" className="block text-[14px] font-medium text-[var(--justice)] mb-2">
                Participants min.
              </label>
              <input
                type="number"
                id="min_participants"
                min="2"
                required
                value={minParticipants}
                onChange={(e) => setMinParticipants(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-[var(--border)] bg-white/80 text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--justice)]"
              />
            </div>
            <div>
              <label htmlFor="max_participants" className="block text-[14px] font-medium text-[var(--justice)] mb-2">
                Participants max. (optionnel)
              </label>
              <input
                type="number"
                id="max_participants"
                min="2"
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(e.target.value)}
                placeholder="Illimité"
                className="w-full px-4 py-3 rounded-xl border border-[var(--border)] bg-white/80 text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--justice)]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={creatingLoading}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[var(--justice)] text-white font-medium text-[15px] hover:bg-[var(--justice-dark)] transition-colors shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {creatingLoading ? (
              <>
                <Loader2 className="animate-spin" size={18} />
                Création...
              </>
            ) : (
              'Créer la mission'
            )}
          </button>
        </form>
      </div>

      <div className="bg-white/60 backdrop-blur-sm border border-[var(--border)] rounded-2xl p-6">
        <h2 className="text-[18px] font-serif font-semibold text-[var(--justice)] mb-4">
          Missions ouvertes
        </h2>
        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2 text-red-800">
            <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
            <span className="text-[14px]">{error}</span>
          </div>
        )}
        {missions.length === 0 ? (
          <div className="text-center py-12 text-[var(--text-muted)]">
            Aucune mission collective disponible pour le moment.
          </div>
        ) : (
          <div className="space-y-4">
            {missions.map((m) => (
              <MissionCard key={m.id} mission={m} onAction={handleMissionAction} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function MissionCard({
  mission,
  onAction,
}: {
  mission: Mission
  onAction: (id: string, action: string) => Promise<void>
}) {
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  async function handleAction(action: string) {
    setActionLoading(action)
    try {
      await onAction(mission.id, action)
    } finally {
      setActionLoading(null)
    }
  }

  const participantCount = mission.missions_collectives_participants?.length ?? 0

  return (
    <div className="border border-[var(--border)] rounded-xl p-4 bg-white/50">
      <h3 className="font-semibold text-[var(--justice)] mb-1">{mission.title}</h3>
      {mission.description && (
        <p className="text-[14px] text-[var(--text-secondary)] mb-3">{mission.description}</p>
      )}
      <div className="flex items-center gap-4 text-[13px] text-[var(--text-muted)] mb-3">
        <span>
          Participants: {participantCount}/{mission.max_participants ?? '∞'}
        </span>
        <span className="capitalize">{mission.status.replace('_', ' ')}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <ActionButton
          label="Rejoindre"
          loading={actionLoading === 'join'}
          onClick={() => handleAction('join')}
        />
        <ActionButton
          label="Quitter"
          loading={actionLoading === 'leave'}
          onClick={() => handleAction('leave')}
        />
        <ActionButton
          label="Démarrer"
          loading={actionLoading === 'start'}
          onClick={() => handleAction('start')}
        />
        <ActionButton
          label="Terminer"
          loading={actionLoading === 'complete'}
          onClick={() => handleAction('complete')}
        />
        <ActionButton
          label="Annuler"
          loading={actionLoading === 'cancel'}
          onClick={() => handleAction('cancel')}
        />
      </div>
    </div>
  )
}

function ActionButton({
  label,
  loading,
  onClick,
}: {
  label: string
  loading: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={loading}
      onClick={onClick}
      className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-white/80 text-[13px] font-medium text-[var(--text-secondary)] hover:border-[var(--justice)] hover:text-[var(--justice)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
    >
      {loading && <Loader2 className="animate-spin" size={14} />}
      {label}
    </button>
  )
}

// ──────────────────────────────────────────────────────────────────────
// TAB CONTACTS
// ──────────────────────────────────────────────────────────────────────

type ContactRequest = {
  id: string
  requester_id: string
  recipient_id: string
  message: string | null
  status: 'pending' | 'accepted' | 'declined' | 'expired'
  created_at: string
  responded_at: string | null
}

function ContactsTab() {
  const [received, setReceived] = useState<ContactRequest[]>([])
  const [sent, setSent] = useState<ContactRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  async function loadRequests() {
    try {
      const res = await fetch('/api/entraide/contact')
      if (!res.ok) throw new Error('Erreur lors du chargement des demandes')
      const { received: r, sent: s } = await res.json()
      setReceived(r ?? [])
      setSent(s ?? [])
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadRequests()
  }, [])

  async function handleRespond(requestId: string, action: 'accept' | 'decline' | 'block') {
    try {
      const res = await fetch(`/api/entraide/contact/${requestId}?action=${action}`, {
        method: 'POST',
      })

      if (!res.ok) {
        const { error: err } = await res.json()
        throw new Error(err ?? `Erreur lors de l'action ${action}`)
      }

      const { contact_channel } = await res.json()
      if (contact_channel) {
        alert(`Contact accepté. Canal : ${contact_channel}`)
      }

      // Rafraîchit la liste.
      await loadRequests()
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erreur inconnue')
    }
  }

  if (loading) {
    return (
      <div className="bg-white/60 backdrop-blur-sm border border-[var(--border)] rounded-2xl p-6 flex items-center justify-center min-h-[300px]">
        <Loader2 className="animate-spin text-[var(--justice)]" size={32} />
      </div>
    )
  }

  return (
    <div className="bg-white/60 backdrop-blur-sm border border-[var(--border)] rounded-2xl p-6 space-y-6">
      <div>
        <h2 className="text-[20px] font-serif font-semibold text-[var(--justice)] mb-4">
          Demandes reçues
        </h2>
        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2 text-red-800">
            <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
            <span className="text-[14px]">{error}</span>
          </div>
        )}
        {received.length === 0 ? (
          <p className="text-center py-8 text-[var(--text-muted)]">Aucune demande reçue.</p>
        ) : (
          <div className="space-y-3">
            {received.map((req) => (
              <ContactRequestCard key={req.id} request={req} onRespond={handleRespond} />
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 className="text-[20px] font-serif font-semibold text-[var(--justice)] mb-4">
          Demandes envoyées
        </h2>
        {sent.length === 0 ? (
          <p className="text-center py-8 text-[var(--text-muted)]">Aucune demande envoyée.</p>
        ) : (
          <div className="space-y-3">
            {sent.map((req) => (
              <div
                key={req.id}
                className="border border-[var(--border)] rounded-xl p-4 bg-white/50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[14px] text-[var(--text-secondary)]">
                    Vers {req.recipient_id.slice(0, 8)}...
                  </span>
                  <span className="text-[13px] text-[var(--text-muted)] capitalize">
                    {req.status}
                  </span>
                </div>
                {req.message && (
                  <p className="mt-2 text-[13px] text-[var(--text-muted)] italic">
                    &quot;{req.message}&quot;
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function ContactRequestCard({
  request,
  onRespond,
}: {
  request: ContactRequest
  onRespond: (id: string, action: 'accept' | 'decline' | 'block') => Promise<void>
}) {
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  async function handleAction(action: 'accept' | 'decline' | 'block') {
    setActionLoading(action)
    try {
      await onRespond(request.id, action)
    } finally {
      setActionLoading(null)
    }
  }

  return (
    <div className="border border-[var(--border)] rounded-xl p-4 bg-white/50">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[14px] text-[var(--text-secondary)]">
          De {request.requester_id.slice(0, 8)}...
        </span>
        <span className="text-[13px] text-[var(--text-muted)] capitalize">{request.status}</span>
      </div>
      {request.message && (
        <p className="mb-3 text-[13px] text-[var(--text-muted)] italic">
          &quot;{request.message}&quot;
        </p>
      )}
      {request.status === 'pending' && (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={actionLoading === 'accept'}
            onClick={() => handleAction('accept')}
            className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-[13px] font-medium hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            {actionLoading === 'accept' && <Loader2 className="animate-spin" size={14} />}
            Accepter
          </button>
          <button
            type="button"
            disabled={actionLoading === 'decline'}
            onClick={() => handleAction('decline')}
            className="px-3 py-1.5 rounded-lg bg-gray-600 text-white text-[13px] font-medium hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            {actionLoading === 'decline' && <Loader2 className="animate-spin" size={14} />}
            Refuser
          </button>
          <button
            type="button"
            disabled={actionLoading === 'block'}
            onClick={() => handleAction('block')}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-[13px] font-medium hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            {actionLoading === 'block' && <Loader2 className="animate-spin" size={14} />}
            Bloquer
          </button>
        </div>
      )}
    </div>
  )
}
