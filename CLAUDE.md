# Cuadre — guía para Claude

POS para pequeños negocios de República Dominicana (colmados, salones, ferreterías, frituras, tiendas): ventas, gastos, fiado, inventario y cuadre de caja desde el celular. Lema: **"Tu negocio, cuadrado."**

**Fuente de verdad: [`docs/especificacion.md`](docs/especificacion.md).** Si algo es ambiguo o contradictorio, preguntar antes de decidir. No inventar requisitos; lo extra se marca como **sugerencia**.

## Stack

- Monorepo pnpm workspaces: `apps/web` (`@cuadre/web`), `apps/api` (`@cuadre/api`), `packages/shared` (`@cuadre/shared`).
- Web: React + Vite + TypeScript strict + Tailwind CSS v4, React Router, TanStack Query, Zustand (carrito, sesión de caja), React Hook Form + Zod, `lucide-react` (strokeWidth 1.75). Tests: Vitest + Testing Library.
- API: NestJS + TypeScript strict + Prisma + PostgreSQL. JWT access 15 min + refresh rotativo en cookie httpOnly. Swagger en `/api/docs`. Prefijo global `/api`. Tests: Jest + Supertest.
- Shared: esquemas Zod, tipos, enums y utilidades de dinero (`toCents`, `formatRD`, `calcItbis`).
- Despliegue: Railway (servicios `api`, `web`, PostgreSQL gestionado), infraestructura en `.railway/railway.ts`.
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
- Railway: infraestructura como código en `.railway/railway.ts` (`railway config plan` / `apply`); Railway ya no acepta `railway.json` en proyectos nuevos. Ver la Fase 7.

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
- **ITBIS por línea** con `calcularVenta` (`@cuadre/shared`), que usan backend y carrito; siempre `subtotal − descuento + itbis = total`.
- **Descuento** opcional por porcentaje (`descuentoPorcentaje`, 0–100 con dos decimales; se guarda en `Venta.descuentoPct` en centésimas: 1050 = 10.50 %). Se resta de cada línea **antes** del ITBIS; la línea del ticket muestra el precio de lista. Dueño y cajero pueden aplicarlo.
- Sin `permitirVentaSinStock`, el descuento es un `updateMany` con `existencias >= cantidad` (409 `SIN_EXISTENCIAS`). Con permiso, las existencias pueden quedar negativas (“Agotado”).
- La venta se liga a la sesión de caja abierta si existe (la caja llega en la Fase 5).
- **Anular** (solo dueño): marca `ANULADA` con motivo, devuelve existencias y audita `ANULAR_VENTA`. El fiado se revierte solo porque el saldo se deriva de ventas no anuladas.
- **Fechas**: `diaEnRD()` y `rangoUtcDeDias()` (`packages/shared/src/fechas.ts`); RD es UTC−4 fijo.
- **Web**: carrito en Zustand (`features/vender/carrito.ts`); `/vender` → `/vender/cobro` → `/ventas/:id` (ticket, WhatsApp `wa.me`, `window.print()` con CSS `.imprimible`). Movimientos usa `?dia=&metodo=` en la URL.

## Notas técnicas (Fase 4: gastos, clientes y fiado)

- **Saldo de fiado** = ventas `FIADO` `COMPLETADA` − abonos, calculado siempre con `saldosDeClientes()` (`modules/clientes/clientes.service.ts`); no hay columna de saldo. Anular una venta fiada la saca del saldo sola.
- **Abonos** (`POST /fiado/abonos`): bloquean la fila del cliente (`FOR UPDATE`); no pueden pasar del saldo (409 `ABONO_MAYOR_QUE_SALDO`) ni hacerse sin deuda (409 `SIN_DEUDA`). Nunca con método FIADO.
- **Clientes**: dueño y cajero crean, ven y abonan; solo el dueño edita o desactiva. **Nunca se borran**: `DELETE` pone `activo = false` (conserva historial y saldo) y `PATCH { activo: true }` lo reactiva. Un inactivo no sale en la lista normal ni en el selector, sí en `?inactivos=true` (dueño) y entre los deudores; no se le fía (409 `CLIENTE_INACTIVO`) pero sí abona.
- **Teléfono** (`normalizarTelefono`): RD en 10 dígitos (acepta +1/1); extranjero con `+` y código de país, guardado como `+34612345678`. WhatsApp: `wa.me/1<10 dígitos>` o `wa.me/<internacional sin +>`.
- **Gastos**: dueño y cajero registran; solo el dueño corrige o borra (auditado `EDITAR_GASTO` / `ELIMINAR_GASTO`). Categorías sugeridas en `CATEGORIAS_GASTO` (texto libre en BD).
- Ventas, gastos y abonos se ligan a la caja abierta si existe (Fase 5).
- **Web**: `/clientes`, `/clientes/:id`, `/gastos/nuevo`, `/gastos/:id`; Movimientos junta ventas y gastos (`?tipo=&metodo=&dia=`). En el cobro, FIADO abre `SelectorCliente` (buscar o crear al momento).

