# Cuadre — Especificación técnica y de producto

> App de punto de venta (POS) para pequeños negocios de República Dominicana (colmados, salones, ferreterías, frituras, tiendas). Registrar ventas y gastos, llevar el fiado, controlar inventario y cuadrar la caja desde el celular.
>
> Lema: **"Tu negocio, cuadrado."**

Este documento es la fuente de verdad para construir el proyecto. Guárdalo en la raíz del repositorio como `docs/especificacion.md` y resume lo esencial en `CLAUDE.md`.

---

## 1. Stack

| Capa | Tecnología |
| --- | --- |
| Frontend | React + Vite + TypeScript (strict) + Tailwind CSS v4 |
| Estado del servidor | TanStack Query |
| Estado local (carrito, sesión de caja) | Zustand |
| Formularios y validación | React Hook Form + Zod |
| Enrutado | React Router |
| Backend | NestJS + TypeScript (strict) |
| ORM / BD | Prisma + PostgreSQL |
| Auth | JWT (access 15 min) + refresh token rotativo en cookie httpOnly |
| Documentación API | Swagger (`@nestjs/swagger`) en `/api/docs` |
| Tests | Vitest + Testing Library (web), Jest + Supertest (api) |
| Monorepo | pnpm workspaces |
| Despliegue | Railway: servicio `api`, servicio `web` y PostgreSQL gestionado |

Usar las versiones estables actuales de cada paquete. Sin `any` salvo justificación comentada.

---

## 2. Estructura del monorepo

```
cuadre/
├─ apps/
│  ├─ web/                 # React + Vite + Tailwind
│  │  ├─ src/
│  │  │  ├─ app/           # router, providers, layout
│  │  │  ├─ features/      # ventas, productos, clientes, gastos, fiado, caja, reportes, ajustes, auth
│  │  │  ├─ components/ui/ # Button, Badge, Amount, ProductTile, Receipt, Input, Sheet, BottomNav…
│  │  │  ├─ lib/           # api client, formato de moneda, fechas
│  │  │  └─ styles/        # index.css con tokens (@theme)
│  │  └─ public/           # logos e íconos SVG
│  └─ api/                 # NestJS
│     ├─ src/
│     │  ├─ modules/       # auth, negocios, usuarios, productos, categorias, clientes, ventas, gastos, fiado, caja, reportes
│     │  ├─ common/        # guards, decorators, filters, interceptors, pipes
│     │  └─ prisma/        # PrismaService
│     └─ prisma/
│        ├─ schema.prisma
│        ├─ migrations/
│        └─ seed.ts
├─ packages/
│  └─ shared/              # esquemas Zod, tipos y enums compartidos entre web y api
├─ docs/especificacion.md
├─ CLAUDE.md
├─ pnpm-workspace.yaml
└─ package.json
```

---

## 3. Reglas de negocio clave

- **Dinero en centavos**: todos los montos se guardan y transmiten como enteros (`Int` en centavos). Nunca `float`. El formateo a `RD$ 1,250.00` solo ocurre en la UI.
- **Moneda**: DOP. Formato `RD$ 1,250.00` (coma de miles, punto decimal).
- **Zona horaria**: `America/Santo_Domingo`. "Hoy" y los reportes diarios se calculan en esa zona; en BD se guarda UTC.
- **ITBIS**: opcional por producto (0 % o 18 %). El negocio puede indicar si sus precios ya incluyen ITBIS. El ticket desglosa subtotal, ITBIS y total.
- **Multinegocio**: cada registro pertenece a un `Negocio`. Toda consulta se filtra por `negocioId` del usuario autenticado (guard + decorador `@NegocioActual()`). Un usuario nunca puede leer datos de otro negocio.
- **Roles**: `DUENO` (todo) y `CAJERO` (vender, registrar gastos, abrir/cerrar caja; no edita precios ni ve reportes de ganancia).
- **Inventario**: cada venta descuenta existencias en la misma transacción de BD. Se permite vender sin existencias (configurable) pero se marca "Agotado".
- **Fiado**: una venta con método `FIADO` requiere cliente. Aumenta el saldo del cliente. Los **abonos** reducen el saldo. El saldo es derivado (suma de fiados − abonos), no un campo editable a mano.
- **Anulaciones**: las ventas no se borran; se anulan con motivo, devuelven inventario y revierten el fiado. Queda auditado.
- **Cuadre de caja**: una sesión de caja se abre con un monto inicial. Al cerrar, se ingresa el efectivo contado; el sistema calcula el esperado (`inicial + ventas en efectivo + abonos en efectivo − gastos en efectivo`) y guarda la diferencia (sobrante/faltante). Solo una sesión abierta por negocio a la vez.
- **Numeración**: cada venta recibe un número correlativo por negocio (`#0001`).

