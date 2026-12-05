import {
  diaEnRD,
  type ListaGastos,
  type ListaVentas,
  type ProductoDatos,
  type ProductosTop,
  type ResumenReporte,
  type VentaDatos,
  type VentasPorDia,
} from '@cuadre/shared';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  type AppDePrueba,
  type Cuenta,
  correoUnico,
  crearApp,
  PASSWORD,
  registrar,
} from './helpers';

/**
 * Criterio de listo de la Fase 6: las cifras de los reportes son iguales a la suma de los
 * movimientos (lo que lista Movimientos con GET /ventas y GET /gastos).
 */
describe('Reportes (e2e)', () => {
  let app: AppDePrueba;
  let dueno: Cuenta;
  let otro: Cuenta;
  let cajero: { accessToken: string };
  const hoy = diaEnRD();

  const http = () => request(app.getHttpServer());
  const como = (cuenta: { accessToken: string }) => `Bearer ${cuenta.accessToken}`;
  const get = async <T>(cuenta: { accessToken: string }, ruta: string): Promise<T> =>
    (await http().get(ruta).set('Authorization', como(cuenta)).expect(200)).body as T;

  async function crearProducto(datos: Record<string, unknown>): Promise<ProductoDatos> {
    const res = await http()
      .post('/api/productos')
      .set('Authorization', como(dueno))
      .send({ itbis: 0, existencias: 100, ...datos })
      .expect(201);
    return res.body as ProductoDatos;
  }

  async function vender(datos: Record<string, unknown>): Promise<VentaDatos> {
    const res = await http()
      .post('/api/ventas')
      .set('Authorization', como(dueno))
      .send(datos)
      .expect(201);
    return res.body as VentaDatos;
  }

  const gastar = (monto: number, metodoPago = 'EFECTIVO') =>
    http()
      .post('/api/gastos')
      .set('Authorization', como(dueno))
      .send({ monto, concepto: 'Hielo', metodoPago })
      .expect(201);

  beforeAll(async () => {
    app = await crearApp();
    dueno = await registrar(app, 'Colmado Reportes', { conCaja: true });
    otro = await registrar(app, 'Colmado Vecino Reportes', { conCaja: true });
    const email = correoUnico('cajero-reportes');
    await http()
      .post('/api/usuarios')
      .set('Authorization', como(dueno))
      .send({ nombre: 'Cajero', email, password: PASSWORD, rol: 'CAJERO' })
      .expect(201);
    cajero = (await http().post('/api/auth/login').send({ email, password: PASSWORD }).expect(200))
      .body as { accessToken: string };

    // Refresco: 50.00 con costo 30.00. Salami: 200.00 sin costo. Precios con ITBIS 0 %.
    const refresco = await crearProducto({ nombre: 'Refresco', precio: 5000, costo: 3000 });
    const salami = await crearProducto({ nombre: 'Salami', precio: 20000 });
    await vender({
      items: [{ productoId: refresco.id, cantidad: 4 }],
      metodoPago: 'EFECTIVO',
    }); // 200.00
    await vender({
      items: [
        { productoId: salami.id, cantidad: 1 },
        { productoId: refresco.id, cantidad: 2 },
      ],
      metodoPago: 'TARJETA',
      descuentoPorcentaje: 10,
    }); // 300.00 − 10 % = 270.00
    await vender({ items: [{ precioUnit: 15000 }], metodoPago: 'TRANSFERENCIA' }); // 150.00 libre
    const anulada = await vender({
      items: [{ productoId: refresco.id, cantidad: 10 }],
      metodoPago: 'EFECTIVO',
    });
    await http()
      .post(`/api/ventas/${anulada.id}/anular`)
      .set('Authorization', como(dueno))
      .send({ motivo: 'Error' })
      .expect(200);
    await gastar(7500);
    await gastar(2500, 'TRANSFERENCIA');

    // Ruido en otro negocio: no debe aparecer.
    await http()
      .post('/api/ventas')
      .set('Authorization', como(otro))
      .send({ items: [{ precioUnit: 999900 }], metodoPago: 'EFECTIVO' })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it('el resumen es igual a la suma de lo que lista Movimientos', async () => {
    const resumen = await get<ResumenReporte>(
      dueno,
      `/api/reportes/resumen?desde=${hoy}&hasta=${hoy}`,
    );
    const ventas = await get<ListaVentas>(dueno, `/api/ventas?desde=${hoy}&hasta=${hoy}`);
    const gastos = await get<ListaGastos>(dueno, `/api/gastos?desde=${hoy}&hasta=${hoy}`);

    const completadas = ventas.ventas.filter((v) => v.estado === 'COMPLETADA');
    const sumaVentas = completadas.reduce((s, v) => s + v.total, 0);
    const sumaGastos = gastos.gastos.reduce((s, g) => s + g.monto, 0);

    expect(resumen.ventas).toEqual({ cantidad: completadas.length, total: sumaVentas });
    expect(resumen.gastos).toEqual({ cantidad: gastos.gastos.length, total: sumaGastos });
    expect(resumen.balance).toBe(sumaVentas - sumaGastos);
    expect(resumen).toMatchObject({
      ventas: { cantidad: 3, total: 62000 },
      gastos: { cantidad: 2, total: 10000 },
      balance: 52000,
      anuladas: { cantidad: 1, total: 50000 },
      ventasPorMetodo: [
        { metodo: 'EFECTIVO', cantidad: 1, total: 20000 },
        { metodo: 'TARJETA', cantidad: 1, total: 27000 },
        { metodo: 'TRANSFERENCIA', cantidad: 1, total: 15000 },
      ],
    });
    for (const metodo of resumen.ventasPorMetodo) {
      expect(metodo.total).toBe(
        completadas.filter((v) => v.metodoPago === metodo.metodo).reduce((s, v) => s + v.total, 0),
      );
    }
  });

  it('ganancia estimada: ventas sin ITBIS − costo de lo vendido − gastos (solo el dueño)', async () => {
    const resumen = await get<ResumenReporte>(
      dueno,
      `/api/reportes/resumen?desde=${hoy}&hasta=${hoy}`,
    );
    // Costo: 6 refrescos × 30.00 = 180.00. Sin costo: 1 salami + 1 venta libre.
    expect(resumen.ganancia).toEqual({
      ventasSinItbis: 62000,
      costoVendido: 18000,
      gastos: 10000,
      ganancia: 34000,
      unidadesSinCosto: 2,
    });

    const delCajero = await get<ResumenReporte>(
      cajero,
      `/api/reportes/resumen?desde=${hoy}&hasta=${hoy}`,
    );
    expect(delCajero.ganancia).toBeNull();
    expect(delCajero.balance).toBe(resumen.balance);
  });

  it('el costo queda fijo al vender: cambiar el costo después no cambia la ganancia', async () => {
    const antes = await get<ResumenReporte>(
      dueno,
      `/api/reportes/resumen?desde=${hoy}&hasta=${hoy}`,
    );
    const [refresco] = (
      await get<{ items: ProductoDatos[] }>(dueno, '/api/productos?buscar=Refresco')
    ).items;
    await http()
      .patch(`/api/productos/${refresco?.id ?? ''}`)
      .set('Authorization', como(dueno))
      .send({ costo: 4500 })
      .expect(200);
    const despues = await get<ResumenReporte>(
      dueno,
      `/api/reportes/resumen?desde=${hoy}&hasta=${hoy}`,
    );
    expect(despues.ganancia?.costoVendido).toBe(antes.ganancia?.costoVendido);
  });

  it('productos más vendidos: por unidades, sin la venta libre ni las anuladas', async () => {
    const top = await get<ProductosTop>(
      cajero,
      `/api/reportes/productos-top?desde=${hoy}&hasta=${hoy}`,
    );
    expect(top.productos).toEqual([
      expect.objectContaining({ nombre: 'Refresco', cantidad: 6, total: 30000 }),
      expect.objectContaining({ nombre: 'Salami', cantidad: 1, total: 20000 }),
    ]);
  });

  it('ventas por día usa el día de Santo Domingo y suma lo mismo que el resumen', async () => {
    // Una venta a las 11:30 p. m. del día anterior en RD (03:30 UTC de hoy en UTC).
    const ayer = new Date(`${hoy}T00:00:00Z`);
    ayer.setUTCDate(ayer.getUTCDate() - 1);
    const diaAyer = ayer.toISOString().slice(0, 10);
    const tarde = await vender({ items: [{ precioUnit: 1000 }], metodoPago: 'EFECTIVO' });
    await app
      .get(PrismaService)
      .venta.update({ where: { id: tarde.id }, data: { creadaEn: new Date(`${hoy}T03:30:00Z`) } });

    const serie = await get<VentasPorDia>(
      dueno,
      `/api/reportes/ventas-por-dia?desde=${diaAyer}&hasta=${hoy}`,
    );
    expect(serie.dias.map((d) => d.dia)).toEqual([diaAyer, hoy]);
    expect(serie.dias[0]).toEqual({ dia: diaAyer, ventas: 1000, cantidadVentas: 1, gastos: 0 });

    const resumen = await get<ResumenReporte>(
      dueno,
      `/api/reportes/resumen?desde=${diaAyer}&hasta=${hoy}`,
    );
    expect(serie.dias.reduce((s, d) => s + d.ventas, 0)).toBe(resumen.ventas.total);
    expect(serie.dias.reduce((s, d) => s + d.gastos, 0)).toBe(resumen.gastos.total);
    expect(serie.dias[1]?.ventas).toBe(62000);
  });

  it('cada negocio ve solo lo suyo y el rango se valida', async () => {
    const ajeno = await get<ResumenReporte>(
      otro,
      `/api/reportes/resumen?desde=${hoy}&hasta=${hoy}`,
    );
    expect(ajeno.ventas).toEqual({ cantidad: 1, total: 999900 });
    const top = await get<ProductosTop>(
      otro,
      `/api/reportes/productos-top?desde=${hoy}&hasta=${hoy}`,
    );
    expect(top.productos).toEqual([]);

    const res = await http()
      .get('/api/reportes/resumen?desde=2026-12-05&hasta=2026-12-01')
      .set('Authorization', como(dueno))
      .expect(400);
    expect(res.body).toMatchObject({ message: 'La fecha "desde" va antes de "hasta".' });
  });
});
