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
  if (!OPS.length) return wrap;
  wrap.innerHTML = `<div class="dates opbar">${[["", "Todas"], ...OPS.map((o) => [o.id, o.name])].map(([k, l]) => `<button class="chip op ${S.op === k ? "on" : ""}" data-o="${k}">${esc(l)}</button>`).join("")}</div>`;
  wrap.querySelectorAll("[data-o]").forEach((b) => b.onclick = () => { S.op = b.dataset.o; localStorage.setItem("u_op", S.op); onChange(); });
  return wrap;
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
const NAV = [["#/", "Painel", "home"], ["#/campanhas", "Campanhas", "chart"], ["#/vendas", "Vendas", "cart"], ["#/operacoes", "Operações", "layers"], ["#/config", "Ajustes", "gear"]];
function shell(title, actionsHtml = "") {
  const cur = OPS.find((o) => o.id === S.op);
  if (cur && !/Opera|Ajustes/.test(title)) title = `${title} <span class="lbl">${esc(cur.name)}</span>`;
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
        <div class="top"><div class="brand"><span class="logo-mark">U</span></div><h1>${title}</h1>${actionsHtml}</div>
        <div id="view"></div>
      </main>
      <nav class="tabbar">${NAV.map(([k, l, i]) => `<a href="${k}" class="${on(k) ? "on" : ""}">${I[i]}${l}</a>`).join("")}</nav>
    </div>`;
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

// ---------- dashboard ----------
let refreshTimer;
async function dashView() {
  const view = shell("Painel", `<button class="btn icon ghost" id="rf" title="Atualizar">${I.refresh}</button>`);
  view.appendChild(opBar(dashView));
  view.appendChild(dateBar(dashView));
  const body = document.createElement("div");
  body.className = "stack";
  body.innerHTML = `<div class="card" style="height:180px"></div>`;
  view.appendChild(body);
  document.getElementById("rf").onclick = async (e) => {
    const b = e.currentTarget; b.classList.add("spin");
    try { const r = await api("/api/meta/sync", { method: "POST", body: { days: 1 } }); if (!r.ok && r.error) toast(r.error); } catch {}
    b.classList.remove("spin"); load();
  };
  async function load() {
    let d;
    try { d = await api(`/api/dash?from=${S.from}&to=${S.to}${opQ()}`); } catch { return; }
    renderDash(body, d);
  }
  await load();
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => { if ((location.hash || "#/") === "#/" && !document.hidden) load(); }, 60000);
}

function renderDash(el, d) {
  const k = d.kpis, f = d.funnel, m = d.meta;
  const warn = [];
  if (!d.configured.meta) warn.push(`Conecte o <a href="#/config">Meta Ads</a> para ver gastos e lucro.`);
  if (!d.configured.webhook) warn.push(`Ainda não chegou nenhum webhook da Hotmart. <a href="#/config">Ver como conectar</a>.`);
  if (!d.ops.length) warn.push(`Crie sua primeira <a href="#/operacoes">operação</a> (oferta) para pegar o script do site e configurar o pixel.`);
  if (!d.configured.push) warn.push(`Ative as <a href="#/config">notificações no iPhone</a> para saber de cada venda.`);
  const err = d.last_meta_error ? `<div class="alert bad">Erro no Meta Ads: ${esc(d.last_meta_error)}</div>` : "";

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
      ${kpi("CPC", brl(m.cpc), "#818cf8", `CTR ${pct(m.ctr, 2)}`)}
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
    <div class="updated">Meta Ads atualizado ${ago(d.last_meta_sync)} · atualiza sozinho a cada 15 min</div>`;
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
  ["cpc", "CPC", (r) => brl(r.cpc)],
  ["ctr", "CTR", (r) => pct(r.ctr, 2)],
  ["cpm", "CPM", (r) => brl(r.cpm)],
  ["impressions", "Impr.", (r) => int(r.impressions)],
  ["conv", "Conv.", (r) => pct(r.conv, 2)],
];
async function campView() {
  const view = shell("Campanhas");
  view.appendChild(opBar(campView));
  view.appendChild(dateBar(campView));
  const box = document.createElement("div");
  box.innerHTML = `<div class="tabs">${[["campaign", "Campanhas"], ["adset", "Conjuntos"], ["ad", "Anúncios"]].map(([k, l]) => `<button data-l="${k}" class="${S.level === k ? "on" : ""}">${l}</button>`).join("")}</div><div id="tb"><div class="card" style="height:200px"></div></div>`;
  view.appendChild(box);
  box.querySelectorAll(".tabs button").forEach((b) => b.onclick = () => { S.level = b.dataset.l; localStorage.setItem("u_level", S.level); campView(); });
  let d;
  try { d = await api(`/api/breakdown?level=${S.level}&from=${S.from}&to=${S.to}${opQ()}`); } catch { return; }
  const tb = box.querySelector("#tb");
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
      <p class="hint">Gasto, cliques, LPV, CTR, CPM: Meta Ads. Visitas e IC: script do UtmROI. Vendas: Hotmart. Toque no título da coluna para ordenar.</p>`;
    tb.querySelectorAll("th").forEach((th) => th.onclick = () => { const k = th.dataset.k; S.sort = { key: k, dir: S.sort.key === k ? -S.sort.dir : -1 }; draw(); });
  };
  draw();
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
      <div class="bd"><b>${esc(r.product || "—")}${r.is_test ? ' <span class="pill">teste</span>' : ""}</b><span>${esc(r.buyer_name || "")} · ${esc(r.payment_type || "")} · ${hhmm(r.ts)}</span><span>📣 ${esc(origin)}</span>${!S.op && r.op_name ? `<span>${esc(r.op_name)}</span>` : ""}</div>
      <div class="vl"><b>${brl(r.net)}</b><span class="pill ${r.status}">${label}</span>${r.is_test ? `<div><button class="btn sm ghost danger" data-del="${esc(r.transaction_id)}" style="margin-top:4px">apagar</button></div>` : ""}</div></div>`;
  }).join("");
  sl.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => { await api("/api/sales/delete", { method: "POST", body: { transaction: b.dataset.del } }); salesView(); });
}

