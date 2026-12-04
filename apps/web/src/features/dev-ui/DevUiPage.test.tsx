import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import DevUiPage from './DevUiPage';

describe('/dev/ui', () => {
  it('muestra todos los componentes en tema claro y en tema oscuro', () => {
    render(
      <MemoryRouter>
        <DevUiPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Tema claro' }).parentElement).toHaveClass('light');
    expect(screen.getByRole('heading', { name: 'Tema oscuro' }).parentElement).toHaveClass('dark');

    for (const componente of [
      'Button',
      'Badge',
      'Amount',
      'ProductTile',
      'Input',
      'MoneyInput',
      'Receipt',
      'Sheet',
      'BottomNav',
    ]) {
      expect(screen.getAllByRole('heading', { name: componente })).toHaveLength(2);
    }
  });
});
