import { type ClienteDatos, formatCumpleanos, formatTelefono } from '@cuadre/shared';

/**
 * Una celda de CSV. Si empieza con `=`, `+`, `-` o `@`, Excel la toma como fórmula (inyección de
 * fórmulas): se le antepone `'` para que quede como texto.
 */
function celda(valor: string | null): string {
  let texto = valor ?? '';
  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return /[",\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** Marca de orden de bytes: así Excel abre el CSV como UTF-8 (acentos y ñ). */
const BOM = '\uFEFF';

/**
 * Lista de clientes para Excel (CSV con BOM, para que abra los acentos bien): nombre, apellido,
 * teléfono, correo y dirección. Para enviar promociones.
 */
export function csvClientes(clientes: ClienteDatos[]): string {
  const filas = [
    ['Nombre', 'Apellido', 'Teléfono', 'Correo', 'Dirección', 'Cumpleaños'],
    ...clientes.map((c) => [
      c.nombre,
      c.apellido,
      c.telefono ? formatTelefono(c.telefono) : null,
      c.email,
      c.direccion,
      c.cumpleanos ? formatCumpleanos(c.cumpleanos) : null,
    ]),
  ];
  return `${BOM}${filas.map((f) => f.map(celda).join(',')).join('\r\n')}\r\n`;
}

/** Descarga un texto como archivo. */
export function descargarArchivo(nombre: string, contenido: string, tipo: string): void {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
}
