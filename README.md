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

## 6. Integrações (igual à Utmify)

**Cada dashboard tem as suas integrações.** Na aba **Integrações**, escolha a dashboard no topo (ou crie uma nova) e configure os 4 passos dela. Assim, cada oferta pode ter outra conta Hotmart, outro pixel, outro Facebook e outras contas de anúncio.

1. **Hotmart**: cada dashboard tem a sua URL de webhook (`/webhook/hotmart?d=...`). As vendas que chegam por ela caem direto naquela dashboard.
2. **Código da página**: um código só, que vai no `<head>` das páginas de venda. Sem pixel, ele é o script de UTM (`u.js`). Depois que você adiciona um pixel, ele vira o código do pixel (`p.js`), que faz o rastreio de UTM **e** carrega o pixel.
   ```html
   <script src="https://SEU-ENDERECO/u.js" async></script>
   ```
3. **Pixels do Meta**: toque em **+ Adicionar pixel** e preencha o nome (ex.: 🇵🇹 Amigurumi), o ID do pixel e o token da API de Conversões. O UtmROI gera o **código do pixel**, que você cola no `<head>` da página junto com o script de UTM:
   ```html
   <script src="https://SEU-ENDERECO/p.js?id=..." async></script>
   ```
   Cada pixel vira um painel. Os botões no topo do Painel trocam entre **Todas** e cada pixel, e a notificação mostra o nome: "Venda aprovada! | 🇵🇹 Amigurumi".
4. **Meta Ads** (igual à Utmify): toque em **Conectar com Facebook**. Aparecem todas as suas contas de anúncio, cada uma com um botão liga/desliga. Ao **ligar** uma conta, o UtmROI puxa sozinho o histórico (3 meses, 6 meses, 1 ano ou 2 anos) de campanhas, gastos e métricas, com barra de progresso. Ao **desligar**, ela sai do painel. Depois disso, tudo se atualiza a cada 15 min.
   - Na primeira vez, o botão pede um app seu no Meta (grátis, configurado uma vez só). O passo a passo aparece na tela: criar o app do tipo Empresa, adicionar "Login do Facebook para Empresas", cadastrar a URL de redirecionamento e colar o ID do app, a chave secreta e o ID da configuração.
   - Alternativa sem app: "Ou conectar colando um token" (token de usuário do sistema do Business Manager, que não expira).

### Dashboards e meta de faturamento

- No topo do Painel, **+ Nova dashboard** cria uma dashboard com nome personalizado (ex.: 🇵🇹 Amigurumi). **✏️ Editar** renomeia ou exclui. Depois é só adicionar o pixel dela em Integrações.
- No canto superior direito fica a **barra de faturamento total**. Ela soma todas as dashboards, desde o começo, e avança por faixas: 0 → 10 mil → 30 mil → 50 mil → 100 mil → 250 mil → 500 mil → 1 mi…

## 7. Sem eventos duplicados no Meta

- **Tire o pixel antigo da página** (o código com `fbq`). Se ele ficar, o UtmROI percebe e não dispara nada no Meta.
- O PageView vai pelo navegador e pelo servidor com o mesmo ID de evento, então o Meta conta uma vez só.
- Igual à Utmify, o UtmROI manda **PageView**, **InitiateCheckout** (no clique do botão de compra) e **Purchase** (só venda **aprovada**, uma única vez). Pix gerado e boleto nunca viram compra. Por isso, **tire o pixel do checkout da Hotmart** (e da Utmify) se for o mesmo pixel.
- **Duas ofertas na mesma conta de anúncio?** Em Opções avançadas do pixel, escolha a conta e coloque um texto do nome das campanhas (ex.: `[PT]`).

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
| Venda aprovada | Venda aprovada! \| 🇵🇹 · *Valor: R$ 19,90* (o nome vem de Ajustes › Nome personalizado) |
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
