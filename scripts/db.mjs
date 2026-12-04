#!/usr/bin/env node
/**
 * PostgreSQL de desarrollo: `pnpm db:up | db:down | db:status`.
 *
 * - Si hay Docker, usa docker-compose.yml.
 * - Si no, usa un PostgreSQL portable con `pg_ctl` (binarios en el PATH o en PG_BIN)
 *   y el directorio de datos de PGDATA (por defecto: %LOCALAPPDATA%/cuadre-pgdata o ~/.cuadre-pgdata).
 *   La primera vez lo inicializa con usuario, clave y base `cuadre`.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const accion = process.argv[2] ?? 'start';
const PUERTO = process.env.PGPORT ?? '5432';
const USUARIO = 'cuadre';

function ejecutar(cmd, args, opciones = {}) {
  return spawnSync(cmd, args, { stdio: 'inherit', shell: false, ...opciones });
}

function existe(cmd, args = ['--version']) {
  const r = spawnSync(cmd, args, { stdio: 'ignore' });
  return r.status === 0;
}

/** Carpeta de binarios: PG_BIN, o el PostgreSQL portable en %LOCALAPPDATA%/Programs/pgsql, o el PATH. */
const PORTABLE_BIN = process.env.LOCALAPPDATA
  ? join(process.env.LOCALAPPDATA, 'Programs', 'pgsql', 'bin')
  : undefined;

function bin(nombre) {
  const dir =
    process.env.PG_BIN ?? (PORTABLE_BIN && existsSync(PORTABLE_BIN) ? PORTABLE_BIN : undefined);
  const exe = process.platform === 'win32' ? `${nombre}.exe` : nombre;
  return dir ? join(dir, exe) : exe;
}

function usarDocker() {
  const args = { start: ['up', '-d', '--wait'], stop: ['down'], status: ['ps'] }[accion];
  if (!args) return salirConUso();
  const r = ejecutar('docker', ['compose', ...args]);
  process.exit(r.status ?? 1);
}

function usarPortable() {
  const pgCtl = bin('pg_ctl');
  if (!existe(pgCtl)) {
    console.error(
      'No encontré Docker ni pg_ctl. Instala Docker o PostgreSQL, o indica la carpeta de binarios en PG_BIN.',
    );
    process.exit(1);
  }
  const base = process.env.LOCALAPPDATA ?? homedir();
  const pgdata =
    process.env.PGDATA ?? join(base, process.env.LOCALAPPDATA ? 'cuadre-pgdata' : '.cuadre-pgdata');
  const log = join(pgdata, 'server.log');

  if (accion === 'status') process.exit(ejecutar(pgCtl, ['-D', pgdata, 'status']).status ?? 1);
  if (accion === 'stop')
    process.exit(ejecutar(pgCtl, ['-D', pgdata, 'stop', '-m', 'fast']).status ?? 1);
  if (accion !== 'start') return salirConUso();

  if (!existsSync(join(pgdata, 'PG_VERSION'))) {
    console.log(`Inicializando PostgreSQL en ${pgdata}…`);
    const tmp = mkdtempSync(join(tmpdir(), 'cuadre-'));
    const pwfile = join(tmp, 'pw');
    writeFileSync(pwfile, USUARIO);
    const r = ejecutar(bin('initdb'), [
      '-D',
      pgdata,
      '-U',
      USUARIO,
      `--pwfile=${pwfile}`,
      '-E',
      'UTF8',
      '--locale=C',
      '--auth=scram-sha-256',
    ]);
    rmSync(tmp, { recursive: true, force: true });
    if (r.status !== 0) process.exit(r.status ?? 1);
  }

  const corriendo = spawnSync(pgCtl, ['-D', pgdata, 'status'], { stdio: 'ignore' }).status === 0;
  if (corriendo) {
    console.log('PostgreSQL ya está corriendo.');
  } else {
    const r = ejecutar(pgCtl, ['-D', pgdata, '-l', log, '-o', `-p ${PUERTO}`, '-w', 'start']);
    if (r.status !== 0) process.exit(r.status ?? 1);
  }

  // Crea la base `cuadre` si no existe (createdb falla sin daño si ya existe).
  const env = { ...process.env, PGPASSWORD: USUARIO };
  const r = spawnSync(bin('createdb'), ['-U', USUARIO, '-h', 'localhost', '-p', PUERTO, 'cuadre'], {
    env,
    encoding: 'utf8',
  });
  if (r.status === 0) console.log('Base de datos "cuadre" creada.');
  console.log(`Listo: postgresql://${USUARIO}:${USUARIO}@localhost:${PUERTO}/cuadre`);
}

function salirConUso() {
  console.error('Uso: node scripts/db.mjs <start|stop|status>');
  process.exit(1);
}

if (process.env.CUADRE_DB !== 'portable' && existe('docker', ['compose', 'version'])) usarDocker();
else usarPortable();
