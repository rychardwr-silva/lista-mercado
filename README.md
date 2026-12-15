# Lista do mercado

Lista de compras com IA, feita para celular (PWA), que pode ser compartilhada entre duas ou mais pessoas. Sem build e sem servidor próprio.

## O que faz

- Adiciona itens por texto ou voz, e recusa o que não é item de mercado
- Modo compra: marcar, informar preço, total na hora, itens por peso e teto de gasto
- Histórico, gasto do mês, preços aprendidos e aviso do que deve estar acabando
- Leitura da notinha por QR code ou foto
- Comparação de preços no Mercado Livre e na Amazon
- Aba de conversa: "o amaciante de 2 litros está R$ 13, onde vale mais?"
- Funciona sem internet para o básico; tema claro e escuro

## Como é feito

| Parte | Tecnologia |
|---|---|
| Site | HTML, CSS e JavaScript puros (`app/`) |
| Login, banco e função | Supabase (`supabase/`) |
| IA | Groq, com modelos abertos (gpt-oss, Whisper, Qwen) |
| Preços | SerpApi |
| Hospedagem | Cloudflare Pages |

Cada pessoa instala a própria cópia, com as próprias contas e chaves. Os planos grátis bastam para uso doméstico, mas têm limites que podem mudar.

## Instalação

### 1. Chaves
- Groq: crie uma API Key em https://console.groq.com/keys
- SerpApi (opcional, só para comparar preços): crie a conta em https://serpapi.com e copie a chave

### 2. Supabase
1. Crie um projeto em https://supabase.com/dashboard.
2. **SQL Editor**: cole `supabase/schema.sql` e rode uma vez.
3. **Edge Functions**: crie a função `ia` pelo editor, cole `supabase/functions/ia/index.ts` e publique.
4. Na função, desligue **Verify JWT** (o login é conferido dentro do código).
5. **Edge Functions > Secrets**: crie `GROQ_API_KEY` e `SERPAPI_KEY`.
6. Copie a Project URL e a chave **publishable** para `app/config.js`.

### 3. Cloudflare Pages
1. **Workers & Pages > Create > Pages > Upload assets**.
2. Envie a pasta `app`.
3. No Supabase, em **Authentication > URL Configuration**, ponha o endereço do site em **Site URL**.

### 4. E-mails de cadastro e de senha
O envio de e-mail que vem no Supabase é só para testes e tem limite bem baixo. Para várias pessoas, configure um SMTP próprio em **Authentication > Emails**.

### 5. No celular
Abra o endereço, crie a conta e use **Adicionar à tela inicial**. Para dividir a lista, copie o código na aba **Conta** e a outra pessoa cola na dela.

**Depois que todos criarem conta, desligue "Allow new users to sign up" no Supabase.** Sem isso, qualquer pessoa com o endereço pode se cadastrar e gastar suas cotas.

## Privacidade
Textos, áudios e fotos de notinha são enviados à Groq para interpretação; o nome do produto pesquisado vai para a SerpApi. Peça a nota sem CPF.

## Licença
MIT.
