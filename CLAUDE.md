# CLAUDE.md

Libro de Reclamaciones virtual. Monorepo: backend Go + frontend React/Vite, un solo binario final.
Las reglas completas están en `AGENTS.md`; esto es el mapa rápido.

## Stack

- **Backend:** Go 1.26, Connect RPC, Huma v2 (API pública), MCP, GORM, SQLite o PostgreSQL, River (jobs), MinIO (storage).
- **Auth:** JWT, OIDC, SAML, captcha Turnstile.
- **Frontend:** React 19, Vite 8, React Router 8 (Data Mode), Tailwind 4, shadcn + Base UI, Zustand.
- **Contratos:** `.proto` con buf y protoc-gen-es. Herramientas: Bun, Biome, TypeScript.

## Mapa de carpetas

| Carpeta | Qué es |
| --- | --- |
| `apps/api` | Backend Go |
| `apps/web` | Frontend React + Vite |
| `packages/contracts` | `.proto`, fuente de verdad de los contratos |
| `packages/rpc-client` | Cliente TS generado de los `.proto` |
| `scripts/` | Scripts de Bun (dev, build, db, generate, check, format) |

### Backend (`apps/api`)

```text
cmd/open-reclamos/main.go   CLI y arranque
internal/app/               arma servidor, HTTP y workers (app.go, http.go)
internal/shared/            auth, audit, captcha, config, database, jobs, mailer, pdf, storage, operation...
internal/modules/<m>/       catalogs, complaints, identity, integrations, organizations, system
migrations/                 migraciones versionadas en Go
gen/                        código generado (no editar)
tools/webconstants/         genera constantes TS desde Go
```

- Módulo: `module.go` (registra RPC, HTTP, workers), `rpc/`, `feature/<caso>/` (un archivo por acción). `handler/`, `entity/`, `utils/` solo si hacen falta.
- Cada operación se registra una vez en `operation.Registry` con su acceso (`Public`, `Global` o `Tenant` + permiso). Connect, Huma y MCP comparten ese registro.
- Un módulo no importa features de otro, salvo dependencias explícitas en su `module.go`.

### Frontend (`apps/web/src`)

```text
app/       router.ts, routes.ts (a mano), pages/<url>/page.tsx (lazy), layouts/, routing/ (guards)
modules/   catalogs, complaints, identity, integrations, organizations
shared/    api/ (cliente Connect), auth/, components/, hooks/, stores/, lib/, constants/
```

- Módulo: `pages/<pantalla>-page.tsx`, `features/`, `components/`, `hooks/`, `api.ts` o `api/`.
- `shared/` no importa de `modules/` ni de `app/`.
- Datos: `loader` para entrar a la ruta; `fetcher` o hooks dentro de ella. Cada dato tiene un solo dueño de carga.
- Estado: URL para filtros y página, estado local para inputs, Zustand solo para feedback global.

## Flujo de una petición

```text
Página (loader/hook) → cliente Connect (shared/api)
  → envelope {id, data, page, pageSize, filters}
  → operation.Registry (acceso + permiso)
  → feature en Go → repository (GORM) → DB
```

- `data` y `filters` van en snake_case como `Struct`; Go valida cada operación. Importes como strings decimales.
- Go sirve el HTML de las rutas de React Router (build embebido con `go:embed`; sin build hay un respaldo para `go run`).
- La UI lee `/api/config` en runtime. Los secretos nunca salen de Go.

## Auth

- Access JWT de 10 min, solo en memoria, enviado como `Authorization: Bearer`.
- Refresh en cookie HttpOnly. El cliente renueva una sola vez ante `Unauthenticated` y comparte la renovación entre solicitudes simultáneas.
- Guards del frontend en `app/routing/` (`session-guards`, `auth-gates`).

## Base de datos

- Los servicios no arman SQL; usan el repositorio. Diferencias SQLite/PostgreSQL aisladas en `repository/dialect.go`.
- `deps.Transaction` comparte una transacción entre escrituras, auditoría, historial y jobs.
- IDs en UUIDv7, fechas en UTC.
- Migraciones: cada una trae sus propias structs congeladas y nunca se edita una publicada. `db:migrate` aplica también las de River; `serve` solo verifica el esquema.

## Comandos (siempre desde la raíz)

| Comando | Para qué |
| --- | --- |
| `bun install` | Instalar dependencias |
| `bun run db:migrate` / `bun run db:seed` | Migraciones y datos base (países, ubigeos) |
| `bun run dev:api` / `bun run dev:web` | Backend `:8080` y frontend `:5173`, cada uno en su terminal |
| `bun run generate` | Regenerar Go y TS desde los `.proto`, y las constantes públicas |
| `bun run build` | Binario único en `dist/open-reclamos` (`RELEASE_VERSION` fija la versión) |
| `bun run format` | Biome (TS/CSS) y golines/gofmt (Go) |
| `bun run check` | Biome, tipos de TS y `go vet` |
| `bun run test:api` | Tests de Go (SQLite; también PostgreSQL si hay `TEST_DATABASE_URL`) |
| `bun run test:web` | Tests de la web con Bun |

Un test de Go corre sobre una base nueva por prueba.

## Reglas clave

- **No editar** `apps/api/gen` ni `packages/rpc-client/src/gen`: se regeneran con `bun run generate`.
- Código, SQL y rutas en inglés; comentarios y textos de UI en español.
- Llaves siempre en `if`/`for`/`while`, y una línea en blanco entre pasos lógicos.
- Comentarios cortos, en minúscula y con palabras fáciles; solo los necesarios.
- Tras cambiar un `.proto`, correr `bun run generate`. Antes de cerrar, `bun run check`.
