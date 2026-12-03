# UtmROI

Seu rastreador pessoal de vendas e anúncios. Junta os dados da **Hotmart** e do **Meta Ads** e mostra o lucro real de cada campanha, conjunto e anúncio. Manda notificação no celular a cada venda.

Roda grátis na Cloudflare (Workers + Durable Objects com SQLite). Não tem mensalidade nem banco de dados pra criar.

## O que ele faz

- **Painel**: lucro, faturamento, gasto, ROAS, ROI, CPA, ticket médio, pendentes e reembolsos, com filtro de data.
- **Funil**: cliques no link → visitas na página → checkout (IC) → vendas iniciadas → vendas aprovadas, com a taxa de cada etapa.
- **Métricas do gerenciador**: CPC, CTR, CPM, impressões, LPV e connect rate, por campanha, conjunto e anúncio.
- **Vendas**: lista com status e o anúncio que trouxe cada venda.
- **Pixel + API de Conversões**: PageView, InitiateCheckout e Purchase pelo navegador e pelo servidor, com deduplicação.
- **Notificações no iPhone**: venda aprovada, Pix gerado, reembolso, metas de lucro e resumo do dia com frase engraçada.

---

## 1. Publicar na Cloudflare (uma vez só)

1. Entre em **dash.cloudflare.com** › **Workers e Pages** › **Criar** › **Importar um repositório**.
2. Conecte o GitHub e escolha o repositório **utmroi**.
3. Deixe tudo como está (o `wrangler.toml` já configura tudo) e clique em **Implantar**.
4. No fim, a Cloudflare mostra o endereço do seu painel, algo como `https://utmroi.SEU-USUARIO.workers.dev`.

Cada vez que algo mudar no GitHub, a Cloudflare publica a nova versão sozinha.

> Opcional: em **Configurações › Domínios e rotas** você pode usar um subdomínio seu (ex.: `painel.seudominio.com`).

## 2. Primeiro acesso

Abra o endereço do painel, crie sua senha e você cai direto em **Ajustes**.

## 3. Instalar no iPhone e ativar notificações

1. Abra o endereço do painel no **Safari**.
2. Toque em **Compartilhar** › **Adicionar à Tela de Início**.
3. Abra o UtmROI **pelo ícone** (é obrigatório no iPhone, iOS 16.4 ou mais novo).
4. Vá em **Ajustes** › **Ativar notificações** › **Permitir**.
5. Toque em **Testar**. A notificação deve chegar na hora.

## 4. Conectar o Meta Ads (gastos e métricas)

Você precisa de um **token de acesso** com permissão `ads_read`.

**Jeito mais estável (token que não expira):**
1. **business.facebook.com** › Configurações do negócio › **Usuários › Usuários do sistema** › Adicionar (função: Administrador).
2. Em **Atribuir ativos**, dê acesso à sua conta de anúncios.
3. Clique em **Gerar token**, escolha um app (crie um em developers.facebook.com se não tiver, tipo "Empresa"), marque `ads_read` e `ads_management`, e gere.

**Jeito rápido (dura 60 dias):** developers.facebook.com › Ferramentas › **Explorador da Graph API** › gere um token com `ads_read`, depois estenda em **Depurador de token de acesso** › "Estender token de acesso".

No UtmROI: **Ajustes › Meta Ads** › cole o token › **Buscar** › marque a conta › **Salvar** › **Importar últimos 30 dias**.

## 5. Colocar as UTMs nos anúncios

Em cada anúncio, no campo **Parâmetros de URL**, cole:

```
utm_source=FB&utm_campaign={{campaign.name}}|{{campaign.id}}&utm_medium={{adset.name}}|{{adset.id}}&utm_content={{ad.name}}|{{ad.id}}&utm_term={{placement}}
```

É o mesmo padrão da Utmify. Se você já usava, não precisa mudar nada.

## 6. Colocar o script no site

Cole no `<head>` de todas as páginas de venda (o código certo, com o seu endereço, fica em **Ajustes › Script do site**):

```html
<script src="https://SEU-ENDERECO/t.js" async></script>
```

