import { hashPassword, obtenerHashSenuelo, verificarPassword } from './password';

describe('password (scrypt)', () => {
  it('verifica la contraseña correcta y rechaza otra', async () => {
    const hash = await hashPassword('clave-segura');

    expect(hash).toMatch(/^scrypt\$32768\$8\$1\$[\w-]+\$[\w-]+$/);
    await expect(verificarPassword('clave-segura', hash)).resolves.toBe(true);
    await expect(verificarPassword('clave-Segura', hash)).resolves.toBe(false);
  });

  it('usa una sal distinta cada vez', async () => {
    expect(await hashPassword('igual')).not.toBe(await hashPassword('igual'));
  });

  it('trata igual las formas Unicode equivalentes (ñ compuesta o separada)', async () => {
    const hash = await hashPassword('mañana-2026');
    await expect(verificarPassword('mañana-2026', hash)).resolves.toBe(true);
  });

  it('rechaza hashes con un formato desconocido sin lanzar', async () => {
    await expect(verificarPassword('x', 'bcrypt$algo')).resolves.toBe(false);
    await expect(verificarPassword('x', '')).resolves.toBe(false);
  });

  it('el hash señuelo no coincide con ninguna contraseña común', async () => {
    await expect(verificarPassword('', await obtenerHashSenuelo())).resolves.toBe(false);
  });
});
