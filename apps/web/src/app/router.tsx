import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { AjustesPage } from '../features/ajustes/AjustesPage';
import { BienvenidaPage } from '../features/auth/BienvenidaPage';
import { RaizSesion, RequiereSesion, SoloDueno, SoloSinSesion } from '../features/auth/guardias';
import { LoginPage } from '../features/auth/LoginPage';
import { RegistroPage } from '../features/auth/RegistroPage';
import { CajaPage } from '../features/caja/CajaPage';
import { CatalogoPage } from '../features/catalogo/CatalogoPage';
import { CatalogoPublicoPage } from '../features/catalogo/CatalogoPublicoPage';
import { CierreCajaPage } from '../features/caja/CierreCajaPage';
import { HistorialCajaPage } from '../features/caja/HistorialCajaPage';
import { ClientePage } from '../features/clientes/ClientePage';
import { ClientesPage } from '../features/clientes/ClientesPage';
import { GastoPage } from '../features/gastos/GastoPage';
import { NuevoGastoPage } from '../features/gastos/NuevoGastoPage';
import { InicioPage } from '../features/inicio/InicioPage';
import { CategoriasPage } from '../features/inventario/CategoriasPage';
import { InventarioPage } from '../features/inventario/InventarioPage';
import { ProductoNuevoPage } from '../features/inventario/ProductoNuevoPage';
import { ProductoPage } from '../features/inventario/ProductoPage';
import { MasPage } from '../features/mas/MasPage';
import { ReportesPage } from '../features/reportes/ReportesPage';
import { UsuariosPage } from '../features/usuarios/UsuariosPage';
import { RangosComisionPage } from '../features/vendedores/RangosComisionPage';
import { VendedoresPage } from '../features/vendedores/VendedoresPage';
import { CobroPage } from '../features/vender/CobroPage';
import { VenderPage } from '../features/vender/VenderPage';
import { MovimientosPage } from '../features/ventas/MovimientosPage';
import { VentaPage } from '../features/ventas/VentaPage';
import { AppLayout } from './AppLayout';

const DevUiPage = lazy(() => import('../features/dev-ui/DevUiPage'));

export const rutas: RouteObject[] = [
  {
    element: <RaizSesion />,
    children: [
      {
        element: <SoloSinSesion />,
        children: [
          { path: '/bienvenida', element: <BienvenidaPage /> },
          { path: '/registro', element: <RegistroPage /> },
          { path: '/entrar', element: <LoginPage /> },
        ],
      },
      {
        element: <RequiereSesion />,
        children: [
          {
            element: <AppLayout />,
            children: [
              { path: '/', element: <InicioPage /> },
              { path: '/vender', element: <VenderPage /> },
              { path: '/vender/cobro', element: <CobroPage /> },
              { path: '/ventas/:id', element: <VentaPage /> },
              { path: '/movimientos', element: <MovimientosPage /> },
              {
                // Los gastos solo los maneja el dueño.
                element: <SoloDueno redirigirA="/movimientos" />,
                children: [
                  { path: '/gastos/nuevo', element: <NuevoGastoPage /> },
                  { path: '/gastos/:id', element: <GastoPage /> },
                ],
              },
              { path: '/caja', element: <CajaPage /> },
              { path: '/caja/historial', element: <HistorialCajaPage /> },
              { path: '/caja/:id', element: <CierreCajaPage /> },
              { path: '/clientes', element: <ClientesPage /> },
              { path: '/clientes/:id', element: <ClientePage /> },
              { path: '/inventario', element: <InventarioPage /> },
              {
                element: <SoloDueno redirigirA="/inventario" />,
                children: [
                  { path: '/inventario/nuevo', element: <ProductoNuevoPage /> },
                  { path: '/inventario/categorias', element: <CategoriasPage /> },
                  { path: '/inventario/:id', element: <ProductoPage /> },
                ],
              },
              { path: '/mas', element: <MasPage /> },
              { path: '/reportes', element: <ReportesPage /> },
              { path: '/catalogo', element: <CatalogoPage /> },
              { path: '/ajustes', element: <AjustesPage /> },
              {
                element: <SoloDueno redirigirA="/ajustes" />,
                children: [
                  { path: '/ajustes/usuarios', element: <UsuariosPage /> },
                  { path: '/ajustes/vendedores', element: <VendedoresPage /> },
                  { path: '/ajustes/comisiones', element: <RangosComisionPage /> },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    // Catálogo de productos para los clientes, por el enlace público. No necesita sesión.
    path: '/c/:token',
    element: <CatalogoPublicoPage />,
  },
  {
    // Catálogo de componentes en claro y oscuro (Fase 0). No necesita sesión.
    path: '/dev/ui',
    element: (
      <Suspense fallback={null}>
        <DevUiPage />
      </Suspense>
    ),
  },
  { path: '*', element: <Navigate to="/" replace /> },
];

export const router = createBrowserRouter(rutas);
