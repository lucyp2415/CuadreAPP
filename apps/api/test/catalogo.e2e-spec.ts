import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { CatalogoDatos, EnlaceCatalogo, ProductoDatos } from '@cuadre/shared';
import request from 'supertest';
import {
  type AppDePrueba,
  type Cuenta,
  correoUnico,
  crearApp,
  PASSWORD,
  registrar,
} from './helpers';

/** Un JPEG mínimo: solo importa la firma FF D8 FF del principio. */
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('Fotos de productos y catálogo (e2e)', () => {
  let app: AppDePrueba;
  let dueno: Cuenta;
  let otro: Cuenta;
  let cajero: { accessToken: string };

  const http = () => request(app.getHttpServer());
  const como = (cuenta: { accessToken: string }) => `Bearer ${cuenta.accessToken}`;

  async function crearProducto(cuenta: Cuenta, datos: Record<string, unknown>) {
    const res = await http()
      .post('/api/productos')
      .set('Authorization', como(cuenta))
      .send({ itbis: 0, precio: 5000, ...datos })
      .expect(201);
    return res.body as ProductoDatos;
  }

  async function crearCategoria(cuenta: Cuenta, nombre: string) {
    const res = await http()
      .post('/api/categorias')
      .set('Authorization', como(cuenta))
      .send({ nombre })
      .expect(201);
    return (res.body as { id: string }).id;
  }

  const rutaEnDisco = (imagenUrl: string) =>
    join(process.env.FOTOS_DIR ?? '', imagenUrl.replace('/fotos/', ''));

  beforeAll(async () => {
    app = await crearApp();
    dueno = await registrar(app, 'Tienda con Fotos');
    otro = await registrar(app, 'Tienda Ajena');

    const email = correoUnico('cajero');
    await http()
      .post('/api/usuarios')
      .set('Authorization', como(dueno))
      .send({ nombre: 'Cajero', email, password: PASSWORD, rol: 'CAJERO' })
      .expect(201);
    const login = await http()
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    cajero = login.body as { accessToken: string };
  });

  afterAll(async () => {
    await app.close();
  });

  describe('fotos', () => {
    it('el dueño pone, cambia y quita la foto; la vieja se borra del disco', async () => {
      const producto = await crearProducto(dueno, { nombre: 'Perfume' });

      const puesta = await http()
        .put(`/api/productos/${producto.id}/foto`)
        .set('Authorization', como(dueno))
        .attach('foto', JPEG, { filename: 'foto.jpg', contentType: 'image/jpeg' })
        .expect(200);
      const primera = (puesta.body as ProductoDatos).imagenUrl ?? '';
      expect(primera).toMatch(/^\/fotos\/[a-z0-9]{32}\.jpg$/);
      expect(existsSync(rutaEnDisco(primera))).toBe(true);

      // Cualquiera la puede ver (sale en el catálogo público), y se guarda en caché para siempre.
      const vista = await http().get(`/api${primera}`).expect(200);
      expect(vista.headers['content-type']).toBe('image/jpeg');
      expect(vista.headers['cache-control']).toContain('immutable');
      expect(Buffer.compare(vista.body as Buffer, JPEG)).toBe(0);

      const cambiada = await http()
        .put(`/api/productos/${producto.id}/foto`)
        .set('Authorization', como(dueno))
        .attach('foto', JPEG, { filename: 'otra.jpg', contentType: 'image/jpeg' })
        .expect(200);
      const segunda = (cambiada.body as ProductoDatos).imagenUrl ?? '';
      expect(segunda).not.toBe(primera);
      expect(existsSync(rutaEnDisco(primera))).toBe(false);
      await http().get(`/api${primera}`).expect(404);

      const quitada = await http()
        .delete(`/api/productos/${producto.id}/foto`)
        .set('Authorization', como(dueno))
        .expect(200);
      expect((quitada.body as ProductoDatos).imagenUrl).toBeNull();
      expect(existsSync(rutaEnDisco(segunda))).toBe(false);
    });

    it('rechaza lo que no es JPEG y la petición sin foto', async () => {
      const producto = await crearProducto(dueno, { nombre: 'Crema' });
      const res = await http()
        .put(`/api/productos/${producto.id}/foto`)
        .set('Authorization', como(dueno))
        .attach('foto', PNG, { filename: 'foto.png', contentType: 'image/png' })
        .expect(400);
      expect(res.body).toMatchObject({ code: 'FOTO_INVALIDA' });

      const sin = await http()
        .put(`/api/productos/${producto.id}/foto`)
        .set('Authorization', como(dueno))
        .expect(400);
      expect(sin.body).toMatchObject({ code: 'FOTO_REQUERIDA' });
    });

    it('el cajero no cambia fotos y nadie toca las de otro negocio', async () => {
      const producto = await crearProducto(dueno, { nombre: 'Jabón' });
      await http()
        .put(`/api/productos/${producto.id}/foto`)
        .set('Authorization', como(cajero))
        .attach('foto', JPEG, { filename: 'foto.jpg', contentType: 'image/jpeg' })
        .expect(403);
      await http()
        .put(`/api/productos/${producto.id}/foto`)
        .set('Authorization', como(otro))
        .attach('foto', JPEG, { filename: 'foto.jpg', contentType: 'image/jpeg' })
        .expect(404);
      await http()
        .delete(`/api/productos/${producto.id}/foto`)
        .set('Authorization', como(otro))
        .expect(404);
    });

    it('no sirve archivos que no son fotos (sin salir de la carpeta)', async () => {
      await http().get('/api/fotos/..%2F..%2Fpackage.json').expect(404);
      await http().get('/api/fotos/no-existe.jpg').expect(404);
      await http()
        .get(`/api/fotos/${'a'.repeat(32)}.jpg`)
        .expect(404);
    });
  });

  describe('catálogo', () => {
    let tienda: Cuenta;

    beforeAll(async () => {
      tienda = await registrar(app, 'Tienda Catálogo');
      const perfumes = await crearCategoria(tienda, 'Perfumes');
      const carteras = await crearCategoria(tienda, 'Carteras');
      await crearProducto(tienda, { nombre: 'Zafiro', precio: 150_000, categoriaId: perfumes });
      await crearProducto(tienda, {
        nombre: 'Ámbar',
        precio: 100_000,
        itbis: 18,
        categoriaId: perfumes,
      });
      await crearProducto(tienda, {
        nombre: 'Cartera roja',
        precio: 80_000,
        categoriaId: carteras,
      });
      await crearProducto(tienda, { nombre: 'Llavero', precio: 10_000 });
      const inactivo = await crearProducto(tienda, { nombre: 'Viejo', categoriaId: carteras });
      await http()
        .delete(`/api/productos/${inactivo.id}`)
        .set('Authorization', como(tienda))
        .expect(204);
      await crearCategoria(tienda, 'Vacía');
    });

    it('agrupa los activos por categoría, sin costo ni existencias, y "Otros" al final', async () => {
      const res = await http().get('/api/catalogo').set('Authorization', como(tienda)).expect(200);
      const catalogo = res.body as CatalogoDatos;
      expect(catalogo.negocio.nombre).toBe('Tienda Catálogo');
      expect(catalogo.categorias.map((c) => c.nombre)).toEqual(['Carteras', 'Perfumes', 'Otros']);
      expect(catalogo.categorias[1]?.productos.map((p) => p.nombre)).toEqual(['Ámbar', 'Zafiro']);
      expect(catalogo.categorias[2]).toMatchObject({ id: null });
      expect(Object.keys(catalogo.categorias[0]?.productos[0] ?? {}).sort()).toEqual([
        'id',
        'imagenUrl',
        'nombre',
        'precio',
      ]);
    });

    it('el precio es lo que paga el cliente (con ITBIS si los precios no lo incluyen)', async () => {
      await http()
        .patch('/api/negocio')
        .set('Authorization', como(tienda))
        .send({ preciosIncluyenItbis: false })
        .expect(200);
      const res = await http().get('/api/catalogo').set('Authorization', como(tienda)).expect(200);
      const perfumes = (res.body as CatalogoDatos).categorias.find((c) => c.nombre === 'Perfumes');
      expect(perfumes?.productos.find((p) => p.nombre === 'Ámbar')?.precio).toBe(118_000);
      expect(perfumes?.productos.find((p) => p.nombre === 'Zafiro')?.precio).toBe(150_000);
      await http()
        .patch('/api/negocio')
        .set('Authorization', como(tienda))
        .send({ preciosIncluyenItbis: true })
        .expect(200);
    });

    it('el enlace público: apagado al principio, el dueño lo crea, cambia y apaga', async () => {
      const inicial = await http()
        .get('/api/catalogo/enlace')
        .set('Authorization', como(tienda))
        .expect(200);
      expect(inicial.body).toEqual({ token: null });

      const creado = await http()
        .post('/api/catalogo/enlace')
        .set('Authorization', como(tienda))
        .expect(200);
      const { token } = creado.body as EnlaceCatalogo;
      expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);

      // Sin sesión.
      const publico = await http()
        .get(`/api/catalogo/publico/${token ?? ''}`)
        .expect(200);
      expect((publico.body as CatalogoDatos).negocio.nombre).toBe('Tienda Catálogo');

      const nuevo = await http()
        .post('/api/catalogo/enlace')
        .set('Authorization', como(tienda))
        .expect(200);
      const otroToken = (nuevo.body as EnlaceCatalogo).token ?? '';
      expect(otroToken).not.toBe(token);
      const viejo = await http()
        .get(`/api/catalogo/publico/${token ?? ''}`)
        .expect(404);
      expect(viejo.body).toMatchObject({ code: 'CATALOGO_NO_ENCONTRADO' });

      await http().delete('/api/catalogo/enlace').set('Authorization', como(tienda)).expect(204);
      await http().get(`/api/catalogo/publico/${otroToken}`).expect(404);
      await http().get('/api/catalogo/publico/cualquier-cosa').expect(404);
    });

    it('el cajero ve el catálogo y el enlace, pero no lo crea ni lo apaga', async () => {
      await http().get('/api/catalogo').set('Authorization', como(cajero)).expect(200);
      await http().get('/api/catalogo/enlace').set('Authorization', como(cajero)).expect(200);
      await http().post('/api/catalogo/enlace').set('Authorization', como(cajero)).expect(403);
      await http().delete('/api/catalogo/enlace').set('Authorization', como(cajero)).expect(403);
    });

    it('el catálogo con sesión es solo del negocio propio', async () => {
      const res = await http().get('/api/catalogo').set('Authorization', como(otro)).expect(200);
      expect((res.body as CatalogoDatos).negocio.nombre).toBe('Tienda Ajena');
      await http().get('/api/catalogo').expect(401);
    });
  });
});
