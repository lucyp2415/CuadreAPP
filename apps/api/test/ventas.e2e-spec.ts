import { diaEnRD, type ListaVentas, type ProductoDatos, type VentaDatos } from '@cuadre/shared';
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
 * Criterio de listo de la Fase 3: la venta descuenta existencias en una transacción y el
 * ticket sale correcto con ITBIS.
 */
describe('Ventas (e2e)', () => {
  let app: AppDePrueba;
  let prisma: PrismaService;
  let dueno: Cuenta;
  let otro: Cuenta;
  let cajero: { accessToken: string };

  const http = () => request(app.getHttpServer());
  const como = (cuenta: { accessToken: string }) => `Bearer ${cuenta.accessToken}`;

  async function crearProducto(
    cuenta: { accessToken: string },
    datos: Record<string, unknown>,
  ): Promise<ProductoDatos> {
    const res = await http()
      .post('/api/productos')
      .set('Authorization', como(cuenta))
      .send({ itbis: 0, precio: 1000, existencias: 10, ...datos })
      .expect(201);
    return res.body as ProductoDatos;
  }

  const vender = (cuenta: { accessToken: string }, datos: Record<string, unknown>) =>
    http().post('/api/ventas').set('Authorization', como(cuenta)).send(datos);

  const existencias = async (id: string) =>
    (await prisma.producto.findUniqueOrThrow({ where: { id } })).existencias;

  beforeAll(async () => {
    app = await crearApp();
    prisma = app.get(PrismaService);
    dueno = await registrar(app, 'Colmado Ventas', { conCaja: true });
    otro = await registrar(app, 'Colmado Vecino', { conCaja: true });

    const email = correoUnico('cajero');
    await http()
      .post('/api/usuarios')
      .set('Authorization', como(dueno))
      .send({ nombre: 'Cajero', email, password: PASSWORD, rol: 'CAJERO' })
      .expect(201);
    cajero = (await http().post('/api/auth/login').send({ email, password: PASSWORD }).expect(200))
      .body as { accessToken: string };
  });

  afterAll(async () => {
    await app.close();
  });

  describe('ticket con ITBIS', () => {
    it('precios con ITBIS incluido: el total es la suma y el ITBIS se extrae', async () => {
      const refresco = await crearProducto(dueno, { nombre: 'Refresco', precio: 5900, itbis: 18 });
      const arroz = await crearProducto(dueno, { nombre: 'Arroz', precio: 3250, itbis: 0 });

      const res = await vender(dueno, {
        items: [
          { productoId: refresco.id, cantidad: 2 },
          { productoId: arroz.id, cantidad: 3 },
        ],
        metodoPago: 'EFECTIVO',
        recibido: 50000,
      }).expect(201);
      const venta = res.body as VentaDatos;

      expect(venta).toMatchObject({
        subtotal: 19750,
        itbis: 1800,
        total: 21550,
        recibido: 50000,
        devuelta: 28450,
        estado: 'COMPLETADA',
        usuario: { nombre: 'Dueño de Colmado Ventas' },
      });
      expect(venta.items).toEqual([
        expect.objectContaining({
          nombre: 'Refresco',
          cantidad: 2,
          precioUnit: 5900,
          itbis: 1800,
          total: 11800,
        }),
        expect.objectContaining({
          nombre: 'Arroz',
          cantidad: 3,
          precioUnit: 3250,
          itbis: 0,
          total: 9750,
        }),
      ]);
      expect(venta.subtotal + venta.itbis).toBe(venta.total);
    });

    it('precios sin ITBIS: el ITBIS se suma encima', async () => {
      const negocio = await registrar(app, 'Ferretería Sin ITBIS', { conCaja: true });
      await http()
        .patch('/api/negocio')
        .set('Authorization', como(negocio))
        .send({ preciosIncluyenItbis: false })
        .expect(200);
      const clavo = await crearProducto(negocio, { nombre: 'Clavos', precio: 10000, itbis: 18 });

      const res = await vender(negocio, {
        items: [{ productoId: clavo.id, cantidad: 1 }],
        metodoPago: 'TARJETA',
      }).expect(201);
      expect(res.body).toMatchObject({
        subtotal: 10000,
        itbis: 1800,
        total: 11800,
        recibido: null,
        devuelta: null,
      });
    });

    it('descuento en porcentaje: baja la base y el ITBIS se calcula sobre lo que queda', async () => {
      const refresco = await crearProducto(dueno, {
        nombre: 'Refresco Desc',
        precio: 5900,
        itbis: 18,
      });
      const res = await vender(dueno, {
        items: [{ productoId: refresco.id, cantidad: 2 }],
        metodoPago: 'EFECTIVO',
        descuentoPorcentaje: 10,
        recibido: 20000,
      }).expect(201);
      const venta = res.body as VentaDatos;
      expect(venta).toMatchObject({
        subtotal: 10000,
        descuento: 1000,
        descuentoPct: 1000,
        itbis: 1620,
        total: 10620,
        devuelta: 9380,
      });
      expect(venta.subtotal - venta.descuento + venta.itbis).toBe(venta.total);
      // La línea sigue mostrando el precio de lista.
      expect(venta.items[0]).toMatchObject({ total: 11800, itbis: 1620 });

      const mal = await vender(dueno, {
        items: [{ productoId: refresco.id, cantidad: 1 }],
        metodoPago: 'EFECTIVO',
        descuentoPorcentaje: 150,
      }).expect(400);
      expect(mal.body).toMatchObject({ message: 'El descuento no puede pasar de 100 %.' });
    });

    it('el precio lo pone el backend salvo el precio especial explícito (ver precio-especial)', async () => {
      const caro = await crearProducto(dueno, { nombre: 'Whisky', precio: 250000 });
      // Ni totales ni campos inventados: solo `precioUnit`, que queda registrado como precio especial.
      await vender(dueno, {
        items: [{ productoId: caro.id, cantidad: 1, precio: 1 }],
        metodoPago: 'TARJETA',
      }).expect(400);
      await vender(dueno, {
        items: [{ productoId: caro.id, cantidad: 1 }],
        metodoPago: 'TARJETA',
        total: 1,
      }).expect(400);
      const res = await vender(dueno, {
        items: [{ productoId: caro.id, cantidad: 1 }],
        metodoPago: 'TARJETA',
      }).expect(201);
      expect((res.body as VentaDatos).total).toBe(250000);
    });

    it('venta libre: un monto sin producto', async () => {
      const res = await vender(dueno, {
        items: [{ precioUnit: 15000 }, { nombre: 'Recarga', precioUnit: 10000, itbis: 18 }],
        metodoPago: 'EFECTIVO',
      }).expect(201);
      expect(res.body).toMatchObject({
        total: 25000,
        itbis: 1525,
        recibido: 25000,
        devuelta: 0,
        items: [
          expect.objectContaining({ nombre: 'Venta libre', productoId: null, total: 15000 }),
          expect.objectContaining({ nombre: 'Recarga', itbis: 1525, total: 10000 }),
        ] as unknown,
      });
    });

    it('no acepta menos efectivo que el total', async () => {
      const res = await vender(dueno, {
        items: [{ precioUnit: 15000 }],
        metodoPago: 'EFECTIVO',
        recibido: 10000,
      }).expect(400);
      expect(res.body).toMatchObject({
        code: 'EFECTIVO_INSUFICIENTE',
        message: 'Te dieron menos del total: faltan RD$ 50.00.',
      });
    });
  });

  describe('existencias y numeración', () => {
    it('la venta descuenta existencias (también si el producto aparece en dos líneas)', async () => {
      const pan = await crearProducto(dueno, { nombre: 'Pan', existencias: 20 });
      await vender(dueno, {
        items: [
          { productoId: pan.id, cantidad: 3 },
          { productoId: pan.id, cantidad: 2 },
        ],
        metodoPago: 'EFECTIVO',
      }).expect(201);
      expect(await existencias(pan.id)).toBe(15);
    });

    it('ventas simultáneas: números correlativos sin repetir y existencias exactas', async () => {
      const negocio = await registrar(app, 'Colmado Concurrido', { conCaja: true });
      const huevo = await crearProducto(negocio, { nombre: 'Huevo', existencias: 100 });

      const respuestas = await Promise.all(
        Array.from({ length: 10 }, () =>
          vender(negocio, {
            items: [{ productoId: huevo.id, cantidad: 2 }],
            metodoPago: 'EFECTIVO',
          }),
        ),
      );
      expect(respuestas.map((r) => r.status)).toEqual(Array(10).fill(201));
      const numeros = respuestas.map((r) => (r.body as VentaDatos).numero).sort((a, b) => a - b);
      expect(numeros).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      expect(await existencias(huevo.id)).toBe(80);
    });

    it('sin permiso para vender sin existencias, no vende y no deja nada a medias', async () => {
      const negocio = await registrar(app, 'Colmado Estricto', { conCaja: true });
      await http()
        .patch('/api/negocio')
        .set('Authorization', como(negocio))
        .send({ permitirVentaSinStock: false })
        .expect(200);
      const hay = await crearProducto(negocio, { nombre: 'Sal', existencias: 5 });
      const poco = await crearProducto(negocio, { nombre: 'Azúcar', existencias: 1 });

      const res = await vender(negocio, {
        items: [
          { productoId: hay.id, cantidad: 2 },
          { productoId: poco.id, cantidad: 3 },
        ],
        metodoPago: 'EFECTIVO',
      }).expect(409);
      expect(res.body).toMatchObject({
        code: 'SIN_EXISTENCIAS',
        message: 'No hay suficiente Azúcar: quedan 1.',
      });
      // La transacción se deshizo: ni la sal bajó ni hay venta.
      expect(await existencias(hay.id)).toBe(5);
      expect(await prisma.venta.count({ where: { negocioId: negocio.sesion.negocio.id } })).toBe(0);
    });

    it('con permiso, vende aunque quede en negativo (Agotado)', async () => {
      const ultimo = await crearProducto(dueno, { nombre: 'Último', existencias: 1 });
      await vender(dueno, {
        items: [{ productoId: ultimo.id, cantidad: 3 }],
        metodoPago: 'EFECTIVO',
      }).expect(201);
      expect(await existencias(ultimo.id)).toBe(-2);
    });

    it('no vende productos desactivados', async () => {
      const viejo = await crearProducto(dueno, { nombre: 'Viejo' });
      await http()
        .delete(`/api/productos/${viejo.id}`)
        .set('Authorization', como(dueno))
        .expect(204);
      const res = await vender(dueno, {
        items: [{ productoId: viejo.id, cantidad: 1 }],
        metodoPago: 'EFECTIVO',
      }).expect(404);
      expect(res.body).toMatchObject({ code: 'PRODUCTO_NO_ENCONTRADO' });
    });
  });

  describe('anulación', () => {
    it('el dueño anula: devuelve existencias, guarda el motivo y lo audita', async () => {
      const leche = await crearProducto(dueno, { nombre: 'Leche', existencias: 10 });
      const venta = (
        await vender(dueno, {
          items: [{ productoId: leche.id, cantidad: 4 }],
          metodoPago: 'EFECTIVO',
        }).expect(201)
      ).body as VentaDatos;
      expect(await existencias(leche.id)).toBe(6);

      const res = await http()
        .post(`/api/ventas/${venta.id}/anular`)
        .set('Authorization', como(dueno))
        .send({ motivo: 'Se equivocó de producto' })
        .expect(200);
      expect(res.body).toMatchObject({
        estado: 'ANULADA',
        motivoAnulacion: 'Se equivocó de producto',
      });
      expect(await existencias(leche.id)).toBe(10);
      expect(
        await prisma.auditoria.findFirst({
          where: { entidadId: venta.id, accion: 'ANULAR_VENTA' },
        }),
      ).toMatchObject({ usuarioId: dueno.sesion.usuario.id });

      const otraVez = await http()
        .post(`/api/ventas/${venta.id}/anular`)
        .set('Authorization', como(dueno))
        .send({ motivo: 'Otra vez' })
        .expect(409);
      expect(otraVez.body).toMatchObject({ code: 'VENTA_YA_ANULADA' });
      expect(await existencias(leche.id)).toBe(10);
    });

    it('el cajero vende pero no anula', async () => {
      const venta = (
        await vender(cajero, { items: [{ precioUnit: 5000 }], metodoPago: 'TRANSFERENCIA' }).expect(
          201,
        )
      ).body as VentaDatos;
      expect(venta.usuario.nombre).toBe('Cajero');
      await http()
        .post(`/api/ventas/${venta.id}/anular`)
        .set('Authorization', como(cajero))
        .send({ motivo: 'X' })
        .expect(403);
    });
  });

  describe('lista de ventas', () => {
    it('lista las de hoy y el resumen no suma las anuladas', async () => {
      const negocio = await registrar(app, 'Colmado Lista', { conCaja: true });
      await vender(negocio, { items: [{ precioUnit: 10000 }], metodoPago: 'EFECTIVO' }).expect(201);
      const anulada = (
        await vender(negocio, { items: [{ precioUnit: 99900 }], metodoPago: 'TARJETA' }).expect(201)
      ).body as VentaDatos;
      await http()
        .post(`/api/ventas/${anulada.id}/anular`)
        .set('Authorization', como(negocio))
        .send({ motivo: 'Prueba' })
        .expect(200);

      const hoy = diaEnRD();
      const res = await http()
        .get(`/api/ventas?desde=${hoy}&hasta=${hoy}`)
        .set('Authorization', como(negocio))
        .expect(200);
      const lista = res.body as ListaVentas;
      expect(lista.ventas.map((v) => v.numero)).toEqual([2, 1]);
      expect(lista.resumen).toEqual({ cantidad: 1, total: 10000, anuladas: 1 });

      const soloTarjeta = await http()
        .get(`/api/ventas?desde=${hoy}&hasta=${hoy}&metodo=TARJETA`)
        .set('Authorization', como(negocio))
        .expect(200);
      expect((soloTarjeta.body as ListaVentas).ventas.map((v) => v.numero)).toEqual([2]);
    });

    it('un día sin ventas responde vacío', async () => {
      const res = await http()
        .get('/api/ventas?desde=2020-01-01&hasta=2020-01-01')
        .set('Authorization', como(dueno))
        .expect(200);
      expect(res.body).toEqual({ ventas: [], resumen: { cantidad: 0, total: 0, anuladas: 0 } });
    });
  });

  describe('aislamiento entre negocios', () => {
    it('no se puede vender, ver ni anular con datos de otro negocio', async () => {
      const ajeno = await crearProducto(otro, { nombre: 'Ajeno', existencias: 7 });
      await vender(dueno, {
        items: [{ productoId: ajeno.id, cantidad: 1 }],
        metodoPago: 'EFECTIVO',
      }).expect(404);
      expect(await existencias(ajeno.id)).toBe(7);

      const ventaAjena = (
        await vender(otro, {
          items: [{ productoId: ajeno.id, cantidad: 1 }],
          metodoPago: 'EFECTIVO',
        })
      ).body as VentaDatos;
      await http()
        .get(`/api/ventas/${ventaAjena.id}`)
        .set('Authorization', como(dueno))
        .expect(404);
      await http()
        .post(`/api/ventas/${ventaAjena.id}/anular`)
        .set('Authorization', como(dueno))
        .send({ motivo: 'X' })
        .expect(404);

      const hoy = diaEnRD();
      const lista = (
        await http()
          .get(`/api/ventas?desde=${hoy}&hasta=${hoy}`)
          .set('Authorization', como(dueno))
          .expect(200)
      ).body as ListaVentas;
      expect(lista.ventas.some((v) => v.id === ventaAjena.id)).toBe(false);
      // La numeración es por negocio: la primera venta del vecino es la #1.
      expect(ventaAjena.numero).toBe(1);
    });
  });
});
