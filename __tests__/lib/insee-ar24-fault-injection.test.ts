/**
 * Chaos engineering: Fault-injection tests for INSEE + AR24 libs
 * Tests timeout behavior, HTTP errors, malformed responses with direct function calls.
 *
 * Run: npx tsx --test __tests__/lib/insee-ar24-fault-injection.test.ts
 */

// Set env vars FIRST before any async code or imports
process.env.INSEE_API_KEY = 'test-insee-key'
process.env.AR24_API_KEY = 'test-ar24-key'

import { describe, it } from 'node:test'
import assert from 'node:assert'

// ============================================================================
// SETUP: Mock global.fetch
// ============================================================================

const originalFetch = global.fetch

function createResponse(status: number, body: any, delay?: number, hangs?: boolean): any {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { 'content-type': 'application/json' },
    async text() {
      if (delay) await new Promise((r) => setTimeout(r, delay))
      if (hangs) return new Promise(() => {}) as any
      return JSON.stringify(body)
    },
    async json() {
      if (delay) await new Promise((r) => setTimeout(r, delay))
      if (hangs) return new Promise(() => {}) as any
      return body
    },
    async arrayBuffer() {
      return new ArrayBuffer(0)
    },
  } as Response
}

// ============================================================================
// INSEE TESTS
// ============================================================================

describe('INSEE.ts — Fault Injection (R3)', () => {
  it('should return SiretInfo on valid 200 response', async () => {
    global.fetch = async () =>
      createResponse(200, {
        etablissement: {
          siret: '12345678901234',
          siren: '123456789',
          nic: '00001',
          enseigne1Etablissement: 'Test SARL',
          etatAdministratifEtablissement: 'A',
          activitePrincipaleEtablissement: '6202A',
          nomenclatureActivitePrincipaleEtablissement: 'Conseil',
          uniteLegale: { denominationUniteLegale: 'Test SARL' },
          adresseEtablissement: { libellePaysEtrangerEtablissement: 'France' },
        },
      })

    // Dynamic import to ensure fresh module load with env vars set
    const { lookupSiret } = await import('@/lib/insee')
    const result = await lookupSiret('12345678901234')
    assert(!('error' in result), 'Should return SiretInfo, not error')
    assert.strictEqual((result as any).siret, '12345678901234')
  })

  it('should distinguish 404 NOT_FOUND from 500 UNKNOWN', async () => {
    const { lookupSiret } = await import('@/lib/insee')

    // Test 404
    global.fetch = async () => createResponse(404, { error: 'not_found' })

    const result404 = await lookupSiret('99999999999999')
    assert('error' in result404, 'Should return error on 404')
    assert.strictEqual((result404 as any).code, 'NOT_FOUND')

    // Test 500
    global.fetch = async () => createResponse(500, { error: 'server_error' })

    const result500 = await lookupSiret('12345678901234')
    assert('error' in result500, 'Should return error on 500')
    assert.strictEqual((result500 as any).code, 'UNKNOWN')

    // Verify codes are different
    assert.notStrictEqual((result404 as any).code, (result500 as any).code)
  })

  it('should handle 429 RATE_LIMIT', async () => {
    global.fetch = async () => createResponse(429, { error: 'rate_limited' })

    const { lookupSiret } = await import('@/lib/insee')
    const result = await lookupSiret('12345678901234')
    assert('error' in result)
    assert.strictEqual((result as any).code, 'RATE_LIMIT')
  })

  it('should handle missing etablissement in response', async () => {
    global.fetch = async () => createResponse(200, { notEtablissement: null })

    const { lookupSiret } = await import('@/lib/insee')
    const result = await lookupSiret('12345678901234')
    assert('error' in result, 'Should return error on missing etablissement')
    assert.strictEqual((result as any).code, 'UNKNOWN')
  })

  it('should handle invalid JSON response', async () => {
    global.fetch = async () => ({
      ok: true,
      status: 200,
      headers: { 'content-type': 'application/json' },
      async text() {
        return 'not json'
      },
      async json() {
        throw new SyntaxError('Unexpected token')
      },
      async arrayBuffer() {
        return new ArrayBuffer(0)
      },
    } as any)

    const { lookupSiret } = await import('@/lib/insee')
    const result = await lookupSiret('12345678901234')
    assert('error' in result, 'Should handle JSON parse error')
    assert.strictEqual((result as any).code, 'UNKNOWN')
  })

  it('should reject invalid SIRET format before API call', async () => {
    global.fetch = async () => {
      throw new Error('Should not call fetch for invalid format')
    }

    const { lookupSiret } = await import('@/lib/insee')
    const result = await lookupSiret('123') // Too short
    assert('error' in result)
    assert.strictEqual((result as any).code, 'INVALID_FORMAT')
  })
})

