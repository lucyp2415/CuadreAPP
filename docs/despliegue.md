# Desplegar Cuadre en Railway

Guía paso a paso (sección 8 de la especificación). Toma unos 20 minutos la primera vez.

## Cómo queda

```
Navegador ──https──▶ web (apps/web/server.mjs)
                       ├─ /            → la app (dist, como SPA)
                       └─ /api/*       → api por la red privada de Railway
                                          └─▶ PostgreSQL (gestionado)
```

La web pasa `/api` a la API por dentro. Así la gente entra a **un solo dominio** y la cookie de
sesión funciona en todos los navegadores, también en Safari del iPhone, que bloquea las cookies
entre dominios distintos (como `cuadre-web.up.railway.app` y `cuadre-api.up.railway.app`).

## 1. Subir el código a GitHub

Railway despliega desde un repositorio de GitHub (rama `main`). Crea un repositorio privado y
sube el proyecto:

```bash
git remote add origin https://github.com/<tu-usuario>/cuadre.git
git push -u origin main
```

El CI (`.github/workflows/ci.yml`) corre lint, typecheck, pruebas, e2e y build en cada push.

## 2. Crear el proyecto en Railway

1. En [railway.com](https://railway.com): **New Project → Deploy PostgreSQL**. Queda un servicio
   llamado `Postgres`.
2. **+ Create → GitHub Repo →** tu repo. Renombra el servicio a **`api`**.
3. Otra vez **+ Create → GitHub Repo →** el mismo repo. Renombra este a **`web`**.

Los nombres importan: las variables de abajo los usan (`${{api.…}}`, `${{Postgres.…}}`).

## 3. Servicio `api`

**Settings**

- _Config-as-code → Railway config file_: `apps/api/railway.json`
- _Root directory_: vacío (la raíz del repo).
- _Networking_: **no** hace falta dominio público (la web llega por la red privada). Si quieres
  ver Swagger desde fuera, genera uno; no afecta el resto.

**Variables**

| Variable             | Valor                                                 |
| -------------------- | ----------------------------------------------------- |
| `DATABASE_URL`       | `${{Postgres.DATABASE_URL}}`                          |
| `NODE_ENV`           | `production`                                          |
| `PORT`               | `3000`                                                |
| `HOST`               | `::` (escucha en IPv4 e IPv6: la red privada lo pide) |
| `JWT_SECRET`         | un secreto largo (ver abajo)                          |
| `JWT_REFRESH_SECRET` | otro secreto largo, distinto                          |
| `CORS_ORIGIN`        | `https://${{web.RAILWAY_PUBLIC_DOMAIN}}`              |
| `COOKIE_SAMESITE`    | `lax`                                                 |
| `TZ`                 | `America/Santo_Domingo`                               |

Para los secretos:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

**Cuenta de demo (opcional)**: agrega `SEED_DEMO=true` y `DEMO_PASSWORD=<una contraseña>`. En el
siguiente despliegue se crea "Colmado La Esquina" con dos semanas de movimientos:

- Dueño: `demo@cuadre.do` (cámbialo con `DEMO_EMAIL`)
- Cajero: `cajero@cuadre.do` (cámbialo con `DEMO_CAJERO_EMAIL`)

Si la cuenta ya existe no se toca, así que puedes dejar las variables puestas. Para no crearla,
no pongas `SEED_DEMO`.

**Qué pasa al desplegar** (`apps/api/railway.json`):

1. Build: instala, compila `shared`, genera Prisma y compila la api.
2. Pre-deploy: `prisma migrate deploy` (aplica las migraciones nuevas) y el seed de demo (no hace
   nada sin `SEED_DEMO=true`). Si algo falla aquí, la versión anterior sigue en línea.
3. Arranque: `node dist/main`. Railway espera a que `/api/health` responda 200 (la API **y** la
   base de datos) antes de pasarle tráfico.

## 4. Servicio `web`

**Settings**

- _Railway config file_: `apps/web/railway.json`
- _Networking → Generate Domain_: este es el dominio que vas a usar (por ejemplo
  `cuadre-web-production.up.railway.app`).

**Variables**

| Variable           | Valor                                                  |
| ------------------ | ------------------------------------------------------ |
| `API_INTERNAL_URL` | `http://${{api.RAILWAY_PRIVATE_DOMAIN}}:${{api.PORT}}` |

No pongas `VITE_API_URL`: sin ella la app llama a `/api` de su mismo dominio.

## 5. Revisar que quedó bien

1. En Railway, los tres servicios en verde (`api` con healthcheck aprobado).
2. Abre `https://<dominio-web>/api/health`: debe decir `"estado":"ok","baseDeDatos":"ok"`.
3. Abre `https://<dominio-web>`, crea un negocio (o entra con la demo), cierra la pestaña y
   vuelve a abrir: debe seguir la sesión.

## Dominio propio (cuando lo tengas)

En `web` → _Networking → Custom Domain_ (por ejemplo `app.cuadre.do`) y sigue las instrucciones
del DNS. Después cambia `CORS_ORIGIN` de la api a `https://app.cuadre.do` (puedes dejar los dos
separados por coma mientras pruebas). Nada más cambia.

## Problemas comunes

| Síntoma                                                                         | Causa probable                                                                           |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| La web dice "No pudimos comunicarnos con el servidor" (502)                     | `API_INTERNAL_URL` mal escrita, o la api no tiene `HOST=::`                              |
| Al recargar se pierde la sesión ("Esta solicitud no viene de la app de Cuadre") | `CORS_ORIGIN` no coincide con el dominio de la web (con `https://`)                      |
| El healthcheck de la api no pasa                                                | `DATABASE_URL` sin referenciar a Postgres, o falta un secreto (mira los logs: dice cuál) |
| Pre-deploy falla en el seed                                                     | `SEED_DEMO=true` sin `DEMO_PASSWORD`                                                     |
