/**
 * Seed de demo: un colmado con dos semanas de movimientos para enseñar la app.
 *
 * Usa los mismos servicios que la API (registro, ventas, gastos, fiado, caja), así que las
 * cifras cuadran igual que con datos reales; después solo se mueven las fechas a cada día.
 *
 *   pnpm --filter @cuadre/api build && pnpm --filter @cuadre/api seed:demo
 *
 * En producción solo corre con `SEED_DEMO=true` y `DEMO_PASSWORD` (sin eso, sale sin hacer
 * nada). Si la cuenta de demo ya existe, tampoco hace nada: se puede dejar en el pre-deploy.
 */
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { diaEnRD, type MetodoPago, sumarDias } from '@cuadre/shared';
import { AppModule } from '../app.module';
import type { UsuarioToken } from '../common/auth/usuario-token';
import { AuthService } from '../modules/auth/auth.service';
import { CajaService } from '../modules/caja/caja.service';
import { CategoriasService } from '../modules/categorias/categorias.service';
import { ClientesService } from '../modules/clientes/clientes.service';
import { FiadoService } from '../modules/fiado/fiado.service';
import { GastosService } from '../modules/gastos/gastos.service';
import { NegociosService } from '../modules/negocios/negocios.service';
import { ProductosService } from '../modules/productos/productos.service';
import { UsuariosService } from '../modules/usuarios/usuarios.service';
import { VentasService } from '../modules/ventas/ventas.service';
import { PrismaService } from '../prisma/prisma.service';

const DIAS = 14;

/** Números pseudoaleatorios con semilla fija: la demo sale igual cada vez. */
function azar(semilla: number) {
  let s = semilla;
  const siguiente = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    entre: (min: number, max: number) => min + Math.floor(siguiente() * (max - min + 1)),
    uno: <T>(lista: readonly T[]): T => lista[Math.floor(siguiente() * lista.length)] as T,
    prob: (p: number) => siguiente() < p,
  };
}

/** Hora de RD (UTC−4) de un día, como fecha UTC. */
function enRD(dia: string, minutos: number): Date {
  const h = String(Math.floor(minutos / 60)).padStart(2, '0');
  const m = String(minutos % 60).padStart(2, '0');
  return new Date(`${dia}T${h}:${m}:00-04:00`);
}

const pesos = (n: number) => Math.round(n * 100);

