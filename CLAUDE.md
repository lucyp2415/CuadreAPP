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
pnpm db:up                   # PostgreSQL de desarrollo (docker compose)
pnpm dev                     # web (Vite) + api (Nest) en paralelo
pnpm lint                    # ESLint en todo el monorepo
pnpm format                  # Prettier
pnpm typecheck               # tsc --noEmit en cada paquete
pnpm test                    # tests de todos los paquetes
pnpm --filter @cuadre/api test:e2e
pnpm --filter @cuadre/api exec prisma migrate dev
pnpm --filter @cuadre/api exec prisma db seed
```

Rutas útiles en desarrollo: web `http://localhost:5173` (`/dev/ui` = catálogo de componentes), API `http://localhost:3000/api/health`, Swagger `http://localhost:3000/api/docs`.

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
