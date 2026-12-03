// Gera o script de rastreamento (/t.js) que vai no <head> do seu site.
// Faz 3 coisas: guarda as UTMs do visitante, coloca o ID dele nos links da Hotmart (sck/xcod)
// e, se você cadastrou um pixel, dispara PageView/InitiateCheckout no navegador + API de Conversões.
export function trackerScript(origin, pixelIds, opId = "", opts = {}) {
  const cfg = JSON.stringify({ o: origin, px: pixelIds, op: opId, ic: !!opts.ic });
  return `/* UtmROI tracker */
(function(){
  if (window.__utmroi) return; window.__utmroi = 1;
  var C = ${cfg};
  var UTM = ["utm_source","utm_medium","utm_campaign","utm_content","utm_term","utm_id","fbclid","src"];
  var CHECKOUT = /(^|\\.)(pay\\.hotmart\\.com|go\\.hotmart\\.com|hotmart\\.com)$/i;
  function ls(k, v){ try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch(e){ return null; } }
  function ck(n){ var m = document.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]*)")); return m ? decodeURIComponent(m[1]) : ""; }
  function setck(n, v){ try { document.cookie = n + "=" + encodeURIComponent(v) + "; path=/; max-age=" + (90*86400) + "; SameSite=Lax"; } catch(e){} }
  function rid(n){ var s = "", a = "abcdefghijklmnopqrstuvwxyz0123456789"; var r = (window.crypto && crypto.getRandomValues) ? crypto.getRandomValues(new Uint8Array(n)) : null; for (var i=0;i<n;i++) s += a[(r ? r[i] : Math.floor(Math.random()*256)) % 36]; return s; }

  var vid = ls("utmroi_vid") || ck("utmroi_vid");
  if (!vid) vid = "u" + rid(11);
  ls("utmroi_vid", vid); setck("utmroi_vid", vid);

  var qs = new URLSearchParams(location.search), fresh = {}, has = false;
  UTM.forEach(function(k){ var v = qs.get(k); if (v) { fresh[k] = v; has = true; } });
  var utm = {};
  if (has) { utm = fresh; ls("utmroi_utm", JSON.stringify(fresh)); }
  else { try { utm = JSON.parse(ls("utmroi_utm") || "{}"); } catch(e){ utm = {}; } }

  var fbc = ck("_fbc");
  if (!fbc && utm.fbclid) { fbc = "fb.1." + Date.now() + "." + utm.fbclid; setck("_fbc", fbc); }

  // Pixel do Facebook (opcional). Se o site JÁ tem um pixel próprio, não disparamos nada no Meta (evita duplicar).
  var EXT = !!window.fbq;
  if (EXT) C.px = [];
  if (C.px && C.px.length) {
    {
      !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version="2.0";n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,"script","https://connect.facebook.net/en_US/fbevents.js");
    }
    C.px.forEach(function(id){ fbq("init", id, { external_id: vid }); });
  }

  function send(type, eid, extra){
    var body = JSON.stringify({ t: type, o: C.op, ext: EXT ? 1 : 0, v: vid, e: eid, u: utm, p: location.pathname, url: location.href.split("#")[0], r: document.referrer, fbp: ck("_fbp"), fbc: fbc || ck("_fbc"), x: extra || null });
    try { if (navigator.sendBeacon && navigator.sendBeacon(C.o + "/api/collect", body)) return; } catch(e){}
    try { fetch(C.o + "/api/collect", { method: "POST", body: body, keepalive: true, mode: "no-cors" }); } catch(e){}
  }
  function track(type, fbName){
    var eid = type + "." + vid + "." + Date.now();
    var toMeta = C.px && C.px.length && window.fbq && (type === "pv" || C.ic);
    if (toMeta) fbq("track", fbName, {}, { eventID: eid });
    else eid = ""; // sem evento no navegador = sem evento no servidor
    // espera um pouco para o cookie _fbp existir antes de mandar pro servidor
    setTimeout(function(){ send(type, eid); }, type === "pv" ? 900 : 0);
  }

  function isCheckout(href){ try { var u = new URL(href, location.href); return CHECKOUT.test(u.hostname); } catch(e){ return false; } }
  function decorateUrl(href){
    try {
      var u = new URL(href, location.href);
      u.searchParams.set("sck", vid); u.searchParams.set("xcod", vid);
      ["utm_source","utm_medium","utm_campaign","utm_content","utm_term"].forEach(function(k){ if (utm[k] && !u.searchParams.get(k)) u.searchParams.set(k, utm[k]); });
      return u.toString();
    } catch(e){ return href; }
  }
  function decorateAll(){
    var as = document.getElementsByTagName("a");
    for (var i=0;i<as.length;i++){ var a = as[i]; if ((a.hasAttribute("data-utmroi-checkout") || isCheckout(a.href)) && a.getAttribute("data-utmroi") !== vid) { a.href = decorateUrl(a.href); a.setAttribute("data-utmroi", vid); } }
  }

  var lastIc = 0;
  function ic(){ var n = Date.now(); if (n - lastIc < 3000) return; lastIc = n; track("ic", "InitiateCheckout"); }
  document.addEventListener("click", function(ev){
    var el = ev.target && ev.target.closest ? ev.target.closest("a,[data-utmroi-ic]") : null;
    if (!el) return;
    if (el.hasAttribute("data-utmroi-ic") || el.hasAttribute("data-utmroi-checkout") || (el.href && isCheckout(el.href))) {
      if (el.href) el.href = decorateUrl(el.href);
      ic();
    }
  }, true);

  window.UtmROI = { vid: vid, utm: utm, ic: ic, checkoutUrl: decorateUrl, go: function(url){ ic(); setTimeout(function(){ location.href = decorateUrl(url); }, 150); } };

  track("pv", "PageView");
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", decorateAll); else decorateAll();
  setInterval(decorateAll, 1000);
})();
`;
}
