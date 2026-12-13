// ===========================================================================
// food — master food database aggregator (Supabase Edge Function)
// ---------------------------------------------------------------------------
// One endpoint for the cookbook + workout app to search foods and look up
// barcodes against an OWNED, growing library, sourced from:
//   • USDA FoodData Central (public domain)  — authoritative whole + branded
//   • Open Food Facts (ODbL — attribute)     — global barcodes
// (Nutritionix is intentionally NOT used here — its terms forbid caching.)
//
// Flow: read our `foods` table first → fan out live to USDA + OFF on demand →
// normalize to one shape → dedupe by barcode → cache permissible hits so the
// library grows around what users actually eat.
//
//   GET  ?q=<text>       -> { items: [...] }     (search)
//   GET  ?barcode=<gtin> -> { item: {...}|null } (lookup)
//
// Secrets (set with `supabase secrets set`):
//   USDA_API_KEY                 (free: https://fdc.nal.usda.gov/api-key-signup)
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY  (auto-injected on deploy)
//
// Normalized item shape (matches the clients' existing expectation):
//   { code, name, brand, basis:'serving'|'100g', servingLabel, kcal,p,f,c, source }
// ===========================================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const USDA_KEY = Deno.env.get("USDA_API_KEY") ?? "";
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const n = (v: unknown) => { const x = parseFloat(String(v)); return isFinite(x) ? x : 0; };
const r0 = (v: number) => Math.round(v);

