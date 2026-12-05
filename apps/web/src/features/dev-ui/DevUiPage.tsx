import { PackageOpen } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import {
  Amount,
  Aviso,
  Badge,
  BottomNav,
  Button,
  Chip,
  CuadreSimbolo,
  Dialogo,
  EmptyState,
  Encabezado,
  Input,
  MoneyInput,
  Opciones,
  ProductTile,
  Receipt,
  Select,
  Sheet,
  SideNav,
  Switch,
  Tarjeta,
  ThemeToggle,
} from '../../components/ui';
import { cn } from '../../lib/cn';

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-etiqueta text-ink-muted uppercase">{titulo}</h3>
      {children}
    </section>
  );
}

/** Todos los componentes base con datos de ejemplo. Se pinta una vez por tema. */
function Catalogo({ tema }: { tema: 'claro' | 'oscuro' }) {
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [recibido, setRecibido] = useState(100000);
  const [enCarrito, setEnCarrito] = useState(2);
  const [incluyeItbis, setIncluyeItbis] = useState(true);
  const [dialogoAbierto, setDialogoAbierto] = useState(false);
  const { register } = useForm({ defaultValues: { itbis: '18' } });

  return (
    <div className="flex flex-col gap-6">
      <Seccion titulo="Button">
        <div className="flex flex-wrap gap-3">
          <Button>Nueva venta</Button>
          <Button variant="secondary">Nuevo gasto</Button>
          <Button variant="danger">Anular venta</Button>
          <Button disabled>Guardando…</Button>
        </div>
        <Button variant="cobrar" block>
          Cobrar RD$ 1,250.00
        </Button>
      </Seccion>

      <Seccion titulo="Badge">
        <div className="flex flex-wrap gap-2">
          <Badge variant="pagado" />
          <Badge variant="fiado" />
          <Badge variant="vencido" />
          <Badge>Anulada</Badge>
        </div>
      </Seccion>

      <Seccion titulo="Amount">
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
          <Amount cents={125000} tipo="ingreso" />
          <Amount cents={45050} tipo="gasto" />
          <Amount cents={79950} />
        </div>
        <Amount cents={1834500} tipo="ingreso" size="xl" />
      </Seccion>

      <Seccion titulo="ProductTile">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <ProductTile
            nombre="Refresco Rojo 20 oz"
            precio={5000}
            existencias={24}
            enCarrito={enCarrito}
            onSelect={() => {
              setEnCarrito((n) => n + 1);
            }}
          />
          <ProductTile nombre="Salami Induveca" precio={18500} existencias={7} />
          <ProductTile nombre="Pan sobao" precio={1000} existencias={0} />
        </div>
      </Seccion>

      <Seccion titulo="Input">
        <Input label="Nombre del producto" placeholder="Ej.: Arroz selecto 5 lb" />
        <Input label="Teléfono" type="tel" hint="Para enviarle recordatorios por WhatsApp." />
        <Input
          label="Correo"
          type="email"
          defaultValue="colmado@"
          error="Escribe un correo válido."
        />
      </Seccion>

      <Seccion titulo="MoneyInput">
        <MoneyInput label="Efectivo recibido" value={recibido} onChange={setRecibido} />
      </Seccion>

      <Seccion titulo="Receipt">
        <Receipt
          negocio={{ nombre: 'Colmado Doña Rosa', rnc: '130-12345-6', telefono: '809-555-0123' }}
          numero={42}
          fecha={new Date('2026-12-03T21:30:00Z')}
          items={[
            { cantidad: 2, nombre: 'Refresco Rojo 20 oz', total: 10000 },
            { cantidad: 1, nombre: 'Salami Induveca', total: 18500 },
            { cantidad: 5, nombre: 'Pan sobao', total: 5000 },
          ]}
          subtotal={28390}
          itbis={5110}
          total={33500}
          metodoPago="EFECTIVO"
          recibido={50000}
          devuelta={16500}
        />
      </Seccion>

      <Seccion titulo="Sheet">
        <Button
          variant="secondary"
          onClick={() => {
            setHojaAbierta(true);
          }}
        >
          Abrir carrito ({tema})
        </Button>
        <Sheet
          open={hojaAbierta}
          onClose={() => {
            setHojaAbierta(false);
          }}
          title="Carrito"
          footer={
            <div className="flex items-center justify-between gap-4">
              <Amount cents={33500} />
              <Button variant="primary">Cobrar</Button>
            </div>
          }
        >
          <ul className="flex flex-col divide-y divide-line">
            <li className="flex justify-between py-3">
              <span>2 × Refresco Rojo 20 oz</span>
              <Amount cents={10000} />
            </li>
            <li className="flex justify-between py-3">
              <span>1 × Salami Induveca</span>
              <Amount cents={18500} />
            </li>
          </ul>
        </Sheet>
      </Seccion>

      <Seccion titulo="Aviso">
        <Aviso tipo="error">El correo o la contraseña no coinciden.</Aviso>
        <Aviso tipo="exito">Guardamos los datos de tu negocio.</Aviso>
      </Seccion>

      <Seccion titulo="Switch">
        <Switch
          label="Mis precios ya incluyen ITBIS"
          hint="El ticket separa el ITBIS del precio."
          checked={incluyeItbis}
          onChange={setIncluyeItbis}
        />
        <Switch
          label="Vender sin existencias"
          checked={false}
          onChange={() => undefined}
          disabled
        />
      </Seccion>

      <Seccion titulo="Select">
        <Select label="Categoría" defaultValue="bebidas">
          <option value="">Sin categoría</option>
          <option value="bebidas">Bebidas</option>
          <option value="viveres">Víveres</option>
        </Select>
        <Select label="Categoría" error="Esa categoría no existe en tu negocio.">
          <option value="">Sin categoría</option>
        </Select>
      </Seccion>

      <Seccion titulo="Opciones">
        <Opciones
          legend="ITBIS"
          columnas={2}
          opciones={[
            { valor: '0', label: 'Sin ITBIS', detalle: 'Exento (0 %)' },
            { valor: '18', label: 'Con ITBIS', detalle: '18 %' },
          ]}
          registro={register('itbis')}
          hint="Tus precios ya incluyen el ITBIS."
        />
      </Seccion>

      <Seccion titulo="Encabezado y Tarjeta">
        <Encabezado
          titulo="Refresco Rojo 20 oz"
          volverA="/dev/ui"
          volverLabel="Volver"
          accion={<Button variant="secondary">Editar</Button>}
        />
        <Tarjeta titulo="Existencias">
          <p className="text-cuerpo text-ink-muted">Contenido de la tarjeta.</p>
        </Tarjeta>
      </Seccion>

      <Seccion titulo="Chip">
        <div className="flex flex-wrap gap-2">
          <Chip activo onClick={() => undefined}>
            Todos
          </Chip>
          <Chip activo={false} onClick={() => undefined}>
            Bebidas
          </Chip>
        </div>
      </Seccion>

      <Seccion titulo="EmptyState">
        <EmptyState
          icon={PackageOpen}
          titulo="Todavía no tienes productos"
          accion={<Button>Agregar producto</Button>}
        >
          Agrega lo que vendes con su precio y cuántos tienes.
        </EmptyState>
      </Seccion>

      <Seccion titulo="Dialogo">
        <Button
          variant="danger"
          onClick={() => {
            setDialogoAbierto(true);
          }}
        >
          Desactivar producto
        </Button>
        <Dialogo
          open={dialogoAbierto}
          titulo="¿Desactivar Refresco Rojo?"
          confirmar="Desactivar"
          peligro
          onConfirmar={() => {
            setDialogoAbierto(false);
          }}
          onCerrar={() => {
            setDialogoAbierto(false);
          }}
        >
          Ya no saldrá en el inventario ni al vender.
        </Dialogo>
      </Seccion>

      <Seccion titulo="BottomNav">
        <BottomNav fixed={false} className="rounded-md border" />
      </Seccion>

      <Seccion titulo="SideNav (≥ 1024px)">
        <SideNav fixed={false} negocio="Colmado Doña Rosa" className="rounded-md border" />
      </Seccion>
    </div>
  );
}

export default function DevUiPage() {
  return (
    <div className="min-h-dvh">
      <header className="flex items-center justify-between gap-4 border-b border-line bg-surface-raised px-4 py-3">
        <div className="flex items-center gap-3">
          <CuadreSimbolo size={36} title="Cuadre" />
          <div>
            <h1 className="text-titulo-2">Componentes de Cuadre</h1>
            <p className="text-sm text-ink-muted">/dev/ui</p>
          </div>
        </div>
        <ThemeToggle />
      </header>

      <div className="grid lg:grid-cols-2">
        {(['claro', 'oscuro'] as const).map((tema) => (
          <div
            key={tema}
            className={cn(tema === 'claro' ? 'light' : 'dark', 'bg-surface p-4 text-ink sm:p-6')}
          >
            <h2 className="mb-4 text-titulo-1">Tema {tema}</h2>
            <Catalogo tema={tema} />
          </div>
        ))}
      </div>
    </div>
  );
}
