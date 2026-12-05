# Cuadre — guía para Claude

POS para pequeños negocios de República Dominicana (colmados, salones, ferreterías, frituras, tiendas): ventas, gastos, fiado, inventario y cuadre de caja desde el celular. Lema: **"Tu negocio, cuadrado."**

**Fuente de verdad: [`docs/especificacion.md`](docs/especificacion.md).** Si algo es ambiguo o contradictorio, preguntar antes de decidir. No inventar requisitos; lo extra se marca como **sugerencia**.

## Stack

- Monorepo pnpm workspaces: `apps/web` (`@cuadre/web`), `apps/api` (`@cuadre/api`), `packages/shared` (`@cuadre/shared`).
- Web: React + Vite + TypeScript strict + Tailwind CSS v4, React Router, TanStack Query, Zustand (carrito, sesión de caja), React Hook Form + Zod, `lucide-react` (strokeWidth 1.75). Tests: Vitest + Testing Library.
- API: NestJS + TypeScript strict + Prisma + PostgreSQL. JWT access 15 min + refresh rotativo en cookie httpOnly. Swagger en `/api/docs`. Prefijo global `/api`. Tests: Jest + Supertest.
- Shared: esquemas Zod, tipos, enums y utilidades de dinero (`toCents`, `formatRD`, `calcItbis`).
- Despliegue: Railway (servicios `api`, `web`, PostgreSQL gestionado) con `railway.json` por servicio.
- Versiones estables actuales. Sin `any` salvo justificación comentada.

## Comandos

```bash
pnpm install                 # instalar todo
pnpm db:up                   # PostgreSQL de desarrollo: Docker si hay; si no, PostgreSQL portable (scripts/db.mjs)
pnpm db:down | db:status
pnpm dev                     # shared (watch) + api (Nest) + web (Vite) en paralelo
pnpm lint                    # ESLint en todo el monorepo (incluye la regla que prohíbe la paleta de Tailwind)
pnpm format | format:check   # Prettier
pnpm typecheck               # tsc --noEmit en cada paquete
pnpm test                    # unitarios de todos los paquetes
pnpm test:e2e                # e2e de la api (necesita PostgreSQL)
pnpm build
pnpm --filter @cuadre/api db:migrate       # prisma migrate dev
pnpm --filter @cuadre/web logos            # regenera los SVG de public/
```

Primera vez: copia `apps/api/.env.example` → `apps/api/.env` y `apps/web/.env.example` → `apps/web/.env`.

Rutas útiles en desarrollo: web `http://localhost:5173` (`/dev/ui` = catálogo de componentes), API `http://localhost:3000/api/health`, Swagger `http://localhost:3000/api/docs`.

## Notas técnicas (decididas en la Fase 0)

- **TypeScript ~6.0**: typescript-eslint aún no soporta TS 7.
- **Prisma 7.10.1** (fijado): generador `prisma-client` → `apps/api/src/generated/prisma` (ignorado en git; se crea con `prisma generate`, que corre antes de dev/typecheck/test). Conexión con `@prisma/adapter-pg`; configuración en `apps/api/prisma.config.ts`.
- **NestJS 12 es solo ESM**; la api sigue la plantilla oficial `ts` (app CommonJS + `require(esm)` de Node) y Jest corre con `--experimental-vm-modules`.
- En los servicios de Nest, las clases inyectadas se importan como valor (no `import type`): ESLint está configurado con `emitDecoratorMetadata` para respetarlo.
- Errores de la API: lanza `AppException(status, code, mensaje)`; el filtro global traduce el resto al español.
- `packages/shared` se compila con tsdown (ESM + CJS); web y api lo consumen desde `dist`.
- Tailwind: `--color-*: initial` desactiva la paleta por defecto; `.light` fuerza el tema claro dentro de una página oscura (solo para `/dev/ui`).
- pnpm 12: los scripts de instalación permitidos están en `allowBuilds` de `pnpm-workspace.yaml`.
- Railway: `apps/api/railway.json` y `apps/web/railway.json` (en cada servicio, apunta "Config file path" a su archivo).

## Notas técnicas (Fase 1: auth y negocio)

