import type { ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Env } from '../../config/env';
import type { RequestAutenticada } from '../auth/usuario-token';
import { ES_PUBLICO, ROLES } from '../decorators/auth.decorators';
import { AppException } from '../errors/app.exception';
import { JwtAuthGuard } from './jwt-auth.guard';
import { OrigenPermitidoGuard } from './origen-permitido.guard';
import { RolesGuard } from './roles.guard';

const SECRETO = 'secreto-de-access-para-pruebas-unitarias-12';

function contexto(req: Partial<RequestAutenticada>, metadatos: Record<string, unknown> = {}) {
  const handler = () => undefined;
  for (const [clave, valor] of Object.entries(metadatos))
    Reflect.defineMetadata(clave, valor, handler);
  return {
    getHandler: () => handler,
    getClass: () => Object,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

async function codigoDe(fn: () => unknown): Promise<string | undefined> {
  try {
    await fn();
    return undefined;
  } catch (error) {
    return error instanceof AppException ? error.code : 'OTRO';
  }
}

describe('JwtAuthGuard', () => {
  const jwt = new JwtService({ secret: SECRETO });
  const guard = new JwtAuthGuard(new Reflector(), jwt);

  it('deja pasar las rutas @Publico() sin token', async () => {
    await expect(
      guard.canActivate(contexto({ headers: {} }, { [ES_PUBLICO]: true })),
    ).resolves.toBe(true);
  });

  it('pone en req.usuario el negocio y el rol del token', async () => {
    const token = await jwt.signAsync({ sub: 'usr-1', negocioId: 'neg-1', rol: 'CAJERO' });
    const req: Partial<RequestAutenticada> = { headers: { authorization: `Bearer ${token}` } };

    await expect(guard.canActivate(contexto(req))).resolves.toBe(true);
    expect(req.usuario).toEqual({ usuarioId: 'usr-1', negocioId: 'neg-1', rol: 'CAJERO' });
  });

  it('rechaza sin token, con otro esquema o con un token sin negocio', async () => {
    expect(await codigoDe(() => guard.canActivate(contexto({ headers: {} })))).toBe(
      'NO_AUTENTICADO',
    );
    expect(
      await codigoDe(() =>
        guard.canActivate(contexto({ headers: { authorization: 'Basic abc' } })),
      ),
    ).toBe('NO_AUTENTICADO');

    const sinNegocio = await jwt.signAsync({ sub: 'usr-1', rol: 'DUENO' });
    expect(
      await codigoDe(() =>
        guard.canActivate(contexto({ headers: { authorization: `Bearer ${sinNegocio}` } })),
      ),
    ).toBe('NO_AUTENTICADO');

    const rolInventado = await jwt.signAsync({ sub: 'usr-1', negocioId: 'neg-1', rol: 'ADMIN' });
    expect(
      await codigoDe(() =>
        guard.canActivate(contexto({ headers: { authorization: `Bearer ${rolInventado}` } })),
      ),
    ).toBe('NO_AUTENTICADO');
  });
});

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());
  const dueno = { usuarioId: 'u', negocioId: 'n', rol: 'DUENO' as const };
  const cajero = { ...dueno, rol: 'CAJERO' as const };

  it('sin @Roles deja pasar a cualquier usuario autenticado', () => {
    expect(guard.canActivate(contexto({ usuario: cajero }))).toBe(true);
  });

  it('aplica @Roles("DUENO")', async () => {
    expect(guard.canActivate(contexto({ usuario: dueno }, { [ROLES]: ['DUENO'] }))).toBe(true);
    expect(
      await codigoDe(() =>
        guard.canActivate(contexto({ usuario: cajero }, { [ROLES]: ['DUENO'] })),
      ),
    ).toBe('SIN_PERMISO');
  });
});

describe('OrigenPermitidoGuard', () => {
  const config = {
    get: () => 'http://localhost:5173, https://app.cuadre.do',
  } as unknown as ConfigService<Env, true>;
  const guard = new OrigenPermitidoGuard(config);

  it('acepta la web de Cuadre y los clientes sin Origin', () => {
    expect(guard.canActivate(contexto({ headers: { origin: 'https://app.cuadre.do' } }))).toBe(
      true,
    );
    expect(guard.canActivate(contexto({ headers: {} }))).toBe(true);
  });

  it('rechaza otros orígenes', async () => {
    expect(
      await codigoDe(() =>
        guard.canActivate(contexto({ headers: { origin: 'https://malo.example' } })),
      ),
    ).toBe('ORIGEN_NO_PERMITIDO');
  });
});