## Notas técnicas (Fase 5: caja)

- **Una sola caja abierta**: índice único parcial `SesionCaja_una_abierta_por_negocio` (`WHERE estado = 'ABIERTA'`, en la migración SQL); el P2002 se traduce a 409 `CAJA_YA_ABIERTA`.
- **Ligar movimientos**: ventas, gastos y abonos usan `cajaAbiertaId(tx, negocioId)` (`modules/caja/caja-abierta.ts`), que lee la caja con `FOR SHARE` dentro de su transacción. `POST /caja/cerrar` la toma con `FOR UPDATE`: un movimiento simultáneo entra antes del cálculo o ya no la encuentra abierta.
- **Esperado** = inicial + ventas `EFECTIVO` `COMPLETADA` + abonos en efectivo − gastos en efectivo, **solo de lo ligado a esa caja**. Al cerrar se guardan esperado, contado y `diferencia = contado − esperado` (+ sobrante, − faltante); lo que pase después no cambia lo guardado.
- Dueño y cajero abren, cierran y ven el historial (`GET /caja/historial?limite=&antesDe=`, paginado por `cerradaEn`). El cajero ve el esperado antes de cerrar (decisión del negocio).
- **No se vende sin caja abierta**: `POST /ventas` responde 409 `CAJA_CERRADA`; la web muestra `AvisoCajaCerrada` en Vender y Cobro. Gastos y abonos sí se permiten sin caja (quedan sin ligar). En los e2e, `registrar(app, nombre, { conCaja: true })` abre la caja.
- **Anular abono** (`POST /fiado/abonos/:id/anular`, solo dueño, con motivo): marca `anuladoEn` y audita `ANULAR_ABONO`; el abono anulado sale del saldo y del esperado de la caja.
- **Web**: `/caja` (abrir con teclado de monto, resumen en vivo cada 30 s, hoja de cierre con diferencia al momento, resultado cuadrada/sobrante/faltante en texto y con signo) y `/caja/historial`; acceso desde Más.

## Notas técnicas (Fase 6: inicio y reportes)

- **`/reportes`** (dueño y cajero): `resumen`, `ventas-por-dia` y `productos-top` con `?desde=&hasta=` (días RD, máximo `MAX_DIAS_REPORTE` = 366).
- **Balance** = ventas `COMPLETADA` (fiado incluido) − gastos del rango. Las anuladas se informan aparte y no cuentan.
- **Ganancia estimada** (solo dueño; al cajero le llega `ganancia: null`) = ventas sin ITBIS netas de descuento − costo de lo vendido − gastos. El costo es `VentaItem.costoUnit`, copiado del producto al vender (las ventas anteriores a la migración se rellenaron con el costo de ese momento). Venta libre y productos sin costo cuentan como costo 0 y se informan en `unidadesSinCosto`.
- **Día RD en SQL**: `to_char(fecha - interval '4 hours', 'YYYY-MM-DD')`; las sumas de `$queryRaw` se castean a `::bigint` y se pasan con `Number()`. `ventasPorDia` rellena los días sin movimientos.
- **Productos más vendidos** excluye venta libre y anuladas; el total es a precio de línea.
- **Web**: Inicio (balance del día en bloque `night`, tarjetas de ventas y gastos, estado de caja, accesos rápidos y últimos 5 movimientos con `FilaVenta`/`FilaGasto` de `features/ventas/FilasMovimiento.tsx`). `/reportes` con atajos (Hoy, 7 días, 30 días, Este mes) y fechas en la URL, gráfico SVG divergente (ventas arriba con +, gastos abajo con −, leyenda, recuadro al pasar el dedo y tabla por día), métodos de pago y productos. En oscuro, verde y rojo no pasan la prueba de daltonismo: la posición y el signo llevan la identidad.

## Notas técnicas (Fase 7: despliegue)

