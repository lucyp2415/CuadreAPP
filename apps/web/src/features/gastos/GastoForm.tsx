import { zodResolver } from '@hookform/resolvers/zod';
import {
  CATEGORIAS_GASTO,
  type CrearGasto,
  type CrearGastoInput,
  crearGastoSchema,
  type GastoDatos,
} from '@cuadre/shared';
import { Controller, useForm } from 'react-hook-form';
import {
  Aviso,
  BarraAccion,
  Button,
  Input,
  MoneyInput,
  Opciones,
  Select,
} from '../../components/ui';
import { OPCIONES_METODO_DINERO } from '../../lib/metodos';

interface Props {
  gasto?: GastoDatos;
  /** El cajero ve el gasto pero no lo cambia. */
  soloLectura?: boolean;
  enviando: boolean;
  error: Error | null;
  textoBoton: string;
  onGuardar: (datos: CrearGasto) => void;
}

function valoresDe(gasto?: GastoDatos): CrearGastoInput {
  return {
    monto: gasto?.monto ?? 0,
    concepto: gasto?.concepto ?? '',
    categoria: gasto?.categoria ?? '',
    metodoPago: gasto?.metodoPago ?? 'EFECTIVO',
  };
}

/** Pantalla 7 (sección 6): monto, concepto, categoría y método. */
export function GastoForm({ gasto, soloLectura, enviando, error, textoBoton, onGuardar }: Props) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CrearGastoInput, unknown, CrearGasto>({
    resolver: zodResolver(crearGastoSchema),
    defaultValues: valoresDe(gasto),
  });

  // Si la categoría guardada no está en la lista, se ofrece igual.
  const categorias: string[] = [...CATEGORIAS_GASTO];
  if (gasto?.categoria && !categorias.includes(gasto.categoria)) categorias.push(gasto.categoria);

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        void handleSubmit(onGuardar)(e);
      }}
    >
      <fieldset disabled={soloLectura} className="flex flex-col gap-5">
        <Controller
          control={control}
          name="monto"
          render={({ field }) => (
            <div className="flex flex-col gap-1">
              <MoneyInput label="Monto" value={field.value} onChange={field.onChange} />
              {errors.monto && (
                <p role="alert" className="text-sm font-semibold text-danger-ink">
                  {errors.monto.message}
                </p>
              )}
            </div>
          )}
        />
        <Input
          label="Concepto"
          placeholder="Ej.: funda de hielo"
          autoComplete="off"
          error={errors.concepto?.message}
          {...register('concepto')}
        />
        <Select label="Categoría" error={errors.categoria?.message} {...register('categoria')}>
          <option value="">Sin categoría</option>
          {categorias.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        <Opciones
          legend="¿Cómo pagaste?"
          opciones={OPCIONES_METODO_DINERO}
          registro={register('metodoPago')}
          columnas={2}
          error={errors.metodoPago?.message}
        />
      </fieldset>
      {error && <Aviso tipo="error">{error.message}</Aviso>}
      {!soloLectura && (
        <BarraAccion>
          <Button type="submit" block disabled={enviando}>
            {enviando ? 'Guardando…' : textoBoton}
          </Button>
        </BarraAccion>
      )}
    </form>
  );
}
