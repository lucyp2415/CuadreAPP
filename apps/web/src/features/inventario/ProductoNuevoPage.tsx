import type { ProductoDatos } from '@cuadre/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Encabezado, Tarjeta } from '../../components/ui';
import { reducirFoto } from '../../lib/fotos';
import { FotoProducto } from './FotoProducto';
import { subirFoto, useCrearProducto } from './inventario-api';
import { productoNuevoFormSchema, VALORES_NUEVO } from './producto-form';
import { ProductoForm } from './ProductoForm';

export function ProductoNuevoPage() {
  const crear = useCrearProducto();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // La foto se prepara al elegirla y se sube después de crear el producto.
  const [foto, setFoto] = useState<Blob | null>(null);
  const [preparando, setPreparando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);

  const vista = useMemo(() => (foto ? URL.createObjectURL(foto) : null), [foto]);
  useEffect(
    () => () => {
      if (vista) URL.revokeObjectURL(vista);
    },
    [vista],
  );

  const alCrear = async (producto: ProductoDatos) => {
    const agregado = `Agregamos “${producto.nombre}” a tu inventario.`;
    if (!foto) {
      void navigate('/inventario', { state: { aviso: agregado } });
      return;
    }
    setSubiendo(true);
    try {
      await subirFoto(producto.id, foto);
      await queryClient.invalidateQueries({ queryKey: ['productos'] });
      void navigate('/inventario', { state: { aviso: agregado } });
    } catch {
      void navigate('/inventario', {
        state: {
          aviso: `${agregado} La foto no se pudo subir.`,
          enlace: { to: `/inventario/${producto.id}`, texto: 'Agregar la foto' },
        },
      });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Encabezado titulo="Nuevo producto" volverA="/inventario" volverLabel="Volver a Inventario" />
      <Tarjeta titulo="Foto (opcional)">
        <FotoProducto
          nombre=""
          src={vista}
          ocupado={preparando || subiendo}
          textoOcupado={subiendo ? 'Subiendo foto…' : 'Preparando foto…'}
          error={errorFoto}
          onElegir={(archivo) => {
            setErrorFoto(null);
            setPreparando(true);
            reducirFoto(archivo)
              .then(setFoto)
              .catch((error: unknown) => {
                setErrorFoto(error instanceof Error ? error.message : 'No pudimos abrir esa foto.');
              })
              .finally(() => {
                setPreparando(false);
              });
          }}
          onQuitar={() => {
            setFoto(null);
          }}
        />
      </Tarjeta>
      <ProductoForm
        esquema={productoNuevoFormSchema}
        valoresIniciales={VALORES_NUEVO}
        conExistencias
        textoGuardar="Guardar producto"
        textoGuardando="Guardando…"
        guardando={crear.isPending || subiendo || preparando}
        error={crear.error}
        onGuardar={(datos) => {
          crear.mutate(datos, {
            onSuccess: (producto) => {
              void alCrear(producto);
            },
          });
        }}
      />
    </div>
  );
}
