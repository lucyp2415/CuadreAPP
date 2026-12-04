import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { MoneyInput } from './MoneyInput';
import { aplicarTecla, centsATexto } from './teclado-dinero';

describe('centsATexto', () => {
  it.each([
    [0, ''],
    [50000, '500'],
    [125050, '1250.5'],
    [125005, '1250.05'],
  ])('%s → "%s"', (cents, esperado) => {
    expect(centsATexto(cents)).toBe(esperado);
  });
});

describe('aplicarTecla', () => {
  it.each([
    ['', '5', '5'],
    ['5', '0', '50'],
    ['0', '7', '7'],
    ['', '.', '0.'],
    ['12', '.', '12.'],
    ['12.', '.', '12.'],
    ['12.5', '0', '12.50'],
    ['12.50', '1', '12.50'],
    ['123', 'borrar', '12'],
    ['', 'borrar', ''],
    ['123456789', '1', '123456789'],
    ['12', 'x', '12'],
  ])('"%s" + %s → "%s"', (texto, tecla, esperado) => {
    expect(aplicarTecla(texto, tecla)).toBe(esperado);
  });
});

function Controlado({ inicial = 0 }: { inicial?: number }) {
  const [cents, setCents] = useState(inicial);
  return (
    <>
      <MoneyInput label="Efectivo recibido" value={cents} onChange={setCents} />
      <span data-testid="cents">{cents}</span>
    </>
  );
}

describe('MoneyInput', () => {
  it('se escribe en pesos y emite centavos', async () => {
    render(<Controlado />);

    for (const tecla of ['5', '0', '0']) {
      await userEvent.click(screen.getByRole('button', { name: tecla }));
    }
    expect(screen.getByTestId('cents')).toHaveTextContent('50000');
    expect(screen.getByRole('status')).toHaveTextContent('RD$ 500.00');

    await userEvent.click(screen.getByRole('button', { name: 'Punto decimal' }));
    await userEvent.click(screen.getByRole('button', { name: '2' }));
    await userEvent.click(screen.getByRole('button', { name: '5' }));
    expect(screen.getByTestId('cents')).toHaveTextContent('50025');

    await userEvent.click(screen.getByRole('button', { name: 'Borrar' }));
    expect(screen.getByTestId('cents')).toHaveTextContent('50020');
  });

  it('acepta el teclado físico', async () => {
    render(<Controlado inicial={1000} />);
    screen.getByRole('status').focus();

    await userEvent.keyboard('5');
    expect(screen.getByTestId('cents')).toHaveTextContent('10500');

    await userEvent.keyboard('{Backspace}{Backspace}');
    expect(screen.getByTestId('cents')).toHaveTextContent('100');
  });

  it('tiene teclas táctiles de al menos 48px', () => {
    render(<Controlado />);
    expect(screen.getByRole('button', { name: '1' })).toHaveClass('h-14');
  });
});
