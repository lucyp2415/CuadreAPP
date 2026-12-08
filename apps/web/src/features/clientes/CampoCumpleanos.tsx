import { MESES } from '@cuadre/shared';
import { Select } from '../../components/ui';

const DIAS = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));

/**
 * Cumpleaños sin año: día y mes por separado (el año no hace falta para felicitarlo).
 * Trabaja con `"MM-DD"`; con una sola parte elegida manda algo como `"-14"` para que el esquema
 * avise que falta la otra.
 */
export function CampoCumpleanos({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (valor: string) => void;
  error?: string;
}) {
  const [mes = '', dia = ''] = value.split('-');
  const cambiar = (nuevoMes: string, nuevoDia: string) => {
    onChange(nuevoMes === '' && nuevoDia === '' ? '' : `${nuevoMes}-${nuevoDia}`);
  };

  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-etiqueta text-ink">Cumpleaños (opcional)</legend>
      <div className="grid grid-cols-[1fr_2fr] gap-3">
        <Select
          label="Día"
          value={dia}
          onChange={(e) => {
            cambiar(mes, e.target.value);
          }}
        >
          <option value="">—</option>
          {DIAS.map((d) => (
            <option key={d} value={d}>
              {Number(d)}
            </option>
          ))}
        </Select>
        <Select
          label="Mes"
          value={mes}
          onChange={(e) => {
            cambiar(e.target.value, dia);
          }}
        >
          <option value="">—</option>
          {MESES.map((nombre, i) => (
            <option key={nombre} value={String(i + 1).padStart(2, '0')}>
              {nombre.charAt(0).toUpperCase() + nombre.slice(1)}
            </option>
          ))}
        </Select>
      </div>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-danger-ink">
          {error}
        </p>
      ) : (
        <p className="text-sm text-ink-muted">Para felicitarle y mandarle promociones.</p>
      )}
    </fieldset>
  );
}
