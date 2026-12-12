// UtmROI — painel
const $app = document.getElementById("app");
const UTM_TEMPLATE = "utm_source=FB&utm_campaign={{campaign.name}}|{{campaign.id}}&utm_medium={{adset.name}}|{{adset.id}}&utm_content={{ad.name}}|{{ad.id}}&utm_term={{placement}}";

// ---------- helpers ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const brl = (n, short) => {
  if (n == null || isNaN(n)) return "—";
  if (short && Math.abs(n) >= 10000) return (n < 0 ? "-" : "") + "R$ " + (Math.abs(n) / 1000).toFixed(1).replace(".", ",") + " mil";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
};
const int = (n) => (n == null || isNaN(n) ? "—" : Math.round(n).toLocaleString("pt-BR"));
const pct = (n, d = 1) => (n == null || isNaN(n) || !isFinite(n) ? "—" : (n * 100).toFixed(d).replace(".", ",") + "%");
const x2 = (n) => (n == null || isNaN(n) ? "—" : n.toFixed(2).replace(".", ","));
const div = (a, b) => (b ? a / b : null);
const cls = (n) => (n > 0 ? "up" : n < 0 ? "down" : "");
const tzToday = () => new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const ago = (ms) => {
  if (!ms) return "nunca";
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return new Date(ms).toLocaleDateString("pt-BR");
};
const hhmm = (ms) => new Date(ms).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2400);
}
async function api(path, opts = {}) {
  const res = await fetch(path, { credentials: "same-origin", headers: { "content-type": "application/json" }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith("/api/login")) { route(); throw new Error("login"); }
  if (!res.ok) throw new Error(data.error || "Erro");
  return data;
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Copiado ✓"); }
  catch { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); toast("Copiado ✓"); }
}

const I = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12l9-8 9 8"/><path d="M5 10v10h14V10"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6"/><circle cx="10" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
  radio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19 5a10 10 0 0 1 0 14M5 19A10 10 0 0 1 5 5"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h8"/></svg>',
  code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6l-6 6 6 6M16 6l6 6-6 6"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>',
};

// ---------- estado ----------
const S = {
  preset: localStorage.getItem("u_preset") || "today",
  from: localStorage.getItem("u_from") || tzToday(),
  to: localStorage.getItem("u_to") || tzToday(),
  level: localStorage.getItem("u_level") || "campaign",
  sort: { key: "spend", dir: -1 },
  saleStatus: "",
  op: localStorage.getItem("u_op") || "",
};
let OPS = [];
async function loadOps() {
  try { const r = await api("/api/ops"); OPS = r.ops; ACCOUNTS = r.accounts || []; } catch { OPS = []; }
  if (S.op && !OPS.find((o) => o.id === S.op)) { S.op = ""; localStorage.setItem("u_op", ""); }
}
let ACCOUNTS = [];
const opQ = () => (S.op ? `&op=${S.op}` : "");
function opBar(onChange) {
  const wrap = document.createElement("div");
  const chips = OPS.length ? [["", "Todas"], ...OPS.map((o) => [o.id, o.name])] : [];
  wrap.innerHTML = `<div class="dates opbar">${chips.map(([k, l]) => `<button class="chip op ${S.op === k ? "on" : ""}" data-o="${k}">${esc(l)}</button>`).join("")}
    ${S.op ? `<button class="chip" id="editDash">✏️ Editar</button>` : ""}<button class="chip newdash" id="newDash">+ Nova dashboard</button></div>`;
  wrap.querySelectorAll("[data-o]").forEach((b) => b.onclick = () => { S.op = b.dataset.o; localStorage.setItem("u_op", S.op); onChange(); });
  wrap.querySelector("#newDash").onclick = () => dashModal(null, onChange);
  const ed = wrap.querySelector("#editDash");
  if (ed) ed.onclick = () => dashModal(OPS.find((o) => o.id === S.op), onChange);
  return wrap;
}

// Janela para criar / renomear / excluir uma dashboard
function dashModal(op, onDone) {
  const m = document.createElement("div");
  m.className = "modal";
  m.innerHTML = `<div class="modal-card fade">
    <h2>${op ? "Editar dashboard" : "Nova dashboard"}</h2>
    <p class="desc">Use um nome por oferta. Pode ter emoji, ex.: 🇵🇹 Amigurumi</p>
    <input class="in" id="dn" maxlength="40" placeholder="Nome da dashboard" value="${esc(op?.name || "")}">
    <div class="row wrap" style="margin-top:14px">
      <button class="btn pri grow" id="dsave">${op ? "Salvar" : "Criar dashboard"}</button>
      <button class="btn" id="dcancel">Cancelar</button>
    </div>
    ${op ? `<button class="btn ghost danger" id="ddel" style="margin-top:10px;width:100%">Excluir dashboard</button>` : ""}
  </div>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  m.onclick = (e) => { if (e.target === m) close(); };
  m.querySelector("#dcancel").onclick = close;
  const inp = m.querySelector("#dn"); setTimeout(() => inp.focus(), 50);
  m.querySelector("#dsave").onclick = async () => {
    const name = inp.value.trim();
    if (!name) return toast("Dê um nome para a dashboard");
    try {
      const o = await api("/api/ops", { method: "POST", body: op ? { id: op.id, name } : { name, capi_pageview: "1", capi_ic: "1", capi_purchase: "1" } });
      await loadOps(); S.op = o.id; localStorage.setItem("u_op", S.op); close();
      toast(op ? "Dashboard renomeada ✓" : "Dashboard criada ✓ Adicione o pixel dela em Integrações");
      onDone();
    } catch (e) { toast(e.message); }
  };
  const del = m.querySelector("#ddel");
  if (del) del.onclick = async () => {
    if (del.dataset.sure !== "1") { del.dataset.sure = "1"; del.textContent = "Toque de novo para excluir (as vendas continuam em Todas)"; return; }
    await api("/api/ops/delete", { method: "POST", body: { id: op.id } });
    await loadOps(); S.op = ""; localStorage.setItem("u_op", ""); close(); toast("Dashboard excluída"); onDone();
  };
}
const PRESETS = [
  ["today", "Hoje"], ["yesterday", "Ontem"], ["7d", "7 dias"], ["14d", "14 dias"], ["30d", "30 dias"], ["month", "Este mês"], ["lastmonth", "Mês passado"], ["custom", "Personalizado"],
];
function applyPreset(p) {
  const t = tzToday();
  const m = {
    today: [t, t], yesterday: [addDays(t, -1), addDays(t, -1)], "7d": [addDays(t, -6), t], "14d": [addDays(t, -13), t], "30d": [addDays(t, -29), t],
    month: [t.slice(0, 8) + "01", t],
    lastmonth: (() => { const first = t.slice(0, 8) + "01"; const end = addDays(first, -1); return [end.slice(0, 8) + "01", end]; })(),
  }[p];
  S.preset = p;
  if (m) [S.from, S.to] = m;
  localStorage.setItem("u_preset", S.preset); localStorage.setItem("u_from", S.from); localStorage.setItem("u_to", S.to);
}
if (S.preset !== "custom") applyPreset(S.preset);

function dateBar(onChange) {
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="dates">${PRESETS.map(([k, l]) => `<button class="chip ${S.preset === k ? "on" : ""}" data-p="${k}">${l}</button>`).join("")}</div>
    ${S.preset === "custom" ? `<div class="custom-dates"><input type="date" class="in" id="df" value="${S.from}"><input type="date" class="in" id="dt" value="${S.to}"></div>` : ""}`;
  wrap.querySelectorAll(".chip").forEach((b) => b.onclick = () => { applyPreset(b.dataset.p); onChange(); });
  const df = wrap.querySelector("#df"), dt = wrap.querySelector("#dt");
  if (df) {
    const ch = () => { S.from = df.value || S.from; S.to = dt.value || S.to; localStorage.setItem("u_from", S.from); localStorage.setItem("u_to", S.to); onChange(); };
    df.onchange = ch; dt.onchange = ch;
  }
  return wrap;
}

