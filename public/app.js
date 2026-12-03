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
  if (!d.configured.meta) warn.push(`Conecte o <a href="#/integracoes">Meta Ads</a> para ver gastos e lucro.`);
  if (!d.ops.length) warn.push(`Adicione seu <a href="#/integracoes">pixel</a> e cole os códigos na página.`);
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

// ---------- integrações (cada dashboard tem as suas, igual à Utmify) ----------
async function integrationsView() {
  await loadOps();
  const hq = new URLSearchParams(location.hash.split("?")[1] || "");
  if (hq.get("d") && OPS.find((o) => o.id === hq.get("d"))) { S.op = hq.get("d"); localStorage.setItem("u_op", S.op); }
  if (!S.op || !OPS.find((o) => o.id === S.op)) { S.op = OPS[0]?.id || ""; localStorage.setItem("u_op", S.op); }
  const op = OPS.find((o) => o.id === S.op);
  const view = shell("Integrações");
  if (!op) { view.innerHTML = `<div class="card empty">Crie uma dashboard primeiro.</div>`; return; }

  // seletor de dashboard (sem "Todas": integração é sempre de uma dashboard)
  const bar = document.createElement("div");
  bar.innerHTML = `<div class="dates opbar">${OPS.map((o) => `<button class="chip op ${S.op === o.id ? "on" : ""}" data-o="${o.id}">${esc(o.name)}</button>`).join("")}<button class="chip newdash" id="newDash">+ Nova dashboard</button></div>
    <p class="hint" style="margin:-4px 0 12px">Configurando as integrações de <b>${esc(op.name)}</b>. Cada dashboard tem as suas.</p>`;
  bar.querySelectorAll("[data-o]").forEach((b) => b.onclick = () => { S.op = b.dataset.o; localStorage.setItem("u_op", S.op); integrationsView(); });
  bar.querySelector("#newDash").onclick = () => dashModal(null, integrationsView);
  view.appendChild(bar);

  const px = op.pixels || [];
  const box = document.createElement("div");
  box.className = "stack fade";
  box.innerHTML = `
    <div class="card sec">
      <h2><span class="stepn">1</span> Hotmart ${statusPill(op.sales_count > 0, op.sales_count + " venda(s) recebida(s)", "aguardando 1ª venda")}</h2>
      <p class="desc">Na Hotmart (da conta desta oferta): <b>Ferramentas › Webhook › Cadastrar webhook</b>, versão 2.0.0, todos os eventos, com esta URL:</p>
      ${copyBox(op.webhook_url)}
      <p class="hint">As vendas que chegarem por esta URL caem direto nesta dashboard.</p>
    </div>

    <div class="card sec">
      <h2><span class="stepn">2</span> Código da página</h2>
      <p class="desc">Cole <b>só este código</b> no <b>&lt;head&gt;</b> das páginas desta oferta. ${px.length ? "Ele faz o rastreio de UTM <b>e</b> carrega o seu pixel do Meta." : "Ele faz o rastreio de UTM. Quando você adicionar um pixel (passo 3), este código muda: troque na página pelo novo."}</p>
      ${copyBox(px.length ? op.pixel_tag : op.utm_tag)}
      ${px.length ? `<p class="hint">Já tinha colado o código antigo (u.js)? Pode trocar por este. Se os dois ficarem na página, tudo bem: nada é contado em dobro.</p>` : ""}
      <label class="lb">Parâmetros de URL (cole em cada anúncio, no campo “Parâmetros de URL”)</label>
      ${copyBox(UTM_TEMPLATE)}
    </div>

    <div class="card sec">
      <h2><span class="stepn">3</span> Pixels do Meta ${statusPill(px.length > 0, px.length + " pixel(s)", "nenhum pixel")}</h2>
      <p class="desc">Cadastre o pixel (ID + token). Pronto: o UtmROI manda pro Meta o <b>PageView</b>, o <b>InitiateCheckout</b> no clique do botão e o <b>Purchase</b> quando a venda é aprovada (pelo navegador e pelo servidor, sem duplicar). Igual à Utmify: tire da página e do checkout da Hotmart qualquer outro pixel desse mesmo ID.</p>
      <div class="acc-list" style="margin-top:10px">${px.map((p, i) => `<div class="acc-row on"><div class="grow" style="min-width:0"><div class="acc-name">${esc(p.name || "Pixel")} · ${esc(p.id)}</div>
        <small class="muted">${p.has_token ? "API de Conversões ✓" : "sem token da API de Conversões"}${p.test ? " · código de teste ativo" : ""}</small></div>
        <button class="btn sm" data-edit="${i}">Editar</button></div>`).join("")}</div>
      <div id="pxForm"></div>
      <button class="btn pri" id="addPx" style="margin-top:12px">+ Adicionar pixel</button>
      <details class="adv"><summary>Eventos enviados ao Meta (avançado)</summary>
        ${togHtml(op, "capi_ic", "InitiateCheckout no clique do botão de compra", "Ligado (padrão)")}
        ${togHtml(op, "capi_purchase", "Purchase quando a venda é aprovada", "Ligado (padrão). Pix gerado e boleto nunca contam como compra.")}
        <button class="btn sm" id="evSave" style="margin-top:8px">Salvar</button>
      </details>
    </div>

    <div class="card sec" id="metaBox"><h2><span class="stepn">4</span> Meta Ads</h2><p class="desc">Carregando…</p></div>`;
  view.appendChild(box);
  bindCopies(box);
  bindToggles(box.querySelector("details.adv"));

  const savePixels = async (list) => {
    await api("/api/ops", { method: "POST", body: { id: op.id, pixels: list } });
    toast("Pixels salvos ✓"); integrationsView();
  };
  const form = box.querySelector("#pxForm");
  const openForm = (idx) => {
    const p = idx == null ? {} : px[idx];
    box.querySelector("#addPx").style.display = "none";
    form.innerHTML = `<div class="setup-box">
      <b>${idx == null ? "Adicionar pixel" : "Editar pixel"}</b>
      <label class="lb">Nome (opcional)</label><input class="in" id="pName" value="${esc(p.name || "")}" placeholder="Ex.: Pixel Portugal">
      <label class="lb">ID do pixel</label><input class="in" id="pId" value="${esc(p.id || "")}" placeholder="Ex.: 1234567890123456" inputmode="numeric">
      <label class="lb">Token da API de Conversões</label><input class="in" id="pTk" value="${esc(p.token || "")}" placeholder="Gerenciador de Eventos › seu pixel › Configurações › Gerar token" autocomplete="off">
      <label class="lb">Código de teste (opcional, só enquanto testa)</label><input class="in" id="pTest" value="${esc(p.test || "")}" placeholder="TEST12345">
      <div class="row wrap" style="margin-top:12px"><button class="btn pri grow" id="pSave">Salvar pixel</button><button class="btn" id="pCancel">Cancelar</button>${idx != null ? `<button class="btn danger" id="pDel">Remover</button>` : ""}</div>
    </div>`;
    const list = px.map((x) => ({ id: x.id, name: x.name, token: x.token, test: x.test }));
    form.querySelector("#pCancel").onclick = () => { form.innerHTML = ""; box.querySelector("#addPx").style.display = ""; };
    form.querySelector("#pSave").onclick = () => {
      const item = { id: form.querySelector("#pId").value.trim(), name: form.querySelector("#pName").value.trim(), token: form.querySelector("#pTk").value.trim(), test: form.querySelector("#pTest").value.trim() };
      if (!/^\d{6,}$/.test(item.id)) return toast("Coloque o ID do pixel (só números)");
      if (idx == null) list.push(item); else list[idx] = item;
      savePixels(list).catch((e) => toast(e.message));
    };
    const del = form.querySelector("#pDel");
    if (del) del.onclick = () => { list.splice(idx, 1); savePixels(list).catch((e) => toast(e.message)); };
    form.querySelector("#pId").focus();
  };
  box.querySelector("#addPx").onclick = () => openForm(null);
  box.querySelectorAll("[data-edit]").forEach((b) => b.onclick = () => openForm(Number(b.dataset.edit)));
  box.querySelector("#evSave").onclick = async () => {
    const body = { id: op.id };
    box.querySelectorAll("details.adv .toggle").forEach((t) => body[t.dataset.t] = t.querySelector(".sw").classList.contains("on") ? "1" : "0");
    try { await api("/api/ops", { method: "POST", body }); toast("Salvo ✓"); } catch (e) { toast(e.message); }
  };

  renderMeta(box.querySelector("#metaBox"), op.id);
}

