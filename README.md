# Locuz — Cómo eran los lugares antes

Mapa colaborativo de fotografías históricas sin registro de usuarios, construido con **Nuxt 4** (Vite + Vue 3 + Nitro), **TypeScript**, **Tailwind CSS v4**, **MapLibre GL JS** (OpenFreeMap) y **Cloudflare Workers** (**D1 / SQLite**, **R2**, **KV** y **Turnstile**).

## Características principales

- **Cartografía viva por épocas (1880 – 2000+):** al mover la escala cronológica, el mapa cambia automáticamente al estilo cartográfico del año menor seleccionado (litografía s. XIX con achurados, planos Sanborn/Art Déco, mapas carreteros Pemex/medio siglo, Guía Roji clásica 70s–80s con cuadrícula alfanumérica `A1–F4`, Guía Roji 90s y vista moderna 2000+).
- **Sin registro y privacidad primero:** editor HTML5 `<canvas>` en el navegador para pixelar caras o datos sensibles, recortar, rotar y eliminar metadatos EXIF antes de subir.
- **Moderación previa (`/admin`):** las fotos se guardan aisladas en `pending/` hasta ser aprobadas por un moderador; también incluye revisión de reportes y propuestas comunitarias de ubicación con voto único e historial por fotografía.
- **Búsqueda y fichas compartibles:** buscador de lugares vía Photon (OpenStreetMap), páginas `/foto/[id]` con metadatos Open Graph y ficha de archivo/derechos.

## Desarrollo local

```bash
# 1. Instalar dependencias
npm install

# 2. Copiar variables de entorno locales (ajusta la contraseña de /admin)
cp .env.example .dev.vars

# 3. Aplicar migraciones a la base SQLite local (D1) y cargar fotos de ejemplo
npm run db:migrate:local
npm run db:seed:local

# 4. Compilar y probar en local con Cloudflare Wrangler (http://127.0.0.1:8787)
npm run preview
```

### Comandos útiles

- `npm run typecheck` — validación de tipos con Nuxt/TypeScript.
- `npm run build` — compila para Cloudflare Workers (`cloudflare_module`).
- `npm run db:generate` — genera una nueva migración SQL desde `server/database/schema.ts`.
- `npm run db:migrate:local` — aplica migraciones pendientes a la DB SQLite local.
- `npm run db:reset:local` — reinicia la DB SQLite local, migra y vuelve a cargar el seed.
- `npm run db:path` — imprime la ruta del archivo `.sqlite` local.
- `npm run cf-typegen` — regenera tipos de Cloudflare a partir de `wrangler.jsonc`.

## Despliegue en Cloudflare Workers

1. Crea los recursos mínimos gratuitos en Cloudflare (sin tarjeta): `wrangler d1 create mapa-historico-db` y `wrangler kv namespace create RATE_LIMIT_KV`. *(R2 es opcional: sin `r2_buckets` en `wrangler.jsonc`, las fotos se guardan automáticamente en la tabla `photo_blobs` de D1 y puedes activar R2 más adelante sin cambiar URLs.)*
2. Actualiza los IDs y variables públicas (`NUXT_PUBLIC_TURNSTILE_SITE_KEY`, `NUXT_TURNSTILE_HOSTNAMES`) en `wrangler.jsonc`.
3. Aplica las migraciones remotas: `npx wrangler d1 migrations apply mapa-historico-db --remote -c wrangler.jsonc`.
4. Compila y despliega: `npm run build && npx wrangler deploy`.
5. Configura los secretos de producción con `npx wrangler secret put` (`NUXT_ADMIN_PASSWORD`, `NUXT_SESSION_SECRET`, `NUXT_IP_HASH_SALT`, `NUXT_TURNSTILE_SECRET_KEY`).
