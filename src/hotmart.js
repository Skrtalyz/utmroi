// Lê o webhook da Hotmart (versão 2.0.0) e transforma em uma venda padronizada.
const EVENT_STATUS = {
  PURCHASE_APPROVED: "approved",
  PURCHASE_COMPLETE: "approved",
  PURCHASE_BILLET_PRINTED: "pending",
  PURCHASE_DELAYED: "pending",
  PURCHASE_PROTEST: "pending",
  PURCHASE_CANCELED: "canceled",
  PURCHASE_EXPIRED: "canceled",
  PURCHASE_REFUNDED: "refunded",
  PURCHASE_CHARGEBACK: "chargeback",
};
const STATUS_STATUS = {
  APPROVED: "approved", COMPLETE: "approved", COMPLETED: "approved",
  BILLET_PRINTED: "pending", WAITING_PAYMENT: "pending", DELAYED: "pending", PRINTED_BILLET: "pending", PROTESTED: "pending", UNDER_ANALISYS: "pending", UNDER_ANALYSIS: "pending", STARTED: "pending",
  CANCELED: "canceled", CANCELLED: "canceled", EXPIRED: "canceled", NO_FUNDS: "canceled", BLOCKED: "canceled",
  REFUNDED: "refunded", CHARGEBACK: "chargeback", DISPUTE: "chargeback",
};

export function parseHotmart(body) {
  const ev = String(body.event || "").toUpperCase();
  const d = body.data || {};
  const p = d.purchase || {};
  if (!p.transaction) return null; // ex.: abandono de carrinho, assinaturas — ignoramos
  const status = EVENT_STATUS[ev] || STATUS_STATUS[String(p.status || "").toUpperCase()] || "pending";
  const price = Number(p.price?.value ?? p.full_price?.value ?? 0) || 0;
  let net = price;
  const comms = Array.isArray(d.commissions) ? d.commissions : [];
  const prod = comms.find((c) => String(c.source || "").toUpperCase() === "PRODUCER");
  if (prod && Number(prod.value) > 0) net = Number(prod.value);
  const origin = p.origin || {};
  const buyer = d.buyer || {};
  const addr = buyer.address || {};
  return {
    transaction: String(p.transaction),
    event: ev,
    status,
    product: d.product?.name || "",
    product_id: String(d.product?.id ?? ""),
    offer: p.offer?.code || "",
    price,
    net,
    currency: p.price?.currency_value || "BRL",
    payment_type: p.payment?.type || "",
    buyer_name: buyer.name || "",
    buyer_email: buyer.email || "",
    buyer_phone: buyer.checkout_phone || buyer.phone || "",
    buyer_city: addr.city || "", buyer_state: addr.state || "", buyer_zip: addr.zipcode || "", buyer_country: addr.country_iso || addr.country || "",
    sck: origin.sck || "",
    src: origin.src || "",
    xcod: origin.xcod || "",
    order_ts: Number(p.order_date) || Number(body.creation_date) || Date.now(),
    approved_ts: Number(p.approved_date) || null,
    is_bump: !!p.order_bump?.is_order_bump,
  };
}
