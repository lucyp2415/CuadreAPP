import { resultadoCuadre } from '@cuadre/shared';
import { Amount, Badge } from '../../components/ui';

const ETIQUETA = { CUADRADA: 'Cuadrada', SOBRANTE: 'Sobrante', FALTANTE: 'Faltante' } as const;

/** Resultado del cuadre en texto (nunca solo por color). Sin mango: puede repetirse en listas. */
export function EtiquetaCuadre({ diferencia }: { diferencia: number }) {
  const resultado = resultadoCuadre(diferencia);
  return (
    <Badge
      variant={
        resultado === 'CUADRADA' ? 'pagado' : resultado === 'SOBRANTE' ? 'neutral' : 'vencido'
      }
    >
      {ETIQUETA[resultado]}
    </Badge>
  );
}

/** `+ RD$ 25.00` si sobra, `− RD$ 25.00` si falta, `RD$ 0.00` si cuadra. */
export function MontoDiferencia({ diferencia, size }: { diferencia: number; size?: 'md' | 'xl' }) {
  return (
    <Amount
      cents={diferencia}
      size={size}
      tipo={diferencia > 0 ? 'ingreso' : diferencia < 0 ? 'gasto' : 'neutro'}
    />
  );
}