---

## 4. Modelo de datos (Prisma, referencia)

```prisma
enum Rol { DUENO CAJERO }
enum MetodoPago { EFECTIVO TARJETA TRANSFERENCIA FIADO }
enum EstadoVenta { COMPLETADA ANULADA }
enum EstadoCaja { ABIERTA CERRADA }

model Negocio {
  id              String   @id @default(cuid())
  nombre          String
  rnc             String?
  telefono        String?
  direccion       String?
  preciosIncluyenItbis Boolean @default(true)
  permitirVentaSinStock Boolean @default(true)
  creadoEn        DateTime @default(now())
  usuarios        Usuario[]
  // relaciones al resto de modelos…
}

model Usuario {
  id           String  @id @default(cuid())
  negocioId    String
  nombre       String
  email        String  @unique
  passwordHash String
  rol          Rol     @default(DUENO)
  activo       Boolean @default(true)
  negocio      Negocio @relation(fields: [negocioId], references: [id])
}

model Categoria { id String @id @default(cuid()); negocioId String; nombre String }

model Producto {
  id          String  @id @default(cuid())
  negocioId   String
  categoriaId String?
  nombre      String
  codigo      String?          // código de barras o SKU
  precio      Int              // centavos
  costo       Int?             // centavos
  itbis       Int     @default(0) // 0 o 18
  existencias Int     @default(0)
  imagenUrl   String?
  activo      Boolean @default(true)
  @@index([negocioId, nombre])
}

model Cliente {
  id        String  @id @default(cuid())
  negocioId String
  nombre    String
  telefono  String?
  nota      String?
}

model Venta {
  id           String      @id @default(cuid())
  negocioId    String
  numero       Int
  usuarioId    String
  clienteId    String?
  sesionCajaId String?
  metodoPago   MetodoPago
  subtotal     Int
  itbis        Int
  descuento    Int @default(0)
  total        Int
  recibido     Int?        // efectivo entregado
  devuelta     Int?
  estado       EstadoVenta @default(COMPLETADA)
  motivoAnulacion String?
  creadaEn     DateTime    @default(now())
  items        VentaItem[]
  @@unique([negocioId, numero])
}

model VentaItem {
  id         String @id @default(cuid())
  ventaId    String
  productoId String?
  nombre     String   // copia del nombre al momento de la venta
  cantidad   Int
  precioUnit Int
  itbis      Int
  total      Int
}

model Gasto {
  id           String     @id @default(cuid())
  negocioId    String
  usuarioId    String
  sesionCajaId String?
  concepto     String
  categoria    String?
  monto        Int
  metodoPago   MetodoPago   // no FIADO
  creadoEn     DateTime   @default(now())
}

model Abono {
  id           String     @id @default(cuid())
  negocioId    String
  clienteId    String
  sesionCajaId String?
  monto        Int
  metodoPago   MetodoPago   // no FIADO
  creadoEn     DateTime   @default(now())
}

model SesionCaja {
  id             String     @id @default(cuid())
  negocioId      String
  abiertaPorId   String
  cerradaPorId   String?
  montoInicial   Int
  efectivoEsperado Int?
  efectivoContado  Int?
  diferencia     Int?
  estado         EstadoCaja @default(ABIERTA)
  abiertaEn      DateTime   @default(now())
  cerradaEn      DateTime?
}

model RefreshToken { id String @id @default(cuid()); usuarioId String; hash String; expiraEn DateTime; revocado Boolean @default(false) }
model Auditoria { id String @id @default(cuid()); negocioId String; usuarioId String; accion String; entidad String; entidadId String; datos Json?; creadoEn DateTime @default(now()) }
```

