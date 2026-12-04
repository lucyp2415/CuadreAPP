import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router';
import { BienvenidaPage } from '../features/auth/BienvenidaPage';

const DevUiPage = lazy(() => import('../features/dev-ui/DevUiPage'));

export const router = createBrowserRouter([
  { path: '/', element: <BienvenidaPage /> },
  {
    // Catálogo de componentes en claro y oscuro (Fase 0).
    path: '/dev/ui',
    element: (
      <Suspense fallback={null}>
        <DevUiPage />
      </Suspense>
    ),
  },
]);
