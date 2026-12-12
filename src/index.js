import { DurableObject } from "cloudflare:workers";
import { generateVapidKeys, sendPush, b64u } from "./webpush.js";
import { makeMessage } from "./messages.js";
import { parseHotmart } from "./hotmart.js";
import { fetchAdInsights, fetchStatuses, listAdAccounts, sendCapi, hashUser, tokenInfo, exchangeCode } from "./meta.js";
import { trackerScript } from "./tracker.js";

// ---------- Worker de entrada ----------
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (["/t.js", "/u.js", "/p.js", "/v/h"].includes(url.pathname) || url.pathname.startsWith("/api/") || url.pathname.startsWith("/webhook/")) {
      if (request.method === "OPTIONS") return cors(new Response(null, { status: 204 }));
      return store(env).fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(store(env).cron());
  },
};

function store(env) {
  return env.STORE.get(env.STORE.idFromName("main"));
}

function cors(res) {
  const h = new Headers(res.headers);
  h.set("Access-Control-Allow-Origin", "*");
  h.set("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  h.set("Access-Control-Allow-Headers", "content-type");
  return new Response(res.body, { status: res.status, headers: h });
}
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });

const brl = (n) => (n < 0 ? "-" : "") + "R$ " + Math.abs(n).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const UTM_FB = "utm_source=FB&utm_campaign={{campaign.name}}|{{campaign.id}}&utm_medium={{adset.name}}|{{adset.id}}&utm_content={{ad.name}}|{{ad.id}}&utm_term={{placement}}";
const MILESTONES = [100, 250, 500, 1000, 2000, 3000, 5000, 10000, 20000, 50000];

const DEFAULTS = {
  meta_api_version: "v23.0",
  tax_pct: "0",
  use_net: "1",
  summary_hour: "23",
  tz_offset: "-180",
  notif_approved: "1",
  notif_pending: "1",
  notif_refund: "1",
  notif_profit: "1",
  notif_summary: "1",
  spend_alert: "0",
  capi_purchase: "1",
  capi_pageview: "1",
  capi_ic: "1",
  ignore_own: "1",
};
const SECRET_KEYS = ["meta_token", "hottok", "meta_app_secret"];
const EDITABLE = [
  "meta_token", "meta_accounts", "meta_api_version", "hottok", "tax_pct", "use_net", "summary_hour", "tz_offset",
  "notif_approved", "notif_pending", "notif_refund", "notif_profit", "notif_summary", "spend_alert", "ignore_own",
];