Agregar las relaciones (`@relation`) e índices por `negocioId` en todos los modelos.

---

## 5. API REST (prefijo `/api`)

| Módulo | Endpoints |
| --- | --- |
| Auth | `POST /auth/registro` (crea negocio + dueño), `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` |
| Negocio | `GET /negocio`, `PATCH /negocio` |
| Usuarios | `GET/POST /usuarios`, `PATCH /usuarios/:id` (solo DUEÑO) |
| Categorías | CRUD `/categorias` |
| Productos | `GET /productos?buscar=&categoriaId=&page=`, `POST`, `PATCH /:id`, `DELETE /:id` (desactiva), `POST /productos/:id/ajuste-stock` |
| Clientes | CRUD `/clientes`, `GET /clientes/:id/estado-cuenta` (fiados, abonos, saldo) |
| Ventas | `POST /ventas`, `GET /ventas?desde=&hasta=&metodo=`, `GET /ventas/:id`, `POST /ventas/:id/anular` |
| Gastos | CRUD `/gastos` |
| Fiado | `GET /fiado/deudores`, `POST /fiado/abonos` |
| Caja | `GET /caja/actual`, `POST /caja/abrir`, `POST /caja/cerrar`, `GET /caja/historial` |
| Reportes | `GET /reportes/resumen?desde=&hasta=` (ventas, gastos, balance, ganancia estimada), `GET /reportes/productos-top`, `GET /reportes/ventas-por-dia` |
| Salud | `GET /health` (para Railway) |

Validación con esquemas Zod de `packages/shared` (pipe propio) o class-validator; la misma forma debe usarse en el frontend. Errores en formato `{ statusCode, message, code }` con mensajes en español.

---

## 6. Pantallas (mobile-first, también usable en tablet/escritorio)

1. **Bienvenida / Registro / Login**: logo, "Tu negocio, cuadrado.", registro con nombre del negocio, tu nombre, correo y contraseña.
2. **Inicio (Balance del día)**: bloque `night` con balance de hoy (`monto-xl`), tarjetas de Ventas (+, verde) y Gastos (−, rojo), estado de la caja, accesos rápidos "Nueva venta" y "Nuevo gasto", últimos movimientos.
3. **Nueva venta**: búsqueda + filtro por categoría, cuadrícula de `ProductTile`, opción "Venta libre" (monto sin producto), carrito en hoja inferior con total en mango y botón **Cobrar**.
4. **Cobro**: método de pago (efectivo, tarjeta, transferencia, fiado), teclado numérico para "recibido", devuelta calculada, selector de cliente si es fiado.
5. **Venta completada**: "¡Venta registrada!", ticket, botones Compartir por WhatsApp, Imprimir y Nueva venta.
6. **Movimientos**: lista de ventas y gastos por día, filtros, detalle y anulación.
7. **Nuevo gasto**: monto, concepto, categoría y método.
8. **Inventario**: lista de productos, crear/editar, ajuste de existencias, alertas de agotado.
9. **Clientes y Fiado**: lista de deudores con saldo, estado de cuenta, registrar abono, enviar recordatorio por WhatsApp (link `wa.me` con mensaje prellenado).
10. **Caja**: abrir caja, resumen en vivo, cerrar con efectivo contado y resultado (cuadrada / sobrante / faltante).
11. **Reportes**: rango de fechas, ventas vs gastos, productos más vendidos, ventas por método de pago.
12. **Ajustes**: datos del negocio (aparecen en el ticket), ITBIS, usuarios, tema claro/oscuro, cerrar sesión.

Navegación inferior en móvil: **Inicio · Vender · Movimientos · Inventario · Más**. En pantallas ≥1024px, barra lateral.

---

## 7. Línea gráfica (sistema de diseño Cuadre)