// ---------- layout ----------
const NAV = [["#/", "Painel", "home"], ["#/campanhas", "Campanhas", "chart"], ["#/vendas", "Vendas", "cart"], ["#/integracoes", "Integrações", "layers"], ["#/config", "Ajustes", "gear"]];
// Barrinha de meta de faturamento (0–10k, 10k–30k, 30k–50k, 50k–100k …)
const TIERS = [10e3, 30e3, 50e3, 100e3, 250e3, 500e3, 1e6, 2e6, 5e6, 10e6, 50e6, 100e6];
let LIFETIME = null;
const kshort = (n) => n >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 1 : 0).replace(".", ",") + " mi" : n >= 1e3 ? (n / 1e3).toFixed(n % 1e3 && n < 1e5 ? 1 : 0).replace(".", ",").replace(",0", "") + " mil" : Math.round(n).toString();
function goalHtml(total) {
  if (total == null) return "";
  const next = TIERS.find((t) => total < t) || TIERS[TIERS.length - 1];
  const prev = TIERS[TIERS.indexOf(next) - 1] || 0;
  const pctv = Math.min(100, Math.max(0, ((total - prev) / (next - prev)) * 100));
  return `<div class="goal" title="Faturamento total: ${brl(total)}">
    <div class="goal-t"><span>R$ ${kshort(total)}</span><b>${kshort(prev)} → ${kshort(next)}</b></div>
    <div class="goal-bar"><i style="width:${pctv.toFixed(1)}%"></i></div></div>`;
}
async function refreshGoal() {
  try { const r = await api("/api/lifetime"); LIFETIME = r.total; } catch { return; }
  const el = document.getElementById("goal"); if (el) el.innerHTML = goalHtml(LIFETIME);
}
function shell(title, actionsHtml = "") {
  const cur = OPS.find((o) => o.id === S.op);
  if (cur && !/Integra|Ajustes/.test(title)) title = `${title} <span class="lbl">${esc(cur.name)}</span>`;
  const h = location.hash || "#/";
  const on = (k) => (k === "#/" ? h === "#/" || h === "" || h === "#" : h.startsWith(k));
  $app.innerHTML = `
    <div class="shell">
      <nav class="side">
        <div class="brand"><span class="logo-mark">U</span><span>Utm<b>ROI</b></span></div>
        ${NAV.map(([k, l, i]) => `<a href="${k}" class="${on(k) ? "on" : ""}">${I[i]}${l}</a>`).join("")}
        <div class="foot">Só seu. Sem mensalidade.</div>
      </nav>
      <main class="main">
        <div class="top"><div class="brand"><span class="logo-mark">U</span></div><h1>${title}</h1><div id="goal">${goalHtml(LIFETIME)}</div>${actionsHtml}</div>
        <div id="view"></div>
      </main>
      <nav class="tabbar">${NAV.map(([k, l, i]) => `<a href="${k}" class="${on(k) ? "on" : ""}">${I[i]}${l}</a>`).join("")}</nav>
    </div>`;
  refreshGoal();
  return document.getElementById("view");
}

// ---------- auth ----------
function authView(setup) {
  $app.innerHTML = `<div class="auth"><form class="auth-card fade">
    <div class="logo-mark">U</div>
    <h1>${setup ? "Bem-vindo ao UtmROI" : "UtmROI"}</h1>
    <p>${setup ? "Crie a senha do seu painel. Só você vai ter acesso." : "Entre com a sua senha."}</p>
    <input class="in" type="password" id="pw" placeholder="Senha" autocomplete="${setup ? "new-password" : "current-password"}" required minlength="6">
    ${setup ? '<input class="in" type="password" id="pw2" placeholder="Repita a senha" style="margin-top:10px" required>' : ""}
    <button class="btn pri" style="width:100%;margin-top:14px;padding:13px">${setup ? "Criar senha e entrar" : "Entrar"}</button>
  </form></div>`;
  $app.querySelector("form").onsubmit = async (e) => {
    e.preventDefault();
    const pw = $app.querySelector("#pw").value;
    if (setup && pw !== $app.querySelector("#pw2").value) return toast("As senhas não batem");
    try { await api(setup ? "/api/setup" : "/api/login", { method: "POST", body: { password: pw } }); location.hash = setup ? "#/config" : "#/"; route(); }
    catch (err) { toast(err.message); }
  };
}


// Botão "Atualizar" (igual Utmify): puxa o Meta agora para o período escolhido e recarrega a tela
function refreshBar(last, reload) {
  const el = document.createElement("div");
  el.className = "rbar";
  el.innerHTML = `<span class="muted" id="rbAgo">Atualizado ${ago(last)}</span><button class="btn ghost sm" id="rbBtn">${I.refresh}<span>Atualizar</span></button>`;
  const btn = el.querySelector("#rbBtn");
  btn.onclick = async () => {
    if (btn.disabled) return;
    btn.disabled = true; btn.classList.add("spin"); btn.querySelector("span").textContent = "Atualizando…";
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    const days = Math.min(30, Math.max(1, Math.round((Date.parse(today) - Date.parse(S.from)) / 86400000) + 1));
    try { const r = await api("/api/meta/sync", { method: "POST", body: { days } }); if (!r.ok && r.error) toast(r.error); else toast("Atualizado ✓"); } catch (e) { toast(e.message); }
    btn.disabled = false; btn.classList.remove("spin"); btn.querySelector("span").textContent = "Atualizar";
    reload();
  };
  el.setLast = (ms) => { el.querySelector("#rbAgo").textContent = `Atualizado ${ago(ms)}`; };
  return el;
}

// ---------- dashboard ----------
let refreshTimer;
async function dashView() {
  const view = shell("Painel");
  view.appendChild(opBar(dashView));
  view.appendChild(dateBar(dashView));
  const rb = refreshBar(null, () => load());
  view.appendChild(rb);
  const body = document.createElement("div");
  body.className = "stack";
  body.innerHTML = `<div class="card" style="height:180px"></div>`;
  view.appendChild(body);
  async function load() {
    let d;
    try { d = await api(`/api/dash?from=${S.from}&to=${S.to}${opQ()}`); } catch { return; }
    rb.setLast(d.last_meta_sync);
    renderDash(body, d);
  }
  await load();
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => { if ((location.hash || "#/") === "#/" && !document.hidden) load(); }, 60000);
}

