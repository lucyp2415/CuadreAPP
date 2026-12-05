import type {
  CajaActual,
  CajaConResumen,
  ListaVentas,
  ResumenReporte,
  VentaDatos,
} from '@cuadre/shared';
import { diaEnRD } from '@cuadre/shared';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { type AppDePrueba, type Cuenta, crearApp, registrar } from './helpers';

/**
 * Pago combinado: la venta reparte su total entre métodos. La caja cuenta solo la parte en
 * efectivo y los reportes suman cada parte a su método; el total sigue siendo uno solo.
 */
describe('Pago combinado (e2e)', () => {
  let app: AppDePrueba;
  let dueno: Cuenta;
  let otro: Cuenta;
  const hoy = diaEnRD();

  const http = () => request(app.getHttpServer());
  const como = (c: { accessToken: string }) => `Bearer ${c.accessToken}`;

  const vender = (cuenta: Cuenta, cuerpo: Record<string, unknown>) =>
    http().post('/api/ventas').set('Authorization', como(cuenta)).send(cuerpo);

  beforeAll(async () => {
    app = await crearApp();
    dueno = await registrar(app, 'Colmado Combinado', { conCaja: true });
    otro = await registrar(app, 'Otro negocio', { conCaja: true });
  });

  afterAll(async () => {
    await app.close();
  });

  it('reparte la venta, cuadra la caja con la parte en efectivo y los reportes por método', async () => {
    // RD$ 1,000 = 600 en efectivo (le dan 700: devuelta 100) + 400 por transferencia.
    const res = await vender(dueno, {
      items: [{ precioUnit: 100000 }],
      metodoPago: 'MIXTO',
      pagos: [
        { metodo: 'EFECTIVO', monto: 60000 },
        { metodo: 'TRANSFERENCIA', monto: 40000 },
      ],
      recibido: 70000,
    }).expect(201);
    const venta = res.body as VentaDatos;
    expect(venta).toMatchObject({
      metodoPago: 'MIXTO',
      total: 100000,
      recibido: 70000,
      devuelta: 10000,
    });
    expect(venta.pagos).toEqual(
      expect.arrayContaining([
        { metodo: 'EFECTIVO', monto: 60000 },
        { metodo: 'TRANSFERENCIA', monto: 40000 },
      ]),
    );
    // Más una venta normal con tarjeta.
    await vender(dueno, { items: [{ precioUnit: 25000 }], metodoPago: 'TARJETA' }).expect(201);

    // Caja: solo los 600 en efectivo entran al esperado (abrió en 0).
    const caja = (
      await http().get('/api/caja/actual').set('Authorization', como(dueno)).expect(200)
    ).body as CajaActual;
    expect(caja.caja?.resumen).toMatchObject({
      ventasEfectivo: 60000,
      efectivoEsperado: 60000,
      cantidadVentas: 2,
      totalVentas: 125000,
    });
    expect(caja.caja?.resumen.ventas).toEqual([
      { metodo: 'EFECTIVO', cantidad: 1, total: 60000 },
      { metodo: 'TARJETA', cantidad: 1, total: 25000 },
      { metodo: 'TRANSFERENCIA', cantidad: 1, total: 40000 },
    ]);

    // Reportes: dos ventas, RD$ 1,250, repartidas por método.
    const r = (
      await http()
        .get(`/api/reportes/resumen?desde=${hoy}&hasta=${hoy}`)
        .set('Authorization', como(dueno))
        .expect(200)
    ).body as ResumenReporte;
    expect(r.ventas).toEqual({ cantidad: 2, total: 125000 });
    expect(r.ventasPorMetodo.reduce((s, m) => s + m.total, 0)).toBe(r.ventas.total);

    // Movimientos: la combinada sale al filtrar por cualquiera de sus métodos.
    const porTransferencia = (
      await http()
        .get(`/api/ventas?desde=${hoy}&hasta=${hoy}&metodo=TRANSFERENCIA`)
        .set('Authorization', como(dueno))
        .expect(200)
    ).body as ListaVentas;
    expect(porTransferencia.ventas.map((v) => v.id)).toEqual([venta.id]);

    // Recibo de cierre: GET /caja/:id da la misma caja; de otro negocio, 404.
    const id = caja.caja?.id ?? '';
    const porId = (
      await http().get(`/api/caja/${id}`).set('Authorization', como(dueno)).expect(200)
    ).body as CajaConResumen;
    expect(porId.resumen.efectivoEsperado).toBe(60000);
    await http().get(`/api/caja/${id}`).set('Authorization', como(otro)).expect(404);
  });

  it('rechaza partes que no suman el total o que repiten método', async () => {
    const noCuadra = await vender(dueno, {
      items: [{ precioUnit: 50000 }],
      metodoPago: 'MIXTO',
      pagos: [
        { metodo: 'EFECTIVO', monto: 10000 },
        { metodo: 'TARJETA', monto: 10000 },
      ],
    }).expect(400);
    expect(noCuadra.body).toMatchObject({ code: 'PAGOS_NO_CUADRAN' });

    await vender(dueno, {
      items: [{ precioUnit: 50000 }],
      metodoPago: 'MIXTO',
      pagos: [
        { metodo: 'TARJETA', monto: 25000 },
        { metodo: 'TARJETA', monto: 25000 },
      ],
    }).expect(400);
    // Fiado no entra en un combinado.
    await vender(dueno, {
      items: [{ precioUnit: 50000 }],
      metodoPago: 'MIXTO',
      pagos: [
        { metodo: 'EFECTIVO', monto: 25000 },
        { metodo: 'FIADO', monto: 25000 },
      ],
    }).expect(400);
    // Un solo método no lleva `pagos`.
    await vender(dueno, {
      items: [{ precioUnit: 50000 }],
      metodoPago: 'EFECTIVO',
      pagos: [{ metodo: 'EFECTIVO', monto: 50000 }],
    }).expect(400);
  });

  it('cada venta reparte exactamente su total (invariante en la BD)', async () => {
    const prisma = app.get(PrismaService);
    const descuadres = await prisma.$queryRaw<{ id: string }[]>`
      SELECT v.id FROM "Venta" v
      LEFT JOIN "VentaPago" p ON p."ventaId" = v.id
      GROUP BY v.id, v.total
      HAVING COALESCE(SUM(p.monto), 0) <> v.total`;
    expect(descuadres).toEqual([]);
  });
});
