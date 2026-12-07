import { type CatalogoDatos, formatRD } from '@cuadre/shared';
import { formatFecha } from '../../lib/fechas';
import { urlFoto } from '../../lib/fotos';

// Medidas en milímetros (A4: 210 × 297).
const ANCHO = 210;
const ALTO = 297;
const MARGEN = 12;
const COLUMNAS = 3;
const ESPACIO = 6;
const ANCHO_TARJETA = (ANCHO - MARGEN * 2 - ESPACIO * (COLUMNAS - 1)) / COLUMNAS;
const ALTO_FOTO = ANCHO_TARJETA;
const ALTO_TARJETA = ALTO_FOTO + 19;
const PIE = 10;

const TINTA: [number, number, number] = [36, 26, 29];
const TINTA_SUAVE: [number, number, number] = [102, 90, 93];
const MARCA: [number, number, number] = [255, 67, 117];
const MARCA_SUAVE: [number, number, number] = [255, 219, 197];
const MARCA_TINTA: [number, number, number] = [176, 20, 74];
const LINEA: [number, number, number] = [226, 216, 208];

const REEMPLAZOS: Record<string, string> = {
  '‘': "'",
  '’': "'",
  '“': '"',
  '”': '"',
  '–': '-',
  '—': '-',
  '−': '-',
  '…': '...',
  '•': '·',
};

/**
 * Las letras básicas del PDF (Helvetica) solo traen el alfabeto latino (tildes y ñ incluidas).
 * Lo demás se cambia por lo más parecido o se quita, para que no salgan símbolos raros.
 */
export function textoPdf(texto: string): string {
  let salida = '';
  for (const letra of texto.normalize('NFC')) {
    const codigo = letra.codePointAt(0) ?? 0;
    const reemplazo = REEMPLAZOS[letra];
    if (codigo <= 0xff) salida += letra;
    else if (reemplazo !== undefined) salida += reemplazo;
    else {
      const base = letra.normalize('NFD').charAt(0);
      if ((base.codePointAt(0) ?? 0x100) <= 0xff) salida += base;
    }
  }
  return salida.replace(/\s+/g, ' ').trim();
}

function iniciales(nombre: string): string {
  return textoPdf(nombre)
    .split(' ')
    .slice(0, 2)
    .map((palabra) => palabra.charAt(0).toUpperCase())
    .join('');
}

/** Foto recortada en cuadrado (como en la app) y en JPEG liviano, o `null` si no carga. */
async function fotoCuadrada(imagenUrl: string): Promise<string | null> {
  const url = urlFoto(imagenUrl);
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const imagen = await createImageBitmap(await res.blob());
    const lado = Math.min(imagen.width, imagen.height);
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 480, 480);
    ctx.drawImage(
      imagen,
      (imagen.width - lado) / 2,
      (imagen.height - lado) / 2,
      lado,
      lado,
      0,
      0,
      480,
      480,
    );
    imagen.close();
    return canvas.toDataURL('image/jpeg', 0.8);
  } catch {
    return null;
  }
}

/** Carga las fotos de a pocas a la vez para no saturar el internet del celular. */
async function cargarFotos(urls: string[]): Promise<Map<string, string | null>> {
  const fotos = new Map<string, string | null>();
  const pendientes = [...new Set(urls)];
  const trabajador = async () => {
    for (let url = pendientes.shift(); url; url = pendientes.shift()) {
      fotos.set(url, await fotoCuadrada(url));
    }
  };
  await Promise.all(Array.from({ length: 6 }, trabajador));
  return fotos;
}

/** Nombre del archivo: `catalogo-mi-tienda.pdf` o `catalogo-mi-tienda-perfumes.pdf`. */
export function nombreArchivoCatalogo(catalogo: CatalogoDatos): string {
  const partes = [catalogo.negocio.nombre];
  if (catalogo.categorias.length === 1 && catalogo.categorias[0]) {
    partes.push(catalogo.categorias[0].nombre);
  }
  const slug = partes
    .join(' ')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `catalogo-${slug || 'productos'}.pdf`;
}

/**
 * Arma el catálogo en PDF (A4, 3 productos por fila, con foto, nombre y precio) y lo devuelve
 * como archivo. jsPDF se descarga solo cuando se usa.
 */