function renderDash(el, d) {
  const k = d.kpis, f = d.funnel, m = d.meta;
  const warn = [];
  if (!d.configured.meta) warn.push(`Conecte o <a href="#/integracoes">Meta Ads</a> para ver gastos e lucro.`);
  if (!d.ops.length) warn.push(`Adicione seu <a href="#/integracoes">pixel</a> e cole os códigos na página.`);
  if (!d.configured.push) warn.push(`Ative as <a href="#/config">notificações no iPhone</a> para saber de cada venda.`);
  const blocked = /blocked|checkpoint|unusual/i.test(d.last_meta_error || "");
  const err = d.last_meta_error ? `<div class="alert bad">${blocked
    ? `<b>O Meta bloqueou o acesso do seu app.</b> Entre em developers.facebook.com com o Facebook conectado e clique em <b>Confirmar conta</b>. Para não piorar o bloqueio, o UtmROI parou de tentar${d.meta_paused_until > Date.now() ? ` até ${new Date(d.meta_paused_until).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : ""}. Depois de confirmar, toque em <b>Atualizar</b> aqui em cima. Vendas, notificações e pixel continuam funcionando.`
    : `Erro no Meta Ads: ${esc(d.last_meta_error)}`}</div>` : "";

  const steps = [
    ["Cliques no link", f.link_clicks, "#60a5fa", "Meta"],
    ["Visitas na página", f.visits, "#818cf8", "UtmROI"],
    ["Checkout (IC)", f.ic, "#a78bfa", "UtmROI"],
    ["Vendas iniciadas", f.started, "#fbbf24", "Hotmart"],
    ["Vendas aprovadas", f.approved, "#34d399", "Hotmart"],
  ];
  const max = Math.max(1, ...steps.map((s) => s[1] || 0));
  const funnel = steps.map(([l, v, c, src], i) => {
    const prev = i ? steps[i - 1][1] : null;
    const rate = i ? div(v, prev) : null;
    return `<div class="fstep"><div class="fl">${l}</div>
      <div class="fbar"><i style="width:${Math.max(1.5, ((v || 0) / max) * 100)}%;background:${c}"></i><b>${int(v)}</b></div>
      <div class="fr">${i ? pct(rate) : ""}<em>${src}</em></div></div>`;
  }).join("");

  el.innerHTML = `
    ${err}${warn.length ? `<div class="alert">${warn.join("<br>")}</div>` : ""}
    <div class="card hero ${k.profit < 0 ? "neg" : ""} fade">
      <div class="hero-l">Lucro</div>
      <div class="hero-v ${cls(k.profit)}">${brl(k.profit)}</div>
      <div class="hero-sub">
        <div><span>Faturamento</span><b>${brl(k.revenue, true)}</b></div>
        <div><span>Gasto em ads</span><b>${brl(k.spend, true)}</b></div>
        <div><span>ROAS</span><b class="${k.roas == null ? "" : k.roas >= 1 ? "up" : "down"}">${x2(k.roas)}</b></div>
        <div><span>ROI</span><b class="${cls(k.roi)}">${pct(k.roi, 0)}</b></div>
        <div><span>Margem</span><b>${pct(k.margin, 0)}</b></div>
      </div>
    </div>
    <div class="grid">
      ${kpi("Vendas aprovadas", int(k.approved_count), "#34d399", k.avg_ticket ? `ticket ${brl(k.avg_ticket)}` : "")}
      ${kpi("CPA", brl(k.cpa), "#60a5fa", "custo por venda")}
      ${kpi("Pendentes", int(k.pending_count), "#fbbf24", brl(k.pending_value))}
      ${kpi("Reembolsos", int(k.refunded_count), "#fb7185", brl(k.refunded_value))}
      ${kpi("CPC (link)", brl(m.cpc), "#818cf8", `CTR (link) ${pct(m.ctr, 2)}`)}
      ${kpi("CPM", brl(m.cpm), "#a78bfa", `${int(m.impressions)} impressões`)}
      ${kpi("Custo por IC", brl(m.cost_per_ic), "#c6f432", `${int(f.ic)} checkouts`)}
      ${kpi("Connect rate", pct(m.connect_rate, 0), "#22d3ee", `${int(m.lpv)} LPV / ${int(m.link_clicks)} cliques`)}
    </div>
    <div class="two">
      <div class="card"><h3>Funil de conversão <span class="grow"></span><span class="muted" style="font-size:12px;font-weight:500">conv. geral ${pct(div(f.approved, f.visits), 2)}</span></h3><div class="funnel">${funnel}</div></div>
      <div class="card"><h3>${d.series.kind === "hour" ? "Vendas por hora" : "Faturamento × gasto por dia"}</h3>${chart(d.series)}</div>
    </div>
    <div class="two">
      <div class="card"><h3>Produtos</h3>${d.products.length ? `<div class="mlist">${d.products.map((p) => `<div class="mrow"><span class="t">${esc(p.product || "—")}</span><span class="muted">${p.n}×</span><span class="v">${brl(p.revenue)}</span></div>`).join("")}</div>` : `<div class="empty"><div class="e">🛒</div>Nenhuma venda aprovada no período</div>`}</div>
      <div class="card"><h3>Origem das vendas</h3>${d.sources.length ? `<div class="mlist">${d.sources.map((p) => `<div class="mrow"><span class="t">${esc(p.src)}</span><span class="muted">${p.n}×</span><span class="v">${brl(p.revenue)}</span></div>`).join("")}</div>` : `<div class="empty"><div class="e">🧭</div>Sem vendas ainda</div>`}
        ${m.purchases_meta ? `<p class="hint">A Meta atribuiu ${int(m.purchases_meta)} compras pelo pixel no período (Hotmart: ${int(f.approved)}).</p>` : ""}</div>
    </div>
    <div class="updated">Meta Ads atualizado ${ago(d.last_meta_sync)} · atualiza sozinho a cada 5 min</div>`;
}
function kpi(l, v, color, sub) {
  return `<div class="kpi fade"><div class="kpi-l"><i style="background:${color}"></i>${l}</div><div class="kpi-v">${v}</div>${sub ? `<div class="kpi-s">${sub}</div>` : ""}</div>`;
}

function chart(series) {
  const pts = series.points;
  const W = 600, H = 190, pl = 8, pr = 8, pt = 10, pb = 22;
  const iw = W - pl - pr, ih = H - pt - pb;
  const n = pts.length;
  const bw = iw / n;
  if (series.kind === "hour") {
    const max = Math.max(1, ...pts.map((p) => p.revenue));
    const maxV = Math.max(1, ...pts.map((p) => p.visits));
    const bars = pts.map((p, i) => {
      const h = (p.revenue / max) * ih;
      return `<rect x="${pl + i * bw + bw * 0.18}" y="${pt + ih - h}" width="${bw * 0.64}" height="${Math.max(h, p.revenue ? 2 : 0)}" rx="3" fill="#34d399"><title>${p.label}: ${brl(p.revenue)} (${p.sales} vendas)</title></rect>`;
    }).join("");
    const line = pts.map((p, i) => `${i ? "L" : "M"}${pl + i * bw + bw / 2},${pt + ih - (p.visits / maxV) * ih}`).join("");
    const labels = pts.map((p, i) => (i % 3 === 0 ? `<text x="${pl + i * bw + bw / 2}" y="${H - 6}" fill="#5d6878" font-size="11" text-anchor="middle">${p.label}</text>` : "")).join("");
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <line x1="${pl}" x2="${W - pr}" y1="${pt + ih}" y2="${pt + ih}" stroke="#222a35"/>${bars}
      <path d="${line}" fill="none" stroke="#818cf8" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" opacity=".85"/>${labels}</svg>
      <div class="legend"><span><i style="background:#34d399"></i>Faturamento</span><span><i style="background:#818cf8"></i>Visitas</span></div>`;
  }
  const max = Math.max(1, ...pts.map((p) => Math.max(p.revenue, p.spend)));
  const minP = Math.min(0, ...pts.map((p) => p.profit));
  const maxP = Math.max(1, ...pts.map((p) => p.profit));
  const bars = pts.map((p, i) => {
    const hr = (p.revenue / max) * ih, hs = (p.spend / max) * ih;
    const x = pl + i * bw;
    const w = Math.max(1, bw * 0.34);
    return `<rect x="${x + bw * 0.14}" y="${pt + ih - hr}" width="${w}" height="${hr}" rx="2.5" fill="#34d399"><title>${p.label} · faturamento ${brl(p.revenue)}</title></rect>
      <rect x="${x + bw * 0.14 + w + 1}" y="${pt + ih - hs}" width="${w}" height="${hs}" rx="2.5" fill="#fb7185" opacity=".85"><title>${p.label} · gasto ${brl(p.spend)}</title></rect>`;
  }).join("");
  const py = (v) => pt + ih - ((v - minP) / (maxP - minP || 1)) * ih;
  const line = pts.map((p, i) => `${i ? "L" : "M"}${pl + i * bw + bw / 2},${py(p.profit)}`).join("");
  const step = Math.ceil(n / 8);
  const labels = pts.map((p, i) => (i % step === 0 ? `<text x="${pl + i * bw + bw / 2}" y="${H - 6}" fill="#5d6878" font-size="11" text-anchor="middle">${p.label}</text>` : "")).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    <line x1="${pl}" x2="${W - pr}" y1="${pt + ih}" y2="${pt + ih}" stroke="#222a35"/>${bars}
    <path d="${line}" fill="none" stroke="#c6f432" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>${labels}</svg>
    <div class="legend"><span><i style="background:#34d399"></i>Faturamento</span><span><i style="background:#fb7185"></i>Gasto</span><span><i style="background:#c6f432"></i>Lucro</span></div>`;
}

// ---------- campanhas ----------
const COLS = [
  ["name", "Nome", (r) => `<span class="nm"><span class="dot ${r.status === "ACTIVE" ? "on" : ""}"></span>${esc(r.name || r.id)}</span>${r.parent ? `<span class="pa">${esc(r.parent)}</span>` : ""}`],
  ["spend", "Gasto", (r) => brl(r.spend)],
  ["revenue", "Faturamento", (r) => brl(r.revenue)],
  ["profit", "Lucro", (r) => `<b class="${cls(r.profit)}">${brl(r.profit)}</b>`],
  ["roas", "ROAS", (r) => `<span class="${r.roas == null ? "" : r.roas >= 1 ? "up" : "down"}">${x2(r.roas)}</span>`],
  ["approved", "Vendas", (r) => int(r.approved)],
  ["cpa", "CPA", (r) => brl(r.cpa)],
  ["pending", "Pend.", (r) => int(r.pending)],
  ["ic", "IC", (r) => int(r.ic)],
  ["cost_ic", "Custo/IC", (r) => brl(r.cost_ic)],
  ["visits", "Visitas", (r) => int(r.visits)],
  ["lpv", "LPV", (r) => int(r.lpv)],
  ["link_clicks", "Cliques", (r) => int(r.link_clicks)],
  ["cpc", "CPC (link)", (r) => brl(r.cpc)],
  ["ctr", "CTR (link)", (r) => pct(r.ctr, 2)],
  ["cpm", "CPM", (r) => brl(r.cpm)],
  ["impressions", "Impr.", (r) => int(r.impressions)],
  ["conv", "Conv.", (r) => pct(r.conv, 2)],
];
async function campView() {
  const view = shell("Campanhas");
  view.appendChild(opBar(campView));
  view.appendChild(dateBar(campView));
  const rb = refreshBar(null, () => load());
  view.appendChild(rb);
  const box = document.createElement("div");
  box.innerHTML = `<div class="tabs">${[["campaign", "Campanhas"], ["adset", "Conjuntos"], ["ad", "Anúncios"]].map(([k, l]) => `<button data-l="${k}" class="${S.level === k ? "on" : ""}">${l}</button>`).join("")}</div><div id="tb"><div class="card" style="height:200px"></div></div>`;
  view.appendChild(box);
  box.querySelectorAll(".tabs button").forEach((b) => b.onclick = () => { S.level = b.dataset.l; localStorage.setItem("u_level", S.level); campView(); });
  let d;
  const tb = box.querySelector("#tb");
  async function load() {
    try { d = await api(`/api/breakdown?level=${S.level}&from=${S.from}&to=${S.to}${opQ()}`); } catch { return; }
    rb.setLast(d.last_meta_sync);
    draw();
  }
  const draw = () => {
    const rows = [...d.rows].sort((a, b) => {
      const k = S.sort.key, va = a[k], vb = b[k];
      if (k === "name") return String(va).localeCompare(String(vb)) * S.sort.dir;
      return ((va ?? -Infinity) - (vb ?? -Infinity)) * S.sort.dir;
    });
    if (!rows.length) { tb.innerHTML = `<div class="card empty"><div class="e">📊</div>Nada no período.<br><span class="hint">Conecte o Meta Ads em Ajustes e coloque as UTMs nos anúncios.</span></div>`; return; }
    const T = rows.reduce((t, r) => { for (const k of ["spend", "revenue", "gross", "profit", "approved", "pending", "ic", "visits", "lpv", "link_clicks", "impressions"]) t[k] = (t[k] || 0) + (r[k] || 0); return t; }, {});
    Object.assign(T, { name: `Total (${rows.length})`, roas: div(T.revenue, T.spend), cpa: div(T.spend, T.approved), cost_ic: div(T.spend, T.ic), cpc: div(T.spend, T.link_clicks), ctr: div(T.link_clicks, T.impressions), cpm: T.impressions ? (T.spend / T.impressions) * 1000 : null, conv: div(T.approved, T.visits) });
    tb.innerHTML = `<div class="tablewrap fade"><table class="t"><thead><tr>${COLS.map(([k, l]) => `<th data-k="${k}" class="${k === "name" ? "" : "n"}">${l}${S.sort.key === k ? (S.sort.dir < 0 ? " ↓" : " ↑") : ""}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${COLS.map(([k, , f]) => `<td class="${k === "name" ? "" : "n"}">${f(r)}</td>`).join("")}</tr>`).join("")}</tbody>
      <tfoot><tr>${COLS.map(([k, , f]) => `<td class="${k === "name" ? "" : "n"}">${k === "name" ? T.name : f(T)}</td>`).join("")}</tr></tfoot></table></div>
      <p class="hint">Gasto, cliques, LPV, CTR, CPM: Meta Ads. Visitas e IC: script do UtmROI (só quem veio de anúncio, com UTM). Vendas: Hotmart. Toque no título da coluna para ordenar.</p>`;
    tb.querySelectorAll("th").forEach((th) => th.onclick = () => { const k = th.dataset.k; S.sort = { key: k, dir: S.sort.key === k ? -S.sort.dir : -1 }; draw(); });
  };
  await load();
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => { if ((location.hash || "").startsWith("#/campanhas") && !document.hidden) load(); }, 60000);
}

// ---------- vendas ----------
const ST = { approved: ["Aprovada", "✅"], pending: ["Pendente", "⏳"], canceled: ["Cancelada", "✖️"], refunded: ["Reembolso", "↩️"], chargeback: ["Chargeback", "🚨"] };
async function salesView() {
  const view = shell("Vendas", `<button class="btn sm" id="ts">+ Venda teste</button>`);
  view.appendChild(opBar(salesView));
  view.appendChild(dateBar(salesView));
  const box = document.createElement("div");
  box.innerHTML = `<div class="dates" style="margin-top:-6px">${[["", "Todas"], ["approved", "Aprovadas"], ["pending", "Pendentes"], ["refunded", "Reembolsos"], ["canceled", "Canceladas"]].map(([k, l]) => `<button class="chip ${S.saleStatus === k ? "on" : ""}" data-s="${k}">${l}</button>`).join("")}</div><div id="sl" class="card" style="padding:0;min-height:120px"></div>`;
  view.appendChild(box);
  box.querySelectorAll("[data-s]").forEach((b) => b.onclick = () => { S.saleStatus = b.dataset.s; salesView(); });
  document.getElementById("ts").onclick = async () => {
    try { await api("/api/test-sale", { method: "POST", body: { status: "approved", value: 19.9, op: S.op || OPS[0]?.id || "" } }); toast("Venda teste criada. Se as notificações estiverem ativas, vai chegar no celular."); setTimeout(salesView, 900); } catch (e) { toast(e.message); }
  };
  let rows;
  try { rows = await api(`/api/sales?from=${S.from}&to=${S.to}${opQ()}${S.saleStatus ? "&status=" + S.saleStatus : ""}`); } catch { return; }
  const sl = box.querySelector("#sl");
  if (!rows.length) { sl.innerHTML = `<div class="empty"><div class="e">🧾</div>Nenhuma venda nesse período.</div>`; return; }
  sl.innerHTML = rows.map((r) => {
    const [label, icon] = ST[r.status] || [r.status, "•"];
    const origin = r.c_name ? `${r.c_name}${r.a_name ? " › " + r.a_name : ""}` : r.utm_source ? `origem: ${r.utm_source}` : "sem rastreio";
    return `<div class="sale fade"><div class="ic">${icon}</div>
      <div class="bd"><b>${esc(r.product || "—")}${r.is_test ? ' <span class="pill">teste</span>' : ""}</b><span>${esc(r.buyer_name || "")} · ${esc(r.payment_type || "")} · ${hhmm(r.ts)} · ${esc(r.transaction_id)}</span>${/registrada depois/.test(r.last_event || "") ? `<span class="muted">venda antiga, registrada no fim da garantia</span>` : ""}<span>📣 ${esc(origin)}</span>${!S.op && r.op_name ? `<span>${esc(r.op_name)}</span>` : ""}</div>
      <div class="vl"><b>${brl(r.net)}</b><span class="pill ${r.status}">${label}</span><div><button class="btn sm ghost danger" data-del="${esc(r.transaction_id)}" style="margin-top:4px">apagar</button></div></div></div>`;
  }).join("");
  sl.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
    if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "toque de novo p/ apagar"; return; }
    await api("/api/sales/delete", { method: "POST", body: { transaction: b.dataset.del } }); toast("Venda apagada"); salesView();
  });
}

// ---------- ajustes ----------
const togHtml = (o, k, title, sub) => `<div class="toggle" data-t="${k}"><div class="tl">${title}${sub ? `<small>${sub}</small>` : ""}</div><div class="sw ${o[k] === "1" ? "on" : ""}"></div></div>`;
const statusPill = (b, y, n) => `<span class="st ${b ? "status-ok" : "status-no"}">${b ? "● " + y : "○ " + n}</span>`;
function bindToggles(root) { root.querySelectorAll(".toggle").forEach((t) => t.onclick = () => t.querySelector(".sw").classList.toggle("on")); }
function bindCopies(root) { root.querySelectorAll("[data-copy]").forEach((b) => b.onclick = () => copy(b.dataset.copy)); }
const copyBox = (text) => `<div class="copy"><code>${esc(text)}</code><button class="btn sm" data-copy="${esc(text)}">Copiar</button></div>`;

async function configView() {
  const view = shell("Ajustes");
  let s;
  try { s = await api("/api/settings"); } catch { return; }
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const pushSupported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const perm = "Notification" in window ? Notification.permission : "unsupported";

  view.innerHTML = `<div class="stack fade">
    <div class="card sec">
      <h2>${I.bell.replace("<svg", '<svg width="18" height="18"')} Notificações no celular ${statusPill(s.push_devices > 0, s.push_devices + " aparelho(s)", "desativadas")}</h2>
      ${isIOS && !standalone ? `<div class="alert" style="margin-top:10px">No iPhone, as notificações só funcionam com o UtmROI instalado como app:<ol class="steps"><li>Abra este site no <b>Safari</b></li><li>Toque em <b>Compartilhar</b> (quadrado com seta)</li><li>Toque em <b>Adicionar à Tela de Início</b></li><li>Abra o UtmROI <b>pelo ícone</b> e volte aqui</li></ol></div>` : ""}
      <div class="row wrap" style="margin-top:12px">
        <button class="btn pri" id="pushOn" ${!pushSupported ? "disabled" : ""}>${perm === "granted" ? "Reativar neste aparelho" : "Ativar notificações"}</button>
        <button class="btn" id="pushTest">Testar venda</button>
      </div>
      <div style="margin-top:10px">
        ${togHtml(s, "notif_approved", "Venda aprovada", "Venda aprovada! | nome do pixel · Valor: R$ X")}
        ${togHtml(s, "notif_pending", "Pix gerado / venda pendente")}
        ${togHtml(s, "notif_refund", "Reembolso e chargeback")}
        ${togHtml(s, "notif_profit", "Metas de lucro", "Quando sai do vermelho e a cada meta (R$100, 250, 500…)")}
        ${togHtml(s, "notif_summary", "Resumo do dia", "Lucro do dia com uma frase engraçada")}
      </div>
      <div class="row" style="margin-top:6px">
        <div class="grow"><label class="lb">Hora do resumo</label><select class="in" id="summary_hour">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${String(h) === s.summary_hour ? "selected" : ""}>${String(h).padStart(2, "0")}:00</option>`).join("")}</select></div>
        <div class="grow"><label class="lb">Alerta de gasto sem venda (R$)</label><input class="in" id="spend_alert" inputmode="decimal" value="${esc(s.spend_alert)}" placeholder="0 = desligado"></div>
      </div>
    </div>

    <div class="card sec">
      <h2>Cálculo do lucro</h2>
      ${togHtml(s, "use_net", "Usar valor líquido (sua comissão)", "Desligado: usa o preço cheio pago pelo cliente")}
      <label class="lb">Imposto sobre o faturamento (%)</label>
      <input class="in" id="tax_pct" inputmode="decimal" value="${esc(s.tax_pct)}" placeholder="0">
    </div>

    <div class="card sec">
      <h2>Seus acessos</h2>
      ${togHtml(s, "ignore_own", "Não contar quando eu entro no meu próprio site", "Os aparelhos em que você abre o UtmROI ficam marcados como seus: visitas e IC deles não entram no funil, mesmo clicando no próprio anúncio.")}
    </div>

    <div class="card sec">
      <h2>Conta</h2>
      <label class="lb">Nova senha</label>
      <input class="in" id="password" type="password" placeholder="Deixe vazio para não mudar" autocomplete="new-password">
      <div class="row wrap" style="margin-top:14px"><button class="btn pri grow" id="save">Salvar</button><button class="btn danger" id="logout">Sair</button></div>
    </div>
  </div>`;
  bindToggles(view);
  const save = async () => {
    const body = {};
    for (const id of ["tax_pct", "spend_alert", "summary_hour", "password"]) body[id] = view.querySelector("#" + id).value;
    view.querySelectorAll(".toggle").forEach((t) => body[t.dataset.t] = t.querySelector(".sw").classList.contains("on") ? "1" : "0");
    if (!body.password) delete body.password;
    await api("/api/settings", { method: "POST", body });
  };
  view.querySelector("#save").onclick = async () => { try { await save(); toast("Salvo ✓"); configView(); } catch (e) { toast(e.message); } };
  view.querySelector("#logout").onclick = async () => { await api("/api/logout"); route(); };
  view.querySelector("#pushOn").onclick = async () => { try { await save(); await enablePush(); toast("Notificações ativadas 🔔"); configView(); } catch (e) { toast(e.message); } };
  view.querySelector("#pushTest").onclick = async () => {
    try { const r = await api("/api/push/test", { method: "POST", body: { kind: "approved", op: S.op || OPS[0]?.id || "" } }); toast(r.devices ? `Enviado para ${r.sent}/${r.devices} aparelho(s)` : "Nenhum aparelho com notificação ativa"); } catch (e) { toast(e.message); }
  };
}

