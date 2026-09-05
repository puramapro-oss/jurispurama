import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(
  new URL("../mobile/app/(tabs)/abonnement.tsx", import.meta.url),
  "utf8",
);

assert.match(source, /Aucun achat ni lien d’achat/);
assert.match(source, /Connecte-toi avec ton compte PURAMA/);
assert.doesNotMatch(source, /stripe\/(checkout|portal)/i);
assert.doesNotMatch(source, /Linking\.openURL|openBrowserAsync/);
assert.doesNotMatch(source, /\d+[,.]\d{2}\s*€/);
assert.doesNotMatch(source, /14 jours|Choisir|Souscrire|Acheter/i);

console.warn("NIYAMA JURISPURAMA: D4=A — PASS");
