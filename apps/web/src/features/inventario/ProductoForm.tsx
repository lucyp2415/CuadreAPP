import { zodResolver } from '@hookform/resolvers/zod';
import {
  type FieldValues,
  type Resolver,
  useForm,
  type UseFormRegisterReturn,
} from 'react-hook-form';
import { Link } from 'react-router';
import { Aviso, BarraAccion, Button, Input, Opciones, Select } from '../../components/ui';
import { ErrorApi } from '../../lib/api';
import { useNegocio } from '../negocio/negocio-api';
import { useCategorias } from './inventario-api';
import type { z } from 'zod';
import type {
  ProductoFormValores,
  productoEditarFormSchema,
  productoNuevoFormSchema,
} from './producto-form';

type Esquema = typeof productoNuevoFormSchema | typeof productoEditarFormSchema;

export interface ProductoFormProps<S extends Esquema> {
  esquema: S;
  valoresIniciales: ProductoFormValores;
  /** Solo al crear se piden las existencias iniciales; luego se cambian con un ajuste. */
  conExistencias: boolean;
  textoGuardar: string;
  textoGuardando: string;
  guardando: boolean;
  error: Error | null;
  onGuardar: (datos: z.output<S>) => void;
}

/** Errores de la API que pertenecen a un campo concreto del formulario. */
const CAMPO_DE_ERROR: Partial<Record<string, keyof ProductoFormValores>> = {
  CODIGO_EN_USO: 'codigo',
  CATEGORIA_NO_ENCONTRADA: 'categoriaId',
};

const OPCIONES_ITBIS = [
  { valor: '0', label: 'Sin ITBIS', detalle: 'Exento (0 %)' },
  { valor: '18', label: 'Con ITBIS', detalle: '18 %' },
];

function SelectorItbis({
  registro,
  error,
}: {
  registro: UseFormRegisterReturn<'itbis'>;
  error?: string;
}) {
  const negocio = useNegocio();
  const incluyen = negocio.data?.preciosIncluyenItbis ?? true;
  return (
    <Opciones
      legend="ITBIS"
      opciones={OPCIONES_ITBIS}
      columnas={2}
      registro={registro}
      error={error}
      hint={
        incluyen
          ? 'Tus precios ya incluyen el ITBIS (lo cambias en Ajustes).'
          : 'El ITBIS se suma al precio al cobrar (lo cambias en Ajustes).'
      }
    />
  );
}

/** Formulario de producto (crear y editar), pensado para llenarse desde el celular. */
export function ProductoForm<S extends Esquema>({
  esquema,
  valoresIniciales,
  conExistencias,
  textoGuardar,
  textoGuardando,
  guardando,
  error,
  onGuardar,
}: ProductoFormProps<S>) {
  const categorias = useCategorias();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProductoFormValores, unknown, FieldValues>({
    // Los dos esquemas (crear/editar) leen los mismos campos de texto del formulario.
    resolver: zodResolver(esquema) as unknown as Resolver<
      ProductoFormValores,
      unknown,
      FieldValues
    >,
    defaultValues: valoresIniciales,
  });

  const campoApi = error instanceof ErrorApi ? CAMPO_DE_ERROR[error.code] : undefined;
  const errorDe = (campo: keyof ProductoFormValores) =>
    errors[campo]?.message ?? (campoApi === campo ? error?.message : undefined);

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        void handleSubmit((datos) => {
          // El resolver ya validó con `esquema`: `datos` es su salida.
          onGuardar(datos as z.output<S>);
        })(e);
      }}
    >
      <Input
        label="Nombre del producto"
        placeholder="Ej.: Arroz Selecto 5 lb"
        autoCapitalize="sentences"
        error={errorDe('nombre')}
        {...register('nombre')}
      />
      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Precio de venta (RD$)"
          inputMode="decimal"
          placeholder="0.00"
          error={errorDe('precio')}
          {...register('precio')}
        />
        <Input
          label="Costo (RD$)"
          inputMode="decimal"
          placeholder="Opcional"
          error={errorDe('costo')}
          {...register('costo')}
        />
      </div>
      <p className="-mt-3 text-sm text-ink-muted">
        El costo es lo que te cuesta a ti; sirve para saber tu ganancia. Los usuarios vendedores no
        lo ven.
      </p>

      <SelectorItbis registro={register('itbis')} error={errorDe('itbis')} />

      <div className="flex flex-col gap-1">
        <Select label="Categoría" error={errorDe('categoriaId')} {...register('categoriaId')}>
          <option value="">Sin categoría</option>
          {categorias.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </Select>
        <Link
          to="/inventario/categorias"
          className="self-start py-2 text-etiqueta text-brand-ink underline underline-offset-4"
        >
          Crear o cambiar categorías
        </Link>
      </div>

      <Input
        label="Código"
        hint="Opcional. El código de barras o el que tú uses."
        autoComplete="off"
        error={errorDe('codigo')}
        {...register('codigo')}
      />

      {conExistencias && (
        <Input
          label="¿Cuántos tienes ahora?"
          inputMode="numeric"
          placeholder="0"
          hint="Las existencias de hoy. Después las cambias con un ajuste."
          error={errorDe('existencias')}
          {...register('existencias')}
        />
      )}

      {error && !campoApi && <Aviso tipo="error">{error.message}</Aviso>}
      <BarraAccion>
        <Button type="submit" block disabled={guardando}>
          {guardando ? textoGuardando : textoGuardar}
        </Button>
      </BarraAccion>
    </form>
  );
}