// ---------- ajustes ----------
async function configView() {
  const view = shell("Ajustes");
  let s;
  try { s = await api("/api/settings"); } catch { return; }
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const pushSupported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const perm = "Notification" in window ? Notification.permission : "unsupported";
  const tog = (k, title, sub) => `<div class="toggle" data-t="${k}"><div class="tl">${title}${sub ? `<small>${sub}</small>` : ""}</div><div class="sw ${s[k] === "1" ? "on" : ""}"></div></div>`;
  const ok = (b, y = "conectado", n = "não configurado") => `<span class="st ${b ? "status-ok" : "status-no"}">${b ? "● " + y : "○ " + n}</span>`;

  view.innerHTML = `<div class="stack fade">
    <div class="card sec">
      <h2>${I.bell.replace("<svg", '<svg width="18" height="18"')} Notificações no celular ${ok(s.push_devices > 0, s.push_devices + " aparelho(s)", "desativadas")}</h2>
      ${isIOS && !standalone ? `<div class="alert" style="margin-top:10px">No iPhone, as notificações só funcionam com o UtmROI instalado como app:<ol class="steps"><li>Abra este site no <b>Safari</b></li><li>Toque em <b>Compartilhar</b> (quadrado com seta)</li><li>Toque em <b>Adicionar à Tela de Início</b></li><li>Abra o UtmROI <b>pelo ícone</b> e volte aqui</li></ol></div>` : ""}
      <div class="row wrap" style="margin-top:12px">
        <button class="btn pri" id="pushOn" ${!pushSupported ? "disabled" : ""}>${perm === "granted" ? "Reativar neste aparelho" : "Ativar notificações"}</button>
        <button class="btn" id="pushTest">Testar</button>
        <button class="btn" id="pushTest2">Testar venda</button>
      </div>
      ${!pushSupported ? `<p class="hint">Este navegador não suporta notificações push${isIOS ? " (instale na tela de início, iOS 16.4 ou mais novo)" : ""}.</p>` : ""}
      <div style="margin-top:10px">
        ${tog("notif_approved", "Venda aprovada", "Venda aprovada! | nome da operação · Valor: R$ X")}
        ${tog("notif_pending", "Pix gerado / venda pendente")}
        ${tog("notif_refund", "Reembolso e chargeback")}
        ${tog("notif_profit", "Metas de lucro", "Quando sai do vermelho e a cada meta (R$100, 250, 500, 1 mil…)")}
        ${tog("notif_summary", "Resumo do dia", "Lucro do dia com uma frase engraçada")}
      </div>
      <div class="row" style="margin-top:6px">
        <div class="grow"><label class="lb">Hora do resumo</label><select class="in" id="summary_hour">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${String(h) === s.summary_hour ? "selected" : ""}>${String(h).padStart(2, "0")}:00</option>`).join("")}</select></div>
        <div class="grow"><label class="lb">Alerta de gasto sem venda (R$)</label><input class="in" id="spend_alert" inputmode="decimal" value="${esc(s.spend_alert)}" placeholder="0 = desligado"></div>
      </div>
    </div>

    <div class="card sec">
      <h2>Meta Ads ${ok(s.has_meta_token && s.meta_accounts)}</h2>
      <p class="desc">Puxa gasto, impressões, cliques, CTR, CPC e LPV de cada anúncio a cada 15 min.</p>
      <label class="lb">Token de acesso (Marketing API)</label>
      <input class="in" id="meta_token" value="${esc(s.meta_token)}" placeholder="EAAG..." autocomplete="off">
      <p class="hint">Gere um token de longa duração (ou de usuário do sistema) com as permissões <b>ads_read</b> e <b>ads_management</b>. O passo a passo está no README do projeto.</p>
      <label class="lb">Contas de anúncio para sincronizar (todas as operações)</label>
      <div class="row"><input class="in grow" id="meta_accounts" value="${esc(s.meta_accounts)}" placeholder="act_123456789, act_987..."><button class="btn" id="findAcc">Buscar</button></div>
      <div id="accList" class="acclist"></div>
      <div class="row wrap" style="margin-top:12px">
        <button class="btn" id="sync1">Sincronizar agora</button>
        <button class="btn" id="sync30">Importar últimos 30 dias</button>
      </div>
      <p class="hint">Última sincronização: ${ago(s.last_meta_sync)}${s.last_meta_error ? ` · <span class="down">${esc(s.last_meta_error)}</span>` : ""}</p>
      <label class="lb">Parâmetros de URL dos anúncios (cole em “Parâmetros de URL” de cada anúncio)</label>
      <div class="copy"><code>${esc(UTM_TEMPLATE)}</code><button class="btn sm" data-copy="${esc(UTM_TEMPLATE)}">Copiar</button></div>
    </div>

    <div class="card sec">
      <h2>Ofertas, pixels e script do site</h2>
      <p class="desc">Cada oferta que você roda é uma <b>operação</b>, com nome (ex.: 🇵🇹), pixel, contas de anúncio e script próprios.</p>
      <a class="btn" href="#/operacoes" style="margin-top:8px">Abrir Operações (${s.ops})</a>
    </div>

    <div class="card sec">
      <h2>Hotmart ${ok(!!s.last_webhook, "recebendo vendas", "aguardando 1º webhook")}</h2>
      <p class="desc">Hotmart › Ferramentas › Webhook (API e notificações) › Cadastrar webhook. Versão <b>2.0.0</b>, marque todos os eventos de compra.</p>
      <label class="lb">URL do webhook</label>
      <div class="copy"><code>${esc(s.webhook_url)}</code><button class="btn sm" data-copy="${esc(s.webhook_url)}">Copiar</button></div>
      <label class="lb">Hottok</label>
      <input class="in" id="hottok" value="${esc(s.hottok)}" placeholder="Preenchido sozinho no primeiro webhook" autocomplete="off">
      <p class="hint">Último webhook: ${ago(s.last_webhook)}. O hottok protege a URL: vendas falsas sem ele são recusadas.</p>
      <div style="margin-top:8px">${tog("use_net", "Usar valor líquido (sua comissão)", "Desligado: usa o preço cheio pago pelo cliente")}</div>
      <label class="lb">Imposto sobre o faturamento (%)</label>
      <input class="in" id="tax_pct" inputmode="decimal" value="${esc(s.tax_pct)}" placeholder="0">
    </div>

    <div class="card sec">
      <h2>Conta</h2>
      <label class="lb">Nova senha</label>
      <input class="in" id="password" type="password" placeholder="Deixe vazio para não mudar" autocomplete="new-password">
      <div class="row wrap" style="margin-top:14px"><button class="btn pri grow" id="save">Salvar ajustes</button><button class="btn danger" id="logout">Sair</button></div>
    </div>
  </div>`;

  // toggles
  view.querySelectorAll(".toggle").forEach((t) => t.onclick = () => t.querySelector(".sw").classList.toggle("on"));
  view.querySelectorAll("[data-copy]").forEach((b) => b.onclick = () => copy(b.dataset.copy));

  const collect = () => {
    const body = {};
    for (const id of ["meta_token", "meta_accounts", "hottok", "tax_pct", "spend_alert", "summary_hour", "password"]) {
      const el = view.querySelector("#" + id); if (el) body[id] = el.value;
    }
    view.querySelectorAll(".toggle").forEach((t) => body[t.dataset.t] = t.querySelector(".sw").classList.contains("on") ? "1" : "0");
    if (!body.password) delete body.password;
    return body;
  };
  const save = async (silent) => { await api("/api/settings", { method: "POST", body: collect() }); if (!silent) toast("Salvo ✓"); };
  view.querySelector("#save").onclick = async () => { try { await save(); configView(); } catch (e) { toast(e.message); } };
  view.querySelector("#logout").onclick = async () => { await api("/api/logout"); route(); };

  view.querySelector("#findAcc").onclick = async () => {
    try {
      await save(true);
      const list = await api("/api/meta/accounts");
      const cur = view.querySelector("#meta_accounts").value.split(/[,\s]+/).filter(Boolean);
      view.querySelector("#accList").innerHTML = list.map((a) => `<label><input type="checkbox" value="act_${a.account_id}" ${cur.includes("act_" + a.account_id) ? "checked" : ""}> <span class="grow">${esc(a.name)}<br><small class="muted">act_${a.account_id} · ${a.currency} · ${esc(a.timezone_name || "")}</small></span></label>`).join("") || `<p class="hint">Nenhuma conta encontrada para esse token.</p>`;
      view.querySelectorAll("#accList input").forEach((c) => c.onchange = () => {
        view.querySelector("#meta_accounts").value = [...view.querySelectorAll("#accList input:checked")].map((x) => x.value).join(", ");
      });
    } catch (e) { toast(e.message); }
  };
  const sync = (days) => async (e) => {
    const b = e.currentTarget; b.disabled = true; const txt = b.textContent; b.textContent = "Sincronizando…";
    try { await save(true); const r = await api("/api/meta/sync", { method: "POST", body: { days } }); toast(r.ok ? `Pronto: ${r.rows} linhas importadas` : r.error); }
    catch (err) { toast(err.message); }
    b.disabled = false; b.textContent = txt;
  };
  view.querySelector("#sync1").onclick = sync(2);
  view.querySelector("#sync30").onclick = sync(30);

  view.querySelector("#pushOn").onclick = async () => {
    try { await save(true); await enablePush(); toast("Notificações ativadas 🔔"); configView(); } catch (e) { toast(e.message); }
  };
  view.querySelector("#pushTest").onclick = async () => {
    try { const r = await api("/api/push/test", { method: "POST", body: { kind: "profitMilestone" } }); toast(r.devices ? `Enviado para ${r.sent}/${r.devices} aparelho(s)` : "Nenhum aparelho com notificação ativa"); if (r.errors?.length) console.warn(r.errors); } catch (e) { toast(e.message); }
  };
  view.querySelector("#pushTest2").onclick = async () => {
    try { const r = await api("/api/push/test", { method: "POST", body: { kind: "approved", op: S.op || OPS[0]?.id || "" } }); toast(r.devices ? `Enviado para ${r.sent}/${r.devices} aparelho(s)` : "Nenhum aparelho com notificação ativa"); } catch (e) { toast(e.message); }
  };
}

// ---------- operações ----------
async function opsView(openId) {
  await loadOps();
  const view = shell("Operações", `<button class="btn sm pri" id="newOp">+ Nova operação</button>`);
  const synced = (await api("/api/settings").catch(() => ({}))).meta_accounts || "";
  const accList = ACCOUNTS.length ? ACCOUNTS : synced.split(/[,\s]+/).filter(Boolean).map((id) => ({ id, name: id }));
  const tog = (o, k, title, sub) => `<div class="toggle" data-t="${k}"><div class="tl">${title}${sub ? `<small>${sub}</small>` : ""}</div><div class="sw ${o[k] === "1" ? "on" : ""}"></div></div>`;
  const editor = (o) => {
    const accs = String(o.meta_accounts || "").split(/[,\s]+/).filter(Boolean);
    return `<div class="card sec op-card" data-id="${o.id || ""}">
      <div class="row"><input class="in grow op-name" data-f="name" value="${esc(o.name || "")}" placeholder="Nome com emoji, ex.: 🇵🇹 Portugal" maxlength="40" style="font-weight:700"></div>

      ${o.id ? `<label class="lb">1. Script do site (cole no &lt;head&gt; das páginas desta oferta)</label>
      <div class="copy"><code>${esc(o.script_tag)}</code><button class="btn sm" data-copy="${esc(o.script_tag)}">Copiar</button></div>` : `<p class="hint">Salve para gerar o script do site desta operação.</p>`}

      <label class="lb">2. Pixel do Facebook (ID — pode pôr mais de um, separado por vírgula)</label>
      <input class="in" data-f="pixel_ids" value="${esc(o.pixel_ids || "")}" placeholder="1234567890" inputmode="numeric">
      <label class="lb">Token da API de Conversões deste pixel</label>
      <input class="in" data-f="capi_token" value="${esc(o.capi_token || "")}" placeholder="Gerenciador de Eventos › Configurações › Gerar token" autocomplete="off">
      <label class="lb">Código de teste (só enquanto testa no Gerenciador de Eventos)</label>
      <input class="in" data-f="capi_test_code" value="${esc(o.capi_test_code || "")}" placeholder="TEST12345">
      <div style="margin-top:6px">
        ${tog(o, "capi_pageview", "PageView também pelo servidor", "Mesmo ID de evento do navegador: o Meta conta uma vez só")}
        ${tog(o, "capi_ic", "Mandar InitiateCheckout pro Meta no clique do botão", "Deixe DESLIGADO se o pixel já está no checkout da Hotmart (ela já manda IC). O UtmROI conta IC no painel de qualquer jeito.")}
        ${tog(o, "capi_purchase", "Mandar Purchase pelo servidor (só venda APROVADA)", "Só ligue se tirar o Purchase do pixel na Hotmart. Pix gerado e boleto nunca viram compra.")}
      </div>

      <label class="lb">3. Gastos desta operação — contas de anúncio</label>
      ${accList.length ? `<div class="acclist">${accList.map((a) => `<label><input type="checkbox" class="acc" value="${esc(a.id)}" ${accs.includes(a.id) ? "checked" : ""}> <span class="grow">${esc(a.name)}<br><small class="muted">${esc(a.id)}</small></span></label>`).join("")}</div>`
        : `<input class="in" data-f="meta_accounts" value="${esc(o.meta_accounts || "")}" placeholder="act_123..., ou conecte o Meta em Ajustes">`}
      <label class="lb">Filtro de campanhas (opcional)</label>
      <input class="in" data-f="campaign_filter" value="${esc(o.campaign_filter || "")}" placeholder="Ex.: [PT], amigurumi  (nome contém… separe por vírgula)">
      <p class="hint">Se duas ofertas usam a mesma conta, use o filtro: só entram no gasto as campanhas com esse texto no nome.</p>

      <label class="lb">4. Produtos da Hotmart desta operação</label>
      <input class="in" data-f="products" value="${esc(o.products || "")}" placeholder="ID ou nome do produto (separe por vírgula)">
      <p class="hint">Vendas que chegam sem passar pelo site (ex.: anúncio direto pro checkout) caem na operação pelo produto.</p>

      <div class="row wrap" style="margin-top:14px">
        <button class="btn pri grow op-save">Salvar</button>
        ${o.id ? `<button class="btn op-open">Ver painel</button><button class="btn danger op-del">Excluir</button>` : ""}
      </div>
    </div>`;
  };
  view.innerHTML = `<div class="stack fade">
    ${OPS.length ? "" : `<div class="alert">Crie uma operação para cada oferta que você roda (ex.: 🇵🇹 Amigurumi, 🇧🇷 Rotina). Cada uma tem seu pixel, seu script e seu painel.</div>`}
    ${OPS.map(editor).join("")}
    <div id="newBox"></div>
    <div class="card sec"><h2>Como instalar no site</h2>
      <ol class="steps">
        <li>Copie o <b>script</b> da operação e cole dentro do <b>&lt;head&gt;</b> de todas as páginas da oferta (página de vendas, obrigado etc.).</li>
        <li><b>Tire o pixel antigo do site</b> (o código do Facebook com fbq). O script do UtmROI já carrega o pixel. Se o site ainda tiver o pixel antigo, o UtmROI não dispara nada no Meta para não duplicar.</li>
        <li>No <b>checkout da Hotmart</b>, mantenha o pixel configurado do jeito que já está (ele manda InitiateCheckout e Purchase). Por isso IC e Purchase aqui vêm desligados.</li>
        <li>Nos anúncios, cole os <b>parâmetros de URL</b> (estão em Ajustes › Meta Ads).</li>
        <li>Teste: abra a página com <b>?utm_source=teste</b>, clique no botão de compra e confira se o link da Hotmart ganhou <b>sck=</b>. No Gerenciador de Eventos, use o código de teste para ver o PageView chegando.</li>
      </ol>
    </div>
  </div>`;

  const bind = (card) => {
    card.querySelectorAll(".toggle").forEach((t) => t.onclick = () => t.querySelector(".sw").classList.toggle("on"));
    card.querySelectorAll("[data-copy]").forEach((b) => b.onclick = () => copy(b.dataset.copy));
    card.querySelector(".op-save").onclick = async () => {
      const body = { id: card.dataset.id || undefined };
      card.querySelectorAll("[data-f]").forEach((el) => body[el.dataset.f] = el.value);
      card.querySelectorAll(".toggle").forEach((t) => body[t.dataset.t] = t.querySelector(".sw").classList.contains("on") ? "1" : "0");
      if (card.querySelector(".acc")) body.meta_accounts = [...card.querySelectorAll(".acc:checked")].map((x) => x.value).join(", ");
      if (!body.name) return toast("Dê um nome para a operação");
      try { const o = await api("/api/ops", { method: "POST", body }); toast("Operação salva ✓"); opsView(o.id); } catch (e) { toast(e.message); }
    };
    const del = card.querySelector(".op-del");
    if (del) del.onclick = async () => {
      if (del.dataset.sure !== "1") { del.dataset.sure = "1"; del.textContent = "Toque de novo p/ excluir"; return; }
      await api("/api/ops/delete", { method: "POST", body: { id: card.dataset.id } }); toast("Operação excluída"); opsView();
    };
    const open = card.querySelector(".op-open");
    if (open) open.onclick = () => { S.op = card.dataset.id; localStorage.setItem("u_op", S.op); location.hash = "#/"; };
  };
  view.querySelectorAll(".op-card").forEach(bind);
  document.getElementById("newOp").onclick = () => {
    const box = document.getElementById("newBox");
    if (box.innerHTML) return;
    box.innerHTML = editor({ name: "", capi_pageview: "1", capi_ic: "0", capi_purchase: "0" });
    bind(box.firstElementChild);
    box.querySelector(".op-name").focus();
    box.scrollIntoView({ behavior: "smooth" });
  };
  if (!OPS.length) document.getElementById("newOp").click();
  if (openId) view.querySelector(`[data-id="${openId}"]`)?.scrollIntoView({ block: "start" });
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
  if (h.startsWith("#/operacoes")) return opsView();
  if (h.startsWith("#/campanhas")) return campView();
  if (h.startsWith("#/vendas")) return salesView();
  if (h.startsWith("#/config")) return configView();
  return dashView();
}
window.addEventListener("hashchange", route);
document.addEventListener("visibilitychange", () => { if (!document.hidden && (location.hash || "#/") === "#/") route(); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
route();
