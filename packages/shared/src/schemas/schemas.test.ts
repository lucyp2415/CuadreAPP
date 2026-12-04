import { describe, expect, it } from 'vitest';
import { loginSchema, registroSchema } from './auth';
import { actualizarNegocioSchema } from './negocio';

function primerMensaje(resultado: { success: boolean; error?: { issues: { message: string }[] } }) {
  return resultado.error?.issues[0]?.message;
}

describe('registroSchema', () => {
  const valido = {
    nombreNegocio: '  Colmado Don Pedro ',
    nombre: 'Pedro Martínez',
    email: '  Pedro@Colmado.DO ',
    password: 'clave-segura',
  };

  it('recorta textos y normaliza el correo a minúsculas', () => {
    expect(registroSchema.parse(valido)).toEqual({
      nombreNegocio: 'Colmado Don Pedro',
      nombre: 'Pedro Martínez',
      email: 'pedro@colmado.do',
      password: 'clave-segura',
    });
  });

  it('pide el nombre del negocio', () => {
    const r = registroSchema.safeParse({ ...valido, nombreNegocio: '   ' });
    expect(primerMensaje(r)).toBe('Escribe el nombre de tu negocio.');
  });

  it('rechaza un correo sin dominio', () => {
    const r = registroSchema.safeParse({ ...valido, email: 'pedro@' });
    expect(r.success).toBe(false);
    expect(primerMensaje(r)).toMatch(/correo no parece válido/);
  });

  it('exige contraseñas de al menos 8 caracteres', () => {
    const r = registroSchema.safeParse({ ...valido, password: '1234567' });
    expect(primerMensaje(r)).toBe('Usa al menos 8 caracteres.');
  });

  it('da un mensaje en español cuando falta un campo', () => {
    const r = registroSchema.safeParse({ ...valido, nombre: undefined });
    expect(primerMensaje(r)).toBe('Escribe tu nombre.');
  });
});

describe('loginSchema', () => {
  it('acepta cualquier contraseña no vacía (la regla de longitud es solo al registrarse)', () => {
    expect(loginSchema.parse({ email: 'A@B.do', password: 'x' })).toEqual({
      email: 'a@b.do',
      password: 'x',
    });
  });

  it('pide la contraseña', () => {
    expect(primerMensaje(loginSchema.safeParse({ email: 'a@b.do', password: '' }))).toBe(
      'Escribe tu contraseña.',
    );
  });
});

describe('actualizarNegocioSchema', () => {
  it('deja fuera lo que no se envía (PATCH parcial)', () => {
    expect(actualizarNegocioSchema.parse({ preciosIncluyenItbis: false })).toEqual({
      preciosIncluyenItbis: false,
    });
  });

  it('convierte los textos vaciados en null para borrarlos', () => {
    expect(actualizarNegocioSchema.parse({ rnc: '', telefono: ' ', direccion: '' })).toEqual({
      rnc: null,
      telefono: null,
      direccion: null,
    });
  });

  it('guarda el RNC solo con dígitos y acepta cédulas', () => {
    expect(actualizarNegocioSchema.parse({ rnc: '1-01-23456-7' }).rnc).toBe('101234567');
    expect(actualizarNegocioSchema.parse({ rnc: '001-1234567-8' }).rnc).toBe('00112345678');
  });

  it('rechaza un RNC con un largo incorrecto', () => {
    expect(primerMensaje(actualizarNegocioSchema.safeParse({ rnc: '12345' }))).toBe(
      'El RNC lleva 9 dígitos (o 11 si es una cédula).',
    );
  });

  it('valida el teléfono', () => {
    expect(actualizarNegocioSchema.parse({ telefono: '(809) 555-1234' }).telefono).toBe(
      '(809) 555-1234',
    );
    expect(actualizarNegocioSchema.safeParse({ telefono: 'llámame' }).success).toBe(false);
  });

  it('no deja vaciar el nombre', () => {
    expect(primerMensaje(actualizarNegocioSchema.safeParse({ nombre: '' }))).toBe(
      'Escribe el nombre de tu negocio.',
    );
  });

  it('rechaza campos que no se pueden cambiar (como el id)', () => {
    expect(actualizarNegocioSchema.safeParse({ id: 'otro-negocio' }).success).toBe(false);
  });
});
