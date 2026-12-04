import { loginSchema } from '@cuadre/shared';
import { AppException } from '../errors/app.exception';
import { ZodValidationPipe } from './zod-validation.pipe';

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(loginSchema);

  function errorDe(valor: unknown): AppException {
    try {
      pipe.transform(valor);
    } catch (error) {
      if (error instanceof AppException) return error;
    }
    throw new Error('Se esperaba una AppException');
  }

  it('devuelve los datos ya transformados por el esquema', () => {
    expect(pipe.transform({ email: ' Ana@Tienda.DO ', password: 'x' })).toEqual({
      email: 'ana@tienda.do',
      password: 'x',
    });
  });

  it('responde 400 DATOS_INVALIDOS con el mensaje en español del esquema', () => {
    const error = errorDe({ email: 'ana@tienda.do', password: '' });
    expect(error.getStatus()).toBe(400);
    expect(error.code).toBe('DATOS_INVALIDOS');
    expect(error.message).toBe('Escribe tu contraseña.');
  });

  it('usa un mensaje genérico si el cuerpo no es un objeto', () => {
    expect(errorDe(undefined).message).toBe('Revisa los datos que enviaste.');
  });
});
