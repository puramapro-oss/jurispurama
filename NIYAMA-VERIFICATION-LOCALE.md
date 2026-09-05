# NIYAMA — vérification locale JURISPURAMA

Décision appliquée dans ce dépôt :

- D4=A : l’application mobile sert à se connecter et consulter les droits du compte PURAMA ; elle ne contient aucun checkout, portail Stripe, prix ni lien d’achat.
- Politique stores : aucune récompense n'est attribuée pour un avis App Store ; l'ancien libellé a été remplacé par une contribution documentée au service.

## Preuves du 5 septembre 2026

- `node scripts/check-niyama-decisions.mjs` : PASS ;
- `npm --prefix mobile run typecheck` : PASS ;
- ESLint ciblé : fichier Expo ignoré par la configuration racine, 0 erreur et 1 avertissement d’exclusion ; le typecheck mobile fait foi ;
- `npm run build` : PASS, 71 pages générées ;
- `npx eslint 'src/app/(dashboard)/points/page.tsx' --quiet` : PASS ;
- `npm run scan:lexicon` : PASS, 342 fichiers, 0 occurrence interdite ;
- `npx tsc --noEmit` autonome : FAIL préexistant dans `.next/types/validator.ts` sur le typage des routes, alors que le contrôle TypeScript intégré au build passe ;
- `git diff --check` : PASS ;
- `npm audit --audit-level=high --omit=dev` : FAIL préexistant, 22 vulnérabilités (1 low, 11 moderate, 8 high, 2 critical) ;
- gitleaks du diff stagé : PASS, 0 fuite ;
- GitNexus `detect-changes --scope staged` : risque MEDIUM, 5 symboles et 3 flux attendus, tous confinés à l’ancien checkout de l’écran mobile.

Le lint global reste rouge sur le runner local `.gitnexus/run.cjs` et sur `src/lib/referral.ts`, tous deux modifiés par un chantier parallèle et hors du diff NIYAMA. La chaîne critique `javascript-opentimestamps` ne peut pas être retirée mécaniquement : `src/lib/opentimestamps.ts` l'utilise pour les preuves juridiques. Son remplacement exige une conception et une validation dédiées ; aucune garantie cryptographique n'est inventée ici.

Aucun push ni déploiement n’est autorisé ou effectué.
