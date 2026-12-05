import type { ClienteDatos, VentaDatos } from '@cuadre/shared';
import request from 'supertest';
import { type AppDePrueba, type Cuenta, crearApp, registrar } from './helpers';

/**
 * Ficha de clientes frecuentes (nombre, apellido, teléfono, correo y dirección) y cliente
 * opcional en cualquier venta, no solo en el fiado.
 */
describe('Clientes: ficha y cliente en la venta (e2e)', () => {
  let app: AppDePrueba;
  let dueno: Cuenta;
  let otro: Cuenta;

  const http = () => request(app.getHttpServer());
  const como = (c: Cuenta) => `Bearer ${c.accessToken}`;

  beforeAll(async () => {
    app = await crearApp();
    dueno = await registrar(app, 'Boutique Frecuentes', { conCaja: true });
    otro = await registrar(app, 'Otra boutique', { conCaja: true });
  });

  afterAll(async () => {
    await app.close();
  });

  it('guarda la ficha completa, valida el correo y busca por apellido o correo', async () => {
    const malo = await http()
      .post('/api/clientes')
      .set('Authorization', como(dueno))
      .send({ nombre: 'Rosa', email: 'rosa-sin-arroba' })
      .expect(400);
    expect(JSON.stringify(malo.body)).toContain('Ese correo no parece válido');

    const rosa = (
      await http()
        .post('/api/clientes')
        .set('Authorization', como(dueno))
        .send({
          nombre: 'Rosa',
          apellido: 'Peña',
          telefono: '809-555-0123',
          email: ' Rosa.Pena@Correo.com ',
          direccion: 'Calle Duarte #12, Santiago',
        })
        .expect(201)
    ).body as ClienteDatos;
    expect(rosa).toMatchObject({
      nombre: 'Rosa',
      apellido: 'Peña',
      telefono: '8095550123',
      email: 'rosa.pena@correo.com',
      direccion: 'Calle Duarte #12, Santiago',
    });

    for (const buscar of ['peña', 'correo.com']) {
      const lista = (
        await http()
          .get(`/api/clientes?buscar=${encodeURIComponent(buscar)}`)
          .set('Authorization', como(dueno))
          .expect(200)
      ).body as ClienteDatos[];
      expect(lista.map((c) => c.id)).toEqual([rosa.id]);
    }

    // Vaciar el correo lo borra.
    const sinCorreo = (
      await http()
        .patch(`/api/clientes/${rosa.id}`)
        .set('Authorization', como(dueno))
        .send({ email: '' })
        .expect(200)
    ).body as ClienteDatos;
    expect(sinCorreo.email).toBeNull();
  });

  it('una venta normal puede llevar cliente (opcional) y no cambia su saldo de fiado', async () => {
    const juan = (
      await http()
        .post('/api/clientes')
        .set('Authorization', como(dueno))
        .send({ nombre: 'Juan', apellido: 'Pérez' })
        .expect(201)
    ).body as ClienteDatos;

    const venta = (
      await http()
        .post('/api/ventas')
        .set('Authorization', como(dueno))
        .send({ items: [{ precioUnit: 50000 }], metodoPago: 'TARJETA', clienteId: juan.id })
        .expect(201)
    ).body as VentaDatos;
    expect(venta.cliente).toEqual({ id: juan.id, nombre: 'Juan Pérez' });

    const ficha = (
      await http().get(`/api/clientes/${juan.id}`).set('Authorization', como(dueno)).expect(200)
    ).body as ClienteDatos;
    expect(ficha.saldo).toBe(0);

    // Sin cliente también se vende; y el cliente de otro negocio no sirve.
    await http()
      .post('/api/ventas')
      .set('Authorization', como(dueno))
      .send({ items: [{ precioUnit: 1000 }], metodoPago: 'EFECTIVO' })
      .expect(201);
    await http()
      .post('/api/ventas')
      .set('Authorization', como(otro))
      .send({ items: [{ precioUnit: 1000 }], metodoPago: 'EFECTIVO', clienteId: juan.id })
      .expect(404);
  });
});