### Personalidad y voz
Clara, cercana, confiable, caribeña sin cliché. Tutear, verbo primero, palabras del negocio (*venta, gasto, fiado, abono, caja, cuadre, devuelta*). Evitar *transacción, egreso, cuenta por cobrar*. Todos los textos de la UI en español dominicano neutro.

### Tokens de color

| Token | Claro | Oscuro | Uso |
| --- | --- | --- | --- |
| `surface` | #F7F5EF | #1C1517 | Fondo de la app |
| `surface-raised` | #FFFFFF | #241C1F | Tarjetas, hojas, ticket |
| `surface-sunken` | #EFECE3 | #140F11 | Inputs, búsqueda |
| `line` | #E2D8D0 | #3A2E32 | Bordes 1px |
| `line-strong` | #8A7A7E | #76666B | Borde de controles |
| `ink` | #241A1D | #F2EAEC | Texto principal |
| `ink-muted` | #665A5D | #B3A5A9 | Texto secundario |
| `brand` | #FF4375 | #FF9ABA | Acción principal (fondo o ícono; como texto usa `brand-ink`) |
| `brand-strong` | #FF7E01 | #FFB4CB | Hover/presionado |
| `on-brand` | #241A1D | #2B0712 | Texto sobre brand |
| `brand-soft` | #FFDBC5 | #4A1F2C | Fondo de seleccionado y avisos |
| `brand-ink` | #B0144A | #FFC2D4 | Texto sobre brand-soft y enlaces |
| `positivo` | #0F7B5F | #3CC495 | Ingresos (montos +, ventas en el gráfico) |
| `positivo-soft` / `positivo-ink` | #DDF1E8 / #0B5A45 | #143A2D / #8FE3C4 | Fondo y texto de "Pagado" |
| `mango` | #FFB400 | #FFC34D | Acento: total y botón Cobrar (nunca texto) |
| `on-mango` | #241A1D | #241A1D | Texto sobre mango |
| `mango-soft` | #FFF0CC | #3A2E12 | Fondo "Fiado" |
| `mango-ink` | #7A4E00 | #FFD98A | Texto sobre mango-soft |
| `danger` | #C23B3B | #F07A72 | Gastos, anular |
| `on-danger` | #FFFFFF | #2B0B09 | Texto sobre danger |
| `danger-soft` | #FBE3E1 | #3D1A18 | Fondo "Vencido" |
| `danger-ink` | #9A2626 | #FFB4AD | Texto sobre danger-soft |
| `info` / `focus` | #2F62C9 | #86A9F2 | Enlaces, anillo de foco |
| `night` | #241A1D | #140F11 | Bloque oscuro de marca |

Paleta de marca (2026-12-06, pedida por la dueña): #FFB400, #FF7E01, #FF4375, #FF9ABA, #FFDBC5. Los valores de esta tabla mandan sobre el bloque de código de abajo, que quedó como referencia de la estructura.

Reglas: ingreso vs gasto **nunca solo por color** (siempre signo + / − y etiqueta). Mango máximo una vez por pantalla. Cada fondo suave lleva su texto `*-ink`.

### Tailwind v4 (`apps/web/src/styles/index.css`)

