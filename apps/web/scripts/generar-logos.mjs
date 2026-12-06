#!/usr/bin/env node
/**
 * Genera los logos de Cuadre en apps/web/public (sección 7):
 *   cuadre-simbolo.svg, cuadre-simbolo-mono.svg,
 *   cuadre-logo-horizontal.svg, cuadre-logo-horizontal-blanco.svg
 *
 * La palabra "cuadre" se convierte a trazos con Plus Jakarta Sans 800 para que el logo
 * se vea igual en cualquier lugar, aunque la fuente no esté instalada.
 * Uso: pnpm --filter @cuadre/web logos
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';

const require = createRequire(import.meta.url);
const raiz = dirname(dirname(fileURLToPath(import.meta.url)));
const publico = join(raiz, 'public');

const BRAND = '#FF4375';
const MANGO = '#FFB400';
const INK = '#241A1D';
const BLANCO = '#FFFFFF';

/** Tamaño de la palabra y separación respecto al símbolo (en unidades de la caja de 64). */
const TAM_FUENTE = 48;
const SEPARACION = 14;

// Cuadrícula 2×2: casillas de 14 con radio 4 y separación de 4, centrada en la caja de 64.
const casillas = {
  tl: 'x="16" y="16" width="14" height="14" rx="4"',
  tr: 'x="34" y="16" width="14" height="14" rx="4"',
  bl: 'x="16" y="34" width="14" height="14" rx="4"',
  br: 'cx="41" cy="41" r="7"',
};

function simboloColor() {
  return [
    `<rect width="64" height="64" rx="16" fill="${BRAND}"/>`,
    `<rect ${casillas.tl} fill="${BLANCO}"/>`,
    `<rect ${casillas.tr} fill="${BLANCO}" fill-opacity=".45"/>`,
    `<rect ${casillas.bl} fill="${BLANCO}" fill-opacity=".45"/>`,
    `<circle ${casillas.br} fill="${MANGO}"/>`,
  ].join('');
}

/** Una sola tinta: las casillas quedan caladas (transparentes) para funcionar sobre cualquier fondo. */
function simboloMono(color, id) {
  return [
    `<mask id="${id}">`,
    `<rect width="64" height="64" rx="16" fill="#fff"/>`,
    `<rect ${casillas.tl} fill="#000"/>`,
    `<rect ${casillas.tr} fill="#000" fill-opacity=".45"/>`,
    `<rect ${casillas.bl} fill="#000" fill-opacity=".45"/>`,
    `<circle ${casillas.br} fill="#000"/>`,
    `</mask>`,
    `<rect width="64" height="64" rx="16" fill="${color}" mask="url(#${id})"/>`,
  ].join('');
}

function svg({ ancho, alto, minY = 0, titulo, contenido }) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${minY} ${ancho} ${alto}" ` +
    `width="${ancho}" height="${alto}" role="img" aria-label="${titulo}">` +
    `<title>${titulo}</title>${contenido}</svg>\n`
  );
}

const redondear = (n) => Math.round(n * 100) / 100;

// --- Palabra "cuadre" a trazos ---
const archivoFuente =
  require.resolve('@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-800-normal.woff');
const buffer = readFileSync(archivoFuente);
const fuente = opentype.parse(
  buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
);

const escala = TAM_FUENTE / fuente.unitsPerEm;
const alturaX = (fuente.tables.os2?.sxHeight ?? fuente.unitsPerEm * 0.52) * escala;
// La banda de la altura x queda centrada con el símbolo.
const lineaBase = 32 + alturaX / 2;

/**
 * Arma la palabra glifo por glifo (avance + kerning). opentype.js 2.0 no soporta una
 * sustitución `ccmp` de esta fuente, y "cuadre" no lleva ligaduras.
 */
function trazarPalabra(texto, x, y) {
  const trazo = new opentype.Path();
  const glifos = [...texto].map((letra) => fuente.charToGlyph(letra));
  let cursor = x;
  glifos.forEach((glifo, i) => {
    trazo.extend(glifo.getPath(cursor, y, TAM_FUENTE));
    const siguiente = glifos[i + 1];
    const kerning = siguiente ? fuente.getKerningValue(glifo, siguiente) : 0;
    cursor += ((glifo.advanceWidth ?? 0) + kerning) * escala;
  });
  return trazo;
}

const medida = trazarPalabra('cuadre', 0, lineaBase).getBoundingBox();
const xTexto = 64 + SEPARACION - medida.x1;
const palabra = trazarPalabra('cuadre', xTexto, lineaBase);
const caja = palabra.getBoundingBox();
const datosPalabra = palabra.toPathData(2);

const ancho = Math.ceil(caja.x2);
const minY = Math.floor(Math.min(0, caja.y1));
const alto = Math.ceil(Math.max(64, caja.y2)) - minY;

const archivos = {
  'cuadre-simbolo.svg': svg({ ancho: 64, alto: 64, titulo: 'Cuadre', contenido: simboloColor() }),
  'cuadre-simbolo-mono.svg': svg({
    ancho: 64,
    alto: 64,
    titulo: 'Cuadre',
    contenido: simboloMono(INK, 'cuadre-mono'),
  }),
  'cuadre-logo-horizontal.svg': svg({
    ancho,
    alto,
    minY,
    titulo: 'Cuadre',
    contenido: simboloColor() + `<path d="${datosPalabra}" fill="${INK}"/>`,
  }),
  'cuadre-logo-horizontal-blanco.svg': svg({
    ancho,
    alto,
    minY,
    titulo: 'Cuadre',
    contenido:
      simboloMono(BLANCO, 'cuadre-blanco') + `<path d="${datosPalabra}" fill="${BLANCO}"/>`,
  }),
};

for (const [nombre, contenido] of Object.entries(archivos)) {
  writeFileSync(join(publico, nombre), contenido);
  console.log(`✔ public/${nombre} (${contenido.length} bytes)`);
}
console.log(
  `Palabra: fuente ${TAM_FUENTE}, línea base ${redondear(lineaBase)}, caja ${ancho}×${alto} (minY ${minY})`,
);
