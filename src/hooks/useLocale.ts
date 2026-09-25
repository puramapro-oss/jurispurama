'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  DEFAULT_LOCALE,
  getTranslations,
  isValidLocale,
  type Locale,
} from '@/lib/i18n'

const STORAGE_KEY = 'jurispurama-lang'

export function useLocale(): {
  locale: Locale
  setLocale: (l: Locale) => void
  t: ReturnType<typeof getTranslations>
  mounted: boolean
} {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    queueMicrotask(() => setMounted(true))
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (isValidLocale(stored)) {
        queueMicrotask(() => setLocaleState(stored))
        return
      }
      // Fallback: browser language
      const nav = navigator.language.slice(0, 2).toLowerCase()
      if (isValidLocale(nav)) {
        queueMicrotask(() => setLocaleState(nav))
      }
    } catch {
      /* storage unavailable */
    }
  }, [])

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l)
    try {
      try { localStorage.setItem(STORAGE_KEY, l) } catch { /* stockage refusé (navigation privée, quota 0, verrouillage iOS) : ne jamais bloquer l'UI */ }
      document.documentElement.lang = l
    } catch {
      /* storage unavailable */
    }
  }, [])

  return { locale, setLocale, t: getTranslations(locale), mounted }
}
