import type { AjusteStockRespuesta, CategoriaDatos, Pagina, ProductoDatos } from '@cuadre/shared';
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

describe('Productos, categorías e inventario (e2e)', () => {
  let app: AppDePrueba;
  let prisma: PrismaService;
  let dueno: Cuenta;
  let otro: Cuenta;
  let cajero: { accessToken: string };
  let bebidas: CategoriaDatos;

  const http = () => request(app.getHttpServer());
  const como = (cuenta: { accessToken: string }) => `Bearer ${cuenta.accessToken}`;

  async function crearProducto(
    cuenta: { accessToken: string },
    datos: Record<string, unknown>,
  ): Promise<ProductoDatos> {
    const res = await http()
      .post('/api/productos')
      .set('Authorization', como(cuenta))
      .send({ itbis: 18, precio: 5000, ...datos })
      .expect(201);
    return res.body as ProductoDatos;
  }

  async function listar(cuenta: { accessToken: string }, query = '') {
    const res = await http()
      .get(`/api/productos${query}`)
      .set('Authorization', como(cuenta))
      .expect(200);
    return res.body as Pagina<ProductoDatos>;
  }

  beforeAll(async () => {
    app = await crearApp();
    prisma = app.get(PrismaService);
    dueno = await registrar(app, 'Colmado Inventario');
    otro = await registrar(app, 'Ferretería Ajena');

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

    const res = await http()
      .post('/api/categorias')
      .set('Authorization', como(dueno))
      .send({ nombre: 'Bebidas' })
      .expect(201);
    bebidas = res.body as CategoriaDatos;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('categorías', () => {
    it('no deja repetir el nombre (sin importar mayúsculas)', async () => {
      const res = await http()
        .post('/api/categorias')
        .set('Authorization', como(dueno))
        .send({ nombre: ' BEBIDAS ' })
        .expect(409);
      expect(res.body).toMatchObject({ code: 'CATEGORIA_EXISTE' });
    });

    it('al borrarla, sus productos quedan sin categoría', async () => {
      const res = await http()
        .post('/api/categorias')
        .set('Authorization', como(dueno))
        .send({ nombre: 'Temporal' })
        .expect(201);
      const temporal = res.body as CategoriaDatos;
      const producto = await crearProducto(dueno, { nombre: 'Vela', categoriaId: temporal.id });

      await http()
        .delete(`/api/categorias/${temporal.id}`)
        .set('Authorization', como(dueno))
        .expect(204);

      const leido = await http()
        .get(`/api/productos/${producto.id}`)
        .set('Authorization', como(dueno))
        .expect(200);
      expect((leido.body as ProductoDatos).categoria).toBeNull();
    });

    it('cuenta los productos activos de cada una', async () => {
      await crearProducto(dueno, { nombre: 'Agua 1 L', categoriaId: bebidas.id });
      const res = await http().get('/api/categorias').set('Authorization', como(dueno)).expect(200);
      const lista = res.body as CategoriaDatos[];
      expect(lista.find((c) => c.id === bebidas.id)?.productos).toBeGreaterThanOrEqual(1);
    });
  });

  describe('productos', () => {
    it('el dueño crea un producto completo', async () => {
      const producto = await crearProducto(dueno, {
        nombre: '  Refresco Rojo 20 oz ',
        codigo: '7460001',
        categoriaId: bebidas.id,
        precio: 6000,
        costo: 4200,
        existencias: 24,
      });
      expect(producto).toMatchObject({
        nombre: 'Refresco Rojo 20 oz',
        codigo: '7460001',
        categoria: { id: bebidas.id, nombre: 'Bebidas' },
        precio: 6000,
        costo: 4200,
        itbis: 18,
        existencias: 24,
        activo: true,
      });
    });

    it('busca por nombre o código sin importar mayúsculas, y filtra por categoría', async () => {
      await crearProducto(dueno, { nombre: 'Salami Induveca', codigo: 'SAL-01' });

      expect((await listar(dueno, '?buscar=salami')).items.map((p) => p.nombre)).toEqual([
        'Salami Induveca',
      ]);
      expect((await listar(dueno, '?buscar=sal-0')).items.map((p) => p.nombre)).toEqual([
        'Salami Induveca',
      ]);
      const deBebidas = await listar(dueno, `?categoriaId=${bebidas.id}`);
      expect(deBebidas.items.every((p) => p.categoria?.id === bebidas.id)).toBe(true);
    });

    it('no deja dos productos activos con el mismo código', async () => {
      await crearProducto(dueno, { nombre: 'Café 1', codigo: 'CAF-9' });
      const res = await http()
        .post('/api/productos')
        .set('Authorization', como(dueno))
        .send({ nombre: 'Café 2', codigo: 'caf-9', precio: 100, itbis: 0 })
        .expect(409);
      expect(res.body).toMatchObject({
        code: 'CODIGO_EN_USO',
        message: 'Ese código ya lo tiene otro producto: Café 1.',
      });
    });

    it('edita el precio pero no deja tocar las existencias directamente', async () => {
      const producto = await crearProducto(dueno, { nombre: 'Pan sobao', existencias: 10 });
      const res = await http()
        .patch(`/api/productos/${producto.id}`)
        .set('Authorization', como(dueno))
        .send({ precio: 1500, costo: null })
        .expect(200);
      expect(res.body).toMatchObject({ precio: 1500, costo: null, existencias: 10 });

      await http()
        .patch(`/api/productos/${producto.id}`)
        .set('Authorization', como(dueno))
        .send({ existencias: 99 })
        .expect(400);
    });

    it('desactivar lo saca de la lista pero se puede seguir leyendo', async () => {
      const producto = await crearProducto(dueno, { nombre: 'Producto Viejo Único' });
      await http()
        .delete(`/api/productos/${producto.id}`)
        .set('Authorization', como(dueno))
        .expect(204);

      expect((await listar(dueno, '?buscar=Viejo Único')).total).toBe(0);
      const leido = await http()
        .get(`/api/productos/${producto.id}`)
        .set('Authorization', como(dueno))
        .expect(200);
      expect((leido.body as ProductoDatos).activo).toBe(false);

      const desactivados = await listar(dueno, '?desactivados=true&buscar=Viejo Único');
      expect(desactivados.items.map((p) => p.id)).toEqual([producto.id]);
      await http()
        .get('/api/productos?desactivados=true')
        .set('Authorization', como(cajero))
        .expect(403);
    });

    it('pagina de 30 en 30', async () => {
      const pagina = await registrar(app, 'Tienda Grande');
      await prisma.producto.createMany({
        data: Array.from({ length: 35 }, (_, i) => ({
          negocioId: pagina.sesion.negocio.id,
          nombre: `Artículo ${String(i).padStart(2, '0')}`,
          precio: 100,
        })),
      });

      const primera = await listar(pagina);
      const segunda = await listar(pagina, '?page=2');
      expect(primera).toMatchObject({ total: 35, pagina: 1, porPagina: 30 });
      expect(primera.items).toHaveLength(30);
      expect(segunda.items.map((p) => p.nombre)).toEqual([
        'Artículo 30',
        'Artículo 31',
        'Artículo 32',
        'Artículo 33',
        'Artículo 34',
      ]);
    });
  });

  describe('ajuste de existencias', () => {
    let producto: ProductoDatos;

    const ajustar = (datos: Record<string, unknown>, esperado = 200) =>
      http()
        .post(`/api/productos/${producto.id}/ajuste-stock`)
        .set('Authorization', como(dueno))
        .send(datos)
        .expect(esperado);

    beforeAll(async () => {
      producto = await crearProducto(dueno, { nombre: 'Leche Rica 1 L', existencias: 5 });
    });

    it('entrada suma, salida resta y conteo fija la cantidad', async () => {
      const entrada = (await ajustar({ tipo: 'ENTRADA', cantidad: 12 }))
        .body as AjusteStockRespuesta;
      expect(entrada).toMatchObject({ antes: 5, despues: 17, producto: { existencias: 17 } });

      const salida = (await ajustar({ tipo: 'SALIDA', cantidad: 2, motivo: 'Se dañaron' }))
        .body as AjusteStockRespuesta;
      expect(salida).toMatchObject({ antes: 17, despues: 15 });

      const conteo = (await ajustar({ tipo: 'CONTEO', cantidad: 14 })).body as AjusteStockRespuesta;
      expect(conteo).toMatchObject({ antes: 15, despues: 14 });
    });

    it('no deja sacar más de lo que hay', async () => {
      const res = await ajustar({ tipo: 'SALIDA', cantidad: 1000 }, 409);
      expect(res.body).toMatchObject({ code: 'EXISTENCIAS_INSUFICIENTES' });
    });

    it('queda en la auditoría con quién, antes y después', async () => {
      const registros = await prisma.auditoria.findMany({
        where: { entidadId: producto.id, accion: 'AJUSTE_STOCK' },
        orderBy: { creadoEn: 'asc' },
      });
      expect(registros).toHaveLength(3);
      expect(registros[1]).toMatchObject({
        negocioId: dueno.sesion.negocio.id,
        usuarioId: dueno.sesion.usuario.id,
        datos: { tipo: 'SALIDA', cantidad: 2, motivo: 'Se dañaron', antes: 17, despues: 15 },
      });
    });

    it('el filtro de agotados muestra los que llegaron a cero', async () => {
      await ajustar({ tipo: 'CONTEO', cantidad: 0 });
      const agotados = await listar(dueno, '?agotados=true');
      expect(agotados.items.map((p) => p.id)).toContain(producto.id);
      expect(agotados.items.every((p) => p.existencias <= 0)).toBe(true);
    });
  });

  describe('cajero', () => {
    it('ve los productos pero no el costo', async () => {
      const lista = await listar(cajero, '?buscar=Refresco Rojo');
      expect(lista.items[0]).toMatchObject({ nombre: 'Refresco Rojo 20 oz', costo: null });
    });

    it('no puede crear, editar, desactivar ni ajustar', async () => {
      const { items } = await listar(dueno);
      const id = items[0]?.id ?? '';
      await http()
        .post('/api/productos')
        .set('Authorization', como(cajero))
        .send({ nombre: 'X', precio: 100, itbis: 0 })
        .expect(403);
      await http()
        .patch(`/api/productos/${id}`)
        .set('Authorization', como(cajero))
        .send({ precio: 1 })
        .expect(403);
      await http().delete(`/api/productos/${id}`).set('Authorization', como(cajero)).expect(403);
      await http()
        .post(`/api/productos/${id}/ajuste-stock`)
        .set('Authorization', como(cajero))
        .send({ tipo: 'ENTRADA', cantidad: 1 })
        .expect(403);
      await http()
        .post('/api/categorias')
        .set('Authorization', como(cajero))
        .send({ nombre: 'X' })
        .expect(403);
    });
  });

  describe('aislamiento entre negocios', () => {
    let ajeno: ProductoDatos;

    beforeAll(async () => {
      ajeno = await crearProducto(otro, { nombre: 'Martillo', existencias: 3, costo: 20000 });
    });

    it('cada negocio ve solo sus productos y categorías', async () => {
      const deOtro = await listar(otro);
      expect(deOtro.items.map((p) => p.nombre)).toEqual(['Martillo']);
      expect((await listar(dueno, '?buscar=Martillo')).total).toBe(0);

      const categorias = await http()
        .get('/api/categorias')
        .set('Authorization', como(otro))
        .expect(200);
      expect(categorias.body).toEqual([]);
    });

    it('no puede leer, cambiar, desactivar ni ajustar un producto ajeno', async () => {
      const ruta = `/api/productos/${ajeno.id}`;
      await http().get(ruta).set('Authorization', como(dueno)).expect(404);
      await http().patch(ruta).set('Authorization', como(dueno)).send({ precio: 1 }).expect(404);
      await http().delete(ruta).set('Authorization', como(dueno)).expect(404);
      await http()
        .post(`${ruta}/ajuste-stock`)
        .set('Authorization', como(dueno))
        .send({ tipo: 'CONTEO', cantidad: 0 })
        .expect(404);

      const intacto = await prisma.producto.findUniqueOrThrow({ where: { id: ajeno.id } });
      expect(intacto).toMatchObject({ precio: 5000, existencias: 3, activo: true });
    });

    it('no puede usar ni tocar una categoría ajena', async () => {
      const res = await http()
        .post('/api/productos')
        .set('Authorization', como(otro))
        .send({ nombre: 'Clavo', precio: 100, itbis: 0, categoriaId: bebidas.id })
        .expect(404);
      expect(res.body).toMatchObject({ code: 'CATEGORIA_NO_ENCONTRADA' });

      await http()
        .patch(`/api/categorias/${bebidas.id}`)
        .set('Authorization', como(otro))
        .send({ nombre: 'Robada' })
        .expect(404);
      await http()
        .delete(`/api/categorias/${bebidas.id}`)
        .set('Authorization', como(otro))
        .expect(404);
    });
  });
});
