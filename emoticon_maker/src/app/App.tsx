import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, Link, RouterProvider, useRouteError } from 'react-router';
import { BoardPage } from '@/pages/board';
import { ChatPreviewPage } from '@/pages/chat-preview';
import { EditorPage } from '@/pages/editor';
import { ProjectsPage } from '@/pages/projects';
import { SubmitPage } from '@/pages/submit';
import { buttonClass, StatusScreen, Toaster, toastError } from '@/shared/ui';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
  mutationCache: new MutationCache({ onError: toastError }),
});

function ErrorScreen() {
  const error = useRouteError();
  console.error(error);
  return (
    <StatusScreen>
      <p>화면을 표시하지 못했습니다. 저장된 그림은 그대로 있습니다.</p>
      <a href="/" className={buttonClass()}>이모티콘 목록으로</a>
    </StatusScreen>
  );
}
function NotFound() {
  return <StatusScreen><p>없는 주소입니다.</p><Link to="/" className={buttonClass()}>이모티콘 목록으로</Link></StatusScreen>;
}

const router = createBrowserRouter([{
  errorElement: <ErrorScreen />,
  children: [
    { path: '/', element: <ProjectsPage /> },
    { path: '/projects/:projectId', element: <BoardPage /> },
    { path: '/projects/:projectId/items/:itemId', element: <EditorPage /> },
    { path: '/projects/:projectId/preview', element: <ChatPreviewPage /> },
    { path: '/projects/:projectId/submit', element: <SubmitPage /> },
    { path: '*', element: <NotFound /> },
  ],
}]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>
  );
}
