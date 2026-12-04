import {
  type ArgumentsHost,
  BadRequestException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { AppException } from '../errors/app.exception';
import { AllExceptionsFilter } from './all-exceptions.filter';

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  it('conserva el mensaje y el código de AppException', () => {
    expect(
      filter.toApiError(
        new AppException(HttpStatus.CONFLICT, 'CAJA_YA_ABIERTA', 'Ya hay una caja abierta.'),
      ),
    ).toEqual({ statusCode: 409, code: 'CAJA_YA_ABIERTA', message: 'Ya hay una caja abierta.' });
  });

  it('traduce las excepciones de Nest al español', () => {
    expect(filter.toApiError(new NotFoundException('Cannot GET /api/nada'))).toEqual({
      statusCode: 404,
      code: 'NO_ENCONTRADO',
      message: 'No encontramos lo que buscas.',
    });
    expect(filter.toApiError(new BadRequestException())).toMatchObject({
      statusCode: 400,
      code: 'SOLICITUD_INVALIDA',
    });
  });

  it('mapea errores conocidos de Prisma', () => {
    expect(filter.toApiError({ code: 'P2002', message: 'Unique constraint failed' })).toEqual({
      statusCode: 409,
      code: 'DUPLICADO',
      message: 'Ya existe un registro con esos datos.',
    });
  });

  it('oculta los detalles de errores inesperados', () => {
    expect(filter.toApiError(new Error('connection string secreta'))).toEqual({
      statusCode: 500,
      code: 'ERROR_INTERNO',
      message: 'Algo salió mal de nuestro lado. Intenta de nuevo en un momento.',
    });
  });

  it('responde con el estado y el cuerpo correctos', () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as unknown as ArgumentsHost;

    filter.catch(new NotFoundException(), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ code: 'NO_ENCONTRADO' }));
  });
});
