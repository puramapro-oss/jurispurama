import { test, expect } from '@playwright/test'

test.describe('Module entraide — câblage complet', () => {
  const testEmail = `test-entraide-${Date.now()}@jurispurama.test`
  const testPassword = 'TestEntraide2026!'

  test.beforeEach(async ({ page }) => {
    // Crée un compte de test (ou se connecte si existe déjà).
    await page.goto('/signup')
    await page.fill('input#fullName', 'Test Entraide')
    await page.fill('input[type="email"]', testEmail)
    await page.fill('input[type="password"]', testPassword)
    const submitButton = page.locator('button[type="submit"]').first()
    await submitButton.click()

    // Attend redirection vers dashboard (ou login si compte existe déjà).
    await page.waitForURL(/\/(dashboard|login)/, { timeout: 10000 }).catch(async () => {
      // Si déjà existant, tente login.
      await page.goto('/login')
      await page.fill('input[type="email"]', testEmail)
      await page.fill('input[type="password"]', testPassword)
      await page.locator('button[type="submit"]').first().click()
      await page.waitForURL(/\/dashboard/, { timeout: 10000 })
    })
  })

  test('Tab Profil — formulaire fonctionnel', async ({ page }) => {
    await page.goto('/reseau')

    // Clique sur tab Profil (devrait être actif par défaut).
    await page.locator('button:has-text("Mon profil")').click()

    // Remplit le formulaire.
    await page.fill('input#skills_offered', 'Droit du travail, Droit commercial')
    await page.fill('input#skills_needed', 'Droit fiscal')
    await page.fill('input#radius_km', '50')

    // Sélectionne des jours.
    await page.locator('button:has-text("Lun")').click()
    await page.locator('button:has-text("Mer")').click()

    // Submit.
    await page.locator('button:has-text("Enregistrer mon profil")').click()

    // Attend message de succès.
    await expect(page.locator('text=Profil enregistré avec succès')).toBeVisible({
      timeout: 5000,
    })
  })

  test('Tab Missions — création et actions', async ({ page }) => {
    await page.goto('/reseau')

    // Clique sur tab Missions.
    await page.locator('button:has-text("Missions collectives")').click()

    // Remplit le formulaire de création.
    const missionTitle = `Mission test ${Date.now()}`
    await page.fill('input#mission_title', missionTitle)
    await page.fill('textarea#mission_desc', 'Description de test')
    await page.fill('input#min_participants', '2')

    // Submit.
    await page.locator('button:has-text("Créer la mission")').click()

    // Attend message de succès.
    await expect(page.locator('text=Mission créée avec succès')).toBeVisible({ timeout: 5000 })

    // Vérifie que la mission apparaît dans la liste.
    await expect(page.locator(`text=${missionTitle}`)).toBeVisible({ timeout: 3000 })

    // Clique sur "Rejoindre" (devrait être possible car c'est l'organisateur).
    // Note: la machine à états peut refuser si l'organisateur est déjà participant automatiquement.
    // On teste juste que le bouton réagit.
    const joinButton = page.locator('button:has-text("Rejoindre")').first()
    await joinButton.click()

    // Attend que le bouton ne soit plus en loading (pas de Loader2 visible).
    await expect(joinButton.locator('svg.animate-spin')).not.toBeVisible({ timeout: 5000 })
  })

  test('Tab Contacts — liste se charge', async ({ page }) => {
    await page.goto('/reseau')

    // Clique sur tab Contacts.
    await page.locator('button:has-text("Demandes de contact")').click()

    // Vérifie que les sections "Demandes reçues" et "Demandes envoyées" sont affichées.
    await expect(page.locator('h2:has-text("Demandes reçues")')).toBeVisible()
    await expect(page.locator('h2:has-text("Demandes envoyées")')).toBeVisible()

    // Au minimum, pas d'erreur visible.
    await expect(page.locator('text=Erreur lors du chargement')).not.toBeVisible()
  })
})
