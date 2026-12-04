import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { AjustesPage } from '../features/ajustes/AjustesPage';
import { BienvenidaPage } from '../features/auth/BienvenidaPage';
import { RaizSesion, RequiereSesion, SoloSinSesion } from '../features/auth/guardias';
import { LoginPage } from '../features/auth/LoginPage';
import { RegistroPage } from '../features/auth/RegistroPage';
import { InicioPage } from '../features/inicio/InicioPage';
import { ProximamentePage } from '../features/inicio/ProximamentePage';
import { MasPage } from '../features/mas/MasPage';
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
              { path: '/vender', element: <ProximamentePage titulo="Vender" /> },
              { path: '/movimientos', element: <ProximamentePage titulo="Movimientos" /> },
              { path: '/inventario', element: <ProximamentePage titulo="Inventario" /> },
              { path: '/mas', element: <MasPage /> },
              { path: '/ajustes', element: <AjustesPage /> },
            ],
          },
        ],
      },
    ],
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