// ---------- Banco de dados + lógica (Durable Object com SQLite) ----------
export class Store extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.migrate();
  }

  migrate() {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE IF NOT EXISTS visitors (
        id TEXT PRIMARY KEY, first_ts INTEGER, last_ts INTEGER,
        utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, utm_content TEXT, utm_term TEXT, fbclid TEXT,
        c_id TEXT, c_name TEXT, s_id TEXT, s_name TEXT, a_id TEXT, a_name TEXT,
        fbp TEXT, fbc TEXT, ip TEXT, ua TEXT, landing TEXT, country TEXT, city TEXT
      );
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, type TEXT, visitor_id TEXT, path TEXT,
        c_id TEXT, s_id TEXT, a_id TEXT, src TEXT
      );
      CREATE INDEX IF NOT EXISTS ev_ts ON events(ts);
      CREATE TABLE IF NOT EXISTS sales (
        transaction_id TEXT PRIMARY KEY, platform TEXT, status TEXT, last_event TEXT,
        ts INTEGER, updated_ts INTEGER, approved_ts INTEGER,
        product TEXT, price REAL, net REAL, currency TEXT, payment_type TEXT,
        buyer_name TEXT, buyer_email TEXT, buyer_phone TEXT,
        sck TEXT, src TEXT, xcod TEXT, visitor_id TEXT, utm_source TEXT,
        c_id TEXT, c_name TEXT, s_id TEXT, s_name TEXT, a_id TEXT, a_name TEXT,
        capi_sent INTEGER DEFAULT 0, is_test INTEGER DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS sales_ts ON sales(ts);
      CREATE TABLE IF NOT EXISTS ad_insights (
        date TEXT, ad_id TEXT, account_id TEXT,
        campaign_id TEXT, campaign_name TEXT, adset_id TEXT, adset_name TEXT, ad_name TEXT,
        spend REAL, impressions INTEGER, clicks INTEGER, link_clicks INTEGER, lpv INTEGER, ic_meta INTEGER, purchases_meta INTEGER,
        PRIMARY KEY (date, ad_id)
      );
      CREATE TABLE IF NOT EXISTS entity_status (id TEXT PRIMARY KEY, status TEXT, budget REAL);
      CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, p256dh TEXT, auth TEXT, ua TEXT, created INTEGER);
      CREATE TABLE IF NOT EXISTS notif_log (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, kind TEXT, title TEXT, body TEXT, sent INTEGER);
      CREATE TABLE IF NOT EXISTS flags (key TEXT PRIMARY KEY, ts INTEGER);
      CREATE TABLE IF NOT EXISTS ops (
        id TEXT PRIMARY KEY, name TEXT, pixel_ids TEXT, capi_token TEXT, capi_test_code TEXT,
        capi_pageview TEXT DEFAULT '1', capi_ic TEXT DEFAULT '1', capi_purchase TEXT DEFAULT '1',
        meta_accounts TEXT, campaign_filter TEXT, products TEXT, created INTEGER
      );
    `);
    for (const t of ["visitors", "events", "sales"]) {
      const cols = this.sql.exec(`PRAGMA table_info(${t})`).toArray().map((c) => c.name);
      if (!cols.includes("op")) this.sql.exec(`ALTER TABLE ${t} ADD COLUMN op TEXT DEFAULT ''`);
    }
    {
      const cols = this.sql.exec("PRAGMA table_info(ops)").toArray().map((c) => c.name);
      for (const c of ["pixels", "hottok", "meta_token", "meta_user_name", "meta_token_expires", "meta_accounts_cache", "meta_profiles", "webhooks", "pixel_configs"])
        if (!cols.includes(c)) this.sql.exec(`ALTER TABLE ops ADD COLUMN ${c} TEXT DEFAULT ''`);
    }
    // migração: configurações antigas de pixel/nome viram a primeira operação
    if (!this.sql.exec("SELECT count(*) n FROM ops").one().n) {
      const g = (k) => this.sql.exec("SELECT value FROM settings WHERE key = ?", k).toArray()[0]?.value || "";
      if (g("pixel_ids") || g("label")) {
        const id = "op" + Date.now().toString(36);
        this.sql.exec(`INSERT INTO ops(id, name, pixel_ids, capi_token, capi_test_code, capi_pageview, capi_ic, capi_purchase, meta_accounts, campaign_filter, products, created)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`, id, g("label") || "Principal", g("pixel_ids"), g("capi_token"), g("capi_test_code"),
          g("capi_pageview") || "1", "0", "0", "", "", "", Date.now());
        this.sql.exec("UPDATE visitors SET op = ? WHERE op = ''", id);
        this.sql.exec("UPDATE events SET op = ? WHERE op = ''", id);
        this.sql.exec("UPDATE sales SET op = ? WHERE op = ''", id);
      }
    }
    // sempre existe pelo menos uma dashboard
    if (!this.sql.exec("SELECT count(*) n FROM ops").one().n) {
      this.sql.exec("INSERT INTO ops(id, name, capi_pageview, capi_ic, capi_purchase, created) VALUES(?,?,?,?,?,?)", "op" + Date.now().toString(36), "Principal", "1", "1", "1", Date.now());
    }
    const gs = (k) => this.sql.exec("SELECT value FROM settings WHERE key = ?", k).toArray()[0]?.value || "";
    for (const op of this.sql.exec("SELECT * FROM ops").toArray()) {
      // pixels: lista [{id, token, test}] (antes: pixel_ids + capi_token)
      if (!op.pixels && op.pixel_ids) {
        const list = String(op.pixel_ids).split(/[,\s]+/).filter(Boolean).map((id) => ({ id, token: op.capi_token || "", test: op.capi_test_code || "" }));
        this.sql.exec("UPDATE ops SET pixels = ? WHERE id = ?", JSON.stringify(list), op.id);
      }
    }
    // conexão do Meta e contas que eram globais vão para a primeira dashboard
    if (gs("meta_token") && !this.sql.exec("SELECT count(*) n FROM ops WHERE meta_token != ''").one().n) {
      const first = this.sql.exec("SELECT id, meta_accounts FROM ops ORDER BY created LIMIT 1").one();
      this.sql.exec("UPDATE ops SET meta_token = ?, meta_user_name = ?, meta_token_expires = ?, meta_accounts_cache = ?, meta_accounts = CASE WHEN meta_accounts = '' OR meta_accounts IS NULL THEN ? ELSE meta_accounts END WHERE id = ?",
        gs("meta_token"), gs("meta_user_name"), gs("meta_token_expires"), gs("meta_accounts_cache"), gs("meta_accounts"), first.id);
    }
    if (gs("hottok") && !this.sql.exec("SELECT count(*) n FROM ops WHERE hottok != ''").one().n) {
      this.sql.exec("UPDATE ops SET hottok = ? WHERE id = (SELECT id FROM ops ORDER BY created LIMIT 1)", gs("hottok"));
    }
    // nomes de UTM gravados codificados: decodifica uma vez
    if (!this.sql.exec("SELECT value FROM settings WHERE key = 'mig_decode_utm'").toArray().length) {
      const dec = (v) => { let s = String(v || ""); for (let i = 0; i < 3 && /%[0-9A-Fa-f]{2}|\+/.test(s); i++) { try { const d = decodeURIComponent(s.replace(/\+/g, " ")); if (d === s) break; s = d; } catch { s = s.replace(/\+/g, " "); break; } } return s.trim(); };
      for (const v of this.sql.exec("SELECT id, c_name, s_name, a_name FROM visitors WHERE c_name LIKE '%\%%' ESCAPE '\\' OR c_name LIKE '%+%' OR a_name LIKE '%\%%' ESCAPE '\\' OR a_name LIKE '%+%' OR s_name LIKE '%+%' OR s_name LIKE '%\%%' ESCAPE '\\'").toArray())
        this.sql.exec("UPDATE visitors SET c_name = ?, s_name = ?, a_name = ? WHERE id = ?", dec(v.c_name), dec(v.s_name), dec(v.a_name), v.id);
      for (const v of this.sql.exec("SELECT transaction_id, c_name, s_name, a_name FROM sales WHERE c_name LIKE '%+%' OR a_name LIKE '%+%' OR c_name LIKE '%\%%' ESCAPE '\\' OR a_name LIKE '%\%%' ESCAPE '\\'").toArray())
        this.sql.exec("UPDATE sales SET c_name = ?, s_name = ?, a_name = ? WHERE transaction_id = ?", dec(v.c_name), dec(v.s_name), dec(v.a_name), v.transaction_id);
      this.sql.exec("INSERT OR REPLACE INTO settings(key, value) VALUES('mig_decode_utm', '1')");
    }
    // v3 (layout Utmify): perfis do Meta, webhooks e pixels viram listas
    const rid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    for (const op of this.sql.exec("SELECT * FROM ops").toArray()) {
      if (!op.meta_profiles && op.meta_token) {
        let cache = []; try { cache = JSON.parse(op.meta_accounts_cache || "[]"); } catch {}
        this.sql.exec("UPDATE ops SET meta_profiles = ? WHERE id = ?", JSON.stringify([{ pid: rid("pf"), name: op.meta_user_name || "Facebook", token: op.meta_token, expires: Number(op.meta_token_expires) || 0, accounts: cache }]), op.id);
      }
      if (!op.webhooks) {
        // a URL antiga (?d=) continua funcionando: o primeiro webhook herda o hottok da dashboard
        this.sql.exec("UPDATE ops SET webhooks = ? WHERE id = ?", JSON.stringify([{ wid: op.id, name: "Hotmart", platform: "hotmart", hottok: op.hottok || "", active: true, created: Date.now() }]), op.id);
      }
      if (!op.pixel_configs) {
        let px = []; try { px = JSON.parse(op.pixels || "[]") || []; } catch {}
        const cfg = px.length ? [{ cid: rid("px"), name: px[0].name || "Pixel", pixels: px.map((x) => ({ id: x.id, token: x.token || "", test: x.test || "" })), ic: op.capi_ic === "0" ? false : true, purchase: op.capi_purchase === "0" ? "off" : "approved", value: "sale", active: true }] : [];
        this.sql.exec("UPDATE ops SET pixel_configs = ? WHERE id = ?", JSON.stringify(cfg), op.id);
      }
    }
  }

  // ---- operações (ofertas/dashboards) ----
  listOps() { return this.sql.exec("SELECT * FROM ops ORDER BY created").toArray(); }
  getOp(id) { return id ? this.sql.exec("SELECT * FROM ops WHERE id = ?", id).toArray()[0] || null : null; }
  jparse(v, d) { try { const x = JSON.parse(v || ""); return x ?? d; } catch { return d; } }
  opPixelConfigs(op) { return op ? this.jparse(op.pixel_configs, []) : []; }
  opProfiles(op) { return op ? this.jparse(op.meta_profiles, []) : []; }
  opWebhooks(op) { return op ? this.jparse(op.webhooks, []) : []; }
  // pixels ativos da dashboard; kind = "pv" | "ic" | "purchase" filtra pelas regras de cada pixel
  opPixelList(op, kind = "pv") {
    const out = [], seen = new Set();
    for (const c of this.opPixelConfigs(op)) {
      if (c.active === false) continue;
      if (kind === "ic" && !c.ic) continue;
      if (kind === "purchase" && (!c.purchase || c.purchase === "off")) continue;
      for (const p of c.pixels || []) if (p.id && !seen.has(p.id + kind)) { seen.add(p.id + kind); out.push({ ...p, cfg: c }); }
    }
    return out;
  }
  opPixels(op) { return [...new Set(this.opPixelList(op).map((p) => p.id))]; }
  setOp(id, fields) {
    for (const [k, v] of Object.entries(fields)) this.sql.exec(`UPDATE ops SET ${k} = ? WHERE id = ?`, v ?? "", id);
  }
  opAccounts(op) { return String(op?.meta_accounts || "").split(/[,\s]+/).filter(Boolean).map((a) => (a.startsWith("act_") ? a : "act_" + a)); }
  opTerms(op, k) { return String(op?.[k] || "").split(",").map((x) => x.trim()).filter(Boolean); }
  publicOp(op, origin) {
    const mask = (t) => (t ? t.slice(0, 4) + "••••••" + t.slice(-4) : "");
    const { meta_token, capi_token, hottok, meta_accounts_cache, ...rest } = op;
    return {
      ...rest,
      pixels: this.opPixelList(op).map((p) => ({ id: p.id, name: p.name || "", token: mask(p.token), has_token: !!p.token, test: p.test || "" })),
      hottok: mask(hottok),
      meta_connected: !!meta_token,
      webhook_url: `${origin}/webhook/hotmart?d=${op.id}`,
      utm_tag: `<script src="${origin}/u.js?d=${op.id}" async></script>`,
      pixel_tag: `<script src="${origin}/p.js?id=${op.id}" async></script>`,
      script_tag: `<script src="${origin}/p.js?id=${op.id}" async></script>`,
    };
  }
  saveOp(b) {
    const id = b.id && this.getOp(b.id) ? b.id : "op" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const cur = this.getOp(id) || {};
    const v = (k, d = "") => (k in b ? String(b[k] ?? "").trim() : cur[k] ?? d);
    let token = v("capi_token");
    if (token.includes("•")) token = cur.capi_token || "";
    // pixels: [{id, token, test, name}] — token mascarado = manter o antigo
    let pixels = cur.pixels || "";
    if (Array.isArray(b.pixels)) {
      const old = Object.fromEntries(this.opPixelList(cur).map((p) => [p.id, p]));
      pixels = JSON.stringify(b.pixels.filter((p) => /^\d{6,}$/.test(String(p.id || "").trim())).map((p) => {
        const id = String(p.id).trim();
        const tk = String(p.token || "").trim();
        return { id, name: String(p.name || "").trim(), token: tk.includes("•") ? old[id]?.token || "" : tk, test: String(p.test || "").trim() };
      }));
    }
    this.sql.exec(`INSERT OR REPLACE INTO ops(id, name, pixel_ids, capi_token, capi_test_code, capi_pageview, capi_ic, capi_purchase, meta_accounts, campaign_filter, products, created)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`, id, v("name") || "Nova operação", v("pixel_ids"), token, v("capi_test_code"),
      v("capi_pageview", "1"), v("capi_ic", "1"), v("capi_purchase", "1"), v("meta_accounts"), v("campaign_filter"), v("products"), cur.created || Date.now());
    this.setOp(id, { pixels, hottok: cur.hottok || "", meta_token: cur.meta_token || "", meta_user_name: cur.meta_user_name || "", meta_token_expires: cur.meta_token_expires || "", meta_accounts_cache: cur.meta_accounts_cache || "" });
    return this.getOp(id);
  }
  // Filtros SQL de uma operação (vazio = todas)
  opWhere(opId) {
    if (!opId) return { ins: "1=1", insP: [], ev: "1=1", evP: [], sa: "1=1", saP: [] };
    const op = this.getOp(opId);
    if (!op) return { ins: "1=0", insP: [], ev: "1=0", evP: [], sa: "1=0", saP: [] };
    const accs = this.opAccounts(op), terms = this.opTerms(op, "campaign_filter");
    let ins = "1=0"; const insP = [];
    if (accs.length) { ins = `account_id IN (${accs.map(() => "?").join(",")})`; insP.push(...accs); }
    if (terms.length) { ins += ` AND (${terms.map(() => "campaign_name LIKE ?").join(" OR ")})`; insP.push(...terms.map((t) => `%${t}%`)); }
    return { ins, insP, ev: "op = ?", evP: [opId], sa: "op = ?", saP: [opId] };
  }
  // Descobre a operação de uma venda: visitante > produto > conta/campanha do anúncio
  opForSale(sale, att) {
    if (att.visitor_id) {
      const v = this.sql.exec("SELECT op FROM visitors WHERE id = ?", att.visitor_id).toArray()[0];
      if (v?.op && this.getOp(v.op)) return v.op;
    }
    const ops = this.listOps();
    for (const op of ops) {
      for (const t of this.opTerms(op, "products")) {
        if (t === String(sale.product_id) || String(sale.product || "").toLowerCase().includes(t.toLowerCase())) return op.id;
      }
    }
    if (att.c_id) {
      const r = this.sql.exec("SELECT account_id, campaign_name FROM ad_insights WHERE campaign_id = ? LIMIT 1", att.c_id).toArray()[0];
      if (r) for (const op of ops) {
        const accs = this.opAccounts(op), terms = this.opTerms(op, "campaign_filter");
        if (!accs.length && !terms.length) continue;
        if ((!accs.length || accs.includes(r.account_id)) && (!terms.length || terms.some((t) => r.campaign_name.toLowerCase().includes(t.toLowerCase())))) return op.id;
      }
    }
    return ops.length === 1 ? ops[0].id : "";
  }

  // ---- settings ----
  get(key) {
    const r = this.sql.exec("SELECT value FROM settings WHERE key = ?", key).toArray()[0];
    return r ? r.value : DEFAULTS[key] ?? "";
  }
  set(key, value) {
    this.sql.exec("INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, String(value ?? ""));
  }
  flag(key) {
    if (this.sql.exec("SELECT 1 FROM flags WHERE key = ?", key).toArray().length) return false;
    this.sql.exec("INSERT INTO flags(key, ts) VALUES(?, ?)", key, Date.now());
    return true;
  }
  tz() { return Number(this.get("tz_offset")) || -180; }
  localDate(ms = Date.now()) { return new Date(ms + this.tz() * 60000).toISOString().slice(0, 10); }
  localHour(ms = Date.now()) { return new Date(ms + this.tz() * 60000).getUTCHours(); }
  dayStart(date) { return Date.parse(date + "T00:00:00Z") - this.tz() * 60000; }
  addDays(date, n) { return new Date(Date.parse(date + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10); }

  // ---- auth ----
  async hashPw(pw, salt) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 20000 }, key, 256);
    return b64u(bits);
  }
  async hmac(data) {
    let secret = this.get("session_secret");
    if (!secret) { secret = b64u(crypto.getRandomValues(new Uint8Array(32))); this.set("session_secret", secret); }
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return b64u(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
  }
  async makeSession() {
    const exp = Date.now() + 180 * 86400000;
    return `${exp}.${await this.hmac(String(exp))}`;
  }
  // ---- seus próprios acessos ----
  // Toda vez que você usa o UtmROI, o IP do seu aparelho fica marcado como "seu" por 14 dias.
  // Visitas e IC vindos desses IPs não contam (você testando o próprio site / clicando no próprio anúncio).
  ipKey(ip) {
    if (!ip) return "";
    if (ip.includes(":")) return ip.toLowerCase().split(":").slice(0, 4).join(":") + "::/64";
    return ip;
  }
  ownerIps() { try { return JSON.parse(this.get("owner_ips") || "{}"); } catch { return {}; } }
  isOwnerIp(ip) {
    const k = this.ipKey(ip);
    if (this.get("ignore_own") === "0") return false;
    const t = k && this.ownerIps()[k];
    return !!t && Date.now() - t < 14 * 86400000;
  }
  noteOwnerIp(ip) {
    const k = this.ipKey(ip);
    if (!k || this.get("ignore_own") === "0") return;
    const ips = this.ownerIps(), now = Date.now();
    const isNew = !ips[k] || now - ips[k] > 14 * 86400000;
    if (!isNew && now - ips[k] < 10 * 60000) return;
    ips[k] = now;
    for (const [x, t] of Object.entries(ips)) if (now - t > 14 * 86400000) delete ips[x];
    this.set("owner_ips", JSON.stringify(ips));
    if (isNew) this.purgeOwnerVisits(k);
  }
  // apaga visitas/IC recentes que vieram de um IP seu (menos as ligadas a uma venda)
  purgeOwnerVisits(key) {
    const since = Date.now() - 3 * 86400000;
    const ids = this.sql.exec("SELECT id, ip FROM visitors WHERE last_ts > ? AND id NOT IN (SELECT visitor_id FROM sales WHERE visitor_id != '')", since).toArray()
      .filter((v) => this.ipKey(v.ip) === key).map((v) => v.id);
    for (const id of ids) this.sql.exec("DELETE FROM events WHERE visitor_id = ? AND ts > ?", id, since);
    return ids.length;
  }
  async isAuthed(request) {
    const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)utmroi_s=([^;]+)/);
    if (!m) return false;
    const [exp, sig] = m[1].split(".");
    if (!exp || Number(exp) < Date.now()) return false;
    return sig === (await this.hmac(exp));
  }
  cookie(token, maxAge) {
    return `utmroi_s=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
  }

  // ---- roteamento ----
  // Agenda a próxima execução (a cada 15 min) usando o alarme do Durable Object.
  async ensureAlarm() {
    if (this._alarmChecked) return;
    this._alarmChecked = true;
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 60 * 1000);
  }
  async alarm() {
    // Tem importação de histórico na fila? processa um pedaço e volta em 1s.
    if (this.metaQueue().length && Date.now() >= (Number(this.get("meta_pause_until")) || 0)) {
      try { await this.processQueue(3); } catch (e) { console.error("import", e); }
      await this.ctx.storage.setAlarm(Date.now() + 1000);
      return;
    }
    try { await this.cron(); }
    catch (e) { console.error("cron", e); }
    finally { await this.ctx.storage.setAlarm(Date.now() + 5 * 60 * 1000); }
  }

  // ---- Meta: cada dashboard tem a sua conexão e as suas contas ----
  enabledAccounts(op) {
    const list = op ? [op] : this.listOps();
    return [...new Set(list.flatMap((o) => this.opAccounts(o)))];
  }
  metaQueue() { try { return JSON.parse(this.get("meta_queue") || "[]"); } catch { return []; } }
  impState(acc) { try { return JSON.parse(this.get("meta_imp:" + acc) || "null"); } catch { return null; } }
  tokenFor(acc) {
    // token do perfil (de qualquer dashboard que tenha essa conta ligada) que enxerga a conta
    for (const o of this.listOps()) {
      if (!this.opAccounts(o).includes(acc)) continue;
      const pf = this.opProfiles(o);
      const own = pf.find((p) => (p.accounts || []).some((a) => a.id === acc)) || pf[0];
      if (own) return own.token;
    }
    return "";
  }
  async refreshProfile(op, pid) {
    const pf = this.opProfiles(op);
    const p = pf.find((x) => x.pid === pid);
    if (!p) return;
    const list = await listAdAccounts({ token: p.token, version: this.get("meta_api_version") });
    p.accounts = list.map((a) => ({ id: "act_" + a.account_id, name: a.name, currency: a.currency, status: a.account_status, business: a.business?.name || "" }));
    this.setOp(op.id, { meta_profiles: JSON.stringify(pf) });
  }
  async enqueueImport(acc, days) {
    const until = this.localDate();
    const chunks = [];
    // do mais recente para o mais antigo (o mês atual aparece primeiro), pedaços de 30 dias
    for (let end = until, left = days; left > 0; ) {
      const size = Math.min(30, left);
      const start = this.addDays(end, -(size - 1));
      chunks.push({ acc, since: start, until: end });
      end = this.addDays(start, -1); left -= size;
    }
    const q = this.metaQueue().filter((c) => c.acc !== acc).concat(chunks);
    this.set("meta_queue", JSON.stringify(q));
    this.set("meta_imp:" + acc, JSON.stringify({ state: "importing", done: 0, total: chunks.length, rows: 0, since: chunks[chunks.length - 1].since }));
    await this.ctx.storage.setAlarm(Date.now() + 200);
  }
  async processQueue(max = 3) {
    const version = this.get("meta_api_version");
    for (let i = 0; i < max; i++) {
      const q = this.metaQueue();
      if (!q.length) return;
      const c = q.shift();
      this.set("meta_queue", JSON.stringify(q));
      const st = this.impState(c.acc) || { done: 0, total: 1, rows: 0 };
      const token = this.tokenFor(c.acc);
      if (!token) continue;
      try {
        const rows = await fetchAdInsights({ token, account: c.acc, version, since: c.since, until: c.until });
        this.storeInsights(c.acc, c.since, c.until, rows);
        st.rows += rows.length;
      } catch (e) {
        st.error = String(e.message || e);
        if (/blocked|checkpoint|unusual|restricted/i.test(st.error)) {
          // Meta bloqueou: guarda o resto da importação para depois, sem insistir
          this.set("meta_queue", JSON.stringify([c, ...this.metaQueue()]));
          this.set("last_meta_error", st.error);
          this.set("meta_pause_until", Date.now() + 12 * 3600000);
          this.set("meta_imp:" + c.acc, JSON.stringify(st));
          return;
        }
      }
      st.done++;
      if (!this.metaQueue().some((x) => x.acc === c.acc)) {
        st.state = st.error && !st.rows ? "error" : "done";
        st.finished = Date.now();
        const s2 = await fetchStatuses({ token, account: c.acc, version }).catch(() => null);
        if (s2) for (const [id, x] of Object.entries(s2)) this.sql.exec("INSERT OR REPLACE INTO entity_status(id, status, budget) VALUES(?,?,?)", id, x.status, x.budget);
        this.set("last_meta_sync", Date.now());
      }
      this.set("meta_imp:" + c.acc, JSON.stringify(st));
    }
  }
  storeInsights(acc, since, until, rows) {
    this.ctx.storage.transactionSync(() => {
      this.sql.exec("DELETE FROM ad_insights WHERE account_id = ? AND date BETWEEN ? AND ?", acc, since, until);
      for (const r of rows) {
        this.sql.exec(`INSERT OR REPLACE INTO ad_insights(date, ad_id, account_id, campaign_id, campaign_name, adset_id, adset_name, ad_name,
          spend, impressions, clicks, link_clicks, lpv, ic_meta, purchases_meta) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          r.date, r.ad_id, acc, r.campaign_id, r.campaign_name, r.adset_id, r.adset_name, r.ad_name,
          r.spend, r.impressions, r.clicks, r.link_clicks, r.lpv, r.ic_meta, r.purchases_meta);
      }
    });
  }
  // Estado da aba Integrações (igual à Utmify): perfis, contas, webhooks, UTMs, pixels
  integState(op, origin) {
    const enabled = this.opAccounts(op);
    const stats = {};
    for (const r of this.sql.exec("SELECT account_id, count(*) n, min(date) first, sum(spend) spend FROM ad_insights GROUP BY account_id").toArray()) stats[r.account_id] = r;
    const others = {};
    for (const o of this.listOps()) if (o.id !== op.id) for (const a of this.opAccounts(o)) others[a] = o.name;
    const mask = (t) => (t ? t.slice(0, 4) + "••••" + t.slice(-4) : "");
    const salesBy = Object.fromEntries(this.sql.exec("SELECT op, count(*) n FROM sales WHERE is_test = 0 GROUP BY op").toArray().map((r) => [r.op, r.n]));
    const ST = { 1: "Ativa", 2: "Desabilitada", 3: "Pagamento pendente", 7: "Em análise", 9: "Período de carência", 100: "Encerrada", 101: "Encerrada" };
    return {
      op: { id: op.id, name: op.name },
      app_configured: !!(this.get("meta_app_id") && this.get("meta_app_secret")),
      app_id: this.get("meta_app_id"), config_id: this.get("meta_config_id"),
      backfill_days: Number(this.get("meta_backfill_days")) || 180,
      campaign_filter: op.campaign_filter || "",
      importing: this.metaQueue().length > 0,
      last_sync: Number(this.get("last_meta_sync")) || null,
      last_error: this.get("last_meta_error"),
      shared_profiles: this.sharedProfiles(op).map((p) => ({ key: p.src_op + ":" + p.pid, name: p.name, from: p.src_name, expires: p.expires || 0 })),
      profiles: this.opProfiles(op).map((p) => ({
        pid: p.pid, name: p.name, expires: p.expires || 0,
        accounts: (p.accounts || []).map((a) => ({ ...a, status_txt: ST[a.status] || "—", enabled: enabled.includes(a.id), in_other: others[a.id] || "", imp: this.impState(a.id), stats: stats[a.id] || null })),
      })),
      webhooks: this.opWebhooks(op).map((w) => ({ wid: w.wid, name: w.name, platform: w.platform, active: w.active !== false, url: `${origin}/webhook/hotmart?${w.wid === op.id ? "d" : "w"}=${w.wid}`, connected: !!w.hottok })),
      sales_count: salesBy[op.id] || 0,
      utm_code: UTM_FB,
      utm_script: `<script src="${origin}/u.js?d=${op.id}" async></script>`,
      pixel_code: `<script src="${origin}/p.js?id=${op.id}" async></script>`,
      pixels: this.opPixelConfigs(op).map((c) => ({ ...c, pixels: (c.pixels || []).map((x) => ({ id: x.id, token: mask(x.token), has_token: !!x.token, test: x.test || "" })) })),
    };
  }
  metaState(op) { return this.integState(op, ""); }
  // perfis do Facebook já conectados em outras dashboards (sem repetir e sem os que esta já tem)
  sharedProfiles(op) {
    const mine = new Set(this.opProfiles(op).map((p) => p.fbid || p.token));
    const seen = new Set(), out = [];
    for (const o of this.listOps()) {
      if (op && o.id === op.id) continue;
      for (const p of this.opProfiles(o)) {
        const k = p.fbid || p.token;
        if (!p.token || mine.has(k) || seen.has(k)) continue;
        seen.add(k);
        out.push({ ...p, src_op: o.id, src_name: o.name });
      }
    }
    return out;
  }
  copyProfile(op, prof) {
    const pf = this.opProfiles(op);
    if (pf.some((x) => (x.fbid || x.token) === (prof.fbid || prof.token))) return;
    const { src_op, src_name, ...p } = prof;
    pf.push({ ...p, pid: "pf" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) });
    this.setOp(op.id, { meta_profiles: JSON.stringify(pf), meta_token: op.meta_token || p.token });
  }
  async connectToken(op, token) {
    const info = await tokenInfo({ token, version: this.get("meta_api_version") });
    const pf = this.opProfiles(op);
    let p = pf.find((x) => x.fbid && x.fbid === info.id) || pf.find((x) => !x.fbid && x.name === info.name);
    if (!p) { p = { pid: "pf" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), accounts: [] }; pf.push(p); }
    Object.assign(p, { fbid: info.id, name: info.name || "Facebook", token, expires: info.expires_at ? info.expires_at * 1000 : 0 });
    this.setOp(op.id, { meta_profiles: JSON.stringify(pf), meta_token: token });
    this.set("last_meta_error", "");
    // mesmo perfil em outras dashboards: atualiza o token lá também (reconecta uma vez só)
    for (const o of this.listOps()) {
      if (o.id === op.id) continue;
      const opf = this.opProfiles(o);
      const q = opf.find((x) => x.fbid && x.fbid === info.id);
      if (q) { Object.assign(q, { token, name: p.name, expires: p.expires }); this.setOp(o.id, { meta_profiles: JSON.stringify(opf) }); }
    }
    await this.refreshProfile(this.getOp(op.id), p.pid);
  }

  async fetch(request) {
    await this.ensureAlarm();
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    try {
      // Públicos
      if (path === "/t.js" || path === "/u.js" || path === "/p.js") {
        const op = this.getOp(url.searchParams.get("d") || url.searchParams.get("id") || url.searchParams.get("op"));
        // u.js e p.js fazem a mesma coisa: se a dashboard tem pixel, os dois carregam o pixel
        const px = this.opPixels(op);
        return new Response(trackerScript(url.origin, px, op ? op.id : "", { ic: this.opPixelList(op, "ic").length > 0 }), {
          headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=120", "access-control-allow-origin": "*" },
        });
      }
      if ((path === "/api/collect" || path === "/v/h") && method === "POST") return cors(await this.collect(request));
      if (path === "/webhook/hotmart" && method === "POST") return await this.hotmartWebhook(request, url);

      if (path === "/api/me") {
        return json({ setup: !!this.get("password_hash"), authed: await this.isAuthed(request) });
      }
      if (path === "/api/setup" && method === "POST") {
        if (this.get("password_hash")) return json({ error: "Já configurado" }, 400);
        const { password } = await request.json();
        if (!password || password.length < 6) return json({ error: "A senha precisa ter pelo menos 6 caracteres" }, 400);
        const salt = b64u(crypto.getRandomValues(new Uint8Array(16)));
        this.set("password_salt", salt);
        this.set("password_hash", await this.hashPw(password, salt));
        return json({ ok: true }, 200, { "set-cookie": this.cookie(await this.makeSession(), 180 * 86400) });
      }
      if (path === "/api/login" && method === "POST") {
        const { password } = await request.json();
        const ok = this.get("password_hash") && (await this.hashPw(password || "", this.get("password_salt"))) === this.get("password_hash");
        if (!ok) { await new Promise((r) => setTimeout(r, 600)); return json({ error: "Senha errada" }, 401); }
        return json({ ok: true }, 200, { "set-cookie": this.cookie(await this.makeSession(), 180 * 86400) });
      }
      if (path === "/api/logout") return json({ ok: true }, 200, { "set-cookie": this.cookie("x", 0) });

      // Daqui pra baixo precisa estar logado
      if (!(await this.isAuthed(request))) return json({ error: "Não autorizado" }, 401);
      this.noteOwnerIp(request.headers.get("cf-connecting-ip") || "");

      if (path === "/api/dash") return json(this.dashboard(url.searchParams.get("from"), url.searchParams.get("to"), false, url.searchParams.get("op") || ""));
      if (path === "/api/breakdown") return json(this.breakdown(url.searchParams.get("level") || "campaign", url.searchParams.get("from"), url.searchParams.get("to"), url.searchParams.get("op") || ""));
      if (path === "/api/sales") return json(this.listSales(url.searchParams));
      if (path === "/api/lifetime") {
        // faturamento total de todas as dashboards, desde sempre (sem vendas de teste)
        const r = this.sql.exec("SELECT COALESCE(sum(net),0) total, count(*) n FROM sales WHERE status = 'approved' AND is_test = 0").one();
        return json({ total: r.total, sales: r.n });
      }
      if (path === "/api/settings" && method === "GET") return json(this.publicSettings(url.origin));
      if (path === "/api/settings" && method === "POST") {
        const body = await request.json();
        for (const k of EDITABLE) if (k in body) {
          if (SECRET_KEYS.includes(k) && String(body[k]).includes("•")) continue; // valor mascarado, não mudou
          this.set(k, typeof body[k] === "string" ? body[k].trim() : body[k]);
        }
        if (body.password) {
          if (body.password.length < 6) return json({ error: "Senha muito curta" }, 400);
          const salt = b64u(crypto.getRandomValues(new Uint8Array(16)));
          this.set("password_salt", salt);
          this.set("password_hash", await this.hashPw(body.password, salt));
        }
        return json(this.publicSettings(url.origin));
      }
      // ---- Integrações (layout Utmify) ----
      if (path.startsWith("/api/integ")) {
        const body = method === "POST" ? await request.json().catch(() => ({})) : {};
        const op = this.getOp(body.d || url.searchParams.get("d")) || this.listOps()[0];
        const done = () => json(this.integState(this.getOp(op.id), url.origin));
        if (path === "/api/integ") return done();
        // perfis do Meta
        if (path === "/api/integ/profile/token") { await this.connectToken(op, String(body.token || "").trim()); return done(); }
        if (path === "/api/integ/profile/use") {
          const prof = this.sharedProfiles(op).find((p) => p.src_op + ":" + p.pid === body.key);
          if (!prof) return json({ error: "Perfil não encontrado" }, 404);
          this.copyProfile(op, prof);
          return done();
        }
        if (path === "/api/integ/profile/refresh") { await this.refreshProfile(op, body.pid); return done(); }
        if (path === "/api/integ/profile/remove") {
          const pf = this.opProfiles(op).filter((p) => p.pid !== body.pid);
          this.setOp(op.id, { meta_profiles: JSON.stringify(pf), meta_token: pf[0]?.token || "" });
          return done();
        }
        // contas de anúncio (liga/desliga, ou todas de um perfil)
        if (path === "/api/integ/account" || path === "/api/integ/accounts-all") {
          const ids = path === "/api/integ/account" ? [body.id] : (this.opProfiles(op).find((p) => p.pid === body.pid)?.accounts || []).map((a) => a.id);
          let list = this.opAccounts(op);
          for (const raw of ids) {
            const acc = String(raw).startsWith("act_") ? String(raw) : "act_" + raw;
            list = list.filter((x) => x !== acc);
            if (body.enabled) list.push(acc);
          }
          this.setOp(op.id, { meta_accounts: list.join(", ") });
          for (const raw of ids) {
            const acc = String(raw).startsWith("act_") ? String(raw) : "act_" + raw;
            if (body.enabled) {
              const st = this.impState(acc);
              if (!st || st.state !== "done") await this.enqueueImport(acc, Number(this.get("meta_backfill_days")) || 180);
            } else if (!this.enabledAccounts().includes(acc)) {
              this.set("meta_queue", JSON.stringify(this.metaQueue().filter((c) => c.acc !== acc)));
              this.sql.exec("DELETE FROM ad_insights WHERE account_id = ?", acc);
              this.set("meta_imp:" + acc, "");
            }
          }
          return done();
        }
        if (path === "/api/integ/filter") { this.setOp(op.id, { campaign_filter: String(body.campaign_filter || "").trim() }); return done(); }
        // webhooks
        if (path === "/api/integ/webhook") {
          const list = this.opWebhooks(op);
          let w = list.find((x) => x.wid === body.wid);
          if (!w) { w = { wid: "wh" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), platform: "hotmart", hottok: "", created: Date.now() }; list.push(w); }
          if ("name" in body) w.name = String(body.name || "Hotmart").trim();
          if ("active" in body) w.active = !!body.active;
          this.setOp(op.id, { webhooks: JSON.stringify(list) });
          return done();
        }
        if (path === "/api/integ/webhook/delete") { this.setOp(op.id, { webhooks: JSON.stringify(this.opWebhooks(op).filter((w) => w.wid !== body.wid)) }); return done(); }
        // pixels
        if (path === "/api/integ/pixel") {
          const list = this.opPixelConfigs(op);
          let c = list.find((x) => x.cid === body.cid);
          if (!c) { c = { cid: "px" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), pixels: [], ic: true, purchase: "approved", value: "sale", active: true }; list.push(c); }
          if ("name" in body) c.name = String(body.name || "Meu Pixel").trim();
          if ("ic" in body) c.ic = !!body.ic;
          if ("purchase" in body) c.purchase = ["approved", "all", "off"].includes(body.purchase) ? body.purchase : "approved";
          if ("value" in body) c.value = body.value === "commission" ? "commission" : "sale";
          if ("active" in body) c.active = !!body.active;
          if (Array.isArray(body.pixels)) {
            const old = Object.fromEntries((c.pixels || []).map((p) => [p.id, p]));
            c.pixels = body.pixels.filter((p) => /^\d{6,}$/.test(String(p.id || "").trim())).map((p) => {
              const id = String(p.id).trim(), tk = String(p.token || "").trim();
              return { id, token: tk.includes("•") ? old[id]?.token || "" : tk, test: String(p.test || "").trim() };
            });
          }
          this.setOp(op.id, { pixel_configs: JSON.stringify(list) });
          return done();
        }
        if (path === "/api/integ/pixel/delete") { this.setOp(op.id, { pixel_configs: JSON.stringify(this.opPixelConfigs(op).filter((c) => c.cid !== body.cid)) }); return done(); }
        return json({ error: "Rota não encontrada" }, 404);
      }

      // ---- Meta por dashboard (?d=ID ou body.d) ----
      if (path.startsWith("/api/meta/") && !["/api/meta/sync", "/api/meta/accounts", "/api/meta/oauth/callback", "/api/meta/app"].includes(path)) {
        let body = {};
        if (method === "POST") body = await request.json().catch(() => ({}));
        const op = this.getOp(body.d || url.searchParams.get("d")) || this.listOps()[0];
        if (path === "/api/meta/state") return json(this.metaState(op));
        if (path === "/api/meta/token" && method === "POST") {
          if (!body.token || body.token.length < 20) return json({ error: "Cole o token completo" }, 400);
          await this.connectToken(op, body.token.trim());
          return json(this.metaState(this.getOp(op.id)));
        }
        if (path === "/api/meta/oauth/start") {
          const appId = this.get("meta_app_id");
          if (!appId) return json({ error: "Configure o App ID primeiro" }, 400);
          const ts = String(Date.now());
          const state = `${ts}.${op.id}.${await this.hmac("oauth" + ts + op.id)}`;
          const q = new URLSearchParams({ client_id: appId, redirect_uri: `${url.origin}/api/meta/oauth/callback`, state, response_type: "code" });
          if (this.get("meta_config_id")) q.set("config_id", this.get("meta_config_id"));
          else q.set("scope", "ads_read,business_management");
          return Response.redirect(`https://www.facebook.com/${this.get("meta_api_version")}/dialog/oauth?${q}`, 302);
        }
        if (path === "/api/meta/refresh" && method === "POST") {
          await this.refreshAccounts(op);
          return json(this.metaState(this.getOp(op.id)));
        }
        if (path === "/api/meta/toggle" && method === "POST") {
          const acc = String(body.id).startsWith("act_") ? String(body.id) : "act_" + body.id;
          const list = this.opAccounts(op).filter((x) => x !== acc);
          if (body.enabled) {
            list.push(acc);
            this.setOp(op.id, { meta_accounts: list.join(", ") });
            const st = this.impState(acc);
            if (!st || st.state !== "done") await this.enqueueImport(acc, Number(this.get("meta_backfill_days")) || 180);
          } else {
            this.setOp(op.id, { meta_accounts: list.join(", ") });
            if (!this.enabledAccounts().includes(acc)) {
              // nenhuma outra dashboard usa essa conta: apaga os dados dela
              this.set("meta_queue", JSON.stringify(this.metaQueue().filter((c) => c.acc !== acc)));
              this.sql.exec("DELETE FROM ad_insights WHERE account_id = ?", acc);
              this.set("meta_imp:" + acc, "");
            }
          }
          return json(this.metaState(this.getOp(op.id)));
        }
        if (path === "/api/meta/filter" && method === "POST") {
          this.setOp(op.id, { campaign_filter: String(body.campaign_filter || "").trim() });
          return json(this.metaState(this.getOp(op.id)));
        }
        if (path === "/api/meta/reimport" && method === "POST") {
          if (this.opAccounts(op).includes(body.id)) await this.enqueueImport(body.id, Number(this.get("meta_backfill_days")) || 180);
          return json(this.metaState(this.getOp(op.id)));
        }
        if (path === "/api/meta/disconnect" && method === "POST") {
          this.setOp(op.id, { meta_token: "", meta_user_name: "", meta_token_expires: "" });
          return json(this.metaState(this.getOp(op.id)));
        }
      }
      if (path === "/api/meta/app" && method === "POST") {
        const b = await request.json();
        if ("app_id" in b) this.set("meta_app_id", String(b.app_id).trim());
        if ("app_secret" in b && !String(b.app_secret).includes("•")) this.set("meta_app_secret", String(b.app_secret).trim());
        if ("config_id" in b) this.set("meta_config_id", String(b.config_id).trim());
        if ("backfill_days" in b) this.set("meta_backfill_days", String(Number(b.backfill_days) || 180));
        return json({ ok: true });
      }
      if (path === "/api/meta/oauth/callback") {
        const code = url.searchParams.get("code");
        const [ts, opId, sig] = (url.searchParams.get("state") || "").split(".");
        const okState = !!ts && sig === (await this.hmac("oauth" + ts + opId)) && Date.now() - Number(ts) < 15 * 60000;
        const op = this.getOp(opId);
        if (!code || !okState || !op) return Response.redirect(`${url.origin}/#/integracoes?meta=erro`, 302);
        try {
          const token = await exchangeCode({ appId: this.get("meta_app_id"), appSecret: this.get("meta_app_secret"), code, redirectUri: `${url.origin}/api/meta/oauth/callback`, version: this.get("meta_api_version") });
          await this.connectToken(op, token);
          return Response.redirect(`${url.origin}/#/integracoes?meta=ok&d=${op.id}`, 302);
        } catch (e) {
          this.set("last_meta_error", String(e.message || e));
          return Response.redirect(`${url.origin}/#/integracoes?meta=erro`, 302);
        }
      }
      if (path === "/api/meta/accounts") {
        const op0 = this.listOps().find((o) => o.meta_token);
        if (!op0) return json([]);
        const list = await listAdAccounts({ token: op0.meta_token, version: this.get("meta_api_version") });
        this.set("meta_accounts_cache", JSON.stringify(list.map((a) => ({ id: "act_" + a.account_id, name: a.name, currency: a.currency }))));
        return json(list);
      }
      if (path === "/api/ops" && method === "GET") {
        const cnt = Object.fromEntries(this.sql.exec("SELECT op, count(*) n, max(ts) last FROM sales WHERE is_test = 0 GROUP BY op").toArray().map((r) => [r.op, r]));
        return json({ ops: this.listOps().map((o) => ({ ...this.publicOp(o, url.origin), sales_count: cnt[o.id]?.n || 0, last_sale: cnt[o.id]?.last || null })), accounts: JSON.parse(this.get("meta_accounts_cache") || "[]"), synced_accounts: this.get("meta_accounts") });
      }
      if (path === "/api/ops" && method === "POST") {
        const b = await request.json();
        const isNew = !b.id || !this.getOp(b.id);
        const op = this.saveOp(b);
        // dashboard nova já vem com os perfis do Facebook conectados (contas desligadas; é só escolher)
        if (isNew) for (const prof of this.sharedProfiles(op)) this.copyProfile(this.getOp(op.id), prof);
        return json(this.publicOp(op, url.origin));
      }
      if (path === "/api/ops/delete" && method === "POST") {
        const { id } = await request.json();
        this.sql.exec("DELETE FROM ops WHERE id = ?", id);
        return json({ ok: true });
      }
      if (path === "/api/meta/sync" && method === "POST") {
        const { days = 2 } = await request.json().catch(() => ({}));
        const r = await this.syncMeta(Math.min(Math.max(Number(days) || 2, 1), 90), true);
        return json(r);
      }
      if (path === "/api/push/key") return json({ publicKey: (await this.vapid()).publicKey });
      if (path === "/api/push/subscribe" && method === "POST") {
        const sub = await request.json();
        if (!sub?.endpoint || !sub?.keys?.p256dh) return json({ error: "Inscrição inválida" }, 400);
        this.set("vapid_subject", url.origin);
        this.sql.exec("INSERT OR REPLACE INTO push_subs(endpoint, p256dh, auth, ua, created) VALUES(?,?,?,?,?)",
          sub.endpoint, sub.keys.p256dh, sub.keys.auth, request.headers.get("user-agent") || "", Date.now());
        return json({ ok: true });
      }
      if (path === "/api/push/unsubscribe" && method === "POST") {
        const { endpoint } = await request.json();
        this.sql.exec("DELETE FROM push_subs WHERE endpoint = ?", endpoint);
        return json({ ok: true });
      }
      if (path === "/api/push/test" && method === "POST") {
        const { kind = "profitMilestone", op: opId } = await request.json().catch(() => ({}));
        const label = this.getOp(opId)?.name || this.listOps()[0]?.name || "";
        const msg = kind === "approved"
          ? { title: `Venda aprovada!${label ? " | " + label : ""}`, body: `Valor: ${brl(19.9)}` }
          : makeMessage(kind, { v: brl(19.9), l: brl(237.45), g: brl(85.3), r: "2,31", p: "Produto Teste", c: "CBO Teste" });
        const r = await this.notify("test", msg.title, msg.body);
        return json(r);
      }
      if (path === "/api/test-sale" && method === "POST") {
        const { status = "approved", value = 19.9, op: testOp = "" } = await request.json().catch(() => ({}));
        const tx = "TESTE" + Date.now();
        await this.upsertSale({
          transaction: tx, event: "TEST", status, product: "Venda de teste", price: value, net: value, currency: "BRL",
          payment_type: "PIX", buyer_name: "Cliente Teste", buyer_email: "", buyer_phone: "", sck: "", src: "", xcod: "",
          order_ts: Date.now(), approved_ts: status === "approved" ? Date.now() : null, forceOp: testOp,
        }, "teste", true);
        return json({ ok: true, transaction: tx });
      }
      if (path === "/api/events/purge-own" && method === "POST") {
        let n = 0;
        for (const k of Object.keys(this.ownerIps())) n += this.purgeOwnerVisits(k);
        return json({ ok: true, visitors: n });
      }
      if (path === "/api/events/recent") {
        const rows = this.sql.exec(`SELECT e.ts, e.type, e.op, e.path, e.visitor_id, e.src, e.c_id, v.landing, v.op v_op, v.utm_campaign, v.city, substr(v.ua, 1, 80) ua
          FROM events e LEFT JOIN visitors v ON v.id = e.visitor_id ORDER BY e.id DESC LIMIT ?`, Math.min(Number(url.searchParams.get("n")) || 50, 300)).toArray();
        return json({ rows });
      }
      if (path === "/api/events/purge" && method === "POST") {
        // apaga visitas/cliques de um período (ex.: robôs antes da campanha começar)
        const { op = "", from = 0, to = 0 } = await request.json();
        const t0 = Number(from), t1 = Number(to) || Date.now();
        const before = this.sql.exec("SELECT count(*) n FROM events WHERE ts BETWEEN ? AND ? AND (? = '' OR op = ?)", t0, t1, op, op).one().n;
        this.sql.exec("DELETE FROM events WHERE ts BETWEEN ? AND ? AND (? = '' OR op = ?)", t0, t1, op, op);
        this.sql.exec("DELETE FROM visitors WHERE first_ts BETWEEN ? AND ? AND id NOT IN (SELECT DISTINCT visitor_id FROM events) AND id NOT IN (SELECT visitor_id FROM sales WHERE visitor_id != '')", t0, t1);
        return json({ ok: true, removed: before });
      }
      if (path === "/api/visitors/delete" && method === "POST") {
        // apaga visitas de teste (por ID do visitante)
        const { ids = [] } = await request.json();
        for (const id of ids.slice(0, 50)) { this.sql.exec("DELETE FROM events WHERE visitor_id = ?", id); this.sql.exec("DELETE FROM visitors WHERE id = ?", id); }
        return json({ ok: true });
      }
      if (path === "/api/sales/delete" && method === "POST") {
        const { transaction } = await request.json();
        this.sql.exec("DELETE FROM sales WHERE transaction_id = ?", transaction);
        return json({ ok: true });
      }
      if (path === "/api/notifications") {
        return json(this.sql.exec("SELECT * FROM notif_log ORDER BY id DESC LIMIT 50").toArray());
      }
      return json({ error: "Rota não encontrada" }, 404);
    } catch (e) {
      console.error(e);
      return json({ error: String(e.message || e) }, 500);
    }
  }

  publicSettings(origin) {
    const out = {};
    for (const k of EDITABLE) {
      const v = this.get(k);
      out[k] = SECRET_KEYS.includes(k) && v ? v.slice(0, 4) + "••••••" + v.slice(-4) : v;
    }
    out.origin = origin;
    out.webhook_url = `${origin}/webhook/hotmart`;
    out.script_tag = `<script src="${origin}/u.js" async></script>`;
    out.last_meta_sync = Number(this.get("last_meta_sync")) || null;
    out.last_meta_error = this.get("last_meta_error");
    out.last_webhook = Number(this.get("last_webhook")) || null;
    out.push_devices = this.sql.exec("SELECT count(*) n FROM push_subs").one().n;
    out.has_meta_token = this.listOps().some((o) => o.meta_token);
    out.ops = this.listOps().length;
    return out;
  }

  // ---- rastreamento do site ----
  async collect(request) {
    let b;
    try { b = JSON.parse(await request.text()); } catch { return json({ ok: false }, 400); }
    if (!b || !b.v || !/^[a-z0-9]{6,20}$/i.test(b.v)) return json({ ok: false }, 400);
    const type = b.t === "ic" ? "ic" : b.t === "px" ? "px" : "pv";
    const now = Date.now();
    const u = b.u || {};
    const ip = request.headers.get("cf-connecting-ip") || "";
    const ua = request.headers.get("user-agent") || "";
    // robôs (revisão de anúncios do Meta, buscadores, testes automáticos) não contam como visita
    if (!ua || /facebookexternalhit|facebookcatalog|meta-externalagent|meta-externalfetcher|Facebot|\bbot\b|[a-z]bot\/|crawler|spider|HeadlessChrome|Lighthouse|PageSpeed|GTmetrix|Pingdom|python-requests|curl\/|axios|node-fetch/i.test(ua)) return json({ ok: true, bot: true });
    if (this.isOwnerIp(ip)) return json({ ok: true, own: true });
    const bm = request.cf && request.cf.botManagement;
    if (bm && bm.verifiedBot) return json({ ok: true, bot: true });
    const cf = request.cf || {};
    const att = this.parseUtm(u);
    const op = this.getOp(b.o);
    const opId = op ? op.id : "";

    const existing = this.sql.exec("SELECT * FROM visitors WHERE id = ?", b.v).toArray()[0];
    if (!existing) {
      this.sql.exec(`INSERT INTO visitors(id, first_ts, last_ts, utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid,
        c_id, c_name, s_id, s_name, a_id, a_name, fbp, fbc, ip, ua, landing, country, city, op) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        b.v, now, now, u.utm_source || "", u.utm_medium || "", u.utm_campaign || "", u.utm_content || "", u.utm_term || "", u.fbclid || "",
        att.c_id, att.c_name, att.s_id, att.s_name, att.a_id, att.a_name, b.fbp || "", b.fbc || "", ip, ua, (b.url || "").slice(0, 500), cf.country || "", cf.city || "", opId);
    } else {
      const hasNew = u.utm_campaign || u.utm_source || u.fbclid;
      if (hasNew) {
        this.sql.exec(`UPDATE visitors SET utm_source=?, utm_medium=?, utm_campaign=?, utm_content=?, utm_term=?, fbclid=?,
          c_id=?, c_name=?, s_id=?, s_name=?, a_id=?, a_name=? WHERE id = ?`,
          u.utm_source || "", u.utm_medium || "", u.utm_campaign || "", u.utm_content || "", u.utm_term || "", u.fbclid || existing.fbclid,
          att.c_id, att.c_name, att.s_id, att.s_name, att.a_id, att.a_name, b.v);
      }
      this.sql.exec("UPDATE visitors SET last_ts=?, fbp=COALESCE(NULLIF(?, ''), fbp), fbc=COALESCE(NULLIF(?, ''), fbc), ip=?, ua=?, op=COALESCE(NULLIF(?, ''), op) WHERE id=?",
        now, b.fbp || "", b.fbc || "", ip, ua, opId, b.v);
    }
    const v = this.sql.exec("SELECT * FROM visitors WHERE id = ?", b.v).one();
    if (type === "px") {
      // o pixel carregou depois da visita ser contada: só liga a visita a esta operação
      if (opId) this.sql.exec("UPDATE events SET op = ? WHERE visitor_id = ? AND op = '' AND ts > ?", opId, b.v, now - 10 * 60000);
    } else this.sql.exec("INSERT INTO events(ts, type, visitor_id, path, c_id, s_id, a_id, src, op) VALUES(?,?,?,?,?,?,?,?,?)",
      now, type, b.v, (b.p || "").slice(0, 200), v.c_id, v.s_id, v.a_id, v.utm_source || (v.fbclid ? "fbclid" : ""), opId);

    // Pixel servidor (API de Conversões)
    // Só manda pro servidor se o navegador também mandou (mesmo event_id = o Meta deduplica)
    const targets = this.opPixelList(op, type === "ic" ? "ic" : "pv").filter((p) => p.token);
    if (targets.length && b.e && !b.ext) {
      const user = await hashUser({ externalId: b.v });
      const event = {
        event_name: type === "ic" ? "InitiateCheckout" : "PageView",
        event_time: Math.floor(now / 1000),
        event_id: String(b.e).slice(0, 100),
        action_source: "website",
        event_source_url: (b.url || "").slice(0, 1000),
        user_data: { ...user, client_ip_address: ip, client_user_agent: ua, ...(v.fbp ? { fbp: v.fbp } : {}), ...(v.fbc ? { fbc: v.fbc } : {}) },
      };
      for (const px of targets)
        this.ctx.waitUntil(sendCapi({ pixels: [px.id], token: px.token, version: this.get("meta_api_version"), testCode: px.test, event }).catch(() => {}));
    }
    return json({ ok: true });
  }

  // Meta às vezes manda os nomes codificados ("%F0%9F%8C%9F+ctv1+%28vid%29"): decodifica até ficar legível
  decodeVal(v) {
    let s = String(v || "");
    for (let i = 0; i < 3 && /%[0-9A-Fa-f]{2}|\+/.test(s); i++) {
      try { const d = decodeURIComponent(s.replace(/\+/g, " ")); if (d === s) break; s = d; } catch { s = s.replace(/\+/g, " "); break; }
    }
    return s.trim();
  }
  // "Nome da campanha|123456" -> { name, id }
  splitNameId(s) {
    s = this.decodeVal(s);
    const i = s.lastIndexOf("|");
    if (i >= 0) {
      const id = s.slice(i + 1).trim();
      if (/^\d{6,}$/.test(id)) return { name: s.slice(0, i).trim(), id };
    }
    if (/^\d{10,}$/.test(s.trim())) return { name: "", id: s.trim() };
    return { name: s.trim(), id: "" };
  }
  parseUtm(u) {
    const c = this.splitNameId(u.utm_campaign), s = this.splitNameId(u.utm_medium), a = this.splitNameId(u.utm_content);
    const out = { c_id: c.id, c_name: c.name, s_id: s.id, s_name: s.name, a_id: a.id, a_name: a.name };
    // Sem IDs? tenta achar pelo nome nos dados da Meta
    if (!out.c_id && out.c_name) out.c_id = this.sql.exec("SELECT campaign_id id FROM ad_insights WHERE campaign_name = ? LIMIT 1", out.c_name).toArray()[0]?.id || "";
    if (!out.s_id && out.s_name) out.s_id = this.sql.exec("SELECT adset_id id FROM ad_insights WHERE adset_name = ? LIMIT 1", out.s_name).toArray()[0]?.id || "";
    if (!out.a_id && out.a_name) out.a_id = this.sql.exec("SELECT ad_id id FROM ad_insights WHERE ad_name = ? LIMIT 1", out.a_name).toArray()[0]?.id || "";
    return out;
  }

  // ---- Hotmart ----
  async hotmartWebhook(request, url) {
    let body;
    try { body = await request.json(); } catch { return json({ error: "JSON inválido" }, 400); }
    const tok = request.headers.get("x-hotmart-hottok") || body.hottok || url.searchParams.get("hottok") || "";
    // webhook de uma dashboard (?w=ID do webhook, ou ?d=ID da dashboard nas URLs antigas)
    const wid = url.searchParams.get("w") || url.searchParams.get("d");
    let dOp = null, wh = null, whs = null;
    if (wid) for (const o of this.listOps()) {
      const list = this.opWebhooks(o);
      const w = list.find((x) => x.wid === wid);
      if (w) { dOp = o; wh = w; whs = list; break; }
    }
    if (!dOp && url.searchParams.get("d")) dOp = this.getOp(url.searchParams.get("d"));
    if (wh) {
      if (wh.active === false) return json({ ok: true, ignored: "webhook desativado" });
      if (wh.hottok && tok !== wh.hottok) return json({ error: "hottok inválido" }, 401);
      if (!wh.hottok && tok) { wh.hottok = tok; this.setOp(dOp.id, { webhooks: JSON.stringify(whs) }); }
      wh.last = Date.now(); this.setOp(dOp.id, { webhooks: JSON.stringify(whs) });
    } else if (dOp) {
      if (dOp.hottok && tok !== dOp.hottok) return json({ error: "hottok inválido" }, 401);
      if (!dOp.hottok && tok) this.setOp(dOp.id, { hottok: tok });
    } else {
      const saved = this.get("hottok");
      const known = [saved, ...this.listOps().map((o) => o.hottok)].filter(Boolean);
      if (known.length && !known.includes(tok)) return json({ error: "hottok inválido" }, 401);
      if (!saved && tok) this.set("hottok", tok); // primeiro webhook recebido: guarda o hottok
    }
    this.set("last_webhook", Date.now());
    const sale = parseHotmart(body);
    if (!sale) return json({ ok: true, ignored: body.event || "sem transação" });
    if (dOp) sale.forceOp = dOp.id;
    await this.upsertSale(sale, "hotmart", false);
    return json({ ok: true });
  }

  resolveAttribution(sale) {
    for (const code of [sale.sck, sale.xcod, sale.src]) {
      if (!code) continue;
      const v = this.sql.exec("SELECT * FROM visitors WHERE id = ?", code).toArray()[0];
      if (v) return { visitor_id: v.id, utm_source: v.utm_source, c_id: v.c_id, c_name: v.c_name, s_id: v.s_id, s_name: v.s_name, a_id: v.a_id, a_name: v.a_name };
    }
    // sck/src com o ID do anúncio direto (ex.: link do anúncio indo direto pro checkout com sck={{ad.id}})
    for (const code of [sale.sck, sale.src, sale.xcod]) {
      const m = String(code || "").match(/(\d{12,})/);
      if (!m) continue;
      const r = this.sql.exec("SELECT * FROM ad_insights WHERE ad_id = ? OR adset_id = ? OR campaign_id = ? LIMIT 1", m[1], m[1], m[1]).toArray()[0];
      if (r) {
        const lvl = r.ad_id === m[1] ? "ad" : r.adset_id === m[1] ? "adset" : "campaign";
        return {
          visitor_id: "", utm_source: "FB",
          c_id: r.campaign_id, c_name: r.campaign_name,
          s_id: lvl !== "campaign" ? r.adset_id : "", s_name: lvl !== "campaign" ? r.adset_name : "",
          a_id: lvl === "ad" ? r.ad_id : "", a_name: lvl === "ad" ? r.ad_name : "",
        };
      }
    }
    return { visitor_id: "", utm_source: sale.src || sale.sck || "", c_id: "", c_name: "", s_id: "", s_name: "", a_id: "", a_name: "" };
  }

  async upsertSale(sale, platform, isTest) {
    const now = Date.now();
    const prev = this.sql.exec("SELECT * FROM sales WHERE transaction_id = ?", sale.transaction).toArray()[0];
    const useNet = this.get("use_net") === "1";
    const net = useNet ? sale.net : sale.price;
    if (!prev) {
      const a = this.resolveAttribution(sale);
      // quem veio da página de uma dashboard (script u.js?d=…) vai pra ela, mesmo que o webhook seja de outra:
      // assim um webhook só da Hotmart serve para todas as dashboards
      const vOp = a.visitor_id ? this.sql.exec("SELECT op FROM visitors WHERE id = ?", a.visitor_id).toArray()[0]?.op : "";
      const opId = vOp && this.getOp(vOp) ? vOp : sale.forceOp && this.getOp(sale.forceOp) ? sale.forceOp : this.opForSale(sale, a);
      this.sql.exec(`INSERT INTO sales(transaction_id, platform, status, last_event, ts, updated_ts, approved_ts, product, price, net, currency, payment_type,
        buyer_name, buyer_email, buyer_phone, sck, src, xcod, visitor_id, utm_source, c_id, c_name, s_id, s_name, a_id, a_name, is_test, op)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        sale.transaction, platform, sale.status, sale.event, sale.order_ts || now, now, sale.status === "approved" ? (sale.approved_ts || now) : null,
        sale.product, sale.price, net, sale.currency, sale.payment_type, sale.buyer_name, sale.buyer_email, sale.buyer_phone,
        sale.sck, sale.src, sale.xcod, a.visitor_id, a.utm_source, a.c_id, a.c_name, a.s_id, a.s_name, a.a_id, a.a_name, isTest ? 1 : 0, opId);
    } else {
      // Não volta de aprovada para pendente (a Hotmart às vezes manda eventos fora de ordem)
      const rank = { pending: 1, canceled: 2, approved: 3, refunded: 4, chargeback: 5 };
      const newStatus = (rank[sale.status] || 0) >= (rank[prev.status] || 0) || prev.status === "canceled" ? sale.status : prev.status;
      this.sql.exec(`UPDATE sales SET status=?, last_event=?, updated_ts=?, approved_ts=COALESCE(approved_ts, ?), price=?, net=?, payment_type=COALESCE(NULLIF(?, ''), payment_type) WHERE transaction_id=?`,
        newStatus, sale.event, now, newStatus === "approved" ? (sale.approved_ts || now) : null, sale.price || prev.price, net || prev.net, sale.payment_type, sale.transaction);
    }
    const cur = this.sql.exec("SELECT * FROM sales WHERE transaction_id = ?", sale.transaction).one();
    // Venda que o UtmROI nunca viu e que chega já "completa" (fim da garantia) ou com data antiga
    // é uma venda de antes da integração: guarda no histórico, mas sem notificação e sem mandar Purchase pro Meta.
    const old = !prev && (sale.event === "PURCHASE_COMPLETE" || (sale.order_ts && Date.now() - sale.order_ts > 48 * 3600000));
    if (old) {
      this.sql.exec("UPDATE sales SET capi_sent = 1, last_event = ? WHERE transaction_id = ?", (sale.event || "") + " (registrada depois)", sale.transaction);
      return;
    }
    if (!prev || prev.status !== cur.status) {
      this.ctx.waitUntil(this.onStatusChange(cur, prev?.status, sale).catch((e) => console.error("onStatusChange", e)));
    }
  }

  // Purchase para o Meta: por padrão só venda APROVADA, uma única vez por transação (mesmo event_id = sem duplicar)
  async sendPurchase(s, raw, when) {
    if (s.capi_sent || s.is_test) return;
    const op = this.getOp(s.op);
    const targets = this.opPixelList(op, "purchase").filter((p) => p.token && (when === "approved" || p.cfg.purchase === "all"));
    if (!targets.length) return;
    const v = s.visitor_id ? this.sql.exec("SELECT * FROM visitors WHERE id = ?", s.visitor_id).toArray()[0] : null;
    const user = await hashUser({
      email: s.buyer_email, phone: s.buyer_phone, name: s.buyer_name, externalId: s.visitor_id || s.buyer_email,
      city: raw?.buyer_city, state: raw?.buyer_state, zip: raw?.buyer_zip, country: raw?.buyer_country || "br",
    });
    // marca antes de enviar: se o webhook chegar repetido ao mesmo tempo, não manda duas vezes
    this.sql.exec("UPDATE sales SET capi_sent = 1 WHERE transaction_id = ?", s.transaction_id);
    const r = [];
    for (const px of targets) {
      const event = {
        event_name: "Purchase",
        event_time: Math.floor((s.approved_ts || Date.now()) / 1000),
        event_id: `purchase.${s.transaction_id}`,
        action_source: "website",
        event_source_url: v?.landing || undefined,
        user_data: { ...user, ...(v?.ip ? { client_ip_address: v.ip } : {}), ...(v?.ua ? { client_user_agent: v.ua } : {}), ...(v?.fbp ? { fbp: v.fbp } : {}), ...(v?.fbc ? { fbc: v.fbc } : {}) },
        custom_data: { currency: s.currency || "BRL", value: px.cfg.value === "commission" ? Number(s.net) || 0 : Number(s.price) || 0, content_name: s.product, order_id: s.transaction_id },
      };
      r.push(...(await sendCapi({ pixels: [px.id], token: px.token, version: this.get("meta_api_version"), testCode: px.test, event }).catch((e) => [{ ok: false, resp: String(e) }])));
    }
    if (!r.every((x) => x.ok)) this.set("last_capi_error", JSON.stringify(r).slice(0, 500));
  }

  async onStatusChange(s, prevStatus, raw) {
    const vars = { v: brl(s.net), p: s.product || "", c: s.c_name || (s.utm_source ? `origem: ${s.utm_source}` : "sem rastreio") };
    if (s.status === "approved") {
      // Pixel servidor: Purchase
      await this.sendPurchase(s, raw, "approved");
      if (this.get("notif_approved") === "1") {
        const label = (this.getOp(s.op)?.name || "").trim();
        await this.notify("approved", `Venda aprovada!${label ? " | " + label : ""}`, `Valor: ${brl(s.net)}`, { url: "/#/vendas" });
      }
      // atualiza o gasto do dia se estiver velho (> 5 min) para as metas de lucro saírem certas
      if (Date.now() - (Number(this.get("last_meta_sync")) || 0) > 5 * 60000 && this.enabledAccounts().length) await this.syncMeta(1).catch(() => {});
      await this.checkMilestones();
    } else if (s.status === "pending" && !prevStatus) {
      await this.sendPurchase(s, raw, "pending"); // só para pixels com a regra "pendentes e aprovadas"
      if (this.get("notif_pending") !== "1") return;
      const msg = makeMessage("pending", vars);
      await this.notify("pending", msg.title, msg.body, { url: "/#/vendas" });
    } else if ((s.status === "refunded" || s.status === "chargeback") && this.get("notif_refund") === "1") {
      const msg = makeMessage(s.status === "refunded" ? "refunded" : "chargeback", vars);
      await this.notify(s.status, msg.title, msg.body, { url: "/#/vendas" });
    }
  }

  // ---- Meta Ads ----
  async syncMeta(days = 2, manual = false) {
    // Meta bloqueou? não insiste (insistir faz o Meta ver "atividade incomum" de novo)
    const pausedUntil = Number(this.get("meta_pause_until")) || 0;
    if (!manual && Date.now() < pausedUntil) return { ok: false, error: this.get("last_meta_error") || "Meta pausado" };
    const accounts = this.enabledAccounts().filter((a) => this.tokenFor(a));
    if (!accounts.length) return { ok: false, error: "Conecte o Meta e ligue pelo menos uma conta" };
    const until = this.localDate();
    const since = this.addDays(until, -(days - 1));
    const version = this.get("meta_api_version");
    let count = 0;
    try {
      for (const account of accounts) {
        const token = this.tokenFor(account);
        const rows = await fetchAdInsights({ token, account, version, since, until });
        const acc = account.startsWith("act_") ? account : `act_${account}`;
        this.storeInsights(acc, since, until, rows);
        count += rows.length;
        // status (ativo/pausado) — no máximo a cada 1h
        if (manual || Date.now() - (Number(this.get("last_status_sync")) || 0) > 3600000 || days > 2) {
          const st = await fetchStatuses({ token, account, version }).catch(() => null);
          if (st) {
            for (const [id, x] of Object.entries(st)) this.sql.exec("INSERT OR REPLACE INTO entity_status(id, status, budget) VALUES(?,?,?)", id, x.status, x.budget);
            this.set("last_status_sync", Date.now());
          }
        }
      }
      this.set("last_meta_sync", Date.now());
      this.set("last_meta_ok", Date.now());
      this.set("meta_pause_until", "");
      this.set("last_meta_error", "");
      return { ok: true, rows: count, since, until };
    } catch (e) {
      const msg = String(e.message || e);
      this.set("last_meta_error", msg);
      if (/blocked|bloquead|checkpoint|unusual|temporarily|restricted|limit/i.test(msg)) this.set("meta_pause_until", Date.now() + 12 * 3600000);
      return { ok: false, error: msg };
    }
  }

  // ---- números ----
  range(from, to) {
    const today = this.localDate();
    from = /^\d{4}-\d{2}-\d{2}$/.test(from || "") ? from : today;
    to = /^\d{4}-\d{2}-\d{2}$/.test(to || "") ? to : from;
    if (to < from) [from, to] = [to, from];
    return { from, to, t0: this.dayStart(from), t1: this.dayStart(this.addDays(to, 1)) - 1 };
  }

  dayTotals(date, op = "") {
    const d = this.dashboard(date, date, true, op);
    return { ...d.kpis };
  }

  dashboard(fromQ, toQ, light = false, op = "") {
    const { from, to, t0, t1 } = this.range(fromQ, toQ);
    const W = this.opWhere(op);
    const taxPct = Number(String(this.get("tax_pct")).replace(",", ".")) || 0;
    const ads = this.sql.exec(`SELECT COALESCE(sum(spend),0) spend, COALESCE(sum(impressions),0) impressions, COALESCE(sum(clicks),0) clicks,
      COALESCE(sum(link_clicks),0) link_clicks, COALESCE(sum(lpv),0) lpv, COALESCE(sum(ic_meta),0) ic_meta, COALESCE(sum(purchases_meta),0) purchases_meta
      FROM ad_insights WHERE date BETWEEN ? AND ? AND (${W.ins})`, from, to, ...W.insP).one();
    const st = {};
    for (const r of this.sql.exec(`SELECT status, count(*) n, COALESCE(sum(net),0) net, COALESCE(sum(price),0) gross FROM sales WHERE ts BETWEEN ? AND ? AND (${W.sa}) GROUP BY status`, t0, t1, ...W.saP).toArray()) st[r.status] = r;
    const g = (k, f) => (st[k] ? st[k][f] : 0);
    const revenue = g("approved", "net");
    const gross = g("approved", "gross");
    const tax = (gross * taxPct) / 100;
    const profit = revenue - ads.spend - tax;
    const approved_count = g("approved", "n");
    const kpis = {
      revenue, gross, tax, spend: ads.spend, profit,
      roas: ads.spend > 0 ? revenue / ads.spend : null,
      roi: ads.spend > 0 ? profit / ads.spend : null,
      cpa: approved_count > 0 ? ads.spend / approved_count : null,
      margin: revenue > 0 ? profit / revenue : null,
      avg_ticket: approved_count > 0 ? revenue / approved_count : null,
      approved_count,
      pending_count: g("pending", "n"), pending_value: g("pending", "net"),
      canceled_count: g("canceled", "n"),
      refunded_count: g("refunded", "n") + g("chargeback", "n"), refunded_value: g("refunded", "net") + g("chargeback", "net"),
    };
    if (light) return { kpis };

    const visits = this.sql.exec(`SELECT count(DISTINCT visitor_id) n, count(*) pv FROM events WHERE type='pv' AND ts BETWEEN ? AND ? AND (${W.ev}) AND (COALESCE(src,'') <> '' OR COALESCE(c_id,'') <> '')`, t0, t1, ...W.evP).one();
    const ic = this.sql.exec(`SELECT count(DISTINCT visitor_id) n FROM events WHERE type='ic' AND ts BETWEEN ? AND ? AND (${W.ev}) AND (COALESCE(src,'') <> '' OR COALESCE(c_id,'') <> '')`, t0, t1, ...W.evP).one().n;
    const started = Object.values(st).reduce((n, r) => n + r.n, 0);
    const funnel = {
      impressions: ads.impressions,
      link_clicks: ads.link_clicks,
      lpv: ads.lpv,
      visits: visits.n,
      pageviews: visits.pv,
      ic,
      ic_meta: ads.ic_meta,
      started,
      approved: approved_count,
    };
    const meta = {
      impressions: ads.impressions, clicks: ads.clicks, link_clicks: ads.link_clicks, lpv: ads.lpv,
      ctr: ads.impressions ? ads.link_clicks / ads.impressions : null,
      cpc: ads.link_clicks ? ads.spend / ads.link_clicks : null,
      cpm: ads.impressions ? (ads.spend / ads.impressions) * 1000 : null,
      connect_rate: ads.link_clicks ? ads.lpv / ads.link_clicks : null,
      cost_per_ic: ic ? ads.spend / ic : null,
      purchases_meta: ads.purchases_meta,
    };

    // séries
    let series;
    if (from === to) {
      const hours = Array.from({ length: 24 }, (_, h) => ({ label: String(h).padStart(2, "0") + "h", revenue: 0, sales: 0, visits: 0, ic: 0 }));
      const off = this.tz() * 60000;
      for (const r of this.sql.exec(`SELECT ts, net FROM sales WHERE status='approved' AND ts BETWEEN ? AND ? AND (${W.sa})`, t0, t1, ...W.saP).toArray()) {
        const h = new Date(r.ts + off).getUTCHours(); hours[h].revenue += r.net; hours[h].sales++;
      }
      for (const r of this.sql.exec(`SELECT ts, type FROM events WHERE ts BETWEEN ? AND ? AND (${W.ev}) AND (COALESCE(src,'') <> '' OR COALESCE(c_id,'') <> '')`, t0, t1, ...W.evP).toArray()) {
        const h = new Date(r.ts + off).getUTCHours(); if (r.type === "pv") hours[h].visits++; else hours[h].ic++;
      }
      series = { kind: "hour", points: hours };
    } else {
      const map = {};
      for (let d = from; d <= to; d = this.addDays(d, 1)) map[d] = { label: d.slice(8, 10) + "/" + d.slice(5, 7), date: d, revenue: 0, gross: 0, spend: 0, sales: 0, profit: 0 };
      for (const r of this.sql.exec(`SELECT date, sum(spend) spend FROM ad_insights WHERE date BETWEEN ? AND ? AND (${W.ins}) GROUP BY date`, from, to, ...W.insP).toArray()) if (map[r.date]) map[r.date].spend = r.spend;
      const off = this.tz() * 60000;
      for (const r of this.sql.exec(`SELECT ts, net, price FROM sales WHERE status='approved' AND ts BETWEEN ? AND ? AND (${W.sa})`, t0, t1, ...W.saP).toArray()) {
        const d = new Date(r.ts + off).toISOString().slice(0, 10);
        if (map[d]) { map[d].revenue += r.net; map[d].gross += r.price; map[d].sales++; }
      }
      for (const p of Object.values(map)) p.profit = p.revenue - p.spend - (p.gross * taxPct) / 100;
      series = { kind: "day", points: Object.values(map) };
    }

    const products = this.sql.exec(`SELECT product, count(*) n, sum(net) revenue FROM sales WHERE status='approved' AND ts BETWEEN ? AND ? AND (${W.sa}) GROUP BY product ORDER BY revenue DESC LIMIT 10`, t0, t1, ...W.saP).toArray();
    const payments = this.sql.exec(`SELECT payment_type, status, count(*) n FROM sales WHERE ts BETWEEN ? AND ? AND (${W.sa}) GROUP BY payment_type, status`, t0, t1, ...W.saP).toArray();
    const sources = this.sql.exec(`SELECT CASE WHEN c_id != '' OR c_name != '' THEN 'Meta Ads' WHEN utm_source != '' THEN utm_source ELSE 'Sem rastreio' END src,
      count(*) n, sum(net) revenue FROM sales WHERE status='approved' AND ts BETWEEN ? AND ? AND (${W.sa}) GROUP BY src ORDER BY revenue DESC`, t0, t1, ...W.saP).toArray();

    return {
      from, to, kpis, funnel, meta, series, products, payments, sources,
      op, label: this.getOp(op)?.name || "", ops: this.listOps().map((o) => ({ id: o.id, name: o.name })),
      last_meta_sync: Number(this.get("last_meta_sync")) || null,
      last_meta_error: this.get("last_meta_error"),
      meta_paused_until: Number(this.get("meta_pause_until")) || 0,
      configured: { meta: this.enabledAccounts().length > 0, webhook: !!this.get("last_webhook"), push: this.sql.exec("SELECT count(*) n FROM push_subs").one().n > 0 },
    };
  }

  breakdown(level, fromQ, toQ, op = "") {
    const { from, to, t0, t1 } = this.range(fromQ, toQ);
    const W = this.opWhere(op);
    const L = { campaign: ["campaign_id", "campaign_name", "c_id", "c_name"], adset: ["adset_id", "adset_name", "s_id", "s_name"], ad: ["ad_id", "ad_name", "a_id", "a_name"] }[level] || ["campaign_id", "campaign_name", "c_id", "c_name"];
    const [idCol, nameCol, sIdCol, sNameCol] = L;
    const taxPct = Number(String(this.get("tax_pct")).replace(",", ".")) || 0;
    const rows = {};
    const row = (key, name) => (rows[key] ||= { id: key, name: name || "", parent: "", spend: 0, impressions: 0, link_clicks: 0, lpv: 0, visits: 0, ic: 0, started: 0, pending: 0, approved: 0, revenue: 0, gross: 0, refunded: 0 });
    const nameToId = {};
    for (const r of this.sql.exec(`SELECT ${idCol} id, max(${nameCol}) name, max(campaign_name) cname, max(adset_name) sname, sum(spend) spend, sum(impressions) impressions,
      sum(link_clicks) link_clicks, sum(lpv) lpv FROM ad_insights WHERE date BETWEEN ? AND ? AND (${W.ins}) GROUP BY ${idCol}`, from, to, ...W.insP).toArray()) {
      const x = row(r.id, r.name);
      x.parent = level === "adset" ? r.cname : level === "ad" ? `${r.cname} › ${r.sname}` : "";
      Object.assign(x, { spend: r.spend, impressions: r.impressions, link_clicks: r.link_clicks, lpv: r.lpv });
      nameToId[r.name] = r.id;
    }
    // nomes que já sumiram do período ainda podem ter id conhecido
    const keyFor = (id, name) => id || nameToId[name] || (name ? "name:" + name : "none");
    const events = this.sql.exec(`SELECT e.${sIdCol} id, v.${sNameCol} name, e.type, count(DISTINCT e.visitor_id) n FROM events e LEFT JOIN visitors v ON v.id = e.visitor_id
      WHERE e.ts BETWEEN ? AND ? AND (${W.ev.replace("op =", "e.op =")}) AND (COALESCE(e.src,'') <> '' OR COALESCE(e.c_id,'') <> '') GROUP BY e.${sIdCol}, v.${sNameCol}, e.type`, t0, t1, ...W.evP).toArray();
    for (const r of events) {
      const x = row(keyFor(r.id, r.name), r.name);
      if (r.type === "pv") x.visits += r.n; else x.ic += r.n;
    }
    for (const r of this.sql.exec(`SELECT ${sIdCol} id, ${sNameCol} name, status, count(*) n, sum(net) net, sum(price) gross FROM sales WHERE ts BETWEEN ? AND ? AND (${W.sa}) GROUP BY ${sIdCol}, ${sNameCol}, status`, t0, t1, ...W.saP).toArray()) {
      const x = row(keyFor(r.id, r.name), r.name);
      x.started += r.n;
      if (r.status === "approved") { x.approved += r.n; x.revenue += r.net; x.gross += r.gross; }
      if (r.status === "pending") x.pending += r.n;
      if (r.status === "refunded" || r.status === "chargeback") x.refunded += r.n;
    }
    const statuses = {};
    for (const r of this.sql.exec("SELECT * FROM entity_status").toArray()) statuses[r.id] = r;
    const out = Object.values(rows).map((x) => {
      const tax = (x.gross * taxPct) / 100;
      const profit = x.revenue - x.spend - tax;
      if (x.id === "none") x.name = "Sem rastreio (orgânico/direto)";
      return {
        ...x, profit,
        status: statuses[x.id]?.status || "", budget: statuses[x.id]?.budget ?? null,
        roas: x.spend > 0 ? x.revenue / x.spend : null,
        cpa: x.approved > 0 ? x.spend / x.approved : null,
        ctr: x.impressions ? x.link_clicks / x.impressions : null,
        cpc: x.link_clicks ? x.spend / x.link_clicks : null,
        cpm: x.impressions ? (x.spend / x.impressions) * 1000 : null,
        cost_ic: x.ic ? x.spend / x.ic : null,
        conv: x.visits ? x.approved / x.visits : null,
      };
    }).sort((a, b) => b.spend - a.spend || b.revenue - a.revenue);
    return { from, to, level, rows: out, last_meta_sync: Number(this.get("last_meta_sync")) || null };
  }

  listSales(q) {
    const { t0, t1 } = this.range(q.get("from"), q.get("to"));
    const W = this.opWhere(q.get("op") || "");
    const status = q.get("status");
    const rows = status
      ? this.sql.exec(`SELECT * FROM sales WHERE ts BETWEEN ? AND ? AND (${W.sa}) AND status = ? ORDER BY ts DESC LIMIT 500`, t0, t1, ...W.saP, status).toArray()
      : this.sql.exec(`SELECT * FROM sales WHERE ts BETWEEN ? AND ? AND (${W.sa}) ORDER BY ts DESC LIMIT 500`, t0, t1, ...W.saP).toArray();
    const names = Object.fromEntries(this.listOps().map((o) => [o.id, o.name]));
    return rows.map((r) => ({ ...r, op_name: names[r.op] || "", buyer_email: r.buyer_email ? r.buyer_email.replace(/^(.{2}).*(@.*)$/, "$1•••$2") : "" }));
  }

  // ---- notificações ----
  async vapid() {
    const saved = this.get("vapid");
    if (saved) return JSON.parse(saved);
    const keys = await generateVapidKeys();
    this.set("vapid", JSON.stringify(keys));
    return keys;
  }

  async notify(kind, title, body, data = {}) {
    const subs = this.sql.exec("SELECT * FROM push_subs").toArray();
    const vapid = await this.vapid();
    const subject = this.get("vapid_subject") || "mailto:utmroi@example.com";
    let sent = 0;
    const errors = [];
    for (const s of subs) {
      try {
        const r = await sendPush({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, { title, body, tag: `${kind}-${Date.now()}`, data }, vapid, subject);
        if (r.ok) sent++;
        else { errors.push(`${r.status} ${r.text}`.slice(0, 200)); if (r.gone) this.sql.exec("DELETE FROM push_subs WHERE endpoint = ?", s.endpoint); }
      } catch (e) { errors.push(String(e.message || e)); }
    }
    this.sql.exec("INSERT INTO notif_log(ts, kind, title, body, sent) VALUES(?,?,?,?,?)", Date.now(), kind, title, body, sent);
    this.sql.exec("DELETE FROM notif_log WHERE id < (SELECT max(id) - 300 FROM notif_log)");
    return { sent, devices: subs.length, errors };
  }

  async checkMilestones() {
    if (this.get("notif_profit") !== "1") return;
    const date = this.localDate();
    const t = this.dayTotals(date);
    if (t.spend > 0 && t.profit > 0 && this.flag(`ms:${date}:0`)) {
      const m = makeMessage("profitPositive", { l: brl(t.profit) });
      await this.notify("profit", m.title, m.body);
    }
    for (const thr of MILESTONES) {
      if (t.profit >= thr && this.flag(`ms:${date}:${thr}`)) {
        // manda só a maior meta batida de uma vez
        const higher = MILESTONES.filter((x) => x > thr && t.profit >= x);
        if (higher.length) continue;
        const m = makeMessage("profitMilestone", { l: brl(t.profit), r: t.roas ? t.roas.toFixed(2).replace(".", ",") : "-" });
        await this.notify("profit", m.title, m.body);
      }
    }
  }

  async cron() {
    if (this.enabledAccounts().length) {
      // hoje e ontem (ontem só até as 6h, para fechar os números da Meta)
      // se o Meta ficou fora do ar (ex.: conta bloqueada), busca de volta todos os dias que ficaram sem atualizar (até 30)
      const lastOk = Number(this.get("last_meta_ok")) || Date.now();
      const gap = Math.ceil((Date.now() - lastOk) / 86400000) + 1;
      await this.syncMeta(Math.min(30, Math.max(this.localHour() < 6 ? 2 : 1, gap)));
    }
    await this.checkMilestones();
    const date = this.localDate();
    const t = this.dayTotals(date);

    const alert = Number(String(this.get("spend_alert")).replace(",", ".")) || 0;
    if (alert > 0 && t.spend >= alert && t.approved_count === 0 && this.flag(`alert:${date}`)) {
      const m = makeMessage("spendAlert", { g: brl(t.spend) });
      await this.notify("alert", m.title, m.body);
    }

    if (this.get("notif_summary") === "1" && this.localHour() === Number(this.get("summary_hour")) && this.flag(`sum:${date}`)) {
      const vars = { l: brl(Math.abs(t.profit)), g: brl(t.spend), r: t.roas ? t.roas.toFixed(2).replace(".", ",") : "-" };
      const kind = t.spend === 0 && t.approved_count === 0 ? "dailyZero" : t.profit >= 0 ? "dailyProfit" : "dailyLoss";
      const m = makeMessage(kind, vars);
      const ops = this.listOps();
      const perOp = ops.length > 1 ? "\n" + ops.map((o) => { const x = this.dayTotals(date, o.id); return `${o.name}: ${brl(x.profit)}`; }).join(" · ") : "";
      await this.notify("summary", m.title, `${m.body}\n${t.approved_count} vendas · faturamento ${brl(t.revenue)}${perOp}`);
    }
    // limpeza: eventos com mais de 120 dias
    this.sql.exec("DELETE FROM events WHERE ts < ?", Date.now() - 120 * 86400000);
  }
}
