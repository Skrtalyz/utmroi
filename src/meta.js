// Integração com a Meta: Marketing API (gastos/métricas) e API de Conversões (pixel servidor).
const GRAPH = "https://graph.facebook.com";

function pickAction(list, types) {
  if (!Array.isArray(list)) return 0;
  for (const t of types) {
    const a = list.find((x) => x.action_type === t);
    if (a) return Number(a.value) || 0;
  }
  return 0;
}

// Busca insights por anúncio, por dia, entre since e until (YYYY-MM-DD).
export async function fetchAdInsights({ token, account, version, since, until }) {
  const acc = account.startsWith("act_") ? account : `act_${account}`;
  const fields = [
    "campaign_id", "campaign_name", "adset_id", "adset_name", "ad_id", "ad_name",
    "spend", "impressions", "clicks", "inline_link_clicks", "reach", "actions",
  ].join(",");
  const params = new URLSearchParams({
    level: "ad",
    time_increment: "1",
    time_range: JSON.stringify({ since, until }),
    fields,
    limit: "500",
    access_token: token,
  });
  let url = `${GRAPH}/${version}/${acc}/insights?${params}`;
  const rows = [];
  for (let page = 0; url && page < 200; page++) {
    const res = await fetch(url);
    const j = await res.json();
    if (j.error) throw new Error(`Meta: ${j.error.message}`);
    for (const r of j.data || []) {
      rows.push({
        date: r.date_start,
        account_id: acc,
        campaign_id: r.campaign_id, campaign_name: r.campaign_name,
        adset_id: r.adset_id, adset_name: r.adset_name,
        ad_id: r.ad_id, ad_name: r.ad_name,
        spend: Number(r.spend) || 0,
        impressions: Number(r.impressions) || 0,
        clicks: Number(r.clicks) || 0,
        link_clicks: Number(r.inline_link_clicks) || 0,
        lpv: pickAction(r.actions, ["landing_page_view", "omni_landing_page_view"]),
        ic_meta: pickAction(r.actions, ["offsite_conversion.fb_pixel_initiate_checkout", "initiate_checkout", "omni_initiated_checkout"]),
        purchases_meta: pickAction(r.actions, ["offsite_conversion.fb_pixel_purchase", "purchase", "omni_purchase"]),
      });
    }
    url = j.paging && j.paging.next ? j.paging.next : null;
  }
  return rows;
}

// Status atual (ativo/pausado) de campanhas, conjuntos e anúncios.
export async function fetchStatuses({ token, account, version }) {
  const acc = account.startsWith("act_") ? account : `act_${account}`;
  const out = {};
  for (const kind of ["campaigns", "adsets", "ads"]) {
    let url = `${GRAPH}/${version}/${acc}/${kind}?fields=id,effective_status${kind !== "ads" ? ",daily_budget" : ""}&limit=500&access_token=${encodeURIComponent(token)}`;
    for (let page = 0; url && page < 20; page++) {
      const j = await (await fetch(url)).json();
      if (j.error) throw new Error(`Meta: ${j.error.message}`);
      for (const r of j.data || []) out[r.id] = { status: r.effective_status, budget: r.daily_budget ? Number(r.daily_budget) / 100 : null };
      url = j.paging && j.paging.next ? j.paging.next : null;
    }
  }
  return out;
}

export async function listAdAccounts({ token, version }) {
  let url = `${GRAPH}/${version}/me/adaccounts?fields=name,account_id,currency,timezone_name,account_status,amount_spent,business{name}&limit=200&access_token=${encodeURIComponent(token)}`;
  const out = [];
  for (let page = 0; url && page < 10; page++) {
    const j = await (await fetch(url)).json();
    if (j.error) throw new Error(`Meta: ${j.error.message}`);
    out.push(...(j.data || []));
    url = j.paging && j.paging.next ? j.paging.next : null;
  }
  return out;
}

// Quem é o dono do token e quando ele expira (0 = nunca)
export async function tokenInfo({ token, version }) {
  const me = await (await fetch(`${GRAPH}/${version}/me?fields=id,name&access_token=${encodeURIComponent(token)}`)).json();
  if (me.error) throw new Error(`Token inválido: ${me.error.message}`);
  let expires_at = null, scopes = [];
  try {
    const d = await (await fetch(`${GRAPH}/${version}/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(token)}`)).json();
    if (d.data) { expires_at = d.data.expires_at ?? null; scopes = d.data.scopes || []; }
  } catch {}
  return { id: me.id, name: me.name, expires_at, scopes };
}

// Login com Facebook (OAuth): troca o "code" por um token de longa duração (~60 dias)
export async function exchangeCode({ appId, appSecret, code, redirectUri, version }) {
  const q = new URLSearchParams({ client_id: appId, client_secret: appSecret, redirect_uri: redirectUri, code });
  const j = await (await fetch(`${GRAPH}/${version}/oauth/access_token?${q}`)).json();
  if (j.error) throw new Error(`Meta: ${j.error.message}`);
  const q2 = new URLSearchParams({ grant_type: "fb_exchange_token", client_id: appId, client_secret: appSecret, fb_exchange_token: j.access_token });
  const j2 = await (await fetch(`${GRAPH}/${version}/oauth/access_token?${q2}`)).json();
  return j2.access_token ? j2.access_token : j.access_token;
}

async function sha256(s) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashUser({ email, phone, name, externalId, city, state, zip, country }) {
  const ud = {};
  const norm = (s) => String(s || "").trim().toLowerCase();
  if (email) ud.em = [await sha256(norm(email))];
  if (phone) {
    let p = String(phone).replace(/\D/g, "");
    if (p && p.length <= 11) p = "55" + p;
    if (p) ud.ph = [await sha256(p)];
  }
  if (name) {
    const parts = norm(name).split(/\s+/).filter(Boolean);
    if (parts[0]) ud.fn = [await sha256(parts[0])];
    if (parts.length > 1) ud.ln = [await sha256(parts[parts.length - 1])];
  }
  if (city) ud.ct = [await sha256(norm(city).replace(/\s+/g, ""))];
  if (state) ud.st = [await sha256(norm(state))];
  if (zip) ud.zp = [await sha256(String(zip).replace(/\D/g, ""))];
  if (country) ud.country = [await sha256(norm(country))];
  if (externalId) ud.external_id = [await sha256(String(externalId))];
  return ud;
}

// Envia um evento para a API de Conversões de cada pixel.
export async function sendCapi({ pixels, token, version, testCode, event }) {
  const results = [];
  for (const pixel of pixels) {
    const body = { data: [event] };
    if (testCode) body.test_event_code = testCode;
    const res = await fetch(`${GRAPH}/${version}/${pixel}/events?access_token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await res.json().catch(() => ({}));
    results.push({ pixel, ok: res.ok, resp: j });
  }
  return results;
}
