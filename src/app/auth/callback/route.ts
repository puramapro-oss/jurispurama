import { NextResponse, type NextRequest } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'

/** Ne laisse passer qu'une destination interne.
 *  On RESOUT l'URL puis on compare l'origine obtenue a l'origine attendue,
 *  plutot que d'interdire des prefixes : une liste noire ('//', '/\\', 'https://')
 *  se contourne, une comparaison d'origine apres resolution non.
 *  Couvre `//evil.com` (protocole-relatif), `https://evil.com` (absolu) et
 *  `/\evil.com` (antislash normalise en `//` par la resolution WHATWG). */
function cheminInterneSur(next: string | null, origin: string): string {
  const repli = '/dashboard'
  if (!next) return repli
  try {
    const resolue = new URL(next, origin)
    if (resolue.origin !== new URL(origin).origin) return repli
    return `${resolue.pathname}${resolue.search}${resolue.hash}`
  } catch {
    return repli
  }
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = cheminInterneSur(searchParams.get('next'), origin)

  if (code) {
    const supabase = await createServerSupabaseClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return NextResponse.redirect(new URL(next, origin))
    }
  }

  return NextResponse.redirect(new URL('/login?error=auth_failed', origin))
}
