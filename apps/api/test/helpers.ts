import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { SesionRespuesta } from '@cuadre/shared';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { COOKIE_REFRESH } from '../src/modules/auth/refresh-cookie';
import { PrismaService } from '../src/prisma/prisma.service';

export type AppDePrueba = INestApplication<App>;

export async function crearApp(prismaFalso?: Partial<PrismaService>): Promise<AppDePrueba> {
  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (prismaFalso) builder = builder.overrideProvider(PrismaService).useValue(prismaFalso);
  const app = (await builder.compile()).createNestApplication<AppDePrueba>();
  configureApp(app);
  await app.init();
  return app;
}

/** Correo único por test para no depender del estado de la base de datos de prueba. */
export function correoUnico(prefijo = 'prueba'): string {
  return `${prefijo}-${randomUUID().slice(0, 8)}@cuadre.test`;
}

export const PASSWORD = 'clave-de-prueba-123';

export interface Cuenta {
  email: string;
  accessToken: string;
  /** Valor de la cookie del refresh token. */
  refresh: string;
  sesion: SesionRespuesta;
}

/** Extrae el valor de la cookie del refresh token de una respuesta. */
export function cookieRefresh(res: request.Response): string | undefined {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const cookie = cookies.find((c) => c.startsWith(`${COOKIE_REFRESH}=`));
  const valor = cookie?.split(';')[0]?.slice(COOKIE_REFRESH.length + 1);
  return valor === '' ? undefined : valor;
}

export function conCookie(refresh: string): string {
  return `${COOKIE_REFRESH}=${refresh}`;
}

/** Registra un negocio nuevo con su dueño y devuelve la sesión. */
/**
 * Registra un negocio nuevo con su dueño. Con `conCaja` le abre la caja (en 0), que hace falta para vender.
 */
export async function registrar(
  app: AppDePrueba,
  nombreNegocio: string,
  { conCaja = false }: { conCaja?: boolean } = {},
): Promise<Cuenta> {
  const email = correoUnico();
  const res = await request(app.getHttpServer())
    .post('/api/auth/registro')
    .send({ nombreNegocio, nombre: `Dueño de ${nombreNegocio}`, email, password: PASSWORD })
    .expect(201);
  const refresh = cookieRefresh(res);
  if (!refresh) throw new Error('El registro no devolvió la cookie del refresh token');
  const sesion = res.body as SesionRespuesta;
  if (conCaja) {
    await request(app.getHttpServer())
      .post('/api/caja/abrir')
      .set('Authorization', `Bearer ${sesion.accessToken}`)
      .send({ montoInicial: 0 })
      .expect(201);
  }
  return { email, accessToken: sesion.accessToken, refresh, sesion };
}
