import {
  DemasiadosIntentosException,
  LIMITE_POR_CORREO,
  LIMITE_POR_IP,
  LimiteIntentosService,
} from './limite-intentos.service';

const MINUTO = 60_000;

function bloqueo(
  limites: LimiteIntentosService,
  ip: string | undefined,
  email: string,
): DemasiadosIntentosException | undefined {
  try {
    limites.verificar(ip, email);
    return undefined;
  } catch (error) {
    if (error instanceof DemasiadosIntentosException) return error;
    throw error;
  }
}

describe('LimiteIntentosService', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-04T12:00:00Z') });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('deja intentar hasta el máximo de fallos por correo y luego bloquea', () => {
    const limites = new LimiteIntentosService();
    for (let i = 0; i < LIMITE_POR_CORREO.max; i++) {
      expect(bloqueo(limites, '1.1.1.1', 'a@b.do')).toBeUndefined();
      limites.registrarFallo('1.1.1.1', 'a@b.do');
    }

    const error = bloqueo(limites, '2.2.2.2', 'a@b.do');
    expect(error?.code).toBe('DEMASIADOS_INTENTOS');
    expect(error?.segundos).toBe(15 * 60);
    expect(error?.message).toBe(
      'Hubo demasiados intentos fallidos. Espera 15 minutos y vuelve a intentarlo.',
    );
    // Otro correo desde otra IP no se ve afectado.
    expect(bloqueo(limites, '2.2.2.2', 'otro@b.do')).toBeUndefined();
  });

  it('la ventana es deslizante: al vencer el fallo más viejo se libera un intento', () => {
    const limites = new LimiteIntentosService();
    for (let i = 0; i < LIMITE_POR_CORREO.max; i++) {
      limites.registrarFallo(undefined, 'a@b.do');
      jest.advanceTimersByTime(MINUTO);
    }
    // Pasaron 5 min desde el primer fallo: faltan 10 para que venza.
    expect(bloqueo(limites, undefined, 'a@b.do')?.segundos).toBe(10 * 60);

    jest.advanceTimersByTime(10 * MINUTO);
    expect(bloqueo(limites, undefined, 'a@b.do')).toBeUndefined();
  });

  it('limita también por IP aunque cada intento use un correo distinto', () => {
    const limites = new LimiteIntentosService();
    for (let i = 0; i < LIMITE_POR_IP.max; i++) {
      limites.registrarFallo('9.9.9.9', `correo-${String(i)}@b.do`);
    }
    expect(bloqueo(limites, '9.9.9.9', 'nuevo@b.do')?.code).toBe('DEMASIADOS_INTENTOS');
    expect(bloqueo(limites, '8.8.8.8', 'nuevo@b.do')).toBeUndefined();
  });

  it('entrar bien borra los fallos del correo', () => {
    const limites = new LimiteIntentosService();
    for (let i = 0; i < LIMITE_POR_CORREO.max - 1; i++) limites.registrarFallo(undefined, 'a@b.do');
    limites.registrarExito('a@b.do');
    limites.registrarFallo(undefined, 'a@b.do');

    expect(bloqueo(limites, undefined, 'a@b.do')).toBeUndefined();
  });

  it('dice "1 minuto" cuando falta poco', () => {
    expect(new DemasiadosIntentosException(20).message).toBe(
      'Hubo demasiados intentos fallidos. Espera 1 minuto y vuelve a intentarlo.',
    );
  });
});
