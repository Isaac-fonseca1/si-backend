# SI · Backend (API REST)

API REST do CRM imobiliário da **SI - Soluções Imobiliárias**. Responsável por
autenticação, regras de negócio (leads e imóveis) e pela comunicação com o
microsserviço de IA.

Parte de um sistema de 3 serviços:

| Serviço | Repositório | Stack |
|---|---|---|
| **Backend (este)** | `si-backend` | NestJS + Prisma + PostgreSQL |
| Frontend | `si-frontend` | Next.js |
| Microsserviço de IA | `si-ai-service` | FastAPI + Groq |

---

## 🧰 Tecnologias e versões

- **Node.js** 20+ (recomendado 22)
- **NestJS** 11
- **Prisma** 6 (ORM)
- **PostgreSQL** 16
- **Passport JWT** + **bcrypt** (autenticação)
- **class-validator / class-transformer** (validação de DTOs)
- **TypeScript** 5

## 📦 Requisitos

- Node.js 20+ e npm 9+
- Uma instância de PostgreSQL acessível (local ou via Docker)
- (Opcional) Docker + Docker Compose para subir tudo de uma vez

---

## ▶️ Como executar localmente

### Opção A — Docker Compose (recomendado)

Sobe banco + backend + IA + frontend juntos. Veja o
[passo a passo de orquestração](#-rodando-os-3-serviços-juntos) no fim deste
arquivo.

### Opção B — Manual (apenas o backend)

```bash
# 1. Instale as dependências
npm install

# 2. Configure as variáveis de ambiente
cp .env.example .env
#   ajuste DATABASE_URL e defina JWT_SECRET (obrigatório, sem fallback)
#   gere um segredo:  openssl rand -hex 32

# 3. Aplique o schema no banco e gere o client
npx prisma migrate deploy   # ou: npx prisma migrate dev
npx prisma generate

# 4. (Opcional) Popule dados de demonstração
npm run db:seed

# 5. Suba a API em modo dev
npm run start:dev
```

A API sobe em **http://localhost:3001/api**.

> 💡 Precisa de um Postgres rápido? `docker run --name si-db -e POSTGRES_USER=si -e POSTGRES_PASSWORD=si_password -e POSTGRES_DB=si_imoveis -p 5432:5432 -d postgres:16-alpine`

---

## 🔐 Variáveis de ambiente

Copie `.env.example` para `.env` e preencha. **Nenhuma credencial tem valor
padrão** no código ou no `docker-compose` — variáveis obrigatórias ausentes
fazem a aplicação **falhar no boot** (decisão de segurança, *fail fast*).

| Variável | Obrigatória | Descrição | Exemplo |
|---|:---:|---|---|
| `JWT_SECRET` | ✅ | Segredo p/ assinar JWT (`getOrThrow`, sem fallback). Gere com `openssl rand -hex 32` | `9f2c…` |
| `DATABASE_URL` | ✅ | Conexão PostgreSQL (dev local) | `postgresql://si:senha@localhost:5432/si_imoveis?schema=public` |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | ✅¹ | Credenciais do Postgres usadas pelo docker-compose | `si` / `senha` / `si_imoveis` |
| `JWT_EXPIRES_IN` | — | Validade do token (padrão `7d`) | `7d` |
| `PORT` | — | Porta da API (padrão `3001`) | `3001` |
| `AI_SERVICE_URL` | — | URL do microsserviço de IA | `http://localhost:8000` |
| `FRONTEND_URL` | — | Origem liberada no CORS | `http://localhost:3000` |
| `GROQ_API_KEY` | — | Chave da Groq (vazio = fallback heurístico) | _(vazio)_ |

¹ Só no fluxo Docker Compose.

---

## 🔒 Segurança

- **Senhas** sempre com **hash bcrypt** (10 rounds); nunca trafegam nem são
  retornadas pela API (`select` exclui o campo).
- **Autenticação JWT** (Passport): rotas protegidas por `JwtAuthGuard`; o token
  carrega `sub` (id) e `email`, validado contra o banco a cada request.
- **Sem credenciais hardcoded**: `JWT_SECRET` e as credenciais do banco vêm
  exclusivamente do ambiente; o backend usa `ConfigService.getOrThrow` e o
  compose usa `${VAR:?}` — **nada de valores padrão de credencial**.
- **Validação de entrada** global (`ValidationPipe` com `whitelist` +
  `forbidNonWhitelisted`) em todos os DTOs.
- **Escopo por usuário**: cada query de leads/pipelines/atividades é filtrada
  pelo `ownerId` do token — um usuário não acessa dados de outro.
- `.env` fora do versionamento (apenas `.env.example` é commitado).

### 👤 Login de demonstração (vem do seed)

O `npm run db:seed` cria um usuário administrador para testar o sistema:

| E-mail | Senha | Papel |
|---|---|---|
| `demo@si.com` | `123456` | ADMIN |

> Estas credenciais existem **apenas no seed de demonstração** — não há dica de
> login na interface nem credenciais embutidas no código da aplicação.

---

## 🗄️ Modelo de dados

- **User** — usuário do CRM. Senha sempre armazenada como **hash bcrypt**.
- **Pipeline** — funil de vendas. Um usuário pode ter vários (Vendas, Locação…).
- **Stage** — etapa (coluna do Kanban) dentro de um pipeline. Customizável (nome,
  cor, ordem) e com **categoria** (`OPEN`/`WON`/`LOST`) que alimenta as métricas.
- **Lead** — cliente/prospect, ancorado numa `Stage`. Campos: `name`, `email`,
  `phone`, `company`, `source`, `priority`, `budget`, `tags[]`,
  `expectedCloseDate`, `notes`, imóvel de interesse, `position`, `stageChangedAt`.
- **Activity** — tarefa/follow-up ligado a um negócio (`type`, `title`, `dueAt`,
  `done`). Alimenta a agenda e os contadores de tarefa no card.
- **Property** — imóvel do portfólio, alvo dos filtros de busca.

Enums: `StageCategory` (OPEN/WON/LOST), `Priority` (LOW/MEDIUM/HIGH),
`LeadSource`, `PropertyType`, `PropertyPurpose`, `Role`.

> As etapas do funil são **dinâmicas** (banco), não um enum fixo — o usuário as
> gerencia na tela de Configurações.

---

## 📖 Documentação (Swagger)

A API é documentada com **OpenAPI/Swagger** em **http://localhost:3001/api/docs**
(rotas agrupadas por tag, schemas dos DTOs e botão *Authorize* para o Bearer token).

## 🌐 Endpoints principais

Todas as rotas (exceto auth) exigem o header `Authorization: Bearer <token>`.

### Auth
| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/auth/register` | Cadastro (retorna token) |
| POST | `/api/auth/login` | Login (retorna token) |
| GET | `/api/auth/me` | Usuário autenticado |

### Pipelines & Etapas
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/pipelines` | Lista pipelines do usuário (cria o padrão na 1ª vez) |
| POST | `/api/pipelines` | Cria pipeline (com etapas padrão) |
| PATCH | `/api/pipelines/:id` | Renomeia / define como padrão |
| DELETE | `/api/pipelines/:id` | Exclui (bloqueado se houver leads) |
| POST | `/api/pipelines/:id/stages` | Adiciona etapa |
| PATCH | `/api/pipelines/:id/stages/reorder` | Reordena etapas |
| PATCH | `/api/pipelines/stages/:stageId` | Edita etapa (nome, cor, categoria) |
| DELETE | `/api/pipelines/stages/:stageId` | Exclui etapa (bloqueado se houver leads) |

### Leads
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/leads/board?pipelineId=` | Leads agrupados por etapa (Kanban) |
| GET | `/api/leads/stats?pipelineId=` | Métricas do funil (por categoria de etapa) |
| POST | `/api/leads` | Cria lead (em uma etapa) |
| POST | `/api/leads/import` | Importa leads em lote (CSV) |
| PATCH | `/api/leads/:id` | Atualiza lead |
| PATCH | `/api/leads/:id/move` | Move entre etapas (`stageId`, `position`) |
| DELETE | `/api/leads/:id` | Remove lead |
| GET | `/api/leads/:id/events` | Histórico (audit log) do negócio |
| GET | `/api/leads/:id/recommendations` | Imóveis recomendados pelo orçamento |

### Users (Equipe)
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/users` | Lista os membros da equipe |
| POST | `/api/users` | Admin adiciona um corretor |

### Notifications
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/notifications` | Lista (sino) |
| GET | `/api/notifications/unread-count` | Contador de não lidas |
| PATCH | `/api/notifications/:id/read` | Marca como lida |
| PATCH | `/api/notifications/read-all` | Marca todas como lidas |

### Automations
| Método | Rota | Descrição |
|---|---|---|
| GET/POST | `/api/automations` | Lista / cria regra (gatilho → ação) |
| PATCH/DELETE | `/api/automations/:id` | Edita / exclui |

> Engine executa as regras no `create`/`move` dos leads (criar tarefa ou notificar).

### Analytics
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/analytics` | KPIs + funil + leads por origem + timeline mensal (dashboard) |

### Activities (Atividades & Tarefas)
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/activities?leadId=` | Timeline de um negócio |
| GET | `/api/activities?scope=today\|overdue\|upcoming\|open\|done` | Agenda por prazo |
| POST | `/api/activities` | Cria atividade (ligação, e-mail, reunião, visita, tarefa) |
| PATCH | `/api/activities/:id` | Atualiza |
| PATCH | `/api/activities/:id/toggle` | Conclui/reabre |
| DELETE | `/api/activities/:id` | Remove |

### Properties
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/properties` | Lista com filtros (`type`, `purpose`, `city`, `minPrice`, `maxPrice`, `bedrooms`, `q`) |
| POST | `/api/properties` | Cria imóvel |

### Chat (IA)
| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/chat` | Encaminha a mensagem ao microsserviço de IA, **injetando o contexto** de leads/imóveis do usuário |

---

## 🔗 Integração entre os serviços

```
Frontend (Next.js :3000)
        │  Bearer JWT
        ▼
Backend (NestJS :3001)  ──Prisma──►  PostgreSQL :5432
        │
        │  POST /chat { message, history, context }
        ▼
Microsserviço de IA (FastAPI :8000)  ──►  Groq (Llama 3)
```

No fluxo do ChatBot, o **backend** monta um snapshot do CRM do usuário (estatísticas
do funil, leads e imóveis) e envia ao serviço de IA, que responde fundamentado
nesses dados. Assim o assistente "conhece" os leads reais do corretor.

---

## 🐳 Rodando os 3 serviços juntos

Clone os três repositórios na **mesma pasta**, com estes nomes:

```
si-case/
├── backend/       # este repositório
├── frontend/
└── ai-service/
```

A partir de `backend/`, **crie o `.env`** (obrigatório — sem ele o compose falha
de propósito) e suba a stack:

```bash
cp .env.example .env
#   defina JWT_SECRET (ex.: openssl rand -hex 32) e POSTGRES_PASSWORD
#   GROQ_API_KEY é opcional (vazio = IA em modo fallback heurístico)
docker compose up --build
```

Serviços expostos: frontend **:3000**, backend **:3001** (docs em **/api/docs**),
IA **:8000**, PostgreSQL **:5432**. O backend aplica as migrations e o seed
automaticamente.

**Login de demonstração (criado pelo seed):** `demo@si.com` / `123456`

---

## 🧪 Scripts úteis

```bash
npm run start:dev       # API com hot-reload
npm run build           # compila para dist/
npm run db:seed         # popula dados de demonstração
npm run prisma:migrate  # cria/aplica migrations (dev)
npm run db:reset        # reseta o banco e re-semeia
```