// ---------- integrações (layout igual à Utmify: Anúncios · Webhooks · UTMs · Pixel) ----------
const HOTMART_LOGO = '<span class="hm-logo"><svg width="14" height="16" viewBox="0 0 20 24" fill="#f04e23"><path d="M10 0s2 4.5-1 8C6 11.6 4 13 4 16.5A6 6 0 0 0 10 24a7 7 0 0 0 7-7c0-4-3-6-3-9 0 0-2 1.5-2 4 0 0-3-3-2-12z"/></svg>hotmart</span>';
let integTab = "anuncios";
function popMenu(btn, items) {
  document.querySelectorAll(".pop").forEach((x) => x.remove());
  const m = document.createElement("div");
  m.className = "pop";
  m.innerHTML = items.map(([l, , cls], i) => `<button data-i="${i}" class="${cls || ""}">${l}</button>`).join("");
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect();
  m.style.top = `${r.bottom + window.scrollY + 4}px`;
  m.style.left = `${Math.max(8, r.right + window.scrollX - m.offsetWidth)}px`;
  m.querySelectorAll("button").forEach((b) => b.onclick = (e) => { e.stopPropagation(); m.remove(); items[b.dataset.i][1](); });
  setTimeout(() => document.addEventListener("click", () => m.remove(), { once: true }), 0);
}
function modal(html, onMount, cls = "") {
  const m = document.createElement("div");
  m.className = "modal " + cls;
  m.innerHTML = `<div class="modal-card fade">${html}</div>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  m.onclick = (e) => { if (e.target === m) close(); };
  m.querySelectorAll("[data-close]").forEach((b) => b.onclick = close);
  bindCopies(m);
  onMount && onMount(m, close);
  return close;
}

async function integrationsView() {
  await loadOps();
  const hq = new URLSearchParams(location.hash.split("?")[1] || "");
  if (hq.get("d") && OPS.find((o) => o.id === hq.get("d"))) { S.op = hq.get("d"); localStorage.setItem("u_op", S.op); }
  if (hq.get("tab")) integTab = hq.get("tab");
  if (hq.get("meta") === "ok") { integTab = "anuncios"; toast("Perfil conectado ✓ Agora ative as contas"); }
  if (hq.get("meta") === "erro") toast("Não deu certo conectar. Tente de novo.");
  if (hq.toString()) history.replaceState(null, "", "#/integracoes");
  if (!S.op || !OPS.find((o) => o.id === S.op)) { S.op = OPS[0]?.id || ""; localStorage.setItem("u_op", S.op); }
  const view = shell("Integrações");
  let st;
  try { st = await api(`/api/integ?d=${S.op}`); } catch { return; }
  const d = S.op;
  const post = async (path, body = {}) => { st = await api(path, { method: "POST", body: { d, ...body } }); return st; };

  const head = document.createElement("div");
  head.innerHTML = `<div class="dates opbar">${OPS.map((o) => `<button class="chip op ${S.op === o.id ? "on" : ""}" data-o="${o.id}">${esc(o.name)}</button>`).join("")}<button class="chip newdash" id="newDash">+ Nova dashboard</button></div>
    <div class="utabs">${[["anuncios", "Anúncios", I.share], ["webhooks", "Webhooks", I.radio], ["utms", "UTMs", I.doc], ["pixel", "Pixel", I.code]].map(([k, l, ic]) => `<button data-t="${k}" class="${integTab === k ? "on" : ""}">${ic}<span>${l}</span></button>`).join("")}</div>
    <div id="tabBody" class="fade"></div>`;
  view.appendChild(head);
  head.querySelectorAll("[data-o]").forEach((b) => b.onclick = () => { S.op = b.dataset.o; localStorage.setItem("u_op", S.op); integrationsView(); });
  head.querySelector("#newDash").onclick = () => dashModal(null, integrationsView);
  head.querySelectorAll("[data-t]").forEach((b) => b.onclick = () => { integTab = b.dataset.t; head.querySelectorAll("[data-t]").forEach((x) => x.classList.toggle("on", x === b)); render(); });
  const body = head.querySelector("#tabBody");

  function render() {
    clearTimeout(metaPoll);
    if (integTab === "webhooks") return renderWebhooks();
    if (integTab === "utms") return renderUtms();
    if (integTab === "pixel") return renderPixels();
    return renderAds();
  }

  // ---------- ANÚNCIOS ----------
  const openProfiles = new Set();
  function renderAds() {
    const expTxt = (e) => { if (!e) return "conexão permanente"; const n = Math.round((e - Date.now()) / 86400000); return n <= 0 ? `<span class="down">conexão expirou — reconecte</span>` : `expira em ${n} dias`; };
    const accRow = (a) => {
      let info = "";
      if (a.enabled && a.imp && a.imp.state === "importing") {
        const p = Math.round((a.imp.done / Math.max(1, a.imp.total)) * 100);
        info = `<div class="imp"><div class="goal-bar"><i style="width:${p}%"></i></div><small>Puxando histórico… ${p}%</small></div>`;
      } else if (a.enabled && a.stats) info = `<small class="okc">✓ ${int(a.stats.n)} linhas desde ${a.stats.first.split("-").reverse().join("/")} · gasto ${brl(a.stats.spend)}</small>`;
      else if (a.enabled && a.imp && a.imp.state === "error") info = `<small class="down">${esc(a.imp.error || "erro")}</small>`;
      return `<div class="u-acc"><div class="grow" style="min-width:0"><b>${esc(a.name)}</b><small>status: ${esc(a.status_txt)}${a.in_other ? ` · também em ${esc(a.in_other)}` : ""}</small>${info}</div>
        <div class="sw ${a.enabled ? "on" : ""}" data-acc="${esc(a.id)}"></div></div>`;
    };
    body.innerHTML = `<div class="ugrid">
      <div class="ucard">
        <div class="uhead">${FB_ICON_BIG}<b>Meta Ads</b></div>
        <div class="ubody">
          <p class="ulabel">Conecte seus perfis por aqui:</p>
          ${st.profiles.map((p) => `<div class="u-item"><div class="grow"><b>${esc(p.name)}</b><small>${expTxt(p.expires)}</small></div><button class="kebab" data-pf="${p.pid}">⋮</button></div>`).join("")}
          ${(st.shared_profiles || []).length ? `<div class="u-shared"><small class="muted">Já conectado em outra dashboard:</small>${st.shared_profiles.map((p) => `<div class="u-item"><div class="grow"><b>${esc(p.name)}</b><small>da dashboard ${esc(p.from)}</small></div><button class="btn sm" data-use="${esc(p.key)}">Usar</button></div>`).join("")}</div>` : ""}
          <div class="row wrap"><button class="ubtn" id="addProfile">Adicionar perfil</button><button class="btn" id="addToken">Conectar com token</button></div>
          <div id="tokenBox"></div>
          <div id="fbSetupBox"></div>
        </div>
      </div>
      <div class="ucard">
        <div class="uhead"><b>Contas de Anúncio (Meta)</b></div>
        <div class="ubody">
          ${st.profiles.length ? `<p class="ulabel">Escolha suas contas de anúncio:</p>` : `<p class="ulabel">Adicione um perfil para ver as contas de anúncio.</p>`}
          ${st.profiles.map((p) => {
            const open = openProfiles.has(p.pid) || st.profiles.length === 1;
            const allOn = p.accounts.length && p.accounts.every((a) => a.enabled);
            return `<div class="u-group ${open ? "open" : ""}" data-g="${p.pid}">
              <button class="u-ghead"><span><b>${esc(p.name)}</b> <span class="muted">(${p.accounts.length})</span></span><span class="chev">›</span></button>
              <div class="u-gbody">
                <div class="u-all">Ativar todas: <div class="sw ${allOn ? "on" : ""}" data-all="${p.pid}"></div></div>
                ${p.accounts.map(accRow).join("") || `<p class="hint">Nenhuma conta encontrada. Toque em ⋮ › Atualizar contas.</p>`}
              </div></div>`;
          }).join("")}
          ${st.profiles.length ? `<details class="adv"><summary>Opções</summary>
            <label class="lb">Histórico ao ativar uma conta</label>
            <select class="in" id="bfd">${[[90, "3 meses"], [180, "6 meses"], [365, "1 ano"], [730, "2 anos"]].map(([v, l]) => `<option value="${v}" ${st.backfill_days === v ? "selected" : ""}>${l}</option>`).join("")}</select>
            <label class="lb">Só campanhas com este texto no nome (se a conta roda outra oferta)</label>
            <div class="row"><input class="in grow" id="cf" value="${esc(st.campaign_filter)}" placeholder="Ex.: [PT]"><button class="btn" id="cfSave">Salvar</button></div>
          </details>` : ""}
        </div>
      </div>
    </div>`;
    body.querySelector("#addProfile").onclick = () => {
      if (st.app_configured) { location.href = `/api/meta/oauth/start?d=${d}`; return; }
      const box = body.querySelector("#fbSetupBox");
      box.innerHTML = fbSetupHtml(st, `${location.origin}/api/meta/oauth/callback`) + `<details class="adv"><summary>Ou conectar colando um token</summary>
        <div class="row" style="margin-top:8px"><input class="in grow" id="tk" placeholder="EAAG..." autocomplete="off"><button class="btn pri" id="tkGo">Conectar</button></div></details>`;
      bindFbSetup(box, d);
      box.querySelector("#tkGo").onclick = async () => { try { await post("/api/integ/profile/token", { token: box.querySelector("#tk").value }); toast("Perfil conectado ✓"); renderAds(); } catch (e) { toast(e.message); } };
    };
    body.querySelector("#addToken").onclick = () => {
      const box = body.querySelector("#tokenBox");
      if (box.innerHTML) { box.innerHTML = ""; return; }
      box.innerHTML = `<div class="setup-box"><b>Conectar com token (usuário do sistema)</b>
        <p class="hint">business.facebook.com › Configurações › Usuários do sistema › UtmROI › Gerar token (app UtmROI, validade “Nunca”, permissões ads_read e business_management). Cole aqui:</p>
        <div class="row" style="margin-top:8px"><input class="in grow" id="tk" placeholder="EAAG..." autocomplete="off"><button class="btn pri" id="tkGo">Conectar</button></div></div>`;
      box.querySelector("#tk").focus();
      box.querySelector("#tkGo").onclick = async (e) => {
        e.currentTarget.disabled = true;
        try { await post("/api/integ/profile/token", { token: box.querySelector("#tk").value }); toast("Perfil conectado ✓ Agora ative as contas"); renderAds(); }
        catch (err) { toast(err.message); e.currentTarget.disabled = false; }
      };
    };
    body.querySelectorAll("[data-pf]").forEach((b) => b.onclick = (e) => {
      e.stopPropagation();
      const pid = b.dataset.pf;
      popMenu(b, [
        ["Atualizar contas", async () => { try { await post("/api/integ/profile/refresh", { pid }); toast("Contas atualizadas"); renderAds(); } catch (err) { toast(err.message); } }],
        ...(st.app_configured ? [["Reconectar", () => { location.href = `/api/meta/oauth/start?d=${d}`; }]] : []),
        ["Remover perfil", async () => { await post("/api/integ/profile/remove", { pid }); toast("Perfil removido"); renderAds(); }, "danger"],
      ]);
    });
    body.querySelectorAll(".u-ghead").forEach((h) => h.onclick = () => { const g = h.parentElement; g.classList.toggle("open"); g.classList.contains("open") ? openProfiles.add(g.dataset.g) : openProfiles.delete(g.dataset.g); });
    body.querySelectorAll("[data-use]").forEach((b) => b.onclick = async () => {
      b.disabled = true;
      try { await post("/api/integ/profile/use", { key: b.dataset.use }); toast("Perfil conectado ✓ — agora ligue as contas"); renderAds(); } catch (e) { toast(e.message); b.disabled = false; }
    });
    body.querySelectorAll("[data-acc]").forEach((sw) => sw.onclick = async () => {
      const on = !sw.classList.contains("on"); sw.classList.toggle("on", on);
      try { await post("/api/integ/account", { id: sw.dataset.acc, enabled: on }); toast(on ? "Conta ativada ✓ Puxando histórico…" : "Conta desativada"); renderAds(); } catch (e) { toast(e.message); sw.classList.toggle("on", !on); }
    });
    body.querySelectorAll("[data-all]").forEach((sw) => sw.onclick = async () => {
      const on = !sw.classList.contains("on"); sw.classList.toggle("on", on);
      try { await post("/api/integ/accounts-all", { pid: sw.dataset.all, enabled: on }); toast(on ? "Todas ativadas ✓" : "Todas desativadas"); renderAds(); } catch (e) { toast(e.message); }
    });
    const bfd = body.querySelector("#bfd");
    if (bfd) bfd.onchange = () => api("/api/meta/app", { method: "POST", body: { backfill_days: bfd.value } }).then(() => toast("Salvo ✓"));
    const cfs = body.querySelector("#cfSave");
    if (cfs) cfs.onclick = async () => { await post("/api/integ/filter", { campaign_filter: body.querySelector("#cf").value }); toast("Salvo ✓"); };
    if (st.importing) metaPoll = setTimeout(async () => { try { st = await api(`/api/integ?d=${d}`); if (integTab === "anuncios" && document.body.contains(body)) renderAds(); } catch {} }, 2500);
  }

  // ---------- WEBHOOKS ----------
  function showWebhookUrl(w) {
    modal(`<h2>${HOTMART_LOGO} ${esc(w.name)}</h2>
      <p class="desc">Na Hotmart: <b>Ferramentas › Webhook › Cadastrar Webhook</b>. Cole esta URL, escolha a versão <b>2.0.0</b>, marque <b>todos os produtos</b> e <b>todos os eventos</b> e salve.</p>
      ${copyBox(w.url)}
      <button class="btn pri" data-close style="margin-top:14px;width:100%">Pronto</button>`);
  }
  function renderWebhooks() {
    body.innerHTML = `<div class="ugrid"><div class="ucard">
      <div class="uhead"><b>Webhooks</b> <span class="muted">${I.radio}</span></div>
      <div class="ubody">
        <p class="ulabel">Adicione webhooks para se conectar com as plataformas de venda:</p>
        ${st.webhooks.map((w) => `<div class="u-item tall"><div class="grow">${HOTMART_LOGO}<b>${esc(w.name)}</b><small>Status: ${w.active ? "Ativado" : "Desativado"}${w.connected ? " · recebendo" : ""}</small></div><button class="kebab" data-wh="${w.wid}">⋮</button></div>`).join("")}
        <button class="ubtn" id="addWh">Adicionar Webhook</button>
        <p class="hint">Um webhook só na Hotmart já serve para <b>todas</b> as dashboards: cada venda vai para a dashboard da página de onde o cliente veio (pelo script de UTM dela). Não precisa criar outro a cada dashboard nova.</p>
      </div></div></div>`;
    body.querySelector("#addWh").onclick = () => modal(`<h2>Adicionar Webhook</h2>
      <label class="lb">Nome</label><input class="in" id="whName" placeholder="Ex.: Hotmart Amigurumi">
      <label class="lb">Plataforma</label><select class="in" id="whPlat"><option value="hotmart">Hotmart</option></select>
      <div class="row" style="margin-top:14px"><button class="btn pri grow" id="whSave">Salvar</button><button class="btn" data-close>Cancelar</button></div>`, (m, close) => {
      m.querySelector("#whName").focus();
      m.querySelector("#whSave").onclick = async () => {
        const before = new Set(st.webhooks.map((w) => w.wid));
        await post("/api/integ/webhook", { name: m.querySelector("#whName").value || "Hotmart" });
        close(); renderWebhooks();
        const w = st.webhooks.find((x) => !before.has(x.wid)); if (w) showWebhookUrl(w);
      };
    });
    body.querySelectorAll("[data-wh]").forEach((b) => b.onclick = (e) => {
      e.stopPropagation();
      const w = st.webhooks.find((x) => x.wid === b.dataset.wh);
      popMenu(b, [
        ["Ver URL do webhook", () => showWebhookUrl(w)],
        [w.active ? "Desativar webhook" : "Ativar webhook", async () => { await post("/api/integ/webhook", { wid: w.wid, active: !w.active }); renderWebhooks(); }],
        ["Editar nome", () => modal(`<h2>Editar webhook</h2><label class="lb">Nome</label><input class="in" id="whName" value="${esc(w.name)}"><div class="row" style="margin-top:14px"><button class="btn pri grow" id="whSave">Salvar</button><button class="btn" data-close>Cancelar</button></div>`, (m, close) => {
          m.querySelector("#whSave").onclick = async () => { await post("/api/integ/webhook", { wid: w.wid, name: m.querySelector("#whName").value }); close(); renderWebhooks(); };
        })],
        ["Deletar webhook", async () => { await post("/api/integ/webhook/delete", { wid: w.wid }); toast("Webhook deletado"); renderWebhooks(); }, "danger"],
      ]);
    });
  }

  // ---------- UTMs ----------
  function renderUtms() {
    body.innerHTML = `<div class="ugrid">
      <div class="ucard"><div class="uhead"><b>Códigos</b></div><div class="ubody">
        <div class="u-item"><span class="u-ic">${FB_ICON_BIG}</span><div class="grow"><b>Código de UTMs do Facebook</b><small>Copie o código para colocar nos anúncios do Facebook</small></div><button class="ubtn sm" id="seeFb">☰ Ver opções</button></div>
      </div></div>
      <div class="ucard"><div class="uhead"><b>Scripts</b></div><div class="ubody">
        <div class="u-item"><span class="u-ic">${I.doc}</span><div class="grow"><b>Script de UTMs</b><small>Use esse script nas suas PVs para capturar as UTMs</small></div><button class="ubtn sm" id="seeScript">☰ Ver opções</button></div>
      </div></div>
    </div>`;
    body.querySelector("#seeFb").onclick = () => modal(`<h2>Código de UTMs do Facebook</h2>
      <p class="desc">No Gerenciador de Anúncios, em cada anúncio, cole no campo <b>Parâmetros de URL</b>:</p>${copyBox(st.utm_code)}
      <button class="btn pri" data-close style="margin-top:14px;width:100%">Pronto</button>`);
    body.querySelector("#seeScript").onclick = () => modal(`<h2>Script de UTMs</h2>
      <p class="desc">Cole no <b>&lt;head&gt;</b> das suas páginas de venda (PVs):</p>${copyBox(st.utm_script)}
      <button class="btn pri" data-close style="margin-top:14px;width:100%">Pronto</button>`);
  }

  // ---------- PIXEL ----------
  function showPixelCode() {
    modal(`<h2>Código do pixel</h2>
      <p class="desc">Cole no <b>&lt;head&gt;</b> das suas páginas de venda. Ele carrega todos os pixels ativos desta dashboard (e já captura as UTMs). Tire da página o código antigo do pixel do Facebook.</p>${copyBox(st.pixel_code)}
      <button class="btn pri" data-close style="margin-top:14px;width:100%">Pronto</button>`);
  }
  function pixelDrawer(c) {
    c = c || { name: "", pixels: [{ id: "", token: "" }], ic: true, purchase: "approved", value: "sale", active: true };
    const rows = () => c.pixels.map((p, i) => `<div class="pxrow" data-i="${i}">
        <input class="in" data-k="id" value="${esc(p.id)}" placeholder="ID do pixel" inputmode="numeric">
        <input class="in" data-k="token" value="${esc(p.token)}" placeholder="Token da API de Conversões" autocomplete="off">
        <button class="btn sm ghost danger" data-rm="${i}">Remover</button></div>`).join("");
    modal(`<div class="drawer-head"><h2>${c.cid ? "Editar Pixel" : "Adicionar Pixel"}</h2><button class="btn icon ghost" data-close>✕</button></div>
      <label class="lb">Nome</label><input class="in" id="pxName" value="${esc(c.name)}" placeholder="Meu Pixel">
      <label class="lb">Tipo de Pixel</label><select class="in"><option>Meta (Facebook)</option></select>
      <h3 class="dsec">Pixels da Meta</h3>
      <div id="pxRows">${rows()}</div>
      <button class="btn sm" id="pxAdd">Adicionar +</button>
      <h3 class="dsec">Regra de Initiate Checkout</h3>
      <label class="lb">Envio de Initiate Checkout</label>
      <select class="in" id="pxIc"><option value="1" ${c.ic ? "selected" : ""}>Habilitado</option><option value="0" ${!c.ic ? "selected" : ""}>Desabilitado</option></select>
      <p class="hint">Dispara quando a pessoa clica no botão de compra (link da Hotmart).</p>
      <h3 class="dsec">Regra de Purchase</h3>
      <label class="lb">Configuração de envio</label>
      <select class="in" id="pxPur"><option value="approved" ${c.purchase === "approved" ? "selected" : ""}>Apenas vendas aprovadas</option><option value="all" ${c.purchase === "all" ? "selected" : ""}>Vendas pendentes e aprovadas</option><option value="off" ${c.purchase === "off" ? "selected" : ""}>Não enviar</option></select>
      <label class="lb">Valor do envio</label>
      <select class="in" id="pxVal"><option value="sale" ${c.value !== "commission" ? "selected" : ""}>Valor da venda</option><option value="commission" ${c.value === "commission" ? "selected" : ""}>Apenas comissão</option></select>
      <details class="adv"><summary>Código de teste (Gerenciador de Eventos)</summary><input class="in" id="pxTest" value="${esc(c.pixels[0]?.test || "")}" placeholder="TEST12345" style="margin-top:8px"></details>
      <button class="btn pri" id="pxSave" style="margin-top:16px;width:100%">Salvar Dados</button>`, (m, close) => {
      const sync = () => m.querySelectorAll(".pxrow").forEach((r) => { const i = +r.dataset.i; r.querySelectorAll("[data-k]").forEach((inp) => c.pixels[i][inp.dataset.k] = inp.value.trim()); });
      const bindRows = () => m.querySelectorAll("[data-rm]").forEach((b) => b.onclick = () => { sync(); c.pixels.splice(+b.dataset.rm, 1); m.querySelector("#pxRows").innerHTML = rows(); bindRows(); });
      bindRows();
      m.querySelector("#pxAdd").onclick = () => { sync(); c.pixels.push({ id: "", token: "" }); m.querySelector("#pxRows").innerHTML = rows(); bindRows(); };
      m.querySelector("#pxSave").onclick = async () => {
        sync();
        const test = m.querySelector("#pxTest").value.trim();
        const pixels = c.pixels.filter((p) => p.id).map((p) => ({ ...p, test }));
        if (!pixels.length || pixels.some((p) => !/^\d{6,}$/.test(p.id))) return toast("Coloque o ID do pixel (só números)");
        const isNew = !c.cid;
        try {
          await post("/api/integ/pixel", { cid: c.cid, name: m.querySelector("#pxName").value || "Meu Pixel", pixels, ic: m.querySelector("#pxIc").value === "1", purchase: m.querySelector("#pxPur").value, value: m.querySelector("#pxVal").value });
          close(); renderPixels(); toast("Pixel salvo ✓");
          if (isNew) showPixelCode();
        } catch (e) { toast(e.message); }
      };
    }, "drawer");
  }
  function renderPixels() {
    body.innerHTML = `<div class="ugrid"><div class="ucard">
      <div class="uhead"><b>Pixels</b></div>
      <div class="ubody">
        <p class="ulabel">Utilize Pixels para aumentar a inteligência das campanhas:</p>
        ${st.pixels.map((c) => `<div class="u-item tall"><div class="grow">
            <b>${esc(c.pixels.map((p) => p.id).join(", ") || "—")}</b>
            <small>Nome: ${esc(c.name || "Meu Pixel")}</small><small>Tipo: Meta</small>
            <small>Initiate Checkout: ${c.ic ? "Habilitado" : "Desabilitado"} · Purchase: ${c.purchase === "all" ? "pendentes e aprovadas" : c.purchase === "off" ? "não envia" : "apenas aprovadas"}</small>
            <small>Status: ${c.active !== false ? "Ativado" : "Desativado"}${c.pixels.some((p) => !p.has_token) ? ` · <span class="warn">falta o token da API</span>` : ""}</small>
          </div><button class="kebab" data-px="${c.cid}">⋮</button></div>`).join("")}
        <div class="row wrap"><button class="ubtn" id="addPx">Adicionar Pixel</button>${st.pixels.length ? `<button class="btn" id="seeCode">&lt;/&gt; Código do pixel</button>` : ""}</div>
      </div></div></div>`;
    body.querySelector("#addPx").onclick = () => pixelDrawer(null);
    const sc = body.querySelector("#seeCode"); if (sc) sc.onclick = showPixelCode;
    body.querySelectorAll("[data-px]").forEach((b) => b.onclick = (e) => {
      e.stopPropagation();
      const c = st.pixels.find((x) => x.cid === b.dataset.px);
      popMenu(b, [
        ["Copiar código do pixel", showPixelCode],
        [c.active !== false ? "Desativar Pixel" : "Ativar Pixel", async () => { await post("/api/integ/pixel", { cid: c.cid, active: c.active === false }); renderPixels(); }],
        ["Editar Dados", () => pixelDrawer(JSON.parse(JSON.stringify(c)))],
        ["Deletar Pixel", async () => { await post("/api/integ/pixel/delete", { cid: c.cid }); toast("Pixel deletado"); renderPixels(); }, "danger"],
      ]);
    });
  }

  render();
}
let metaPoll;

const FB_ICON_BIG = '<svg width="30" height="30" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#1877f2"/><path fill="#fff" d="M13.4 19.5v-6h2l.3-2.4h-2.3V9.6c0-.7.2-1.2 1.2-1.2h1.2V6.3c-.2 0-1-.1-1.8-.1-1.8 0-3 1.1-3 3.1v1.8H9v2.4h2v6z"/></svg>';
const FB_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.32l-.53 3.5h-2.8V24C19.62 23.1 24 18.1 24 12.07"/></svg>';

// Primeira vez: o botão "Conectar com Facebook" precisa de um app seu no Meta (é grátis e feito 1 vez só)
function fbSetupHtml(m, redirect) {
  return `<div class="setup-box">
    <b>Configuração única do botão (5 min)</b>
    <ol class="steps">
      <li>Abra <a href="https://developers.facebook.com/apps/creation/" target="_blank" rel="noopener">developers.facebook.com › Criar app</a>, escolha o caso de uso <b>“Outro”</b> e o tipo <b>“Empresa”</b>. Nome: UtmROI.</li>
      <li>No app, adicione o produto <b>“Login do Facebook para Empresas”</b>. Em <b>Configurações</b>, cole esta URL em “URIs de redirecionamento do OAuth válidos”:
        ${copyBox(redirect)}</li>
      <li>Em <b>Configurações › Criar configuração</b>: tipo “Token de acesso do usuário”, permissões <b>ads_read</b> e <b>business_management</b>. Copie o <b>ID da configuração</b>.</li>
      <li>Em <b>Configurações do app › Básico</b>, copie o <b>ID do app</b> e a <b>Chave secreta</b> e cole abaixo.</li>
    </ol>
    <label class="lb">ID do app</label><input class="in" id="appId" value="${esc(m.app_id || "")}" inputmode="numeric">
    <label class="lb">Chave secreta do app</label><input class="in" id="appSecret" autocomplete="off">
    <label class="lb">ID da configuração (Login para Empresas)</label><input class="in" id="cfgId" value="${esc(m.config_id || "")}" inputmode="numeric">
    <button class="btn pri" id="appSave" style="margin-top:12px;width:100%">Salvar e conectar com Facebook</button>
  </div>`;
}
function bindFbSetup(box, d) {
  bindCopies(box);
  box.querySelector("#appSave").onclick = async () => {
    const body = { app_id: box.querySelector("#appId").value, app_secret: box.querySelector("#appSecret").value, config_id: box.querySelector("#cfgId").value };
    if (!body.app_id || !body.app_secret) return toast("Preencha o ID do app e a chave secreta");
    try { await api("/api/meta/app", { method: "POST", body }); location.href = `/api/meta/oauth/start?d=${d}`; } catch (e) { toast(e.message); }
  };
}

async function enablePush() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error("No iPhone, instale o UtmROI na tela de início primeiro");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Permissão negada. Ative em Ajustes do iPhone › Notificações › UtmROI");
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const { publicKey } = await api("/api/push/key");
  const key = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/") + "==".slice(0, (4 - (publicKey.length % 4)) % 4)), (c) => c.charCodeAt(0));
  let sub = await reg.pushManager.getSubscription();
  if (sub) await sub.unsubscribe().catch(() => {});
  sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await api("/api/push/subscribe", { method: "POST", body: sub.toJSON() });
}

// ---------- roteador ----------
async function route() {
  clearInterval(refreshTimer);
  let me;
  try { me = await (await fetch("/api/me", { credentials: "same-origin" })).json(); } catch { $app.innerHTML = `<div class="empty">Sem conexão.</div>`; return; }
  if (!me.setup) return authView(true);
  if (!me.authed) return authView(false);
  await loadOps();
  const h = location.hash || "#/";
  if (h.startsWith("#/integracoes") || h.startsWith("#/operacoes")) return integrationsView();
  if (h.startsWith("#/campanhas")) return campView();
  if (h.startsWith("#/vendas")) return salesView();
  if (h.startsWith("#/config")) return configView();
  return dashView();
}
window.addEventListener("hashchange", route);
document.addEventListener("visibilitychange", () => { if (!document.hidden && (location.hash || "#/") === "#/") route(); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
route();