```css
@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));

@theme {
  --font-sans: "Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, Menlo, monospace;

  --color-surface: #F7F5EF;  --color-surface-raised: #FFFFFF;  --color-surface-sunken: #EFECE3;
  --color-line: #D9D4C6;     --color-line-strong: #8C978F;
  --color-ink: #14211C;      --color-ink-muted: #56625B;
  --color-brand: #0F7B5F;    --color-brand-strong: #0B6049; --color-on-brand: #FFFFFF;
  --color-brand-soft: #DDF1E8; --color-brand-ink: #0B5A45;
  --color-mango: #FFB627;    --color-on-mango: #14211C;
  --color-mango-soft: #FFF0CC; --color-mango-ink: #7A4E00;
  --color-danger: #C23B3B;   --color-on-danger: #FFFFFF;
  --color-danger-soft: #FBE3E1; --color-danger-ink: #9A2626;
  --color-info: #2F62C9;     --color-focus: #2F62C9;  --color-night: #14211C;

  --radius-sm: 6px; --radius-md: 12px; --radius-lg: 16px;
  --shadow-card: 0 1px 2px rgba(20,33,28,.06), 0 2px 8px rgba(20,33,28,.06);
  --shadow-sheet: 0 -4px 24px rgba(20,33,28,.12);
}

.dark {
  --color-surface: #101815;  --color-surface-raised: #18231F;  --color-surface-sunken: #0B110F;
  --color-line: #2E3C36;     --color-line-strong: #5F6E67;
  --color-ink: #EEF2EE;      --color-ink-muted: #A3B1AA;
  --color-brand: #3CC495;    --color-brand-strong: #62D4AC; --color-on-brand: #08291E;
  --color-brand-soft: #143A2D; --color-brand-ink: #8FE3C4;
  --color-mango: #FFC34D;
  --color-mango-soft: #3A2E12; --color-mango-ink: #FFD98A;
  --color-danger: #F07A72;   --color-on-danger: #2B0B09;
  --color-danger-soft: #3D1A18; --color-danger-ink: #FFB4AD;
  --color-info: #86A9F2;     --color-focus: #86A9F2;  --color-night: #0B110F;
  --shadow-card: none;
}
```

Esto habilita clases como `bg-surface`, `text-ink-muted`, `bg-brand text-on-brand`, `rounded-md`, `shadow-card`. Usar siempre los tokens; prohibido usar la paleta por defecto de Tailwind (`bg-green-600`, etc.).

### Tipografía
- Plus Jakarta Sans (500 texto, 600 etiquetas, 700 botones, 800 montos y títulos) y JetBrains Mono (ticket). Cargar desde Google Fonts o instalar con `@fontsource`.
- Escala: `monto-xl` 40/44 800 · `titulo-1` 28/34 800 · `titulo-2` 20/26 700 · `cuerpo` 16/24 500 · `etiqueta` 14/20 600 · `nota` 12/16 500.
- Texto mínimo en el POS: 14px. Montos con `tabular-nums`.

### Espaciado y forma
Base 4px (escala de Tailwind por defecto). Padding de tarjeta 16px, gap de cuadrícula 12px, secciones 24px. Áreas táctiles ≥ 48px. Botón principal a ancho completo y fijo abajo en móvil.

### Componentes base (`components/ui`)
- **Button**: variantes `primary` (brand), `cobrar` (mango, solo en carrito), `secondary` (borde line-strong), `danger` (contorno rojo). Alto 48px, `rounded-md`, texto 16px bold.
- **Badge**: `pagado` (brand-soft/brand-ink), `fiado` (mango-soft/mango-ink), `vencido` (danger-soft/danger-ink), `neutral`.
- **Amount**: recibe centavos, muestra `RD$` pequeño en ink-muted, signo `+`/`−` y color según tipo, tamaños `md` y `xl`.
- **ProductTile**: tarjeta `rounded-lg` con miniatura (foto o iniciales), nombre, precio, existencias y burbuja de cantidad cuando está en el carrito.
- **Receipt**: ticket en mono con símbolo monocromo, líneas `cant × producto … importe`, total, efectivo, devuelta y pie "Gracias por su compra · Hecho con Cuadre".
- Además: Input, MoneyInput con teclado numérico, Sheet (hoja inferior), BottomNav, EmptyState, Toast, Dialog de confirmación.

### Logo e íconos
- Símbolo: cuadrado redondeado rosado (`brand`) con cuadrícula 2×2; tres casillas blancas (una sólida, dos al 45 %) y la cuarta un círculo mango. Archivos: `cuadre-simbolo.svg`, `cuadre-simbolo-mono.svg`, `cuadre-logo-horizontal.svg`, `cuadre-logo-horizontal-blanco.svg`.
- Íconos de trazo 24px, stroke 1.75, puntas redondeadas, `currentColor`. Se puede usar `lucide-react` con `strokeWidth={1.75}` para lo que no esté en el set propio.

