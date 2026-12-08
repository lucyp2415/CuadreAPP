import { formatPorcentaje, formatRD, numeroVenta } from '@cuadre/shared';
import type { ReceiptProps } from '../../components/ui';
import { formatFecha, formatFechaHora } from '../../lib/fechas';
import { nombreMetodo } from './ticket';

/** Ancho del ticket en caracteres (letra mono: todos miden igual). */
export const COLUMNAS = 34;

export type LineaTicket =
  | { tipo: 'texto'; texto: string; fuerte?: boolean; centro?: boolean; alerta?: boolean }
  | { tipo: 'separador' };

/** Corta un texto en renglones de `ancho` caracteres, por palabras cuando se puede. */
export function partir(texto: string, ancho: number): string[] {
  const renglones: string[] = [];
  let actual = '';
  for (const palabra of texto.split(/\s+/).filter(Boolean)) {
    let resto = palabra;
    while (resto.length > ancho) {
      if (actual) {
        renglones.push(actual);
        actual = '';
      }
      renglones.push(resto.slice(0, ancho));
      resto = resto.slice(ancho);
    }
    if (!actual) actual = resto;
    else if (actual.length + 1 + resto.length <= ancho) actual += ` ${resto}`;
    else {
      renglones.push(actual);
      actual = resto;
    }
  }
  if (actual) renglones.push(actual);
  return renglones.length > 0 ? renglones : [''];
}

/** Texto a la izquierda y monto a la derecha; si no caben, el texto baja y el monto va al final. */
function dosColumnas(izquierda: string, derecha: string, fuerte = false): LineaTicket[] {
  // La sangría (p. ej. las partes del pago combinado) se conserva en el primer renglón.
  const sangria = /^ */.exec(izquierda)?.[0] ?? '';
  const renglones = partir(izquierda, COLUMNAS - sangria.length);
  renglones[0] = sangria + (renglones[0] ?? '');
  const ultimo = renglones[renglones.length - 1] ?? '';
  const lineas: LineaTicket[] = renglones
    .slice(0, -1)
    .map((texto) => ({ tipo: 'texto', texto, fuerte }));
  if (ultimo.length + 1 + derecha.length <= COLUMNAS) {
    lineas.push({
      tipo: 'texto',
      texto: ultimo + ' '.repeat(COLUMNAS - ultimo.length - derecha.length) + derecha,
      fuerte,
    });
  } else {
    lineas.push({ tipo: 'texto', texto: ultimo, fuerte });
    lineas.push({ tipo: 'texto', texto: derecha.padStart(COLUMNAS), fuerte });
  }
  return lineas;
}

function centrado(texto: string, extra: { fuerte?: boolean; alerta?: boolean } = {}) {
  return partir(texto, COLUMNAS).map((t): LineaTicket => ({
    tipo: 'texto',
    texto: t,
    centro: true,
    ...extra,
  }));
}

/** Los renglones del ticket, igual que el que se ve en pantalla. */
export function lineasTicket(t: Omit<ReceiptProps, 'className'>): LineaTicket[] {
  const descuento = t.descuento ?? 0;
  const lineas: LineaTicket[] = [
    ...centrado(t.negocio.nombre, { fuerte: true }),
    ...(t.negocio.rnc ? centrado(`RNC ${t.negocio.rnc}`) : []),
    ...(t.negocio.direccion ? centrado(t.negocio.direccion) : []),
    ...(t.negocio.telefono ? centrado(`Tel. ${t.negocio.telefono}`) : []),
    ...(t.anulada ? centrado('VENTA ANULADA', { fuerte: true, alerta: true }) : []),
    { tipo: 'separador' },
    ...dosColumnas('Factura', numeroVenta(t.numero), true),
    ...dosColumnas('Fecha', formatFechaHora(t.fecha)),
    ...(t.vendedor ? dosColumnas('Vendedor/a', t.vendedor) : []),
    ...(t.cliente ? dosColumnas('Cliente', t.cliente) : []),
    { tipo: 'separador' },
    ...t.items.flatMap((i) =>
      dosColumnas(`${String(i.cantidad)} × ${i.nombre}`, formatRD(i.total)),
    ),
    { tipo: 'separador' },
    ...dosColumnas('Subtotal', formatRD(t.subtotal)),
    ...(descuento > 0
      ? dosColumnas(
          t.descuentoPct ? `Descuento (${formatPorcentaje(t.descuentoPct)})` : 'Descuento',
          formatRD(-descuento),
        )
      : []),
    ...dosColumnas('ITBIS', formatRD(t.itbis)),
    ...dosColumnas('Total', formatRD(t.total), true),
    { tipo: 'separador' },
    ...dosColumnas('Método de pago', nombreMetodo(t.metodoPago)),
    ...(t.metodoPago === 'MIXTO'
      ? (t.pagos ?? []).flatMap((p) =>
          dosColumnas(`  ${nombreMetodo(p.metodo)}`, formatRD(p.monto)),
        )
      : []),
    ...(t.recibido != null
      ? dosColumnas(
          t.metodoPago === 'MIXTO' ? 'Efectivo recibido' : 'Efectivo',
          formatRD(t.recibido),
        )
      : []),
    ...(t.devuelta != null ? dosColumnas('Devuelta', formatRD(t.devuelta)) : []),
    { tipo: 'separador' },
    ...(t.cambiosHasta
      ? centrado(`Cambios hasta el ${formatFecha(t.cambiosHasta)}`, { fuerte: true })
      : []),
    ...centrado('Gracias por su compra · Hecho con Cuadre'),
  ];
  return lineas;
}