async function main(): Promise<void> {
  const produccion = process.env.NODE_ENV === 'production';
  if (produccion && process.env.SEED_DEMO !== 'true') {
    console.log('Seed de demo: omitido (pon SEED_DEMO=true para crearlo).');
    return;
  }
  const email = process.env.DEMO_EMAIL ?? 'demo@cuadre.do';
  const emailCajero = process.env.DEMO_CAJERO_EMAIL ?? 'cajero@cuadre.do';
  const password = process.env.DEMO_PASSWORD ?? (produccion ? undefined : 'demo-cuadre-2026');
  if (!password) {
    throw new Error('Seed de demo: falta DEMO_PASSWORD (la contraseña de las cuentas de demo).');
  }

  Logger.overrideLogger(['error', 'warn']);
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const prisma = app.get(PrismaService);
    if (await prisma.usuario.findFirst({ where: { email }, select: { id: true } })) {
      console.log(`Seed de demo: ${email} ya existe; no se cambia nada.`);
      return;
    }

    const auth = app.get(AuthService);
    const negocios = app.get(NegociosService);
    const usuarios = app.get(UsuariosService);
    const categorias = app.get(CategoriasService);
    const productos = app.get(ProductosService);
    const clientes = app.get(ClientesService);
    const ventas = app.get(VentasService);
    const gastos = app.get(GastosService);
    const fiado = app.get(FiadoService);
    const caja = app.get(CajaService);

    const { sesion } = await auth.registro({
      nombreNegocio: 'Colmado La Esquina',
      nombre: 'Ramón Peña',
      email,
      password,
    });
    const negocioId = sesion.negocio.id;
    const dueno: UsuarioToken = { usuarioId: sesion.usuario.id, negocioId, rol: 'DUENO' };
    await negocios.actualizar(negocioId, {
      telefono: '8095550123',
      direccion: 'Calle Duarte #12, Santiago',
      preciosIncluyenItbis: true,
      permitirVentaSinStock: false,
    });
    const usuarioCajero = await usuarios.crear(negocioId, {
      nombre: 'Yesenia Rosario',
      email: emailCajero,
      password,
      rol: 'CAJERO',
    });
    const cajero: UsuarioToken = { usuarioId: usuarioCajero.id, negocioId, rol: 'CAJERO' };

    const cat: Record<string, string> = {};
    for (const nombre of ['Bebidas', 'Víveres', 'Embutidos', 'Limpieza']) {
      cat[nombre] = (await categorias.crear(negocioId, { nombre })).id;
    }
    // [nombre, categoría, precio, costo (null = sin costo), ITBIS, existencias]
    const catalogo: [string, string, number, number | null, 0 | 18, number][] = [
      ['Refresco rojo 2 L', 'Bebidas', 95, 65, 18, 200],
      ['Agua 1 galón', 'Bebidas', 60, 35, 0, 200],
      ['Cerveza grande', 'Bebidas', 200, 140, 18, 300],
      ['Jugo de naranja 1 L', 'Bebidas', 110, 75, 18, 120],
      ['Arroz selecto 1 lb', 'Víveres', 38, 28, 0, 400],
      ['Habichuelas rojas 1 lb', 'Víveres', 85, 60, 0, 200],
      ['Aceite de soya 16 oz', 'Víveres', 135, 100, 0, 150],
      ['Azúcar crema 1 lb', 'Víveres', 40, 29, 0, 300],
      ['Pan de agua', 'Víveres', 10, null, 0, 500],
      ['Salami 1 lb', 'Embutidos', 220, 150, 0, 120],
      ['Queso de freír 1 lb', 'Embutidos', 260, 185, 0, 120],
      ['Cloro 1 galón', 'Limpieza', 125, 85, 18, 100],
      ['Jabón de cuaba', 'Limpieza', 45, 28, 18, 150],
    ];
    const ids: string[] = [];
    for (const [nombre, categoria, precio, costo, itbis, existencias] of catalogo) {
      const p = await productos.crear(dueno, {
        nombre,
        categoriaId: cat[categoria],
        precio: pesos(precio),
        costo: costo === null ? null : pesos(costo),
        itbis,
        existencias,
      });
      ids.push(p.id);
    }

    const fiados: { id: string; saldo: number }[] = [];
    for (const [nombre, telefono] of [
      ['Doña Carmen', '8095551001'],
      ['Juan el mecánico', '8295552002'],
      ['María (la vecina)', null],
    ] as const) {
      const c = await clientes.crear(negocioId, { nombre, telefono, nota: null });
      fiados.push({ id: c.id, saldo: 0 });
    }

    const r = azar(2026);
    const hoy = diaEnRD();
    // Gastos chiquitos del día, en efectivo y salidos de la caja.
    const menudos = [
      ['Funda de hielo', 'Mercancía', 150],
      ['Pasaje del delivery', 'Transporte', 200],
      ['Recarga de teléfono', 'Servicios', 300],
      ['Bolsas plásticas', 'Mercancía', 250],
    ] as const;

    for (let atras = DIAS - 1; atras >= 0; atras--) {
      const dia = sumarDias(hoy, -atras);
      const esHoy = atras === 0;
      const quien = r.prob(0.5) ? dueno : cajero;
      const abierta = await caja.abrir(quien, { montoInicial: pesos(1000) });

      const hechas: { tabla: 'venta' | 'gasto' | 'abono'; id: string }[] = [];
      const cuantas = r.entre(8, 14);
      for (let n = 0; n < cuantas; n++) {
        const metodo: MetodoPago = r.uno([
          'EFECTIVO',
          'EFECTIVO',
          'EFECTIVO',
          'TARJETA',
          'TRANSFERENCIA',
          'FIADO',
        ] as const);
        const lineas = Array.from({ length: r.entre(1, 3) }, () => ({
          productoId: r.uno(ids),
          cantidad: r.entre(1, 3),
        }));
        // Sin repetir producto en la misma venta.
        const items: ({ productoId: string; cantidad: number } | { precioUnit: number })[] = [
          ...new Map(lineas.map((l) => [l.productoId, l])).values(),
        ];
        if (r.prob(0.15)) items.push({ precioUnit: pesos(r.uno([50, 75, 150])) });
        const cliente = metodo === 'FIADO' ? r.uno(fiados) : null;
        const venta = await ventas.crear(r.prob(0.6) ? cajero : dueno, {
          items: items.map((i) =>
            'precioUnit' in i
              ? { nombre: 'Venta libre', precioUnit: i.precioUnit, itbis: 0, cantidad: 1 }
              : i,
          ),
          metodoPago: metodo,
          recibido: null,
          descuentoPorcentaje: r.prob(0.1) ? 5 : undefined,
          clienteId: cliente?.id ?? null,
        });
        if (cliente) cliente.saldo += venta.total;
        hechas.push({ tabla: 'venta', id: venta.id });
      }

      if (atras === 6) {
        // Una venta anulada para que se vea en Movimientos y en los reportes.
        const ultima = hechas.findLast((h) => h.tabla === 'venta');
        if (ultima) {
          await ventas.anular(dueno, ultima.id, { motivo: 'El cliente devolvió la mercancía' });
          const anulada = await prisma.venta.findUniqueOrThrow({
            where: { id: ultima.id },
            select: { metodoPago: true, total: true, clienteId: true },
          });
          const c = fiados.find((f) => f.id === anulada.clienteId);
          if (anulada.metodoPago === 'FIADO' && c) c.saldo -= anulada.total;
        }
      }

      // Un gasto chiquito en efectivo casi todos los días; la luz y el ayudante, una vez por
      // semana y por transferencia (no salen de la caja).
      const gastosDelDia: [string, string, number, 'EFECTIVO' | 'TRANSFERENCIA'][] = [];
      if (r.prob(0.8)) {
        const [concepto, categoria, monto] = r.uno(menudos);
        gastosDelDia.push([concepto, categoria, monto, 'EFECTIVO']);
      }
      if (atras % 7 === 3)
        gastosDelDia.push(['Factura de luz', 'Servicios', 1850, 'TRANSFERENCIA']);
      if (atras % 7 === 0) gastosDelDia.push(['Pago al ayudante', 'Nómina', 1500, 'TRANSFERENCIA']);
      for (const [concepto, categoria, monto, metodoPago] of gastosDelDia) {
        const gasto = await gastos.crear(quien, {
          concepto,
          categoria,
          monto: pesos(monto),
          metodoPago,
        });
        hechas.push({ tabla: 'gasto', id: gasto.id });
      }

      const deudor = fiados.find((f) => f.saldo >= pesos(200));
      if (deudor && r.prob(0.4)) {
        const monto = Math.min(deudor.saldo, pesos(r.uno([100, 200, 300, 500])));
        const { abono } = await fiado.abonar(quien, {
          clienteId: deudor.id,
          monto,
          metodoPago: 'EFECTIVO',
        });
        deudor.saldo -= monto;
        hechas.push({ tabla: 'abono', id: abono.id });
      }

      if (esHoy) break; // La caja de hoy queda abierta y con la hora real.

      const { caja: actual } = await caja.actual(negocioId);
      const esperado = actual?.resumen.efectivoEsperado ?? 0;
      const diferencia = r.uno([0, 0, 0, 0, pesos(-50), pesos(20), pesos(-100)]);
      await caja.cerrar(quien, { efectivoContado: Math.max(0, esperado + diferencia) });

      // Las horas del día, en orden: de 8:00 a. m. en adelante, cada 20–70 minutos.
      let minuto = 8 * 60;
      for (const h of hechas) {
        minuto = Math.min(minuto + r.entre(20, 70), 20 * 60);
        const fecha = enRD(dia, minuto);
        if (h.tabla === 'venta') {
          await prisma.venta.update({ where: { id: h.id }, data: { creadaEn: fecha } });
        } else if (h.tabla === 'gasto') {
          await prisma.gasto.update({ where: { id: h.id }, data: { creadoEn: fecha } });
        } else {
          await prisma.abono.update({ where: { id: h.id }, data: { creadoEn: fecha } });
        }
      }
      await prisma.sesionCaja.update({
        where: { id: abierta.id },
        data: { abiertaEn: enRD(dia, 7 * 60 + 30), cerradaEn: enRD(dia, 20 * 60 + 30) },
      });
    }

    console.log(
      `Seed de demo listo: "Colmado La Esquina" con ${String(DIAS)} días de movimientos.\n` +
        `  Dueño:  ${email}\n  Cajero: ${emailCajero}\n  (la contraseña es la de DEMO_PASSWORD)`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
