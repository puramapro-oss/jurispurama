# NIYAMA — vérification locale JURISPURAMA

Décision appliquée dans ce dépôt :

- D4=A : l’application mobile sert à se connecter et consulter les droits du compte PURAMA ; elle ne contient aucun checkout, portail Stripe, prix ni lien d’achat.

## Preuves du 5 septembre 2026

- `node scripts/check-niyama-decisions.mjs` : PASS ;
- `npm --prefix mobile run typecheck` : PASS ;
- ESLint ciblé : fichier Expo ignoré par la configuration racine, 0 erreur et 1 avertissement d’exclusion ; le typecheck mobile fait foi ;
- `npm run build` : PASS, 71 pages générées ;
- `npx tsc --noEmit` autonome : FAIL préexistant dans `.next/types/validator.ts` sur le typage des routes, alors que le contrôle TypeScript intégré au build passe ;
- `git diff --check` : PASS ;
- `npm audit --audit-level=high --omit=dev` : FAIL préexistant, 22 vulnérabilités (1 low, 11 moderate, 8 high, 2 critical) ;
- gitleaks du diff stagé : PASS, 0 fuite ;
- GitNexus `detect-changes --scope staged` : risque MEDIUM, 5 symboles et 3 flux attendus, tous confinés à l’ancien checkout de l’écran mobile.

Aucun push ni déploiement n’est autorisé ou effectué.