### Accesibilidad
Contraste de texto ≥ 4.5:1 en ambos temas (ya verificado en los tokens), foco visible con `focus`, labels en todos los inputs, `aria-live` para el total del carrito y las confirmaciones.

---

## 8. Despliegue en Railway

Proyecto de Railway con tres servicios:

1. **PostgreSQL** (plugin gestionado). Expone `DATABASE_URL`.
2. **api** (root: repo, comandos con filtro de pnpm)
   - Build: `pnpm install --frozen-lockfile && pnpm --filter @cuadre/shared build && pnpm --filter @cuadre/api exec prisma generate && pnpm --filter @cuadre/api build`
   - Pre-deploy: `pnpm --filter @cuadre/api exec prisma migrate deploy`
   - Start: `pnpm --filter @cuadre/api start:prod`
   - Healthcheck: `/api/health`
   - Escuchar en `process.env.PORT` y `0.0.0.0`.
   - Variables: `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGIN=https://<dominio-web>`, `NODE_ENV=production`, `TZ=America/Santo_Domingo`.
3. **web**
   - Build: `pnpm install --frozen-lockfile && pnpm --filter @cuadre/shared build && pnpm --filter @cuadre/web build`
   - Start: servir `apps/web/dist` como SPA (por ejemplo `npx serve -s apps/web/dist -l $PORT`, o Caddy con fallback a `index.html`).
   - Variable de build: `VITE_API_URL=https://<dominio-api>/api`.

Incluir un `railway.json` (o `railway.toml`) por servicio con estos comandos y `watchPatterns` (`apps/api/**`, `packages/shared/**` para api; `apps/web/**`, `packages/shared/**` para web). Cookies de refresh con `Secure`, `SameSite=None` si los dominios difieren (o usar un dominio propio con subdominios `app.` y `api.` y `SameSite=Lax`).

Incluir `.env.example` en `apps/api` y `apps/web`, y un `docker-compose.yml` solo para levantar PostgreSQL en desarrollo local.

---

## 9. Fases de desarrollo

| Fase | Alcance | Criterio de listo |
| --- | --- | --- |
| 0. Base | Monorepo, lint/format (ESLint + Prettier), tokens Tailwind, componentes UI con página `/dev/ui` de muestra, NestJS + Prisma + health, CI básico | `pnpm dev` levanta web y api; `/dev/ui` muestra todos los componentes en claro y oscuro |
| 1. Auth y negocio | Registro, login, refresh, guard multinegocio, ajustes del negocio | Tests e2e: un usuario no ve datos de otro negocio |
| 2. Productos e inventario | CRUD, categorías, búsqueda, ajuste de stock | Crear y editar productos desde móvil |
| 3. Ventas | Pantalla de venta, carrito, cobro, ticket, compartir por WhatsApp, anulación | Venta descuenta stock en transacción; ticket correcto con ITBIS |
| 4. Gastos, clientes y fiado | Gastos, clientes, ventas fiadas, abonos, recordatorio | Saldo del cliente siempre cuadra con fiados − abonos |
| 5. Caja | Abrir/cerrar, esperado vs contado | Diferencia calculada y guardada; una sola caja abierta |
| 6. Inicio y reportes | Balance del día, reportes por rango | Cifras iguales a la suma de movimientos |
| 7. Despliegue | Railway, dominios, migraciones, seed de demo | App accesible en producción con healthcheck verde |
| 8. Después del MVP | PWA instalable y modo sin conexión, impresión Bluetooth, escáner de código de barras con cámara, facturación electrónica e-CF (DGII) | — |

---

## 10. Convenciones

- Código, nombres de archivos y variables en inglés **o** en español, pero consistentes: dominio en español (`venta`, `fiado`, `sesionCaja`) porque así habla el negocio; infraestructura en inglés (`service`, `controller`, `guard`).
- Commits con Conventional Commits.
- Cada módulo del backend con su DTO/esquema, servicio, controlador y tests.
- Utilidades de dinero en `packages/shared`: `toCents()`, `formatRD(cents)`, `calcItbis()`; con tests unitarios.
- Nada de lógica de cálculo de montos solo en el frontend: el backend recalcula totales y es la autoridad.
