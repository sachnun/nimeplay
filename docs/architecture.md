# Architecture

## Layers

| Layer | Path | Responsibility | May import |
|---|---|---|---|
| Routes | `src/app` | Route segments, params, request parsing, response | everything below |
| Components | `src/components` | React UI (`anime`, `browse`, `player`, `ui`) | `player`, `hooks`, `shared` |
| Player runtime | `src/player` | Framework-agnostic video state machine and DOM helpers | `shared` |
| Hooks | `src/hooks` | Reusable client hooks | `shared` |
| Domain | `src/modules` | Catalog, episodes, scrapers, extractors, media, metadata, translate | `server`, `shared` |
| Server | `src/server` | DB, HTTP clients, auth, crypto, logging, runtime wiring | `shared` |
| Shared | `src/shared` | Isomorphic types, API client, storage, site constants, utils | nothing inward |
| Jobs | `src/jobs` | Scheduled pipelines (queue, alert, catalog refresh) | `modules`, `server` |
| CLI | `scripts` | Thin entry points executed by npm scripts / CI | everything |

The boundary rules are enforced by `npm run check:boundaries` (`scripts/cli/boundaries.ts`):

| Rule | Rationale |
|---|---|
| `components`, `hooks`, `player`, `shared` never import `@/server/*` or `@/jobs/*` | keeps client bundles free of DB and Node-only code |
| `server`, `modules` never import routes, components, player, hooks | domain and infra stay UI-free |
| Only `app` imports `@/app/*` | routes are entry points, not libraries |

## Naming

| Rule | Example |
|---|---|
| kebab-case files, one exported concept per file | `stream-token.ts`, `read-model.ts` |
| Singular noun for a table/entity, plural for collections | `media.ts`, `genres.ts` |
| `queries.ts` for reads, `cache.ts` for memoization, `registry.ts` for dispatch tables | `modules/catalog/queries.ts` |
| No role suffixes (`.service`, `.util`, `.helper`) | folder states the role |
| `index.ts` only as a barrel | `server/db/schema/index.ts` |
| Tests colocated with the subject | `player/source-resolution.test.ts` |
| Single alias `@/*` → `src/*` | no `#lib/*`, no `../../..` chains |

## Data flow

```
app route -> modules/<domain>/queries.ts -> server/db/client.ts -> Neon
app route -> modules/read-model.ts (React cache facade)
modules/media/stream* -> modules/extractors -> modules/sources -> server/net/http
src/jobs/refresh/* -> modules/metadata + modules/media/ingest + Drizzle upserts
```

## Verification

| Command | Scope |
|---|---|
| `npm run lint` | oxlint |
| `npm run check` | `tsc` (src), `tsc` (scripts), boundary rules |
| `npm test` | vitest, colocated unit tests |
| `npm run build` | vinext/Cloudflare production build |
