import { zodResolver } from '@hookform/resolvers/zod';
import {
  type AjusteStock,
  ajusteStockSchema,
  type ProductoDatos,
  SIGNO_MENOS,
} from '@cuadre/shared';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Aviso, Button, Input, Opciones, Sheet } from '../../components/ui';
import { encadenar } from '../../lib/zod';
import { useAjustarStock } from './inventario-api';

interface Valores {
  tipo: AjusteStock['tipo'];
  cantidad: string;
  motivo: string;
}

const formSchema = encadenar(
  z.object({
    tipo: z.enum(['ENTRADA', 'SALIDA', 'CONTEO']),
    cantidad: z
      .string()
      .trim()
      .transform((texto, ctx) => {
        if (!/^\d+$/.test(texto)) {
          ctx.addIssue({ code: 'custom', message: 'Escribe una cantidad entera, por ejemplo 12.' });
          return z.NEVER;
        }
        return Number(texto);
      }),
    motivo: z.string(),
  }),
  ajusteStockSchema,
);

const TIPOS: { valor: AjusteStock['tipo']; label: string; detalle: string }[] = [
  { valor: 'ENTRADA', label: 'Entró mercancía', detalle: 'Suma a lo que hay' },
  { valor: 'SALIDA', label: 'Salió sin venderse', detalle: 'Se dañó, se venció o se usó' },
  { valor: 'CONTEO', label: 'Lo conté', detalle: 'Pon lo que hay de verdad' },
];

function quedarian(actual: number, tipo: AjusteStock['tipo'], cantidad: number): number {
  if (tipo === 'ENTRADA') return actual + cantidad;
  if (tipo === 'SALIDA') return actual - cantidad;
  return cantidad;
}

/** Cambio de existencias con signo explícito (+ / −), nunca solo por color. */
function textoCambio(antes: number, despues: number): string {
  const diferencia = despues - antes;
  const signo = diferencia > 0 ? '+' : diferencia < 0 ? SIGNO_MENOS : '±';
  return `${signo}${String(Math.abs(diferencia))}`;
}

export interface AjusteStockSheetProps {
  producto: ProductoDatos;
  open: boolean;
  onClose: () => void;
  onAjustado: (mensaje: string) => void;
}

/** Hoja inferior para ajustar las existencias de un producto. */
export function AjusteStockSheet({ producto, open, onClose, onAjustado }: AjusteStockSheetProps) {
  const ajustar = useAjustarStock(producto.id);
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm<Valores, unknown, AjusteStock>({
    resolver: zodResolver(formSchema),
    defaultValues: { tipo: 'ENTRADA', cantidad: '', motivo: '' },
  });
  const tipo = useWatch({ control, name: 'tipo' });
  const cantidadTexto = useWatch({ control, name: 'cantidad' });
  const cantidad = /^\d+$/.test(cantidadTexto.trim()) ? Number(cantidadTexto.trim()) : null;

  const cerrar = () => {
    reset();
    ajustar.reset();
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={cerrar}
      title="Ajustar existencias"
      footer={
        <Button type="submit" form="ajuste-stock" block disabled={ajustar.isPending}>
          {ajustar.isPending ? 'Guardando…' : 'Guardar ajuste'}
        </Button>
      }
    >
      <form
        id="ajuste-stock"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          void handleSubmit((datos) => {
            ajustar.mutate(datos, {
              onSuccess: ({ antes, despues }) => {
                reset();
                onClose();
                onAjustado(
                  `Existencias de ${producto.nombre}: ${String(antes)} → ${String(despues)} (${textoCambio(antes, despues)}).`,
                );
              },
            });
          })(e);
        }}
      >
        <p className="text-cuerpo text-ink-muted">
          {producto.nombre}: hay{' '}
          <strong className="text-ink tabular">{producto.existencias}</strong> ahora.
        </p>

        <Opciones legend="¿Qué pasó?" opciones={TIPOS} registro={register('tipo')} />

        <Input
          label={tipo === 'CONTEO' ? '¿Cuántos hay?' : 'Cantidad'}
          inputMode="numeric"
          placeholder="0"
          error={errors.cantidad?.message}
          {...register('cantidad')}
        />
        {cantidad !== null && (
          <p className="text-etiqueta text-ink" aria-live="polite">
            Quedarán{' '}
            <span className="tabular">{quedarian(producto.existencias, tipo, cantidad)}</span>.
          </p>
        )}
        <Input
          label="Motivo"
          hint="Opcional. Ej.: llegó el pedido, se venció."
          error={errors.motivo?.message}
          {...register('motivo')}
        />
        {ajustar.isError && <Aviso tipo="error">{ajustar.error.message}</Aviso>}
      </form>
    </Sheet>
  );
}