// Every outbound call to OFF/USDA below used a bare fetch() with no timeout —
// on a slow or stalled upstream connection that just hangs instead of
// erroring, nothing here ever aborts it, so the function rides it out to the
// platform's own wall-clock limit. Real production logs showed exactly that:
// text searches consistently taking ~60-62s. The client already gives up on
// this function after 8s and falls back to a direct OFF call, so those
// invocations were technically harmless to the user but wasted a full
// platform timeout of compute on every occurrence. 6s keeps us safely under
// the client's own budget so a slow single source still leaves time for the
// other (parallel, via Promise.all) source's result to come back and get used.
async function fetchWithTimeout(url: string, opts: RequestInit = {}, ms = 6000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

type Item = {
  code: string; name: string; brand: string;
  basis: "serving" | "100g"; servingLabel: string;
  kcal: number; p: number; f: number; c: number;
  source: "usda" | "off"; sid: string; // sid = source id (fdcId / OFF code) for caching
};

// ---- row <-> item -----------------------------------------------------------
function rowToItem(r: any): Item {
  return {
    code: r.barcode || "", name: r.name, brand: r.brand || "",
    basis: r.basis || "100g", servingLabel: r.serving_label || (r.basis === "serving" ? "serving" : "100 g"),
    kcal: r0(n(r.kcal)), p: r0(n(r.protein_g)), f: r0(n(r.fat_g)), c: r0(n(r.carbs_g)),
    source: r.source, sid: r.source_id || "",
  };
}
function itemToRow(it: Item) {
  return {
    barcode: it.code || null, name: it.name, brand: it.brand || null,
    source: it.source, source_id: it.sid || null, basis: it.basis, serving_label: it.servingLabel,
    kcal: it.kcal, protein_g: it.p, fat_g: it.f, carbs_g: it.c, updated_at: new Date().toISOString(),
  };
}

// ---- Open Food Facts --------------------------------------------------------
function offNormalize(prod: any): Item | null {
  if (!prod) return null;
  const nu = prod.nutriments || {};
  const name = (prod.product_name || "").trim();
  if (!name) return null;
  const hasServing = !!prod.serving_size && (nu["energy-kcal_serving"] != null || nu.proteins_serving != null);
  const it: Item = {
    code: prod.code || "", name,
    brand: ((prod.brands || "").split(",")[0] || "").trim(),
    basis: hasServing ? "serving" : "100g",
    servingLabel: hasServing ? String(prod.serving_size) : "100 g",
    kcal: r0(n(hasServing ? nu["energy-kcal_serving"] : nu["energy-kcal_100g"])),
    p: r0(n(hasServing ? nu.proteins_serving : nu.proteins_100g)),
    f: r0(n(hasServing ? nu.fat_serving : nu.fat_100g)),
    c: r0(n(hasServing ? nu.carbohydrates_serving : nu.carbohydrates_100g)),
    source: "off", sid: prod.code || "",
  };
  if (!it.kcal && !it.p && !it.f && !it.c) return null;
  return it;
}
async function offSearch(q: string): Promise<Item[]> {
  const url = "https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=12"
    + "&fields=code,product_name,brands,nutriments,serving_size&search_terms=" + encodeURIComponent(q);
  const res = await fetchWithTimeout(url); if (!res.ok) return [];
  const data = await res.json();
  return (data.products || []).map(offNormalize).filter(Boolean) as Item[];
}
async function offLookup(code: string): Promise<Item | null> {
  const url = "https://world.openfoodfacts.org/api/v2/product/" + encodeURIComponent(code)
    + ".json?fields=code,product_name,brands,nutriments,serving_size";
  const res = await fetchWithTimeout(url); if (!res.ok) return null;
  const data = await res.json();
  return data && data.product ? offNormalize(data.product) : null;
}

// ---- USDA FoodData Central (per-100g) ---------------------------------------
function usdaNum(food: any, num: string): number {
  for (const fn of (food.foodNutrients || [])) {
    const id = String(fn.nutrientNumber ?? (fn.nutrient && fn.nutrient.number) ?? "");
    if (id === num) return n(fn.value ?? fn.amount);
  }
  return 0;
}
function usdaNormalize(food: any): Item | null {
  const name = (food.description || "").trim();
  if (!name) return null;
  const it: Item = {
    code: food.gtinUpc || "", name,
    brand: (food.brandName || food.brandOwner || "").trim(),
    basis: "100g", servingLabel: "100 g",
    kcal: r0(usdaNum(food, "208")), p: r0(usdaNum(food, "203")),
    f: r0(usdaNum(food, "204")), c: r0(usdaNum(food, "205")),
    source: "usda", sid: String(food.fdcId || ""),
  };
  if (!it.kcal && !it.p && !it.f && !it.c) return null;
  return it;
}
async function usdaSearch(q: string): Promise<Item[]> {
  if (!USDA_KEY) return [];
  const res = await fetchWithTimeout("https://api.nal.usda.gov/fdc/v1/foods/search?api_key=" + USDA_KEY, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: q, pageSize: 10, dataType: ["Foundation", "SR Legacy", "Branded"] }),
  });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.foods || []).map(usdaNormalize).filter(Boolean) as Item[];
}

// ---- dedupe + cache ---------------------------------------------------------
// Collapse by barcode (else name|brand); USDA wins ties (more authoritative).
function dedupe(items: Item[]): Item[] {
  const order = ["usda", "off"];
  const map = new Map<string, Item>();
  for (const it of items) {
    const key = it.code ? "b:" + it.code : "n:" + (it.name + "|" + it.brand).toLowerCase();
    const cur = map.get(key);
    if (!cur || order.indexOf(it.source) < order.indexOf(cur.source)) map.set(key, it);
  }
  return [...map.values()];
}
// Best-effort cache; never let a write failure break the response.
// Fleet audit B-SEC-003: a call writes at most this many rows to the shared
// table, whatever the upstream APIs returned.
const MAX_CACHE_PER_CALL = 20;
async function cache(items: Item[]) {
  try {
    const rows = items.slice(0, MAX_CACHE_PER_CALL).map(itemToRow);
    const barcoded = rows.filter((r) => r.barcode);
    if (barcoded.length) await db.from("foods").upsert(barcoded, { onConflict: "barcode" });
    for (const row of rows.filter((r) => !r.barcode && r.source_id)) {
      const { data } = await db.from("foods").select("id")
        .eq("source", row.source).eq("source_id", row.source_id).maybeSingle();
      if (!data) await db.from("foods").insert(row);
    }
  } catch (_) { /* swallow */ }
}

