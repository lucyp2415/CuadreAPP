import {
  calcularVenta,
  type LineaVentaInput,
  NOMBRE_VENTA_LIBRE,
  type ProductoDatos,
  type TasaItbis,
  type TotalesVenta,
} from '@cuadre/shared';
import { create } from 'zustand';

export interface LineaCarrito {
  /** Id del producto, o `libre-N` para una venta libre. */
  clave: string;
  productoId: string | null;
  nombre: string;
  /** Precio por unidad que se va a cobrar, en centavos (el del catálogo salvo que se cambie). */
  precioUnit: number;
  /** Precio del catálogo (`null` en venta libre). Si difiere de `precioUnit`, se cambió a mano. */
  precioLista: number | null;
  tasa: TasaItbis;
  cantidad: number;
  /** Existencias del producto cuando se agregó (`null` en venta libre). */
  existencias: number | null;
}

interface CarritoState {
  lineas: LineaCarrito[];
  agregarProducto: (producto: ProductoDatos) => void;
  agregarLibre: (precioUnit: number, nombre?: string) => void;
  cambiarCantidad: (clave: string, cantidad: number) => void;
  /** Cambia el precio por unidad de una línea de producto (precio especial o al por mayor). */
  cambiarPrecio: (clave: string, precioUnit: number) => void;
  quitar: (clave: string) => void;
  vaciar: () => void;
}

let siguienteLibre = 1;

/**
 * Carrito de la venta en curso (Zustand, sección 1). Vive en memoria: es de esta pantalla y
 * este dispositivo. Los precios que guarda sirven para mostrar el total; al cobrar, el backend toma
 * los precios de la BD (o el cambiado a mano en la línea) y recalcula todo.
 */
export const useCarrito = create<CarritoState>()((set) => ({
  lineas: [],
  agregarProducto: (producto) => {
    set(({ lineas }) => {
      const existente = lineas.find((l) => l.productoId === producto.id);
      if (existente) {
        return {
          lineas: lineas.map((l) =>
            l === existente
              ? { ...l, cantidad: l.cantidad + 1, existencias: producto.existencias }
              : l,
          ),
        };
      }
      return {
        lineas: [
          ...lineas,
          {
            clave: producto.id,
            productoId: producto.id,
            nombre: producto.nombre,
            precioUnit: producto.precio,
            precioLista: producto.precio,
            tasa: producto.itbis,
            cantidad: 1,
            existencias: producto.existencias,
          },
        ],
      };
    });
  },
  agregarLibre: (precioUnit, nombre) => {
    set(({ lineas }) => ({
      lineas: [
        ...lineas,
        {
          clave: `libre-${String(siguienteLibre++)}`,
          productoId: null,
          nombre: nombre?.trim() ? nombre.trim() : NOMBRE_VENTA_LIBRE,
          precioUnit,
          precioLista: null,
          tasa: 0,
          cantidad: 1,
          existencias: null,
        },
      ],
    }));
  },
  cambiarCantidad: (clave, cantidad) => {
    set(({ lineas }) => ({
      lineas:
        cantidad <= 0
          ? lineas.filter((l) => l.clave !== clave)
          : lineas.map((l) => (l.clave === clave ? { ...l, cantidad } : l)),
    }));
  },
  cambiarPrecio: (clave, precioUnit) => {
    if (precioUnit <= 0) return;
    set(({ lineas }) => ({
      lineas: lineas.map((l) => (l.clave === clave ? { ...l, precioUnit } : l)),
    }));
  },
  quitar: (clave) => {
    set(({ lineas }) => ({ lineas: lineas.filter((l) => l.clave !== clave) }));
  },
  vaciar: () => {
    set({ lineas: [] });
  },
}));

/** Totales para mostrar (mismo cálculo que el backend, que es la autoridad). */
export function totalesDe(
  lineas: LineaCarrito[],
  preciosIncluyenItbis: boolean,
  descuentoCentesimas = 0,
): TotalesVenta {
  return calcularVenta(lineas, preciosIncluyenItbis, descuentoCentesimas);
}

/** Cantidad de artículos (suma de cantidades). */
export function articulosDe(lineas: LineaCarrito[]): number {
  return lineas.reduce((suma, l) => suma + l.cantidad, 0);
}

/** Si el precio de la línea se cambió a mano (difiere del catálogo). */
export function precioCambiado(linea: LineaCarrito): boolean {
  return linea.precioLista !== null && linea.precioUnit !== linea.precioLista;
}

/**
 * Líneas para `POST /ventas`: los productos van sin precio (lo pone el backend) salvo que se haya
 * cambiado; la venta libre lleva su monto.
 */
export function itemsParaApi(lineas: LineaCarrito[]): LineaVentaInput[] {
  return lineas.map((l) =>
    l.productoId
      ? {
          productoId: l.productoId,
          cantidad: l.cantidad,
          ...(precioCambiado(l) ? { precioUnit: l.precioUnit } : {}),
        }
      : { nombre: l.nombre, precioUnit: l.precioUnit, itbis: l.tasa, cantidad: l.cantidad },
  );
}