- Guía en [`docs/despliegue.md`](docs/despliegue.md). Proyecto Railway `cuadre` (entorno `production`), desplegado desde `lucyp2415/CuadreAPP` rama `main`.
- **`.railway/railway.ts`** define servicios, repo, comandos, pre-deploy, healthchecks y `watchPatterns` (sustituye a `railway.json`, que la especificación pedía pero Railway retiró). Las variables **no** están ahí (`managed: false`): viven en Railway. Para `railway config plan` hacen falta `node` y `railway.exe` en el PATH y el SDK `railway` (devDependency de la raíz).
- **Un solo dominio**: `apps/web/server.mjs` (solo módulos de Node) sirve `dist` como SPA y pasa `/api/*` a la api por la red privada (`API_INTERNAL_URL`). Sin `VITE_API_URL` el build de producción llama a `/api` del mismo dominio, la cookie es de primera parte y basta `COOKIE_SAMESITE=lax` (Safari bloquea cookies entre `*.up.railway.app` distintos). `X-Forwarded-For` se reenvía tal cual: la api sigue con `trust proxy = 1`.
- La api escucha en `HOST` (`0.0.0.0` por defecto; `::` en Railway para la red privada IPv6).
- Build en Railway con `pnpm install --frozen-lockfile --prod=false`: con `NODE_ENV=production` pnpm omitiría las devDependencies (Nest CLI, Prisma CLI).
- **Seed de demo** (`apps/api/src/seed/demo.ts` → `pnpm --filter @cuadre/api seed:demo` tras el build): crea "Colmado La Esquina" con 14 días de movimientos **usando los servicios reales** (las cifras cuadran) y luego mueve las fechas. En producción solo corre con `SEED_DEMO=true` + `DEMO_PASSWORD`; si la cuenta existe no hace nada, por eso va en el pre-deploy. En desarrollo la contraseña es `demo-cuadre-2026`.

## Notas técnicas (mejoras tras las primeras pruebas, 2026-12-05)

- **Pago combinado** (`metodoPago: 'MIXTO'` + `pagos: [{ metodo, monto }]`, 2 o 3 de efectivo, tarjeta y transferencia; nunca fiado ni métodos repetidos). Las partes tienen que sumar el total que calcula el backend (400 `PAGOS_NO_CUADRAN`). `recibido`/`devuelta` se refieren solo a la parte en efectivo.
- **`VentaPago`**: toda venta guarda su reparto (una fila con el total si es de un solo método, fiado incluido; la migración rellenó las anteriores). Invariante: la suma de sus partes = `Venta.total` (lo comprueba un e2e). **Caja y reportes agrupan por `VentaPago`**, no por `Venta.metodoPago`: una combinada suma su parte a cada método y el esperado solo cuenta la parte en efectivo. Cantidad y total de ventas salen de `Venta` (si no, una combinada contaría dos veces). El filtro por método de Movimientos usa `pagos: { some: { metodo } }`.
- **Turnos de caja**: el resumen trae `cantidadVentas`, `totalVentas` y `totalGastos` además del desglose. Inicio abre la caja ahí mismo y, abierta, muestra lo vendido en el turno con "Ver caja" y "Cerrar caja" (navega a `/caja` con `state.cerrar`). Al cerrar sale `ReciboCierre` (mono, `.imprimible`, `window.print()`); `GET /caja/:id` y `/caja/:id` lo reimprimen desde Cajas anteriores.
- **Vender en escritorio** (≥1024px, `useMediaQuery(ESCRITORIO)` en `lib/useMediaQuery.ts`): productos a la izquierda y carrito fijo a la derecha (`aside`), sin hoja ni barra inferior; `AppLayout` quita el `max-w-3xl` en `/vender`. La cuadrícula de productos usa container queries (`@container`, `@md:`/`@3xl:`). En celular sigue igual. jsdom devuelve `matches: false`; las pruebas de escritorio hacen `vi.stubGlobal('matchMedia', …)`.
- **Categorías** también desde Ajustes (solo dueño); `/inventario/categorias` vuelve a Ajustes si llegó con `state.desde = 'ajustes'`.
- **Imprimir**: la regla de `@media print` que oculta la página va en `:where(body:has(.imprimible)) *` (especificidad 0). Con `body:has(.imprimible) *` le ganaba a `.imprimible *` y el PDF salía en blanco.
- **Vendedores** (`Vendedor`: nombre + `cedula` (11 dígitos), `telefono` y `direccion` opcionales; no son cuentas, nunca se borran, se desactivan). Solo el dueño los maneja (Ajustes → Vendedores); el cajero recibe los activos sin datos personales. Desde 2026-12-06 no llevan % propio (`comisionPct` quedó sin uso) y `Venta.comision` ya no se llena: la comisión sale solo de los rangos. Si hay vendedores activos, `vendedorId` es obligatorio al vender (400 `VENDEDOR_REQUERIDO`). `GET /reportes/vendedores` (solo dueño) suma ventas completadas por vendedor, con una fila "Sin vendedor".
- **Cerrar sesión / cambiar usuario**: `useCerrarSesion` (`auth/cerrar-sesion.ts`) limpia la caché y lleva a `/entrar`; `CuentaActual` va al pie de la barra lateral y en Más.
- **Clientes**: ficha con `apellido`, `email` (para promociones) y `direccion` opcionales; mostrar con `nombreCliente()`. El cliente es opcional en cualquier venta (obligatorio solo al fiar) y no cambia el saldo salvo con FIADO. Las ventas devuelven `cliente.nombre` ya completo.
- **Paleta de marca (2026-12-06)**: rosado `brand` #FF4375 (texto encima `on-brand` oscuro: blanco no pasa AA), hover naranja #FF7E01, `brand-soft` durazno #FFDBC5, `mango` #FFB400. `text-brand` solo en íconos; como texto/enlace usa `text-brand-ink`. Los ingresos (montos +, ventas del gráfico, "Pagado") van con el token `positivo` (verde) para no confundirse con gastos en rojo. Logos: `pnpm --filter @cuadre/web logos`.
- **Precio especial por línea**: la línea de producto acepta `precioUnit` opcional (dueño y cajero, desde "Cambiar precio" en el carrito). El backend cobra ese y guarda el del catálogo en `VentaItem.precioLista` (`null` si no se cambió); el detalle de la venta lo muestra (no el ticket del cliente). El precio del producto no cambia.
- **Comisión por rangos** (`RangoComision`: `desde` en centavos + `comisionPct`; `GET/PUT /comisiones/rangos`, solo dueño, PUT reemplaza la tabla y se audita). Iguales para todas. Con rangos, `GET /reportes/vendedores` da `modo: 'RANGOS'`: el total vendido **en el período del reporte** escoge el rango (`porcentajePorRangos`) y ese % va sobre todo lo vendido. Sin rangos, `modo: 'SIN_RANGOS'`: solo lo vendido, comisión 0. Web: Ajustes → Comisión por rangos (`/ajustes/comisiones`).
- **Gastos solo del dueño (2026-12-06)**: `GastosController` entero es `@Roles('DUENO')` y `/gastos/*` va tras `SoloDueno` (lleva a Movimientos). El cajero no ve gastos en Inicio (ve "Ventas de hoy" en vez del balance), Movimientos (solo ventas, sin filtro de tipo) ni Reportes (sin tarjeta de gastos, balance ni gastos en el gráfico). Cierre de caja sigue mostrando "Gastos en efectivo" porque cuadran el esperado.
- **Fotos y catálogo (2026-12-07)**: fotos en disco (`FOTOS_DIR`, volumen de Railway en `/data`), servidas en `GET /api/fotos/:nombre`; la web las reduce a JPEG de 1000px antes de subirlas. Catálogo por categoría en `/catalogo` (PDF con jsPDF y enlace público `/c/:token`, `Negocio.catalogoToken`).
- **Ticket/factura (2026-12-07)**: muestra "Factura #10001", fecha, vendedor/a, método de pago y "Cambios hasta el …" (`Negocio.diasCambio`, 5 por defecto; 0 = no sale; `fechaLimiteCambio()`). `Receipt.tsx` y `imagen-ticket.ts` deben decir lo mismo.
- **Fiado apagable**: `Negocio.usaFiado` (Ajustes → Ventas). Apagado: `POST /ventas` con FIADO da 409 `FIADO_APAGADO` y la web oculta el método, el filtro, deudores, saldo y abonos (`useUsaFiado()`).
- **Cumpleaños del cliente**: `Cliente.cumpleanos` como `"MM-DD"` sin año (`cumpleanosSchema`, `formatCumpleanos`).
- **Ojo**: `pnpm build` borra `apps/api/dist` y tumba el `nest --watch` de `pnpm dev`; reinícialo después.

