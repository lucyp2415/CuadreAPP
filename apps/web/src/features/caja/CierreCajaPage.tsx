import { Aviso, Encabezado } from '../../components/ui';
import { useParams } from 'react-router';
import { useCaja } from './caja-api';
import { ReciboImprimible } from './CajaPage';

/** Recibo de cierre de una caja (desde Cajas anteriores), para verlo o reimprimirlo. */
export function CierreCajaPage() {
  const { id = '' } = useParams();
  const caja = useCaja(id);
  return (
    <div className="flex flex-col gap-5">
      <Encabezado
        titulo="Recibo de cierre"
        volverA="/caja/historial"
        volverLabel="Volver a Cajas anteriores"
      />
      {caja.isError ? (
        <Aviso tipo="error">{caja.error.message}</Aviso>
      ) : !caja.data ? (
        <p className="py-8 text-center text-cuerpo text-ink-muted">Cargando recibo…</p>
      ) : (
        <ReciboImprimible caja={caja.data} />
      )}
    </div>
  );
}