- **Guards globales** (`AuthModule`): `JwtAuthGuard` exige `Authorization: Bearer` en toda ruta salvo `@Publico()`; `RolesGuard` aplica `@Roles('DUENO')`. En los controladores el negocio sale **solo** de `@NegocioActual()`; `@UsuarioActual()` da `{ usuarioId, negocioId, rol }`.
- **Validación**: `@Body(new ZodValidationPipe(esquema))` con esquemas de `@cuadre/shared` (los mismos del formulario web); `@ApiZodBody(esquema)` los documenta en Swagger. Error: 400 `DATOS_INVALIDOS` con el primer mensaje del esquema.
- **Contraseñas**: scrypt de Node (`modules/auth/password.ts`), sin dependencias nativas.
- **Refresh token**: JWT (`JWT_REFRESH_SECRET`, 30 días) cuyo `jti` es una fila de `RefreshToken` con el SHA-256 del token. Rota en cada uso; si llega uno ya usado se revocan todas las sesiones del usuario. Cookie `cuadre_refresh`, httpOnly, `Path=/api/auth`, `SameSite` según `COOKIE_SAMESITE` (`none` fuerza `Secure`). Refresh y logout rechazan `Origin` ajenos a `CORS_ORIGIN` (CSRF).
- **Web**: access token solo en memoria (`features/auth/sesion.ts`); al abrir la app se restaura con `POST /auth/refresh`. `lib/api.ts` refresca una vez ante un 401 y repite; los refresh se serializan (promesa compartida + Web Locks entre pestañas).
- **E2E** usan su propia BD (`<db>_test`, ver `apps/api/test/test-db.ts`); el `globalSetup` la crea y le aplica las migraciones.

## Notas técnicas (Fase 2: usuarios, productos e inventario)

- **Login limitado** (`modules/auth/limite-intentos.service.ts`): 5 fallos por correo o 20 por IP en 15 min → 429 `DEMASIADOS_INTENTOS` con `Retry-After`. En memoria (una instancia); `trust proxy = 1` para la IP real detrás de Railway.
- **Usuarios** (`/usuarios`, solo dueño): nadie se desactiva ni se quita el rol de dueño a sí mismo; desactivar o cambiar contraseña revoca sus refresh tokens.
- **Productos**: `DELETE` desactiva; las existencias solo cambian con `POST /productos/:id/ajuste-stock` (ENTRADA/SALIDA/CONTEO, atómico y en `Auditoria`). El cajero recibe `costo: null`. Código único entre productos activos del negocio.
- **Web**: los formularios trabajan con texto y lo convierten con `encadenar(formulario, esquemaShared)` (`lib/zod.ts`). Rutas de dueño bajo `<SoloDueno>`.

## Notas técnicas (Fase 3: ventas)

- **`POST /ventas`** corre en una transacción que primero bloquea la fila del negocio (`SELECT … FOR UPDATE`): así la numeración correlativa y las existencias no se pisan con ventas simultáneas. Precio, ITBIS y nombre salen de la BD; el cliente solo manda `productoId` + `cantidad` (o monto en venta libre).
- **ITBIS por línea** con `calcularVenta` (`@cuadre/shared`), que usan backend y carrito; siempre `subtotal + itbis = total`.
- Sin `permitirVentaSinStock`, el descuento es un `updateMany` con `existencias >= cantidad` (409 `SIN_EXISTENCIAS`). Con permiso, las existencias pueden quedar negativas (“Agotado”).
- La venta se liga a la sesión de caja abierta si existe (la caja llega en la Fase 5).
- **Anular** (solo dueño): marca `ANULADA` con motivo, devuelve existencias y audita `ANULAR_VENTA`. El fiado se revierte solo porque el saldo se deriva de ventas no anuladas.
- **Fechas**: `diaEnRD()` y `rangoUtcDeDias()` (`packages/shared/src/fechas.ts`); RD es UTC−4 fijo.
- **Web**: carrito en Zustand (`features/vender/carrito.ts`); `/vender` → `/vender/cobro` → `/ventas/:id` (ticket, WhatsApp `wa.me`, `window.print()` con CSS `.imprimible`). Movimientos usa `?dia=&metodo=` en la URL.

## Notas técnicas (Fase 4: gastos, clientes y fiado)