O script:
- guarda as UTMs do visitante (mesmo que ele navegue por outras páginas);
- conta as visitas e os cliques no checkout (IC);
- coloca o ID do visitante nos links da Hotmart (`sck` e `xcod`). É assim que a venda é ligada ao anúncio, porque a Hotmart **não manda UTMs no webhook**.

Links para `pay.hotmart.com` e `go.hotmart.com` são detectados sozinhos. Se o botão de compra não é um link:
- coloque o atributo `data-utmroi-ic` no botão, ou
- no JavaScript, use `UtmROI.go("https://pay.hotmart.com/SEU-CHECKOUT")`.

**Anúncio que vai direto pro checkout (sem página)?** Ponha `sck={{ad.id}}` no link do anúncio. O UtmROI reconhece o ID do anúncio.

## 7. Pixel do Facebook + API de Conversões (opcional)

1. **Gerenciador de Eventos** › seu pixel › **Configurações** › **API de Conversões** › **Gerar token de acesso**.
2. No UtmROI: **Ajustes › Pixel** › ID do pixel + token › **Salvar**.
3. **Tire o pixel antigo do site**: o script do UtmROI já carrega o pixel. Se deixar os dois, vai contar em dobro.
4. Se ligar o "Purchase pelo servidor", desative o pixel de compra dentro da Hotmart, senão a Meta recebe a compra duas vezes.

Para testar: copie o código de teste da aba **Testar eventos** do Gerenciador de Eventos para o campo "Código de teste". Apague depois de testar.

## 8. Conectar a Hotmart

1. Hotmart › **Ferramentas** › **Webhook (API e Notificações)** › **Cadastrar webhook**.
2. URL: a que aparece em **Ajustes › Hotmart** (ex.: `https://SEU-ENDERECO/webhook/hotmart`).
3. Versão **2.0.0**, produto: todos, eventos: todos os de **compra** (aprovada, completa, boleto/Pix impresso, cancelada, reembolsada, chargeback, atrasada, expirada).
4. Salve e use **Enviar teste**. O hottok é salvo sozinho no primeiro webhook. Depois disso, qualquer chamada sem o hottok certo é recusada.

Por padrão, o faturamento usa o **valor líquido** (sua comissão de produtor, já sem a taxa da Hotmart). Dá pra trocar em Ajustes. Lá também tem o campo de **imposto (%)**.

---

## Notificações

| Quando | Exemplo |
|---|---|
| Venda aprovada | 🔔 Plim plim! R$ 19,90 · *Hoje: 3 vendas · lucro R$ 41,20* |
| Primeira venda do dia | 🥇 Abriu o caixa! |
| Pix gerado | 🫣 Gerou o Pix… *Agora é rezar pra pagar.* |
| Saiu do vermelho | 🟢 Saiu do vermelho! |
| Metas de lucro (R$100, 250, 500, 1 mil, 2 mil…) | 🤫 Deixa eu te contar uma putaria… *Você lucrou R$ 512,30 hoje.* |
| Resumo do dia (hora configurável) | 😏 Resumo do dia, chefe |
| Gasto sem venda (valor configurável) | ⚠️ Gastou R$ 40,00 e nada de venda |

As frases ficam em `src/messages.js`. É só editar e subir pro GitHub.

## Detalhes técnicos

- `src/index.js`: Worker + Durable Object `Store` (SQLite): API, webhook, sincronização e notificações.
- `src/tracker.js`: script de rastreamento (`/t.js`).
- `src/meta.js`: Marketing API (insights por anúncio/dia) e API de Conversões.
- `src/hotmart.js`: leitura do webhook 2.0.0.
- `src/webpush.js`: Web Push (VAPID + aes128gcm) feito com WebCrypto, sem dependências.
- `public/`: painel (PWA).
- A cada 15 min (alarme do Durable Object, não usa cron triggers): sincroniza o Meta Ads (hoje, e ontem até as 6h), checa metas e manda o resumo.
- Fuso: America/Fortaleza (UTC−3). Para mudar, ajuste `tz_offset` em minutos.

Rodar localmente: `npm install` e depois `npx wrangler dev`.
