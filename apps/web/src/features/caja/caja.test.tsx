import type { CajaConResumen, ListaCajas } from '@cuadre/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiFalsa,
  cuerpoEnviado,
  json,
  NEGOCIO,
  reiniciarSesion,
  renderApp,
  sesionDe,
} from '../../test/api-falsa';

const ABIERTA: CajaConResumen = {
  id: 'caja-1',
  estado: 'ABIERTA',
  montoInicial: 100000,
  abiertaEn: '2026-12-05T12:00:00.000Z',
  abiertaPor: { id: 'usr-2', nombre: 'Cajero' },
  cerradaEn: null,
  cerradaPor: null,
  efectivoEsperado: null,
  efectivoContado: null,
  diferencia: null,
  resumen: {
    montoInicial: 100000,
    ventasEfectivo: 40000,
    abonosEfectivo: 5000,
    gastosEfectivo: 12500,
    efectivoEsperado: 132500,
    ventas: [
      { metodo: 'EFECTIVO', cantidad: 2, total: 40000 },
      { metodo: 'TARJETA', cantidad: 1, total: 40000 },
    ],
    cantidadAbonos: 1,
    cantidadGastos: 1,
    cantidadVentas: 3,
    totalVentas: 80000,
    totalGastos: 12500,
  },
};

const CERRADA: CajaConResumen = {
  ...ABIERTA,
  estado: 'CERRADA',
  cerradaEn: '2026-12-05T22:00:00.000Z',
  cerradaPor: { id: 'usr-2', nombre: 'Cajero' },
  efectivoEsperado: 132500,
  efectivoContado: 130000,
  diferencia: -2500,
};

function api(extra = {}) {
  return apiFalsa({
    'POST /auth/refresh': () => json(200, sesionDe('CAJERO')),
    'GET /negocio': () => json(200, NEGOCIO),
    ...extra,
  });
}

async function teclear(contenedor: HTMLElement, teclas: string) {
  const usuario = userEvent.setup();
  for (const tecla of teclas) {
    await usuario.click(within(contenedor).getByRole('button', { name: tecla }));
  }
}