- **Saldo de fiado** = ventas `FIADO` `COMPLETADA` − abonos, calculado siempre con `saldosDeClientes()` (`modules/clientes/clientes.service.ts`); no hay columna de saldo. Anular una venta fiada la saca del saldo sola.
- **Abonos** (`POST /fiado/abonos`): bloquean la fila del cliente (`FOR UPDATE`); no pueden pasar del saldo (409 `ABONO_MAYOR_QUE_SALDO`) ni hacerse sin deuda (409 `SIN_DEUDA`). Nunca con método FIADO.
- **Clientes**: dueño y cajero crean, ven y abonan; solo el dueño edita o borra, y solo se borra un cliente sin ventas ni abonos. Teléfono dominicano guardado en 10 dígitos; el recordatorio va a `wa.me/1<teléfono>`.
- **Gastos**: dueño y cajero registran; solo el dueño corrige o borra (auditado `EDITAR_GASTO` / `ELIMINAR_GASTO`). Categorías sugeridas en `CATEGORIAS_GASTO` (texto libre en BD).
- Ventas, gastos y abonos se ligan a la caja abierta si existe (Fase 5).
- **Web**: `/clientes`, `/clientes/:id`, `/gastos/nuevo`, `/gastos/:id`; Movimientos junta ventas y gastos (`?tipo=&metodo=&dia=`). En el cobro, FIADO abre `SelectorCliente` (buscar o crear al momento).

## Reglas que no se negocian

- **Dinero en centavos enteros** (`Int`), nunca float. Formato solo en UI: `RD$ 1,250.00`. **El backend recalcula todos los totales** y es la autoridad.
- **Multinegocio**: todo registro tiene `negocioId`; toda consulta se filtra por el `negocioId` del usuario autenticado (guard + `@NegocioActual()`). Nunca leer datos de otro negocio.
- **Zona horaria** `America/Santo_Domingo` para "hoy" y reportes; en BD se guarda UTC.
- **ITBIS** 0 % o 18 % por producto; el negocio indica si sus precios lo incluyen. Ticket: subtotal, ITBIS, total.
- **Roles**: `DUENO` (todo) y `CAJERO` (vender, gastos, abrir/cerrar caja; no edita precios ni ve ganancia).
- **Inventario**: la venta descuenta existencias en la misma transacción. Vender sin stock es configurable; se marca "Agotado".
- **Fiado**: método `FIADO` requiere cliente. Saldo = fiados − abonos, siempre derivado (nunca editable).
- **Anulación**: las ventas no se borran; se anulan con motivo, devuelven inventario, revierten fiado y se auditan.
- **Caja**: una sola sesión abierta por negocio. Esperado = inicial + ventas efectivo + abonos efectivo − gastos efectivo. Se guarda la diferencia.
- **Numeración** correlativa de ventas por negocio (`#0001`).
- **Errores API**: `{ statusCode, message, code }`, mensajes en español.

## UI y diseño (sección 7 de la especificación)

- Solo tokens de `apps/web/src/styles/index.css` (`bg-surface`, `text-ink-muted`, `bg-brand text-on-brand`, `rounded-md`, `shadow-card`…). **Prohibida la paleta por defecto de Tailwind** (`bg-green-600`, etc.).
- Tema claro y oscuro (clase `.dark` en `<html>`).
- Ingreso vs gasto **nunca solo por color**: siempre signo `+` / `−` y etiqueta.
- Mango como máximo una vez por pantalla y nunca como color de texto. Cada fondo `*-soft` lleva su texto `*-ink`.
- Tipografía: Plus Jakarta Sans (500/600/700/800), JetBrains Mono para el ticket. Montos con `tabular-nums`. Texto mínimo en POS 14px.
- Mobile-first; áreas táctiles ≥ 48px; contraste AA; foco visible con `focus`; labels en todos los inputs; `aria-live` en total del carrito y confirmaciones.
- Navegación móvil: Inicio · Vender · Movimientos · Inventario · Más. ≥1024px: barra lateral.
- Textos en español dominicano neutro, tuteando, verbo primero, palabras del negocio: _venta, gasto, fiado, abono, caja, cuadre, devuelta_. Evitar _transacción, egreso, cuenta por cobrar_.

## Convenciones

- Dominio en español (`venta`, `fiado`, `sesionCaja`); infraestructura en inglés (`service`, `controller`, `guard`).
- Cada módulo backend: DTO/esquema Zod, servicio, controlador y tests (unitarios de servicio; e2e para flujos críticos: aislamiento entre negocios, venta que descuenta stock, saldo de fiado, cierre de caja).
- Commits pequeños con Conventional Commits (`feat(web): …`, `fix(api): …`, `chore: …`).
- Trabajo por fases (sección 9). Al cerrar cada fase: `pnpm lint`, `pnpm typecheck`, `pnpm test`; reportar qué se hizo, cómo probarlo y decisiones; esperar confirmación antes de seguir.
