import type { NextConfig } from "next"
import path from 'node:path'

// @purama/retention est un package local (file:../packages/purama-retention), donc
// hors du dossier de l'app — Turbopack a besoin de transpilePackages + externalDir +
// outputFileTracingRoot + turbopack.root + resolveAlias, sinon `Module not found`
// malgré un tsc propre (piège SMARANA, PIEGES.md 2026-08-23, déjà rencontré sur NIDRA).
const nextConfig: NextConfig = {
  transpilePackages: ['@purama/smarana', '@purama/retention', '@purama/entraide'],
  experimental: {
    externalDir: true,
  },
  outputFileTracingRoot: path.join(__dirname, '..'),
  turbopack: {
    root: path.join(__dirname, '..'),
    resolveAlias: {
      '@purama/retention': '../packages/purama-retention/src/index.ts',
      '@purama/entraide': '../packages/purama-entraide/src/index.ts',
    },
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'image.pollinations.ai' },
      { protocol: 'https', hostname: 'auth.purama.dev' },
    ],
  },
  async redirects() {
    // V7.1 §15 : "Influenceur" INTERDIT dans l'UI → "Ambassadeur" partout.
    // Les anciennes URLs restent accessibles pour backward compat (emails partis, liens existants).
    return [
      { source: '/influenceur', destination: '/ambassadeur', permanent: true },
      { source: '/apply/influenceur', destination: '/apply/ambassadeur', permanent: true },
      { source: '/admin/influenceurs', destination: '/admin/ambassadeurs', permanent: true },
    ]
  },
}

export default nextConfig
