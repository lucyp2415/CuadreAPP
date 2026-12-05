import { formatRD } from '@cuadre/shared';
import { useNavigate } from 'react-router';
import { Encabezado } from '../../components/ui';
import { useCrearGasto } from './gastos-api';
import { GastoForm } from './GastoForm';

/** Pantalla 7 (sección 6): nuevo gasto. Al guardar vuelve a Movimientos con un aviso. */
export function NuevoGastoPage() {
  const navigate = useNavigate();
  const crear = useCrearGasto();

  return (
    <div className="flex flex-col gap-5">
      <Encabezado titulo="Nuevo gasto" volverA="/movimientos" volverLabel="Volver a Movimientos" />
      <GastoForm
        enviando={crear.isPending}
        error={crear.error}
        textoBoton="Guardar gasto"
        onGuardar={(datos) => {
          crear.mutate(datos, {
            onSuccess: (gasto) => {
              void navigate('/movimientos', {
                state: {
                  aviso: `Gasto de ${formatRD(gasto.monto)} registrado: ${gasto.concepto}.`,
                },
              });
            },
          });
        }}
      />
    </div>
  );
}
