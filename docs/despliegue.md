# Desplegar Cuadre en Railway

Sección 8 de la especificación. Proyecto de Railway: **`cuadre`**, entorno `production`.

En producción: **https://web-production-6876bf55.up.railway.app** (salud: `/api/health`).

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

## Infraestructura como código: `.railway/railway.ts`

Servicios, repositorio (`lucyp2415/CuadreAPP`, rama `main`), comandos de build y arranque,
pre-deploy, healthchecks y `watchPatterns` están en [`.railway/railway.ts`](../.railway/railway.ts).
Railway ya no acepta `railway.json` en proyectos nuevos; este archivo lo reemplaza.

Las **variables no están en el archivo** (`variables.managed: false`): se manejan en Railway, para
que los secretos nunca lleguen al repositorio.

Para cambiar algo de la infraestructura:

```bash
railway login               # una vez
railway link                # una vez: elige el proyecto cuadre
railway config plan         # muestra qué cambiaría
railway config apply        # lo aplica
```

La CLI necesita `node` y su propio `railway.exe` en el PATH (el SDK `railway` ya está en las
devDependencies de la raíz).

## Qué pasa en cada push a `main`

GitHub Actions corre el CI (`.github/workflows/ci.yml`). Railway, por su lado, redespliega el
servicio cuyos archivos cambiaron (`watchPatterns`):

- **api**
  1. Build: instala (con devDependencies), compila `shared`, genera Prisma y compila la api.
  2. Pre-deploy: `prisma migrate deploy` (aplica las migraciones nuevas) y el seed de demo (no hace
     nada sin `SEED_DEMO=true` o si la cuenta ya existe). Si algo falla aquí, la versión anterior
     sigue en línea.
  3. Arranque: `node dist/main`. Railway espera a que `/api/health` responda 200 (la API **y** la
     base de datos) antes de pasarle tráfico.
- **web**: build de Vite y `node server.mjs`; healthcheck en `/`.

## Variables

**api**

| Variable             | Valor                                                   |
| -------------------- | ------------------------------------------------------- |
| `DATABASE_URL`       | `${{Postgres.DATABASE_URL}}`                            |
| `NODE_ENV`           | `production`                                            |
| `PORT`               | `3000`                                                  |
| `HOST`               | `::` (escucha en IPv4 e IPv6: la red privada lo pide)   |
| `JWT_SECRET`         | secreto largo (generado, no se comparte)                |
| `JWT_REFRESH_SECRET` | otro secreto largo, distinto                            |
| `CORS_ORIGIN`        | `https://${{web.RAILWAY_PUBLIC_DOMAIN}}`                |
| `COOKIE_SAMESITE`    | `lax`                                                   |
| `FOTOS_DIR`          | `/data/fotos` (volumen `api-volume` montado en `/data`) |
| `TZ`                 | `America/Santo_Domingo`                                 |
| `SEED_DEMO`          | `true` (crea la cuenta de demo si no existe)            |
| `DEMO_PASSWORD`      | contraseña de las cuentas de demo                       |

Para generar un secreto nuevo sin que se vea en pantalla:

```bash
node -e "process.stdout.write(require('crypto').randomBytes(48).toString('base64url'))" | railway variable set JWT_SECRET --stdin --service api
```

Cambiar `JWT_REFRESH_SECRET` cierra todas las sesiones abiertas.

**web**

| Variable           | Valor                                                  |
| ------------------ | ------------------------------------------------------ |
| `API_INTERNAL_URL` | `http://${{api.RAILWAY_PRIVATE_DOMAIN}}:${{api.PORT}}` |

No pongas `VITE_API_URL`: sin ella la app llama a `/api` de su mismo dominio. La api no tiene
dominio público; solo la web.

## Cuenta de demo

"Colmado La Esquina", con dos semanas de ventas, gastos, fiado y cierres de caja:

- Dueño: `demo@cuadre.do` (otro con `DEMO_EMAIL`)
- Cajero: `cajero@cuadre.do` (otro con `DEMO_CAJERO_EMAIL`)
- Contraseña: la de `DEMO_PASSWORD`

Quien tenga la contraseña entra como dueño y puede cambiar los datos. Para volver a crearla desde
cero hay que borrar ese negocio en la base de datos; mientras exista, el seed no la toca.

## Revisar que quedó bien

1. En Railway, los tres servicios en verde (`api` con healthcheck aprobado).
2. Abre `https://<dominio-web>/api/health`: debe decir `"estado":"ok","baseDeDatos":"ok"`.
3. Abre `https://<dominio-web>`, entra (o crea un negocio), cierra la pestaña y vuelve a abrir:
   debe seguir la sesión.

## Dominio propio (cuando lo tengas)

En `web` → _Networking → Custom Domain_ (por ejemplo `app.cuadre.do`) y sigue las instrucciones
del DNS. `CORS_ORIGIN` de la api toma el dominio público de la web; si cambia, ajústalo (puedes
poner varios separados por coma mientras pruebas).

## Problemas comunes

| Síntoma                                                                         | Causa probable                                                                           |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| La web dice "No pudimos comunicarnos con el servidor" (502)                     | `API_INTERNAL_URL` mal escrita, o la api no tiene `HOST=::`                              |
| Al recargar se pierde la sesión ("Esta solicitud no viene de la app de Cuadre") | `CORS_ORIGIN` no coincide con el dominio de la web (con `https://`)                      |
| El healthcheck de la api no pasa                                                | `DATABASE_URL` sin referenciar a Postgres, o falta un secreto (mira los logs: dice cuál) |
| Pre-deploy falla en el seed                                                     | `SEED_DEMO=true` sin `DEMO_PASSWORD`                                                     |
| `CORS_ORIGIN` queda en `https://` (vacío)                                       | Se puso antes de que existiera el servicio `web`: vuelve a ponerla con la referencia     |
| `railway config plan` dice que falta el SDK o la CLI                            | `pnpm install` en la raíz, y `railway.exe` y `node` en el PATH                           |