const FUENTE = "'JetBrains Mono', ui-monospace, Menlo, monospace";
const TAMANO = 15;
const ALTO_LINEA = 22;
const MARGEN = 20;
const ESCALA = 2; // nítida en pantallas de alta densidad

/** Dibuja el ticket como imagen PNG (fondo blanco, letra mono, como el impreso). */
export async function imagenTicket(t: Omit<ReceiptProps, 'className'>): Promise<Blob> {
  // La letra del ticket se descarga al usarla: hay que esperarla antes de dibujar.
  try {
    await Promise.all([
      document.fonts.load(`${String(TAMANO)}px ${FUENTE}`),
      document.fonts.load(`700 ${String(TAMANO)}px ${FUENTE}`),
    ]);
  } catch {
    // Sin la letra se dibuja con la mono del sistema.
  }

  const lineas = lineasTicket(t);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador no puede crear la imagen del ticket.');

  ctx.font = `700 ${String(TAMANO)}px ${FUENTE}`;
  const anchoLetra = ctx.measureText('M').width;
  const ancho = Math.ceil(MARGEN * 2 + anchoLetra * COLUMNAS);
  const alto = Math.ceil(
    MARGEN * 2 + lineas.reduce((s, l) => s + (l.tipo === 'separador' ? 16 : ALTO_LINEA), 0),
  );
  canvas.width = ancho * ESCALA;
  canvas.height = alto * ESCALA;
  ctx.scale(ESCALA, ESCALA);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ancho, alto);
  ctx.textBaseline = 'middle';

  let y = MARGEN;
  for (const linea of lineas) {
    if (linea.tipo === 'separador') {
      ctx.strokeStyle = '#8a7a7e';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(MARGEN, y + 8.5);
      ctx.lineTo(ancho - MARGEN, y + 8.5);
      ctx.stroke();
      y += 16;
      continue;
    }
    ctx.font = `${linea.fuerte ? '700 ' : ''}${String(TAMANO)}px ${FUENTE}`;
    ctx.fillStyle = linea.alerta ? '#b42318' : '#241a1d';
    // Letra por letra en su columna: así los montos quedan alineados aunque cambie la letra.
    const inicio = linea.centro
      ? MARGEN + ((COLUMNAS - linea.texto.length) * anchoLetra) / 2
      : MARGEN;
    for (let i = 0; i < linea.texto.length; i++) {
      const letra = linea.texto.charAt(i);
      if (letra !== ' ') ctx.fillText(letra, inicio + i * anchoLetra, y + ALTO_LINEA / 2);
    }
    y += ALTO_LINEA;
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('No pudimos crear la imagen del ticket.'));
    }, 'image/png');
  });
}

/**
 * Copia la imagen del ticket para pegarla en WhatsApp (Ctrl+V). El permiso de copiar se pide
 * en el mismo clic: se le pasa la promesa de la imagen a `ClipboardItem` en vez de esperarla
 * antes, porque si se espera el navegador ya no lo cuenta como un clic y no copia nada.
 */
export async function copiarTicket(t: Omit<ReceiptProps, 'className'>): Promise<void> {
  if (typeof ClipboardItem === 'undefined' || typeof navigator.clipboard.write !== 'function') {
    throw new Error('Este navegador no deja copiar imágenes.');
  }
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': imagenTicket(t) })]);
}

export type ResultadoCompartir = 'compartido' | 'cancelado' | 'copiado' | 'descargado';

/**
 * Comparte el ticket como imagen. Con la hoja de compartir del sistema (celular, Windows y
 * Mac) la persona elige WhatsApp. Si el navegador no comparte archivos, copia la imagen para
 * pegarla en WhatsApp y además la descarga.
 */
export async function compartirTicket(
  t: Omit<ReceiptProps, 'className'>,
): Promise<ResultadoCompartir> {
  const blob = await imagenTicket(t);
  const nombre = `ticket-${numeroVenta(t.numero).replace('#', '')}.png`;
  const archivo = new File([blob], nombre, { type: 'image/png' });

  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo] });
      return 'compartido';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelado';
      // Otro error: seguimos con copiar/descargar.
    }
  }

  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(blob);
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => {
    URL.revokeObjectURL(enlace.href);
  }, 10_000);

  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return 'copiado';
  } catch {
    return 'descargado';
  }
}
