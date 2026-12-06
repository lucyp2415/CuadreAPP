import type { ProductoDatos, VentaDatos } from '@cuadre/shared';
import request from 'supertest';
import { type AppDePrueba, type Cuenta, crearApp, registrar } from './helpers';

/** Precio cambiado al vender (precio especial a un cliente o al por mayor), línea por línea. */
describe('Precio especial al vender (e2e)', () => {
  let app: AppDePrueba;
  let dueno: Cuenta;
  let producto: ProductoDatos;

  const http = () => request(app.getHttpServer());
  const como = (c: { accessToken: string }) => `Bearer ${c.accessToken}`;

  beforeAll(async () => {
    app = await crearApp();
    dueno = await registrar(app, 'Tienda Precio Especial', { conCaja: true });
    producto = (
      await http()
        .post('/api/productos')
        .set('Authorization', como(dueno))
        .send({ nombre: 'Splash', precio: 80000, itbis: 0, existencias: 10 })
        .expect(201)
    ).body as ProductoDatos;
  });

  afterAll(async () => {
    await app.close();
  });

  it('cobra el precio de la línea, guarda el normal y descuenta existencias', async () => {
    const venta = (
      await http()
        .post('/api/ventas')
        .set('Authorization', como(dueno))
        .send({
          items: [{ productoId: producto.id, cantidad: 2, precioUnit: 65000 }],
          metodoPago: 'TARJETA',
        })
        .expect(201)
    ).body as VentaDatos;

    expect(venta.total).toBe(130000);
    expect(venta.items[0]).toMatchObject({ precioUnit: 65000, precioLista: 80000, total: 130000 });

    const leida = (
      await http().get(`/api/ventas/${venta.id}`).set('Authorization', como(dueno)).expect(200)
    ).body as VentaDatos;
    expect(leida.items[0]?.precioLista).toBe(80000);

    const despues = (
      await http()
        .get(`/api/productos/${producto.id}`)
        .set('Authorization', como(dueno))
        .expect(200)
    ).body as ProductoDatos;
    // El precio del catálogo no cambia; solo esta venta.
    expect(despues).toMatchObject({ precio: 80000, existencias: 8 });
  });

  it('rechaza un precio en cero', async () => {
    await http()
      .post('/api/ventas')
      .set('Authorization', como(dueno))
      .send({
        items: [{ productoId: producto.id, cantidad: 1, precioUnit: 0 }],
        metodoPago: 'TARJETA',
      })
      .expect(400);
  });
});