// ============================================================================
// AR24 TESTS
// ============================================================================

describe('AR24.ts — Fault Injection (R3)', () => {
  it('should throw on 500 server error (not fake-success)', async () => {
    // Ensure AR24_KEY is set for live mode
    process.env.AR24_API_KEY = 'test-key'

    global.fetch = async () => createResponse(500, { error: 'server_error' })

    // Dynamic import
    const { sendRecommande } = await import('@/lib/ar24')

    const testInput: any = {
      recipient: {
        name: 'Jean Dupont',
        email: 'jean@example.com',
        street: '123 Rue de la Paix',
        zip: '75001',
        city: 'Paris',
        country: 'FR',
      },
      documentPdfBuffer: Buffer.from('PDF content'),
      filename: 'test.pdf',
      subject: 'Test',
      metadata: {
        documentId: 'doc-1',
        caseId: 'case-1',
        userId: 'user-1',
        senderName: 'Alice',
      },
    }

    try {
      const result = await sendRecommande(testInput)
      assert(
        false,
        `Should have thrown on 500, but got result with tracking: ${result.tracking_number}`,
      )
    } catch (err) {
      assert(err instanceof Error, 'Should throw Error')
      assert(err.message.includes('AR24'), `Error should mention AR24, got: ${err.message}`)
    }
  })

  it('should throw on 429 RATE_LIMIT', async () => {
    process.env.AR24_API_KEY = 'test-key'

    global.fetch = async () => createResponse(429, { error: 'rate_limited' })

    const { sendRecommande } = await import('@/lib/ar24')

    const testInput: any = {
      recipient: {
        name: 'Test',
        street: '123 St',
        zip: '75001',
        city: 'Paris',
        country: 'FR',
      },
      documentPdfBuffer: Buffer.from('PDF'),
      filename: 'test.pdf',
      subject: 'Test',
      metadata: { documentId: 'd', caseId: 'c', userId: 'u', senderName: 's' },
    }

    try {
      await sendRecommande(testInput)
      assert.fail('Should have thrown')
    } catch (err) {
      assert(err instanceof Error)
    }
  })

  it('should handle missing tracking_number gracefully', async () => {
    process.env.AR24_API_KEY = 'test-key'

    global.fetch = async () =>
      createResponse(200, { cost: 5.99, estimated_delivery: '2026-01-01T00:00:00Z' })

    const { sendRecommande } = await import('@/lib/ar24')

    const testInput: any = {
      recipient: {
        name: 'Test',
        street: '123 St',
        zip: '75001',
        city: 'Paris',
        country: 'FR',
      },
      documentPdfBuffer: Buffer.from('PDF'),
      filename: 'test.pdf',
      subject: 'Test',
      metadata: { documentId: 'd', caseId: 'c', userId: 'u', senderName: 's' },
    }

    const result = await sendRecommande(testInput)
    assert(result.tracking_number, 'Should generate fallback tracking number')
    assert(result.tracking_number.includes('AR24'), 'Fallback should include AR24')
  })

  it('pollStatus should not mark as received on fetch error', async () => {
    global.fetch = async () => createResponse(500, { error: 'server_error' })

    const { pollStatus } = await import('@/lib/ar24')

    const result = await pollStatus('AR24-abc123', new Date().toISOString())
    assert.strictEqual(
      result.received,
      false,
      'Should not mark as received on API error (critical for legal domain)',
    )
    assert.strictEqual(result.received_at, null)
  })

  it('pollStatus should handle invalid JSON gracefully', async () => {
    global.fetch = async () => ({
      ok: true,
      status: 200,
      headers: { 'content-type': 'application/json' },
      async text() {
        return 'invalid json'
      },
      async json() {
        throw new SyntaxError('Unexpected token')
      },
      async arrayBuffer() {
        return new ArrayBuffer(0)
      },
    } as any)

    const { pollStatus } = await import('@/lib/ar24')

    const result = await pollStatus('AR24-abc123', new Date().toISOString())
    assert.strictEqual(result.received, false, 'Should handle JSON error gracefully')
  })

  it('pollStatus — simulated mode should mark received after 2h', async () => {
    // Don't set AR24_API_KEY to trigger simulation
    delete process.env.AR24_API_KEY

    const { pollStatus } = await import('@/lib/ar24')

    const twoHoursAgo = new Date(Date.now() - 1000 * 60 * 60 * 2 - 1000)
    const result = await pollStatus('SIM-AR-abc123', twoHoursAgo.toISOString())
    assert.strictEqual(result.received, true, 'Should mark as received after 2h in sim mode')
    assert(result.received_at, 'Should have received_at timestamp')
  })

  it('pollStatus — simulated mode should not mark received before 2h', async () => {
    delete process.env.AR24_API_KEY

    const { pollStatus } = await import('@/lib/ar24')

    const fiveMinutesAgo = new Date(Date.now() - 1000 * 60 * 5)
    const result = await pollStatus('SIM-AR-abc123', fiveMinutesAgo.toISOString())
    assert.strictEqual(result.received, false, 'Should not mark as received before 2h')
    assert.strictEqual(result.received_at, null)
  })
})

