import type { RangoComision, ReporteVendedores, Vendedor } from '@cuadre/shared';
import { diaEnRD } from '@cuadre/shared';
import request from 'supertest';
import { type AppDePrueba, type Cuenta, crearApp, registrar } from './helpers';

/**
 * Comisión por rangos: una tabla igual para todos; el total vendido en el período escoge el % y
 * ese % se aplica a todo lo vendido. Sin rangos no hay comisión.
 */
describe('Comisión por rangos (e2e)', () => {
  let app: AppDePrueba;
  let dueno: Cuenta;
  let otro: Cuenta;
  let ana: Vendedor;
  let bea: Vendedor;
  const hoy = diaEnRD();

  const http = () => request(app.getHttpServer());
  const como = (c: { accessToken: string }) => `Bearer ${c.accessToken}`;
  const reporte = async () =>
    (
      await http()
        .get(`/api/reportes/vendedores?desde=${hoy}&hasta=${hoy}`)
        .set('Authorization', como(dueno))
        .expect(200)
    ).body as ReporteVendedores;
  const guardar = (cuenta: Cuenta, rangos: unknown[]) =>
    http().put('/api/comisiones/rangos').set('Authorization', como(cuenta)).send({ rangos });

  beforeAll(async () => {
    app = await crearApp();
    dueno = await registrar(app, 'Tienda Rangos', { conCaja: true });
    otro = await registrar(app, 'Otra tienda rangos', { conCaja: true });
    const crearVendedor = async (nombre: string) =>
      (
        await http()
          .post('/api/vendedores')
          .set('Authorization', como(dueno))
          .send({ nombre })
          .expect(201)
      ).body as Vendedor;
    ana = await crearVendedor('Ana');
    bea = await crearVendedor('Bea');
    const vender = (vendedorId: string, precioUnit: number) =>
      http()
        .post('/api/ventas')
        .set('Authorization', como(dueno))
        .send({ items: [{ precioUnit }], metodoPago: 'TARJETA', vendedorId })
        .expect(201);
    await vender(ana.id, 40_000_00);
    await vender(ana.id, 20_000_00);
    await vender(bea.id, 10_000_00);
  });

  afterAll(async () => {
    await app.close();
  });

  it('sin rangos no hay comisión (pero sí lo vendido)', async () => {
    const r = await reporte();
    expect(r.modo).toBe('SIN_RANGOS');
    expect(r.rangos).toEqual([]);
    expect(r.vendedores.find((v) => v.vendedorId === ana.id)).toMatchObject({
      totalVendido: 60_000_00,
      comisionPct: null,
      comision: 0,
    });
  });

  it('con rangos, el total del período escoge el % y se aplica a todo lo vendido', async () => {
    const guardados = (
      await guardar(dueno, [
        { desde: 50_000_00, comisionPorcentaje: 5 },
        { desde: 0, comisionPorcentaje: 3 },
      ]).expect(200)
    ).body as RangoComision[];
    expect(guardados).toEqual([
      { desde: 0, comisionPct: 300 },
      { desde: 50_000_00, comisionPct: 500 },
    ]);

    const r = await reporte();
    expect(r.modo).toBe('RANGOS');
    // Ana: RD$ 60,000 → rango del 5 % → RD$ 3,000. Bea: RD$ 10,000 → 3 % → RD$ 300.
    expect(r.vendedores.find((v) => v.vendedorId === ana.id)).toMatchObject({
      totalVendido: 60_000_00,
      comisionPct: 500,
      comision: 3_000_00,
    });
    expect(r.vendedores.find((v) => v.vendedorId === bea.id)).toMatchObject({
      comisionPct: 300,
      comision: 300_00,
    });
    expect(r.totales.comision).toBe(3_300_00);
  });

  it('la tabla es de cada negocio', async () => {
    const ajena = (
      await http().get('/api/comisiones/rangos').set('Authorization', como(otro)).expect(200)
    ).body as RangoComision[];
    expect(ajena).toEqual([]);
  });

  it('rechaza rangos repetidos y una lista vacía quita los rangos', async () => {
    await guardar(dueno, [
      { desde: 0, comisionPorcentaje: 2 },
      { desde: 0, comisionPorcentaje: 3 },
    ]).expect(400);
    await guardar(dueno, []).expect(200);
    expect((await reporte()).modo).toBe('SIN_RANGOS');
  });
});
