import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

async function crearApp(prismaFalso?: Partial<PrismaService>): Promise<INestApplication<App>> {
  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (prismaFalso) builder = builder.overrideProvider(PrismaService).useValue(prismaFalso);
  const app = (await builder.compile()).createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();
  return app;
}

describe('GET /api/health (con la base de datos real)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await crearApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('responde 200 con la base de datos conectada', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);

    expect(res.body).toMatchObject({ estado: 'ok', baseDeDatos: 'ok' });
  });

  it('devuelve los errores en formato { statusCode, message, code } en español', async () => {
    const res = await request(app.getHttpServer()).get('/api/no-existe').expect(404);

    expect(res.body).toEqual({
      statusCode: 404,
      code: 'NO_ENCONTRADO',
      message: 'No encontramos lo que buscas.',
    });
  });
});

describe('GET /api/health (base de datos caída)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const prismaFalso: Partial<PrismaService> = {
      $queryRaw: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      onModuleInit: jest.fn(),
      onModuleDestroy: jest.fn(),
    };
    app = await crearApp(prismaFalso);
  });

  afterAll(async () => {
    await app.close();
  });

  it('responde 503 sin tumbar la API', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(503);

    expect(res.body).toEqual({
      statusCode: 503,
      code: 'BASE_DE_DATOS_NO_DISPONIBLE',
      message: 'La base de datos no responde.',
    });
  });
});
