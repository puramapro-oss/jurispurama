// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { updateUser, signOut, getSession, onAuthStateChange, resetPasswordForEmail } = vi.hoisted(() => ({
  updateUser: vi.fn(),
  signOut: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  resetPasswordForEmail: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  createClient: () => ({
    auth: {
      updateUser,
      signOut,
      getSession,
      onAuthStateChange,
      resetPasswordForEmail,
    },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: vi.fn() }) }),
    }),
  }),
}))

import { useAuth } from './useAuth'

let root: Root
let container: HTMLDivElement
beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  getSession.mockResolvedValue({ data: { session: null } })
  onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

function TestHarness({ onReady }: { onReady: (hook: ReturnType<typeof useAuth>) => void }) {
  const hook = useAuth()
  onReady(hook)
  return null
}

async function mount(onReady: (hook: ReturnType<typeof useAuth>) => void) {
  await act(async () => root.render(createElement(TestHarness, { onReady })))
}

describe('useAuth — updatePassword (ONE ID T2 audit gap)', () => {
  it('appelle updateUser avec le mot de passe fourni', async () => {
    updateUser.mockResolvedValueOnce({ error: null })
    let hookRef: ReturnType<typeof useAuth> | null = null
    await mount((hook) => { hookRef = hook })
    if (!hookRef) throw new Error('Hook not captured')

    await act(async () => {
      await hookRef!.updatePassword('nouveauMotDePasse123')
    })

    expect(updateUser).toHaveBeenCalledWith({ password: 'nouveauMotDePasse123' })
  })

  it('retourne erreur si Supabase echoue', async () => {
    const mockError = { message: 'Auth session missing' }
    updateUser.mockResolvedValueOnce({ error: mockError })
    let hookRef: ReturnType<typeof useAuth> | null = null
    await mount((hook) => { hookRef = hook })
    if (!hookRef) throw new Error('Hook not captured')

    let result: any = null
    await act(async () => {
      result = await hookRef!.updatePassword('test')
    })

    expect(result.error).toEqual(mockError)
  })
})
