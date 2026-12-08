import { BarChart3, BookOpen, ChevronRight, Settings, Users, Wallet } from 'lucide-react';
import { Link } from 'react-router';
import { CuentaActual } from '../auth/CuentaActual';
import { useUsaFiado } from '../negocio/negocio-api';

/** Menú "Más". */
const OPCIONES = [
  {
    to: '/caja',
    label: 'Caja',
    detalle: 'Abrir, cerrar y cuadrar el efectivo',
    icon: Wallet,
  },
  {
    to: '/reportes',
    label: 'Reportes',
    detalle: 'Ventas, gastos y productos por fechas',
    icon: BarChart3,
  },
  {
    to: '/catalogo',
    label: 'Catálogo',
    detalle: 'Fotos y precios para tus clientes, en PDF o enlace',
    icon: BookOpen,
  },
  {
    to: '/clientes',
    label: 'Clientes y fiado',
    detalle: 'Clientes frecuentes, quién te debe y abonos',
    icon: Users,
  },
  { to: '/ajustes', label: 'Ajustes', detalle: 'Negocio, ITBIS, tema y sesión', icon: Settings },
];

/** Sin fiado, la opción de clientes no lo menciona. */
const CLIENTES_SIN_FIADO = {
  label: 'Clientes',
  detalle: 'Clientes frecuentes, cumpleaños y datos de contacto',
};

export function MasPage() {
  const usaFiado = useUsaFiado();
  const opciones = OPCIONES.map((o) =>
    o.to === '/clientes' && !usaFiado ? { ...o, ...CLIENTES_SIN_FIADO } : o,
  );
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-titulo-1">Más</h1>
      <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised shadow-card">
        {opciones.map(({ to, label, detalle, icon: Icono }) => (
          <li key={to}>
            <Link
              to={to}
              className="flex min-h-16 items-center gap-4 px-4 py-3 hover:bg-surface-sunken"
            >
              <Icono size={24} strokeWidth={1.75} aria-hidden className="text-brand" />
              <span className="flex flex-1 flex-col">
                <span className="text-cuerpo font-semibold">{label}</span>
                <span className="text-sm text-ink-muted">{detalle}</span>
              </span>
              <ChevronRight size={20} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
            </Link>
          </li>
        ))}
      </ul>
      <CuentaActual className="rounded-lg border border-line bg-surface-raised p-4 shadow-card" />
    </div>
  );
}
