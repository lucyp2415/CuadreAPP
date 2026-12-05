import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Aviso, Button, Dialogo, Encabezado } from '../../components/ui';
import { formatFechaHora } from '../../lib/fechas';
import { useSesion } from '../auth/sesion';
import { useActualizarGasto, useEliminarGasto, useGasto } from './gastos-api';
import { GastoForm } from './GastoForm';

/** Detalle de un gasto desde Movimientos: el dueño lo corrige o lo borra. */
export function GastoPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const esDueno = useSesion((s) => s.usuario?.rol === 'DUENO');
  const gasto = useGasto(id);
  const actualizar = useActualizarGasto(id);
  const eliminar = useEliminarGasto(id);
  const [borrando, setBorrando] = useState(false);
  const [guardado, setGuardado] = useState(false);

  if (gasto.isError) {
    return (
      <div className="flex flex-col gap-4">
        <Encabezado titulo="Gasto" volverA="/movimientos" volverLabel="Volver a Movimientos" />
        <Aviso tipo="error">{gasto.error.message}</Aviso>
      </div>
    );
  }
  if (!gasto.data) {
    return <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando gasto…</p>;
  }

  const g = gasto.data;
  return (
    <div className="flex flex-col gap-5">
      <Encabezado titulo="Gasto" volverA="/movimientos" volverLabel="Volver a Movimientos" />
      <p className="text-sm text-ink-muted">
        Registrado por {g.usuario.nombre} el {formatFechaHora(new Date(g.creadoEn))}.
      </p>
      <div aria-live="polite">
        {guardado && <Aviso tipo="exito">Guardamos los cambios del gasto.</Aviso>}
      </div>

      <GastoForm
        key={`${g.id}-${String(g.monto)}-${g.concepto}-${g.categoria ?? ''}-${g.metodoPago}`}
        gasto={g}
        soloLectura={!esDueno}
        enviando={actualizar.isPending}
        error={actualizar.error}
        textoBoton="Guardar cambios"
        onGuardar={(datos) => {
          setGuardado(false);
          actualizar.mutate(datos, {
            onSuccess: () => {
              setGuardado(true);
            },
          });
        }}
      />

      {esDueno && (
        <>
          <Button
            variant="danger"
            onClick={() => {
              setBorrando(true);
            }}
          >
            <Trash2 size={20} strokeWidth={1.75} aria-hidden />
            Borrar gasto
          </Button>
          <Dialogo
            open={borrando}
            titulo="¿Borrar este gasto?"
            confirmar="Borrar gasto"
            peligro
            ocupado={eliminar.isPending}
            onCerrar={() => {
              setBorrando(false);
            }}
            onConfirmar={() => {
              eliminar.mutate(undefined, {
                onSuccess: () => {
                  void navigate('/movimientos', {
                    replace: true,
                    state: { aviso: `Borramos el gasto “${g.concepto}”.` },
                  });
                },
              });
            }}
          >
            {eliminar.isError
              ? eliminar.error.message
              : 'Deja de contar en tus movimientos. Queda una copia en el historial del negocio.'}
          </Dialogo>
        </>
      )}
    </div>
  );
}
