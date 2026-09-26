import { readFileSync } from "fs";
import { join } from "path";

// Playwright ne charge pas .env.local automatiquement (contrairement à `next dev`/`next build`).
// Parsing minimal volontaire, sans dépendance `dotenv` (absente du projet).
try {
  const contenu = readFileSync(join(process.cwd(), ".env.local"), "utf-8");
  for (const ligne of contenu.split("\n")) {
    const match = ligne.match(/^([A-Z_0-9]+)=(.*)$/);
    if (match && !(match[1] in process.env)) {
      process.env[match[1]] = match[2];
    }
  }
} catch {
  // .env.local absent — les tests qui en dépendent échoueront explicitement, pas de faux silence.
}

import {
  test,
  expect,
  request as playwrightRequest,
  type APIRequestContext,
} from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Régression tombstone qui fuit — `jurispurama_documents.deleted_at` (soft-delete) n'était filtré
// que dans `count_docs_this_month()` (quota). Les lectures applicatives (vue dossier, agrégats
// impact, stats admin) ne filtraient jamais dessus : un document juridique "supprimé" par son
// propriétaire restait visible dans /api/cases/[id] et comptait dans /api/impact.
// Ce test prouve, sur les 2 endpoints accessibles à un utilisateur normal (cases/[id] et impact) :
// document actif → visible/compté ; document deleted_at renseigné → absent/exclu.

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://auth.purama.dev";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const APP_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

interface E2EUser {
  id: string;
  email: string;
  password: string;
}

function serviceClient(schema?: string): SupabaseClient<any, any, any> {
  if (!SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY manquant — charger .env.local avant de lancer les tests.",
    );
  }
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    ...(schema ? { db: { schema } } : {}),
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function adminAuthClient(): SupabaseClient {
  return serviceClient();
}

function adminJurisClient(): SupabaseClient {
  return serviceClient("jurispurama");
}

async function createE2EUser(): Promise<E2EUser> {
  const admin = adminAuthClient();
  const ts = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  const email = `e2e-jurispurama-tombstone-${ts}-${rand}@purama.dev`;
  const password = `JurisE2E-${ts}!`;

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  if (!data.user) throw new Error("createUser n'a renvoyé aucun user");
  return { id: data.user.id, email, password };
}

async function deleteE2EUser(userId: string): Promise<void> {
  const admin = adminAuthClient();
  await admin.auth.admin.deleteUser(userId).catch(() => undefined);
}

/**
 * Connexion par échange email+mot de passe, puis injection directe du cookie
 * SSR Supabase dans le BrowserContext — évite le flux magic-link/OAuth non automatisable.
 */
async function signInE2E(
  requestFactory: typeof playwrightRequest,
  user: E2EUser,
): Promise<APIRequestContext> {
  if (!SUPABASE_ANON_KEY) throw new Error("anon key manquante");

  const anon = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await anon.auth.signInWithPassword({
    email: user.email,
    password: user.password,
  });
  if (error) throw error;
  if (!data.session)
    throw new Error("signInWithPassword n'a renvoyé aucune session");

  const session = data.session;
  const payload = {
    access_token: session.access_token,
    token_type: session.token_type,
    expires_in: session.expires_in,
    expires_at: session.expires_at,
    refresh_token: session.refresh_token,
    user: session.user,
  };
  const json = JSON.stringify(payload);
  const cookieValue = "base64-" + Buffer.from(json, "utf8").toString("base64");

  const url = new URL(SUPABASE_URL);
  const projectRef = url.hostname.split(".")[0];
  const cookieName = `sb-${projectRef}-auth-token`;
  const appHost = new URL(APP_URL).hostname;

  const ctx = await requestFactory.newContext({
    baseURL: APP_URL,
    extraHTTPHeaders: {
      Cookie: `${cookieName}=${cookieValue}`,
    },
  });
  void appHost;
  return ctx;
}

test.describe
  .serial("Tombstone jurispurama_documents — deleted_at doit être filtré", () => {
  let user: E2EUser;
  let userClient: Awaited<ReturnType<typeof signInE2E>>;
  let caseId: string;
  let activeDocId: string;
  let deletedDocId: string;
  let internalUserId: string;

  test.beforeAll(async () => {
    user = await createE2EUser();
    userClient = await signInE2E(playwrightRequest, user);

    const admin = adminJurisClient();

    // Le trigger auto-create profil se déclenche à la 1ère requête authentifiée ; on force sa
    // création ici directement pour ne pas dépendre d'un aller-retour applicatif.
    const { data: profile, error: profileErr } = await admin
      .from("jurispurama_users")
      .upsert(
        { auth_user_id: user.id, email: user.email, subscription_plan: "pro" },
        { onConflict: "auth_user_id" },
      )
      .select("id")
      .single();
    if (profileErr || !profile)
      throw profileErr ?? new Error("profil non créé");
    internalUserId = profile.id;

    const { data: caseRow, error: caseErr } = await admin
      .from("jurispurama_cases")
      .insert({
        user_id: internalUserId,
        type: "contestation-amende",
        status: "diagnostic",
      })
      .select("id")
      .single();
    if (caseErr || !caseRow) throw caseErr ?? new Error("dossier non créé");
    caseId = caseRow.id;

    const { data: activeDoc, error: activeErr } = await admin
      .from("jurispurama_documents")
      .insert({
        case_id: caseId,
        type: "courrier-generique",
        title: "Document actif E2E",
        signature_status: "pending",
        sent_status: "not_sent",
      })
      .select("id")
      .single();
    if (activeErr || !activeDoc)
      throw activeErr ?? new Error("document actif non créé");
    activeDocId = activeDoc.id;

    const { data: deletedDoc, error: deletedErr } = await admin
      .from("jurispurama_documents")
      .insert({
        case_id: caseId,
        type: "courrier-generique",
        title: "Document supprimé E2E",
        signature_status: "pending",
        sent_status: "not_sent",
        deleted_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (deletedErr || !deletedDoc)
      throw deletedErr ?? new Error("document supprimé non créé");
    deletedDocId = deletedDoc.id;
  });

  test.afterAll(async () => {
    await userClient?.dispose();
    if (caseId) {
      await adminJurisClient()
        .from("jurispurama_cases")
        .delete()
        .eq("id", caseId);
    }
    if (user) await deleteE2EUser(user.id);
  });

  test("GET /api/cases/[id] — document actif visible, document deleted_at absent", async () => {
    const res = await userClient.get(`/api/cases/${caseId}`);
    expect(res.status(), await res.text()).toBe(200);
    const body = await res.json();
    const docIds: string[] = (body.documents ?? []).map(
      (d: { id: string }) => d.id,
    );
    expect(docIds).toContain(activeDocId);
    expect(docIds).not.toContain(deletedDocId);
  });

  test("GET /api/impact — le document deleted_at ne compte pas dans documents_generated", async () => {
    const res = await userClient.get("/api/impact");
    expect(res.status(), await res.text()).toBe(200);
    const body = await res.json();
    // 1 seul document actif attendu (le deleted_at ne doit pas être compté).
    expect(body.documents_generated).toBe(1);
  });
});