// ---- Smart Trigger: brand keyword interceptor -------------------------------
// Detect a known brand inside the raw query and contract the search to ONLY
// that brand's verified products instead of the usual blended firehose. Longer,
// more specific names come first so `find` matches "kirkland signature" before
// the bare "kirkland".
const KNOWN_BRANDS = [
  "kirkland signature", "kirkland", "tyson", "chobani", "quest", "fairlife",
];

type ParsedSearch =
  | { isBrandSearch: true; brand: string; keywords: string }
  | { isBrandSearch: false; originalQuery: string };

function parseSearchInput(rawInput: string): ParsedSearch {
  const cleanInput = (rawInput || "").toLowerCase().trim();
  const foundBrand = KNOWN_BRANDS.find((brand) => cleanInput.includes(brand));
  if (foundBrand) {
    // Isolate the remaining product keywords (e.g. "chicken" from "kirkland chicken")
    const keywords = cleanInput.replace(foundBrand, " ").replace(/\s+/g, " ").trim();
    return { isBrandSearch: true, brand: foundBrand, keywords };
  }
  return { isBrandSearch: false, originalQuery: cleanInput };
}

// A barcode embedded in free text (GTIN-8 and up). Used as the brand-search
// fallback: if the contracted brand query finds nothing, scan the code instead.
function extractBarcode(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  return digits.length >= 8 ? digits : "";
}

// True only when an item genuinely carries the detected brand — this is what
// enforces the hard contraction and cuts the secondary/noise entries.
function brandMatches(it: Item, brand: string): boolean {
  return (it.brand || "").toLowerCase().includes(brand);
}

// Brand-scoped variants of the live sources. OFF gets a real brands tag filter;
// USDA folds the brand into the query (its brandOwner rarely equals the
// consumer brand, e.g. Kirkland → "Costco Wholesale Corporation"), and the
// brandMatches post-filter does the final contraction for both.
async function offBrandSearch(brand: string, term: string): Promise<Item[]> {
  const url = "https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=20"
    + "&fields=code,product_name,brands,nutriments,serving_size"
    + "&tagtype_0=brands&tag_contains_0=contains&tag_0=" + encodeURIComponent(brand)
    + "&search_terms=" + encodeURIComponent(term);
  const res = await fetchWithTimeout(url); if (!res.ok) return [];
  const data = await res.json();
  return (data.products || []).map(offNormalize).filter(Boolean) as Item[];
}
async function usdaBrandSearch(brand: string, term: string): Promise<Item[]> {
  if (!USDA_KEY) return [];
  const query = (brand + " " + term).trim();
  const res = await fetchWithTimeout("https://api.nal.usda.gov/fdc/v1/foods/search?api_key=" + USDA_KEY, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, pageSize: 20, dataType: ["Branded"] }),
  });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.foods || []).map(usdaNormalize).filter(Boolean) as Item[];
}

// ---- handlers ---------------------------------------------------------------
// Dispatcher: a detected brand contracts to that brand only; otherwise the
// normal blended search runs.
async function handleSearch(q: string): Promise<Item[]> {
  const parsed = parseSearchInput(q);
  if (parsed.isBrandSearch) {
    const items = await handleBrandSearch(parsed.brand, parsed.keywords);
    if (items.length) return items;
    // Nothing verified for this brand (typo, or brand carries no matching item):
    // if the query embeds a barcode, scan it directly before giving up.
    const bc = extractBarcode(q);
    if (bc) {
      const hit = await handleLookup(bc);
      if (hit) return [hit];
    }
    // Still nothing — fall back to a normal search so the user isn't stranded.
  }
  return handleBlendedSearch(q.trim());
}