export async function pdfCatalogo(catalogo: CatalogoDatos, fecha = new Date()): Promise<Blob> {
  const [{ jsPDF }, fotos] = await Promise.all([
    import('jspdf'),
    cargarFotos(
      catalogo.categorias.flatMap((c) =>
        c.productos.flatMap((p) => (p.imagenUrl ? [p.imagenUrl] : [])),
      ),
    ),
  ]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const titulo = textoPdf(catalogo.negocio.nombre);
  doc.setProperties({ title: `Catálogo de ${titulo}`, creator: 'Cuadre' });

  // Portada: nombre del negocio, contacto y fecha de los precios.
  let y = MARGEN + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...TINTA);
  doc.text(titulo, MARGEN, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...TINTA_SUAVE);
  const contacto = [catalogo.negocio.telefono, catalogo.negocio.direccion]
    .filter(Boolean)
    .map((t) => textoPdf(t ?? ''))
    .join('  ·  ');
  if (contacto) {
    doc.text(contacto, MARGEN, y);
    y += 5;
  }
  doc.text(`Catálogo · precios al ${formatFecha(fecha)}`, MARGEN, y);
  y += 4;
  doc.setDrawColor(...MARCA);
  doc.setLineWidth(0.8);
  doc.line(MARGEN, y, ANCHO - MARGEN, y);
  y += 8;

  const limite = ALTO - MARGEN - PIE;
  const nuevaPagina = () => {
    doc.addPage();
    y = MARGEN;
  };

  for (const categoria of catalogo.categorias) {
    // El título de la categoría nunca queda solo al final de una página.
    if (y + 9 + ALTO_TARJETA > limite) nuevaPagina();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(...MARCA_TINTA);
    doc.text(textoPdf(categoria.nombre), MARGEN, y + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...TINTA_SUAVE);
    const cuantos = categoria.productos.length;
    doc.text(cuantos === 1 ? '1 producto' : `${String(cuantos)} productos`, ANCHO - MARGEN, y + 5, {
      align: 'right',
    });
    y += 9;

    categoria.productos.forEach((producto, i) => {
      const columna = i % COLUMNAS;
      if (columna === 0 && i > 0) y += ALTO_TARJETA + ESPACIO;
      if (columna === 0 && y + ALTO_TARJETA > limite) nuevaPagina();
      const x = MARGEN + columna * (ANCHO_TARJETA + ESPACIO);

      const foto = producto.imagenUrl ? fotos.get(producto.imagenUrl) : null;
      if (foto) {
        doc.addImage(foto, 'JPEG', x, y, ANCHO_TARJETA, ALTO_FOTO, undefined, 'FAST');
        doc.setDrawColor(...LINEA);
        doc.setLineWidth(0.2);
        doc.roundedRect(x, y, ANCHO_TARJETA, ALTO_FOTO, 2, 2, 'S');
      } else {
        doc.setFillColor(...MARCA_SUAVE);
        doc.roundedRect(x, y, ANCHO_TARJETA, ALTO_FOTO, 2, 2, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(26);
        doc.setTextColor(...MARCA_TINTA);
        doc.text(iniciales(producto.nombre), x + ANCHO_TARJETA / 2, y + ALTO_FOTO / 2, {
          align: 'center',
          baseline: 'middle',
        });
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(...TINTA);
      const lineas = doc.splitTextToSize(textoPdf(producto.nombre), ANCHO_TARJETA) as string[];
      const nombre = lineas.slice(0, 2);
      if (lineas.length > 2 && nombre[1] !== undefined) {
        nombre[1] = `${nombre[1].replace(/\s*\S{0,3}$/, '')}...`;
      }
      doc.text(nombre, x, y + ALTO_FOTO + 4.5, { lineHeightFactor: 1.2 });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.text(textoPdf(formatRD(producto.precio)), x, y + ALTO_FOTO + 16);
    });
    y += ALTO_TARJETA + ESPACIO + 4;
  }

  // Pie en cada página: negocio y número de página.
  const paginas = doc.getNumberOfPages();
  for (let pagina = 1; pagina <= paginas; pagina++) {
    doc.setPage(pagina);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...TINTA_SUAVE);
    doc.text(titulo, MARGEN, ALTO - MARGEN + 2);
    doc.text(`Página ${String(pagina)} de ${String(paginas)}`, ANCHO - MARGEN, ALTO - MARGEN + 2, {
      align: 'right',
    });
  }

  return doc.output('blob');
}
