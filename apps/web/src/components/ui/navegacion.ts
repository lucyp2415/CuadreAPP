import {
  ArrowLeftRight,
  Ellipsis,
  House,
  type LucideIcon,
  Package,
  ShoppingCart,
} from 'lucide-react';

export interface Destino {
  to: string;
  label: string;
  icon: LucideIcon;
}

/** Navegación principal (sección 6): Inicio · Vender · Movimientos · Inventario · Más. */
export const DESTINOS: readonly Destino[] = [
  { to: '/', label: 'Inicio', icon: House },
  { to: '/vender', label: 'Vender', icon: ShoppingCart },
  { to: '/movimientos', label: 'Movimientos', icon: ArrowLeftRight },
  { to: '/inventario', label: 'Inventario', icon: Package },
  { to: '/mas', label: 'Más', icon: Ellipsis },
];