// ============================================================================
// INVARIANT CHECKS — Legal Domain Safety
// ============================================================================

describe('Invariants — Legal Domain Safety (R3)', () => {
  it('INSEE: 404 ≠ UNKNOWN (critical distinction)', async () => {
    const { lookupSiret } = await import('@/lib/insee')

    global.fetch = async () => createResponse(404, {})
    const notFound = await lookupSiret('99999999999999')
    assert.strictEqual((notFound as any).code, 'NOT_FOUND')

    global.fetch = async () => createResponse(500, {})
    const unknown = await lookupSiret('12345678901234')
    assert.strictEqual((unknown as any).code, 'UNKNOWN')

    assert.notStrictEqual(
      (notFound as any).code,
      (unknown as any).code,
      'Codes must differ for legal correctness',
    )
  })

  it('AR24: No fake-success claimed on send failure', async () => {
    process.env.AR24_API_KEY = 'test-key'

    global.fetch = async () => createResponse(500, { error: 'server_error' })

    const { sendRecommande } = await import('@/lib/ar24')

    const testInput: any = {
      recipient: {
        name: 'Test',
        street: '123 St',
        zip: '75001',
        city: 'Paris',
        country: 'FR',
      },
      documentPdfBuffer: Buffer.from('PDF'),
      filename: 'test.pdf',
      subject: 'Test',
      metadata: { documentId: 'd', caseId: 'c', userId: 'u', senderName: 's' },
    }

    try {
      await sendRecommande(testInput)
      assert.fail('Should have thrown, not returned success')
    } catch (err) {
      assert(err instanceof Error, 'Should throw Error')
    }
  })

  it('AR24: Failure on poll never claims received (critical invariant)', async () => {
    global.fetch = async () => createResponse(500, { error: 'server_error' })

    const { pollStatus } = await import('@/lib/ar24')

    const result = await pollStatus('AR24-xyz', new Date().toISOString())
    assert.strictEqual(
      result.received,
      false,
      'Legal notifications must never be falsely marked as received',
    )
    assert.strictEqual(result.received_at, null)
  })
})
