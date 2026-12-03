// Frases das notificações. {v} = valor da venda, {l} = lucro, {g} = gasto, {p} = produto, {c} = campanha, {r} = ROAS
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const fill = (s, vars) => s.replace(/\{(\w)\}/g, (_, k) => (vars[k] ?? ""));

export const MSG = {
  approved: {
    title: [
      "💸 Venda aprovada! {v}",
      "🤑 Pix caiu! {v}",
      "🔔 Plim plim! {v}",
      "💰 Mais uma! {v}",
      "🚀 Venda aprovada {v}",
      "😮‍💨 Respira: venda de {v}",
    ],
    body: [
      "{p} · {c}",
      "Alguém confiou em você hoje. {p} · {c}",
      "O algoritmo tá do seu lado. {c}",
      "Dinheiro entrando enquanto você nem tá olhando. {c}",
      "Escala que é sucesso, patrão. {c}",
      "Mais um pro caixa. {p}",
    ],
  },
  firstOfDay: {
    title: ["☀️ Primeira venda do dia! {v}", "🥇 Abriu o caixa! {v}", "🎯 Desencantou! {v}"],
    body: ["O dia começou a pagar os boletos. {c}", "Agora vai! {p} · {c}", "Primeira de muitas, se Deus quiser. {c}"],
  },
  pending: {
    title: ["⏳ Pix gerado: {v}", "👀 Venda pendente: {v}", "🫣 Gerou o Pix… {v}"],
    body: [
      "Agora é rezar pra pagar. {p}",
      "Paga, paga, paga… 🙏 {c}",
      "Tá com o dedo no botão do banco. {p}",
      "Bora, amigo, falta só confirmar. {c}",
    ],
  },
  refunded: {
    title: ["💔 Reembolso: {v}", "😭 Pediram o dinheiro de volta: {v}", "🥲 Reembolso de {v}"],
    body: ["Faz parte do jogo. Bola pra frente. {p}", "Respira e segue o baile. {p}", "Não é você, é ele. {p}"],
  },
  chargeback: {
    title: ["🚨 Chargeback: {v}"],
    body: ["Bateu o chargeback em {p}. Vale dar uma olhada."],
  },
  profitPositive: {
    title: ["🟢 Saiu do vermelho!", "📈 Virou o jogo!", "✅ Tá no lucro!"],
    body: ["Lucro de hoje: {l}. Agora é só não estragar.", "Já pagou o tráfego e sobrou {l}.", "Lucro do dia em {l}. Bom demais."],
  },
  profitMilestone: {
    title: [
      "🤫 Deixa eu te contar uma putaria…",
      "😏 Psiu… vem cá",
      "🔥 Segura essa",
      "💅 Rico demais",
      "📢 Atenção, magnata",
      "🍾 Estoura o champanhe",
    ],
    body: [
      "Você lucrou {l} hoje.",
      "Lucro do dia já tá em {l}. Não conta pra ninguém.",
      "{l} de lucro hoje. Quem diria, hein?",
      "Já são {l} limpos hoje. ROAS {r}.",
      "{l} de lucro e o dia nem acabou.",
      "Lucro de {l}. Pode pedir o açaí grande.",
    ],
  },
  dailyProfit: {
    title: [
      "🤫 Deixa eu te contar uma putaria…",
      "🌙 Fechamento do dia",
      "😏 Resumo do dia, chefe",
      "📊 Bateu o ponto",
    ],
    body: [
      "Você lucrou {l} hoje. Gasto {g}, ROAS {r}.",
      "Hoje deu {l} de lucro. Dorme tranquilo.",
      "Lucro de {l} hoje (ROAS {r}). Amanhã tem mais.",
      "{l} no bolso hoje. Gastou {g} pra isso.",
    ],
  },
  dailyLoss: {
    title: ["🌧️ Fechamento do dia", "🫠 Resumo do dia", "😬 Hoje não foi…"],
    body: [
      "Prejuízo de {l} hoje (gasto {g}). Teste é teste, segue o jogo.",
      "Ficou {l} no vermelho. Amanhã a gente analisa as métricas.",
      "Hoje saiu {l}. Calma, faz parte da validação.",
    ],
  },
  dailyZero: {
    title: ["😴 Fechamento do dia"],
    body: ["Sem gasto e sem venda hoje. Dia de descanso?"],
  },
  spendAlert: {
    title: ["⚠️ Gastou {g} e nada de venda", "🔥 Queimando verba: {g}"],
    body: ["Já foram {g} hoje sem nenhuma venda aprovada. Dá uma olhada nas campanhas.", "Tá {g} gasto e zero vendas. Hora de analisar."],
  },
};

export function makeMessage(kind, vars) {
  const m = MSG[kind];
  return { title: fill(pick(m.title), vars).trim(), body: fill(pick(m.body), vars).replace(/\s·\s*$/, "").trim() };
}
