# clone-tabnews

Implementação do https://www.tabnews.com.br para o https://curso.dev

## Propósito

ComentarIA é o fórum de IA em português para quem busca clareza no caos. A quantidade de informação sobre IA só cresce hoje, mas é raro achar conteúdos de qualidade, que não sejam _hype_ vazio ou _doomerism_ apocalíptico. O projeto é ser lar de conteúdos com profundidade: tutoriais de workflows técnicos, análises de artigos científicos, cases de uso, apresentação de projetos, discussões éticas sobre implementação de IA, etc.

## Perfil do usuário

Usuários técnicos, de produto ou de business que tenham interesse em botar a mão na massa. É o tipo de pessoa que está cansada de ver o milésimo post sobre como IA resolve tudo, vai tirar o emprego das pessoas e acabar a água do mundo. Eles sabem que IA tem valor e querem aprender a usar esse valor de forma eficaz e eficiente, cortando todo o ruído. São profissionais que entendem que IA é uma ferramenta, não uma solução mágica, e buscam compreender seus limites reais tanto quanto suas possibilidades.

## Banco local e status

Use o Node indicado em `.nvmrc` e Docker com Compose v2.

```bash
npm ci
cp .env.example .env.development.local
npm run services:up
npm run dev
```

O PostgreSQL 16 fica disponível apenas em localhost. O volume mantém os dados
entre reinícios; `npm run services:down` encerra o serviço sem apagar esse volume.
Se a porta 5432 estiver ocupada, ajuste `POSTGRES_PORT` no arquivo local.

`GET /status` e `GET /api/v1/status` retornam o horário do probe e dados do banco
consultado: versão, limite de conexões e conexões da base atual. Banco inacessível
retorna 503; outros métodos retornam 405. As respostas não são cacheadas.

`infra/database.js` usa um pool limitado e aceita consultas parametrizadas:

```js
const database = require("./infra/database");
await database.query({ text: "SELECT $1::text AS value", values: ["example"] });
```

Para validar:

```bash
cp .env.development.local .env.test.local
npm run test:unit
npm run test:integration # requer PostgreSQL com as variáveis POSTGRES_* definidas
npm run build
```

Os testes de integração usam as variáveis do processo ou `.env.test.local`;
sem overrides, seguem os valores de `.env.example`. Só executam consultas de teste, e encerram seu pool no final.

## Banco de homologação e produção

O módulo do banco e as migrations usam a mesma configuração. Mantenha
bancos e credenciais separados. Configure `DATABASE_URL` como segredo de
servidor em cada ambiente, com o formato
`postgresql://usuario:senha@host:5432/banco?sslmode=verify-full`.
Codifique caracteres especiais na URL. A conexão exige TLS com certificado
válido. O único parâmetro opcional é `sslmode=require` ou `sslmode=verify-full`.

Na Vercel, defina o segredo nos escopos Preview e Production separadamente.
Fora dela, use `APP_ENV=staging` ou `APP_ENV=production`. Com esses ambientes
declarados, a ausência da URL impede o uso das credenciais locais.
`NODE_ENV=production` sozinho continua permitindo o build local e o teste de CI.

1. Em homologação, confira a identificação do banco no provedor, rode
   `npm run migrations:plan` e revise as alterações antes de aplicar.
2. Após aprovação da mudança, use `npm run migrations:up` no ambiente certo.
   Valide `/status` e `/api/v1/status` com o serviço implantado.
3. Repita em produção com backup e credenciais próprios. Evite imprimir a
   URL em logs e nunca a disponibilize como variável `NEXT_PUBLIC_*`.

## Migrations

As alterações versionadas ficam em `infra/migrations/`. O runner usa a mesma
configuração `POSTGRES_*` do módulo de banco e registra aplicações em
`pgmigrations`, com lock e transação para o conjunto pendente.

```bash
npm run migrations:plan
npm run migrations:up
npm run migrations:create -- create-posts
```

O plano conecta ao banco e pode inicializar a tabela de controle do migrador,
mas não aplica as alterações nas tabelas da aplicação. Repetir `up` aplica apenas
migrations pendentes. Novas migrations devem preencher `up` e `down` no template.

A primeira migration cria `users`, com UUID, nomes/emails únicos, campo para hash
de senha e timestamps. `updated_at` é inicializado; alterações futuras devem
atualizá-lo.

`npm run migrations:down` desfaz **uma** migration. No caso inicial, isso remove
`users` e seus dados; use o rollback no banco de desenvolvimento apropriado.
Os testes usam um schema exclusivo e descartável, verificando aplicação,
repetição, rollback/reaplicação e falha atômica de DDL.

## Integração contínua

O workflow `Continuous integration` roda em pull requests, pushes para `main`
e execução manual. Usa a versão de Node de `.nvmrc`, `npm ci` e PostgreSQL 16
em um serviço descartável do runner. Verifica formatação, testes unitários e de
integração, migrations, build e probes HTTP do app em modo de produção.

Para repetir o fluxo com o banco local já iniciado:

```bash
npm ci
npm run lint:check
npm test -- --runInBand
npm run migrations:up
npm run build
npm run test:smoke
```

O smoke test inicia e encerra seu próprio servidor Next na porta 4185. Use
`SMOKE_PORT=4186 npm run test:smoke` se ela estiver ocupada. Build e smoke devem
rodar em sequência. As credenciais do serviço de CI são fixtures locais; o
workflow não usa o banco ou os segredos de produção.

## Lint de código

`npm run lint:check` verifica JavaScript/JSX com ESLint e formatação com Prettier.
`npm run lint:fix` aplica as correções automáticas disponíveis; revise o diff.
Para rodar só uma etapa, use `lint:code`, `format:check` ou `format:fix`.

O ESLint verifica variáveis indefinidas/não usadas, regras recomendadas de React
e regras de Next/Core Web Vitals nas páginas. Configurações, scripts e infra usam
CommonJS/Node; APIs usam módulos/Node; testes conhecem os globals de Jest.
Arquivos gerados de `.next`, dependências e cobertura ficam fora do lint.

A configuração usa ESLint 9 e o adaptador oficial `@eslint/compat` para o plugin
de Next 13. Essas versões mantêm a compatibilidade com o Node 18 de `.nvmrc`.
`npm run build` executa o mesmo lint antes do Next; `--no-lint` desliga apenas a
integração antiga do build de Next 13, que não entende a configuração flat.
O workflow de CI também exige o lint antes dos testes e do build.

## Lint de commits

`npm ci` instala um hook local `commit-msg` com Husky. Ele valida a mensagem com
commitlint e [Conventional Commits](https://www.conventionalcommits.org/):

```text
feat: adicionar página de conteúdo
fix(database): corrigir conexão
chore: atualizar ferramentas
```

Use um dos tipos convencionais (`feat`, `fix`, `docs`, `style`, `refactor`,
`perf`, `test`, `build`, `ci`, `chore`, `revert`), um assunto e, quando útil,
um escopo. Mensagens fora do padrão impedem o commit. O hook usa apenas o
commitlint instalado no projeto, sem baixar pacotes durante o commit.

O CI valida todos os commits do PR entre a base e o head; pushes e execução
manual validam o commit atual. O histórico anterior não precisa ser reescrito.
Para conferir um intervalo localmente:

```bash
npm run lint:commits -- --from origin/main --to HEAD --verbose
```

A instalação dos hooks é omitida em CI, com `NODE_ENV=production` ou `HUSKY=0`.
Isso permite instalação de produção sem dependências de desenvolvimento e
mantém a validação automática das mensagens no workflow de CI.