describe('Caja', () => {
  beforeEach(() => {
    reiniciarSesion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('abre la caja con el efectivo inicial', async () => {
    const usuario = userEvent.setup();
    const fetch = api({
      'GET /caja/actual': () => json(200, { caja: null }),
      'POST /caja/abrir': () =>
        json(201, {
          ...ABIERTA,
          montoInicial: 50000,
          resumen: {
            ...ABIERTA.resumen,
            montoInicial: 50000,
            ventasEfectivo: 0,
            abonosEfectivo: 0,
            gastosEfectivo: 0,
            efectivoEsperado: 50000,
            ventas: [],
          },
        }),
    });
    renderApp('/caja');

    const seccion = await screen.findByRole('region', { name: 'La caja está cerrada' });
    await teclear(seccion, '500');
    await usuario.click(screen.getByRole('button', { name: 'Abrir caja con RD$ 500.00' }));

    expect(await screen.findByRole('region', { name: 'Caja abierta' })).toHaveTextContent(
      'Efectivo esperado',
    );
    expect(cuerpoEnviado(fetch, 'POST /caja/abrir')).toEqual({ montoInicial: 50000 });
  });

  it('muestra el resumen con signos y cierra con el efectivo contado', async () => {
    const usuario = userEvent.setup();
    const fetch = api({
      'GET /caja/actual': () => json(200, { caja: ABIERTA }),
      'POST /caja/cerrar': () => json(200, CERRADA),
    });
    renderApp('/caja');

    const resumen = await screen.findByRole('region', { name: 'Caja abierta' });
    expect(within(resumen).getByText('Ventas en efectivo').nextSibling).toHaveTextContent('+');
    expect(within(resumen).getByText('Gastos en efectivo').nextSibling).toHaveTextContent('−');
    expect(within(resumen).getByText('Efectivo esperado').nextSibling).toHaveTextContent(
      '1,325.00',
    );
    // Lo vendido en el turno, por método y en total.
    const vendido = screen.getByRole('region', { name: 'Vendido en este turno' });
    const porMetodo = within(vendido).getByLabelText('Vendido por método');
    expect(porMetodo).toHaveTextContent('Efectivo (2 ventas)');
    expect(porMetodo).toHaveTextContent('Tarjeta (1 venta)');
    expect(porMetodo).toHaveTextContent('Total vendido (3 ventas)');
    expect(porMetodo).toHaveTextContent('800.00');

    await usuario.click(screen.getByRole('button', { name: 'Cerrar caja' }));
    const hoja = screen.getByRole('dialog', { name: 'Cerrar caja' });
    expect(within(hoja).getByText('Vendido en este turno')).toBeInTheDocument();
    expect(within(hoja).getByRole('button', { name: 'Cerrar con RD$ 0.00' })).toBeDisabled();
    await teclear(hoja, '1300');
    expect(within(hoja).getByText('Faltante')).toBeInTheDocument();
    expect(within(hoja).getByText('25.00').parentElement).toHaveTextContent('−');
    await usuario.click(within(hoja).getByRole('button', { name: 'Cerrar con RD$ 1,300.00' }));

    const resultado = await screen.findByRole('region', { name: 'Resultado del cuadre' });
    expect(resultado).toHaveTextContent('Falta efectivo');
    expect(resultado).toHaveTextContent('Contaste RD$ 1,300.00 · se esperaba RD$ 1,325.00');
    expect(cuerpoEnviado(fetch, 'POST /caja/cerrar')).toEqual({ efectivoContado: 130000 });

    // Recibo de cierre para imprimir: quién, lo vendido por método y el cuadre con signo.
    const recibo = await screen.findByRole('article', { name: 'Recibo de cierre de caja' });
    expect(recibo).toHaveTextContent('CIERRE DE CAJA');
    expect(recibo).toHaveTextContent('Cerró: Cajero');
    expect(recibo).toHaveTextContent('Tarjeta (1)RD$ 400.00');
    expect(recibo).toHaveTextContent('Total vendidoRD$ 800.003 ventas en el turno');
    expect(recibo).toHaveTextContent('Diferencia (FALTANTE)−RD$ 25.00');
    const imprimir = vi.fn();
    vi.stubGlobal('print', imprimir);
    await usuario.click(screen.getByRole('button', { name: 'Imprimir recibo de cierre' }));
    expect(imprimir).toHaveBeenCalled();
  });

  it('desde Inicio, "Cerrar caja" abre la hoja de cierre', async () => {
    const usuario = userEvent.setup();
    api({
      'GET /caja/actual': () => json(200, { caja: ABIERTA }),
      'GET /reportes/resumen': () => json(503, {}),
      'GET /ventas': () =>
        json(200, { ventas: [], resumen: { cantidad: 0, total: 0, anuladas: 0 } }),
      'GET /gastos': () => json(200, { gastos: [], resumen: { cantidad: 0, total: 0 } }),
    });
    renderApp('/');

    const turno = await screen.findByRole('region', { name: 'Turno de caja' });
    expect(turno).toHaveTextContent('Vendido en el turno (3 ventas)');
    await usuario.click(within(turno).getByRole('button', { name: 'Cerrar caja' }));
    expect(await screen.findByRole('dialog', { name: 'Cerrar caja' })).toBeInTheDocument();
  });

  it('reimprime el recibo de una caja anterior', async () => {
    api({ 'GET /caja/caja-1': () => json(200, CERRADA) });
    renderApp('/caja/caja-1');
    const recibo = await screen.findByRole('article', { name: 'Recibo de cierre de caja' });
    expect(recibo).toHaveTextContent('Contado');
    expect(screen.getByRole('button', { name: 'Imprimir recibo de cierre' })).toBeInTheDocument();
  });

  it('lista las cajas anteriores con su resultado en texto', async () => {
    api({
      'GET /caja/historial': () =>
        json(200, {
          cajas: [CERRADA, { ...CERRADA, id: 'caja-0', efectivoContado: 132500, diferencia: 0 }],
          siguiente: null,
        } satisfies ListaCajas),
    });
    renderApp('/caja/historial');

    const lista = await screen.findByRole('list', { name: 'Cajas cerradas' });
    const [primera, segunda] = within(lista).getAllByRole('listitem');
    expect(primera).toHaveTextContent('Faltante');
    expect(primera).toHaveTextContent('−');
    expect(segunda).toHaveTextContent('Cuadrada');
    expect(screen.queryByRole('button', { name: 'Ver más' })).not.toBeInTheDocument();
  });
});
