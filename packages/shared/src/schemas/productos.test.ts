import { describe, expect, it } from 'vitest';
import {
  actualizarProductoSchema,
  ajusteStockSchema,
  categoriaSchema,
  crearProductoSchema,
  listarProductosSchema,
  MONTO_MAXIMO,
} from './productos';
import { actualizarUsuarioSchema, crearUsuarioSchema } from './usuarios';

function primerMensaje(resultado: { success: boolean; error?: { issues: { message: string }[] } }) {
  return resultado.error?.issues[0]?.message;
}

describe('crearProductoSchema', () => {
  const valido = { nombre: '  Arroz Selecto 5 lb ', precio: 32500, itbis: 0 };

  it('acepta lo mínimo y pone existencias en 0', () => {
    expect(crearProductoSchema.parse(valido)).toEqual({
      nombre: 'Arroz Selecto 5 lb',
      precio: 32500,
      itbis: 0,
      existencias: 0,
    });
  });

  it('convierte código y categoría vacíos en null', () => {
    expect(crearProductoSchema.parse({ ...valido, codigo: ' ', categoriaId: '' })).toMatchObject({
      codigo: null,
      categoriaId: null,
    });
  });

  it('exige precio mayor que cero y en centavos enteros', () => {
    expect(primerMensaje(crearProductoSchema.safeParse({ ...valido, precio: 0 }))).toBe(
      'El precio tiene que ser mayor que cero.',
    );
    expect(primerMensaje(crearProductoSchema.safeParse({ ...valido, precio: 10.5 }))).toBe(
      'El monto va en centavos enteros.',
    );
    expect(
      primerMensaje(crearProductoSchema.safeParse({ ...valido, precio: MONTO_MAXIMO + 1 })),
    ).toBe('Ese monto es demasiado grande.');
  });

  it('solo acepta ITBIS de 0 o 18', () => {
    expect(crearProductoSchema.safeParse({ ...valido, itbis: 18 }).success).toBe(true);
    expect(primerMensaje(crearProductoSchema.safeParse({ ...valido, itbis: 16 }))).toBe(
      'El ITBIS es 0 % o 18 %.',
    );
  });

  it('no acepta existencias negativas ni campos extra', () => {
    expect(primerMensaje(crearProductoSchema.safeParse({ ...valido, existencias: -1 }))).toBe(
      'La cantidad no puede ser negativa.',
    );
    expect(crearProductoSchema.safeParse({ ...valido, negocioId: 'otro' }).success).toBe(false);
  });
});

describe('actualizarProductoSchema', () => {
  it('permite cambiar solo un campo', () => {
    expect(actualizarProductoSchema.parse({ precio: 5000 })).toEqual({ precio: 5000 });
  });

  it('no deja cambiar las existencias directamente', () => {
    expect(primerMensaje(actualizarProductoSchema.safeParse({ existencias: 10 }))).toBe(
      'Hay un campo que no se puede cambiar aquí (las existencias se ajustan aparte).',
    );
  });

  it('permite borrar el costo con null', () => {
    expect(actualizarProductoSchema.parse({ costo: null })).toEqual({ costo: null });
  });
});

describe('ajusteStockSchema', () => {
  it('entrada y salida necesitan una cantidad mayor que cero', () => {
    expect(primerMensaje(ajusteStockSchema.safeParse({ tipo: 'ENTRADA', cantidad: 0 }))).toBe(
      'La cantidad tiene que ser mayor que cero.',
    );
    expect(ajusteStockSchema.parse({ tipo: 'SALIDA', cantidad: 2, motivo: 'Se dañó' })).toEqual({
      tipo: 'SALIDA',
      cantidad: 2,
      motivo: 'Se dañó',
    });
  });

  it('un conteo puede dejar el producto en cero', () => {
    expect(ajusteStockSchema.safeParse({ tipo: 'CONTEO', cantidad: 0 }).success).toBe(true);
  });

  it('rechaza un tipo desconocido', () => {
    expect(primerMensaje(ajusteStockSchema.safeParse({ tipo: 'ROBO', cantidad: 1 }))).toBe(
      'Elige qué pasó: entró, salió o lo contaste.',
    );
  });
});

describe('listarProductosSchema', () => {
  it('convierte la query de texto', () => {
    expect(listarProductosSchema.parse({ buscar: ' arroz ', agotados: 'true', page: '2' })).toEqual(
      { buscar: 'arroz', agotados: true, page: 2 },
    );
  });

  it('la página empieza en 1', () => {
    expect(listarProductosSchema.parse({}).page).toBe(1);
    expect(listarProductosSchema.safeParse({ page: '0' }).success).toBe(false);
  });
});

describe('categoriaSchema', () => {
  it('exige nombre', () => {
    expect(primerMensaje(categoriaSchema.safeParse({ nombre: '  ' }))).toBe(
      'Escribe el nombre de la categoría.',
    );
  });
});

describe('usuarios', () => {
  it('crea un cajero con correo normalizado', () => {
    expect(
      crearUsuarioSchema.parse({
        nombre: 'Juan',
        email: ' Juan@Colmado.DO',
        password: 'clave-segura',
        rol: 'CAJERO',
      }),
    ).toEqual({
      nombre: 'Juan',
      email: 'juan@colmado.do',
      password: 'clave-segura',
      rol: 'CAJERO',
    });
  });

  it('pide un rol válido y una contraseña de 8 caracteres', () => {
    const base = { nombre: 'Juan', email: 'juan@colmado.do', password: 'clave-segura' };
    expect(primerMensaje(crearUsuarioSchema.safeParse({ ...base, rol: 'ADMIN' }))).toBe(
      'Elige si es dueño o vendedor/a.',
    );
    expect(
      primerMensaje(crearUsuarioSchema.safeParse({ ...base, rol: 'CAJERO', password: 'corta' })),
    ).toBe('Usa al menos 8 caracteres.');
  });

  it('al actualizar no deja tocar el negocio', () => {
    expect(actualizarUsuarioSchema.parse({ activo: false })).toEqual({ activo: false });
    expect(actualizarUsuarioSchema.safeParse({ negocioId: 'otro' }).success).toBe(false);
  });
});