## Reglas que no se negocian

- **Dinero en centavos enteros** (`Int`), nunca float. Formato solo en UI: `RD$ 1,250.00`. **El backend recalcula todos los totales** y es la autoridad.
- **Multinegocio**: todo registro tiene `negocioId`; toda consulta se filtra por el `negocioId` del usuario autenticado (guard + `@NegocioActual()`). Nunca leer datos de otro negocio.
- **Zona horaria** `America/Santo_Domingo` para "hoy" y reportes; en BD se guarda UTC.
- **ITBIS** 0 % o 18 % por producto; el negocio indica si sus precios lo incluyen. Ticket: subtotal, ITBIS, total.
- **Roles**: `DUENO` (todo) y `CAJERO` (vender, gastos, abrir/cerrar caja; no edita precios ni ve ganancia).
- **Inventario**: la venta descuenta existencias en la misma transacción. Vender sin stock es configurable; se marca "Agotado".
- **Fiado**: método `FIADO` requiere cliente. Saldo = fiados − abonos, siempre derivado (nunca editable).
- **Anulación**: las ventas no se borran; se anulan con motivo, devuelven inventario, revierten fiado y se auditan.
- **Caja**: una sola sesión abierta por negocio. Esperado = inicial + ventas efectivo (incluida la parte en efectivo de los pagos combinados) + abonos efectivo − gastos efectivo. Se guarda la diferencia.
- **Numeración** correlativa de ventas por negocio. En la BD empieza en 1; en pantalla se le suma `BASE_NUMERO_VENTA` (10 000): la venta 1 se ve `#10001` (siempre con `numeroVenta()`).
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
