import { SIGNO_MENOS } from '@cuadre/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Amount } from './Amount';
import { Badge } from './Badge';
import { Button } from './Button';
import { Input } from './Input';
import { ProductTile } from './ProductTile';

describe('Button', () => {
  it('es type="button" por defecto y responde al clic', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Nueva venta</Button>);
    const boton = screen.getByRole('button', { name: 'Nueva venta' });

    await userEvent.click(boton);

    expect(boton).toHaveAttribute('type', 'button');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('usa los tokens de cada variante con alto táctil de 48px', () => {
    render(
      <>
        <Button variant="cobrar">Cobrar</Button>
        <Button variant="danger">Anular</Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Cobrar' })).toHaveClass(
      'bg-mango',
      'text-on-mango',
      'h-12',
    );
    expect(screen.getByRole('button', { name: 'Anular' })).toHaveClass(
      'border-danger',
      'text-danger',
    );
  });
});

describe('Badge', () => {
  it('muestra el texto por defecto de cada estado con su par soft/ink', () => {
    render(<Badge variant="fiado" />);
    expect(screen.getByText('Fiado')).toHaveClass('bg-mango-soft', 'text-mango-ink');
  });
});

describe('Amount', () => {
  it('ingreso lleva signo + y gasto signo −, no solo color', () => {
    const { container: ingreso } = render(<Amount cents={125000} tipo="ingreso" />);
    const { container: gasto } = render(<Amount cents={45050} tipo="gasto" />);

    expect(ingreso).toHaveTextContent('+RD$1,250.00');
    expect(gasto).toHaveTextContent(`${SIGNO_MENOS}RD$450.50`);
  });

  it('un monto neutro negativo también lleva −', () => {
    const { container } = render(<Amount cents={-100} />);
    expect(container).toHaveTextContent(`${SIGNO_MENOS}RD$1.00`);
  });
});

describe('ProductTile', () => {
  it('muestra nombre, precio, existencias y la burbuja del carrito', async () => {
    const onSelect = vi.fn();
    render(
      <ProductTile
        nombre="Salami Induveca"
        precio={18500}
        existencias={7}
        enCarrito={3}
        onSelect={onSelect}
      />,
    );

    expect(screen.getByText('Salami Induveca')).toBeInTheDocument();
    expect(screen.getByText('RD$ 185.00')).toBeInTheDocument();
    expect(screen.getByText('7 disponibles')).toBeInTheDocument();
    expect(screen.getByLabelText('3 en el carrito')).toBeInTheDocument();
    expect(screen.getByText('SI')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button'));
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it('marca "Agotado" sin existencias y no muestra burbuja vacía', () => {
    render(<ProductTile nombre="Pan sobao" precio={1000} existencias={0} />);
    expect(screen.getByText('Agotado')).toBeInTheDocument();
    expect(screen.queryByLabelText(/en el carrito/)).not.toBeInTheDocument();
  });
});

describe('Input', () => {
  it('asocia label, ayuda y error accesibles', () => {
    render(
      <Input label="Correo" hint="Lo usarás para entrar." error="Escribe un correo válido." />,
    );
    const input = screen.getByLabelText('Correo');

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Escribe un correo válido.');
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe un correo válido.');
  });
});
