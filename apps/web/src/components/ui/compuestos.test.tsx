import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { useTema } from '../../lib/theme';
import { BottomNav } from './BottomNav';
import { Receipt } from './Receipt';
import { Sheet } from './Sheet';
import { ThemeToggle } from './ThemeToggle';

describe('Receipt', () => {
  it('muestra líneas, desglose de ITBIS, efectivo, devuelta y pie', () => {
    render(
      <Receipt
        negocio={{
          nombre: 'Colmado Doña Rosa',
          rnc: '130-12345-6',
          telefono: '+1 (829) 730-2870',
        }}
        numero={42}
        fecha={new Date('2026-12-03T21:30:00Z')}
        items={[{ cantidad: 2, nombre: 'Refresco', total: 10000 }]}
        subtotal={8475}
        itbis={1525}
        total={10000}
        metodoPago="EFECTIVO"
        recibido={20000}
        devuelta={10000}
        vendedor="María"
        cambiosHasta={new Date('2026-12-08T21:30:00Z')}
      />,
    );
    const ticket = screen.getByRole('article', { name: 'Ticket de la venta #10042' });

    // Lo que pide la tienda en la factura: teléfono, número, fecha, método, vendedora y cambios.
    expect(within(ticket).getByText('Tel. +1 (829) 730-2870')).toBeInTheDocument();
    expect(within(ticket).getByText('#10042')).toBeInTheDocument();
    expect(within(ticket).getByText('Método de pago').nextSibling).toHaveTextContent('Efectivo');
    expect(within(ticket).getByText('María')).toBeInTheDocument();
    expect(ticket).toHaveTextContent('Cambios hasta el 8 de diciembre de 2026');

    expect(within(ticket).getByText('2 × Refresco')).toBeInTheDocument();
    expect(within(ticket).getByText('RD$ 84.75')).toBeInTheDocument();
    expect(within(ticket).getByText('RD$ 15.25')).toBeInTheDocument();
    expect(within(ticket).getByText('Devuelta')).toBeInTheDocument();
    expect(within(ticket).getByText('RNC 130-12345-6')).toBeInTheDocument();
    // 21:30 UTC = 5:30 p. m. en Santo Domingo.
    expect(within(ticket).getByText(/03\/12\/2026.*5:30/)).toBeInTheDocument();
    expect(ticket).toHaveTextContent('Gracias por su compra · Hecho con Cuadre');
  });
});

describe('Sheet', () => {
  it('muestra título y contenido, y se cierra con el botón Cerrar', async () => {
    const onClose = vi.fn();
    render(
      <Sheet open onClose={onClose} title="Carrito">
        <p>2 × Refresco</p>
      </Sheet>,
    );

    expect(screen.getByRole('dialog', { name: 'Carrito' })).toBeInTheDocument();
    expect(screen.getByText('2 × Refresco')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('BottomNav', () => {
  it('tiene los cinco destinos y marca el activo', () => {
    render(
      <MemoryRouter initialEntries={['/vender']}>
        <BottomNav />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: 'Navegación principal' });
    const enlaces = within(nav).getAllByRole('link');

    expect(enlaces.map((a) => a.textContent)).toEqual([
      'Inicio',
      'Vender',
      'Movimientos',
      'Inventario',
      'Más',
    ]);
    expect(within(nav).getByRole('link', { name: 'Vender' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Inicio' })).not.toHaveAttribute('aria-current');
  });
});

describe('ThemeToggle', () => {
  it('alterna la clase .dark en <html> y guarda la preferencia', async () => {
    useTema.getState().setTema('claro');
    render(<ThemeToggle />);

    await userEvent.click(screen.getByRole('button', { name: 'Cambiar a tema oscuro' }));

    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('cuadre-tema')).toBe('oscuro');
    expect(screen.getByRole('button', { name: 'Cambiar a tema claro' })).toBeInTheDocument();
  });
});
