import { useNavigate } from 'react-router';
import { Encabezado } from '../../components/ui';
import { useCrearProducto } from './inventario-api';
import { productoNuevoFormSchema, VALORES_NUEVO } from './producto-form';
import { ProductoForm } from './ProductoForm';

export function ProductoNuevoPage() {
  const crear = useCrearProducto();
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-4">
      <Encabezado titulo="Nuevo producto" volverA="/inventario" volverLabel="Volver a Inventario" />
      <ProductoForm
        esquema={productoNuevoFormSchema}
        valoresIniciales={VALORES_NUEVO}
        conExistencias
        textoGuardar="Guardar producto"
        textoGuardando="Guardando…"
        guardando={crear.isPending}
        error={crear.error}
        onGuardar={(datos) => {
          crear.mutate(datos, {
            onSuccess: (producto) => {
              void navigate('/inventario', {
                state: { aviso: `Agregamos “${producto.nombre}” a tu inventario.` },
              });
            },
          });
        }}
      />
    </div>
  );
}