// ---------- conexão com o Meta (por dashboard, igual à Utmify) ----------
let metaPoll;
const ACC_STATUS = { 1: ["Ativa", "approved"], 2: ["Desativada", "refunded"], 3: ["Pagamento pendente", "pending"], 7: ["Em análise", "pending"], 9: ["Período de carência", "pending"], 100: ["Encerrada", "canceled"], 101: ["Encerrada", "canceled"] };
async function renderMeta(box, d) {
  clearTimeout(metaPoll);
  let m;
  try { m = await api(`/api/meta/state?d=${d}`); } catch { return; }
  if (!document.body.contains(box)) return;
  const redirect = `${location.origin}/api/meta/oauth/callback`;
  const q = new URLSearchParams(location.hash.split("?")[1] || "");
  if (q.get("meta") === "ok") { toast("Facebook conectado ✓ Agora ligue as contas"); history.replaceState(null, "", "#/integracoes"); }
  if (q.get("meta") === "erro") { toast("Não deu certo conectar. Tente de novo."); history.replaceState(null, "", "#/integracoes"); }
  const post = (path, body = {}) => api(path, { method: "POST", body: { d, ...body } });
  const startUrl = `/api/meta/oauth/start?d=${d}`;

  const expTxt = m.expires_at ? (() => { const n = Math.round((m.expires_at - Date.now()) / 86400000); return n <= 0 ? `<span class="down">conexão expirou</span>` : n <= 7 ? `<span class="warn">expira em ${n} dia(s)</span>` : `expira em ${n} dias`; })() : "conexão permanente";

  const accRow = (a) => {
    const [stl, stc] = ACC_STATUS[a.status] || ["—", "canceled"];
    let info = "";
    if (a.enabled && a.imp && a.imp.state === "importing") {
      const p = Math.round((a.imp.done / Math.max(1, a.imp.total)) * 100);
      info = `<div class="imp"><div class="goal-bar"><i style="width:${p}%"></i></div><small>Puxando histórico… ${p}% · ${int(a.imp.rows)} linhas</small></div>`;
    } else if (a.enabled && a.stats) {
      info = `<small class="muted">✓ ${int(a.stats.n)} linhas desde ${a.stats.first.split("-").reverse().join("/")} · gasto ${brl(a.stats.spend)}</small>`;
    } else if (a.enabled && a.imp && a.imp.state === "error") {
      info = `<small class="down">Erro: ${esc(a.imp.error || "")}</small>`;
    } else if (a.enabled) info = `<small class="muted">✓ ligada · sem gastos no período importado</small>`;
    return `<div class="acc-row ${a.enabled ? "on" : ""}" data-id="${esc(a.id)}">
      <div class="grow" style="min-width:0">
        <div class="acc-name">${esc(a.name)}</div>
        <small class="muted">${esc(a.id)}${a.currency ? " · " + esc(a.currency) : ""}${a.business ? " · " + esc(a.business) : ""}</small>
        <div><span class="pill ${stc}">${stl}</span>${a.in_other ? ` <span class="pill">também em ${esc(a.in_other)}</span>` : ""}</div>
        ${info}
      </div>
      <div class="sw ${a.enabled ? "on" : ""}" role="switch" aria-checked="${a.enabled}"></div>
    </div>`;
  };

  if (!m.connected) {
    box.innerHTML = `<h2><span class="stepn">4</span> Meta Ads ${statusPill(false, "", "não conectado")}</h2>
      <p class="desc">Conecte o Facebook que tem as contas de anúncio desta oferta.</p>
      ${m.app_configured ? `<a class="btn fb" href="${startUrl}">${FB_ICON} Conectar com Facebook</a>` : `<button class="btn fb" id="fbSetup">${FB_ICON} Conectar com Facebook</button>`}
      <div id="fbSetupBox"></div>
      <details class="adv"><summary>Ou conectar colando um token</summary>
        <p class="hint">business.facebook.com › Configurações › Usuários do sistema › Gerar token (permissão <b>ads_read</b>). Esse tipo de token não expira.</p>
        <div class="row" style="margin-top:8px"><input class="in grow" id="tk" placeholder="EAAG..." autocomplete="off"><button class="btn pri" id="tkGo">Conectar</button></div>
      </details>`;
    const setupBtn = box.querySelector("#fbSetup");
    if (setupBtn) setupBtn.onclick = () => { box.querySelector("#fbSetupBox").innerHTML = fbSetupHtml(m, redirect); bindFbSetup(box, d); setupBtn.style.display = "none"; };
    box.querySelector("#tkGo").onclick = async (e) => {
      e.currentTarget.disabled = true;
      try { await post("/api/meta/token", { token: box.querySelector("#tk").value }); toast("Conectado ✓ Agora ligue as contas"); renderMeta(box, d); }
      catch (err) { toast(err.message); e.currentTarget.disabled = false; }
    };
    return;
  }

  box.innerHTML = `<h2><span class="stepn">4</span> Meta Ads ${statusPill(true, "conectado", "")}</h2>
    <div class="fb-user"><span class="fb-av">${FB_ICON}</span><div class="grow"><b>${esc(m.user_name || "Facebook")}</b><br><small class="muted">${expTxt}</small></div>
      ${m.app_configured ? `<a class="btn sm" href="${startUrl}">Reconectar</a>` : ""}<button class="btn sm ghost danger" id="fbOut">Desconectar</button></div>
    <div class="row" style="margin:14px 0 6px"><b class="grow">Contas de anúncio (${m.accounts.length})</b>
      <button class="btn sm" id="accRefresh">${I.refresh.replace("<svg", '<svg width="15" height="15"')} Atualizar lista</button></div>
    <p class="hint" style="margin-top:0">Ligue as contas que esta dashboard usa. Ao ligar, o UtmROI puxa o histórico de campanhas, gastos e métricas.</p>
    <div class="acc-list">${m.accounts.map(accRow).join("") || `<p class="hint">Nenhuma conta de anúncio encontrada nesse Facebook.</p>`}</div>
    <details class="adv"><summary>Usar só algumas campanhas destas contas</summary>
      <p class="hint">Se esta conta também roda outra oferta, coloque um texto que aparece no nome das campanhas desta dashboard (separe por vírgula).</p>
      <div class="row" style="margin-top:8px"><input class="in grow" id="cf" value="${esc(m.campaign_filter)}" placeholder="Ex.: [PT], amigurumi"><button class="btn" id="cfSave">Salvar</button></div>
    </details>
    <div class="row" style="margin-top:12px"><label class="lb" style="margin:0" for="bfd">Histórico ao ligar uma conta</label><span class="grow"></span>
      <select class="in" id="bfd" style="width:auto">${[[90, "3 meses"], [180, "6 meses"], [365, "1 ano"], [730, "2 anos"]].map(([v, l]) => `<option value="${v}" ${m.backfill_days === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
    <p class="hint">Depois disso, tudo se atualiza sozinho a cada 15 min · última atualização ${ago(m.last_sync)}${m.last_error ? ` · <span class="down">${esc(m.last_error)}</span>` : ""}</p>`;

  box.querySelectorAll(".acc-row").forEach((row) => {
    const sw = row.querySelector(".sw");
    sw.onclick = async () => {
      const on = !sw.classList.contains("on");
      sw.classList.toggle("on", on);
      try { await post("/api/meta/toggle", { id: row.dataset.id, enabled: on }); toast(on ? "Conta ligada ✓ Puxando histórico…" : "Conta desligada"); renderMeta(box, d); }
      catch (e) { toast(e.message); sw.classList.toggle("on", !on); }
    };
  });
  box.querySelector("#accRefresh").onclick = async () => { try { await post("/api/meta/refresh"); renderMeta(box, d); toast("Lista atualizada"); } catch (e) { toast(e.message); } };
  box.querySelector("#fbOut").onclick = async (e) => {
    const b = e.currentTarget;
    if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Toque de novo"; return; }
    await post("/api/meta/disconnect"); renderMeta(box, d);
  };
  box.querySelector("#cfSave").onclick = async () => { await post("/api/meta/filter", { campaign_filter: box.querySelector("#cf").value }); toast("Salvo ✓"); };
  box.querySelector("#bfd").onchange = (e) => api("/api/meta/app", { method: "POST", body: { backfill_days: e.target.value } }).then(() => toast("Salvo ✓"));
  if (m.importing) metaPoll = setTimeout(() => renderMeta(box, d), 2500);
}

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