// Hard-contracted search: our library + brand-scoped USDA/OFF, then filtered
// down to only items that actually carry the brand.
async function handleBrandSearch(brand: string, keywords: string): Promise<Item[]> {
  const term = keywords || brand;

  const fromDb: Item[] = [];
  try {
    let qb = db.from("foods").select("*").ilike("brand", "%" + brand + "%");
    if (keywords) qb = qb.ilike("name", "%" + keywords + "%");
    const { data } = await qb.limit(20);
    (data || []).forEach((r) => fromDb.push(rowToItem(r)));
  } catch (_) { /* ignore */ }

  const [off, usda] = await Promise.all([
    offBrandSearch(brand, term).catch(() => []),
    usdaBrandSearch(brand, term).catch(() => []),
  ]);
  const live = [...usda, ...off];
  if (live.length) await cache(live);

  return dedupe([...fromDb, ...live]).filter((it) => brandMatches(it, brand)).slice(0, 20);
}

async function handleBlendedSearch(q: string): Promise<Item[]> {
  const fromDb: Item[] = [];
  try {
    const { data } = await db.from("foods").select("*").textSearch("search", q, { type: "websearch" }).limit(20);
    (data || []).forEach((r) => fromDb.push(rowToItem(r)));
  } catch (_) { /* ignore */ }
  if (fromDb.length < 8) {
    try {
      const { data } = await db.from("foods").select("*").ilike("name", "%" + q + "%").limit(20);
      (data || []).forEach((r) => fromDb.push(rowToItem(r)));
    } catch (_) { /* ignore */ }
  }

  const [off, usda] = await Promise.all([offSearch(q).catch(() => []), usdaSearch(q).catch(() => [])]);
  const live = [...usda, ...off];
  if (live.length) await cache(live);

  return dedupe([...fromDb, ...live]).slice(0, 20);
}

async function handleLookup(code: string): Promise<Item | null> {
  try {
    const { data } = await db.from("foods").select("*").eq("barcode", code).maybeSingle();
    if (data) return rowToItem(data);
  } catch (_) { /* ignore */ }
  const [off, usda] = await Promise.all([offLookup(code).catch(() => null), usdaSearch(code).catch(() => [])]);
  const usdaHit = (usda as Item[]).find((x) => x.code === code) || null;
  const best = usdaHit || off;
  if (best) await cache([best]);
  return best;
}

// ---- entry ------------------------------------------------------------------
// Fleet audit B-SEC-003: the function was open to anyone, and every call
// spends the shared USDA key and writes public.foods with the service role.
// It now answers only callers presenting this project's anon key, as both
// apps do (mc-foodapi.js, the Cookbook's tracker-foodapi.js). That is the
// same bar verify_jwt=true sets, kept here too so a redeploy that drops the
// setting cannot reopen it (supabase/config.toml records it).
// The signature itself is checked by the platform (verify_jwt = true); this
// also accepts a token for this project by its claims, in case the injected
// key is in the newer publishable format rather than the legacy JWT.
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
const PROJECT_REF = ((Deno.env.get("SUPABASE_URL") || "").match(/^https:\/\/([a-z0-9]+)\./) || [])[1] || "";
function claims(token: string): Record<string, unknown> | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    return JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
  } catch (_) { return null; }
}
export function allowed(headers: Headers, anonKey = ANON_KEY, ref = PROJECT_REF): boolean {
  const key = headers.get("apikey") || "";
  const bearer = (headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (anonKey && (key === anonKey || bearer === anonKey)) return true;
  const c = claims(bearer) || claims(key);
  return !!(c && ref && c.ref === ref && (c.role === "anon" || c.role === "authenticated"));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!allowed(req.headers)) return json({ error: "unauthorized", items: [] }, 401);
  try {
    const url = new URL(req.url);
    const barcode = (url.searchParams.get("barcode") || "").replace(/\D/g, "").slice(0, 14);
    const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
    if (barcode) return json({ item: await handleLookup(barcode) });
    if (q.length >= 2) return json({ items: await handleSearch(q) });
    return json({ items: [] });
  } catch (e) {
    // A failure is a 5xx, so the client falls back to Open Food Facts direct,
    // and the raw message stays in the function log rather than the response.
    console.error("food", (e as Error)?.message || e);
    return json({ error: "lookup_failed", items: [] }, 502);
  }
});
