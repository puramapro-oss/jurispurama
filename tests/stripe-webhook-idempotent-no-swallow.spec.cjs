// Garde statique (source-guard) — pas de substitut a un test d'integration reel.
// Le webhook Stripe doit : 1) claim l'event.id avant tout traitement, 2) ne plus
// avaler silencieusement les erreurs et repondre 200 forcé.
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const src = fs.readFileSync(path.join(__dirname, '../src/app/api/stripe/webhook/route.ts'), 'utf8');
const idemSrc = fs.readFileSync(path.join(__dirname, '../src/lib/webhook-idempotency.ts'), 'utf8');
const migrationExists = fs.existsSync(path.join(__dirname, '../supabase/migrations/003_stripe_events_processed.sql'));

let pass = 0;
function check(name, cond) {
  assert.ok(cond, `FAIL: ${name}`);
  pass++;
  console.log(`PASS: ${name}`);
}

check('import claimStripeEvent present', /import \{ claimStripeEvent \} from '@\/lib\/webhook-idempotency'/.test(src));
const claimIdx = src.indexOf('const claimed = await claimStripeEvent(claimService, event.id, event.type)');
const switchIdx = src.indexOf('switch (event.type) {');
check('claim invoque avant le switch de traitement', claimIdx !== -1 && claimIdx < switchIdx);
check('duplicate -> return anticipe sans traiter', /if \(!claimed\) \{\s*return NextResponse\.json\(\{ received: true, duplicate: true \}/.test(src));

check(
  'catch ne renvoie plus 200 force sur erreur reelle',
  /catch \(err\) \{[\s\S]{0,600}status: 500/.test(src)
);
check('ancien commentaire "Never throw" supprime', !/Never throw — Stripe would retry infinitely/.test(src));

check('migration stripe_events_processed creee', migrationExists);
check('claimStripeEvent gere 23505 et 42P01', /error\.code === '23505'/.test(idemSrc) && /error\.code === '42P01'/.test(idemSrc));

console.log(`\n${pass}/7 PASS`);
