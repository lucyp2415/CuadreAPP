// Servidor de producción de la web (Railway): sirve `dist` como SPA y, si se define
// API_INTERNAL_URL, pasa `/api/*` a la API por la red privada.
//
// ¿Por qué un proxy? Sin dominio propio, web y API viven en dominios distintos de
// `*.up.railway.app`, y Safari (y cada vez más navegadores) bloquea la cookie de sesión entre
// sitios: la gente tendría que volver a entrar cada vez que abre la app. Con el proxy todo sale
// del mismo dominio, la cookie es de "primera parte" y basta `SameSite=Lax`.
//
// Solo usa módulos de Node: sin dependencias que instalar en producción.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGzip } from 'node:zlib';

const DIST = resolve(fileURLToPath(new URL('.', import.meta.url)), 'dist');
const PORT = Number(process.env.PORT ?? 3000);
const API = process.env.API_INTERNAL_URL ? new URL(process.env.API_INTERNAL_URL) : null;

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};
const COMPRIMIBLES = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest', '.txt']);

const CABECERAS_SEGURIDAD = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

// Cabeceras "hop-by-hop": no se reenvían (RFC 9110 §7.6.1).
const SALTO = new Set([
  'connection',
  'keep-alive',
  'proxy-connection',
  'transfer-encoding',
  'upgrade',
  'te',
  'trailer',
]);

function errorApi(res) {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(
    JSON.stringify({
      statusCode: 502,
      code: 'API_NO_DISPONIBLE',
      message: 'No pudimos comunicarnos con el servidor. Intenta de nuevo en un momento.',
    }),
  );
}

/** Reenvía la petición a la API tal cual (método, ruta, cookies, cuerpo en stream). */
function proxy(req, res) {
  const cabeceras = {};
  for (const [nombre, valor] of Object.entries(req.headers)) {
    if (!SALTO.has(nombre) && valor !== undefined) cabeceras[nombre] = valor;
  }
  cabeceras.host = API.host;
  // X-Forwarded-For llega del borde de Railway con la IP real; se pasa igual (la API confía en
  // un solo salto). Si no viene, se pone la del socket.
  cabeceras['x-forwarded-for'] ??= req.socket.remoteAddress ?? '';
  cabeceras['x-forwarded-proto'] ??= 'https';
  cabeceras['x-forwarded-host'] ??= req.headers.host ?? '';

  const cliente = API.protocol === 'https:' ? https : http;
  const salida = cliente.request(
    {
      protocol: API.protocol,
      hostname: API.hostname,
      port: API.port || (API.protocol === 'https:' ? 443 : 80),
      method: req.method,
      path: req.url,
      headers: cabeceras,
      timeout: 30_000,
    },
    (respuesta) => {
      const devueltas = {};
      for (const [nombre, valor] of Object.entries(respuesta.headers)) {
        if (!SALTO.has(nombre) && valor !== undefined) devueltas[nombre] = valor;
      }
      res.writeHead(respuesta.statusCode ?? 502, devueltas);
      respuesta.pipe(res);
    },
  );
  salida.on('timeout', () => salida.destroy(new Error('timeout')));
  salida.on('error', (error) => {
    console.error(`[proxy] ${req.method} ${req.url}: ${error.message}`);
    errorApi(res);
  });
  req.pipe(salida);
}

async function archivo(ruta) {
  try {
    const info = await stat(ruta);
    return info.isFile() ? info : null;
  } catch {
    return null;
  }
}

async function estatico(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
    return;
  }
  const { pathname } = new URL(req.url ?? '/', 'http://x');
  let ruta = normalize(join(DIST, decodeURIComponent(pathname)));
  if (ruta !== DIST && !ruta.startsWith(DIST + sep)) {
    res.writeHead(400);
    res.end();
    return;
  }
  let info = await archivo(ruta);
  if (!info) {
    // Rutas de la app (/vender, /clientes/123…) → index.html. Un archivo que falta → 404.
    if (extname(pathname)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...CABECERAS_SEGURIDAD });
      res.end('No encontrado');
      return;
    }
    ruta = join(DIST, 'index.html');
    info = await archivo(ruta);
    if (!info) {
      res.writeHead(500);
      res.end('Falta dist/index.html: corre el build de la web.');
      return;
    }
  }

  const ext = extname(ruta);
  const cabeceras = {
    'Content-Type': TIPOS[ext] ?? 'application/octet-stream',
    // Los archivos de /assets llevan hash en el nombre: se guardan para siempre. El resto
    // (index.html, logos) se revisa en cada visita para tomar la versión nueva al desplegar.
    'Cache-Control': pathname.startsWith('/assets/')
      ? 'public, max-age=31536000, immutable'
      : 'no-cache',
    'Last-Modified': info.mtime.toUTCString(),
    ...CABECERAS_SEGURIDAD,
  };
  const gzip = COMPRIMIBLES.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  if (gzip) {
    cabeceras['Content-Encoding'] = 'gzip';
    cabeceras.Vary = 'Accept-Encoding';
  } else {
    cabeceras['Content-Length'] = info.size;
  }
  res.writeHead(200, cabeceras);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const lectura = createReadStream(ruta);
  (gzip ? lectura.pipe(createGzip()) : lectura).pipe(res);
}

const servidor = http.createServer((req, res) => {
  const url = req.url ?? '/';
  if (API && (url === '/api' || url.startsWith('/api/'))) {
    proxy(req, res);
    return;
  }
  estatico(req, res).catch((error) => {
    console.error(error);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});

servidor.listen(PORT, '0.0.0.0', () => {
  console.log(
    `Web lista en el puerto ${String(PORT)}` +
      (API ? ` (API por ${API.origin})` : ' (sin proxy: usa VITE_API_URL)'),
  );
});

// Railway manda SIGTERM al desplegar una versión nueva: se terminan las peticiones en curso.
process.on('SIGTERM', () => {
  servidor.close(() => process.exit(0));
});
