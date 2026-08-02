import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppShell } from './components/common/AppShell';
import { ProductsPage } from './pages/ProductsPage';
import { PancakeConfigPage } from './pages/PancakeConfigPage';
import { ChatDemoPage } from './pages/ChatDemoPage';
import { LogsPage } from './pages/LogsPage';
import { LoginPage } from './pages/LoginPage';
import { UsersPage } from './pages/UsersPage';
import { QuickReplyImagesPage } from './pages/QuickReplyImagesPage';
import { AuthProvider } from './auth/AuthContext';
import { RequireAuth } from './auth/RequireAuth';
import { RequireAdmin } from './auth/RequireAdmin';
import { PublicOnlyRoute } from './auth/PublicOnlyRoute';

const queryClient = new QueryClient();

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/*"
              element={
                <RequireAuth>
                  <AppShell>
                    <Routes>
                      <Route path="/" element={<Navigate to="/products" replace />} />
                      <Route path="/products" element={<ProductsPage />} />
                      <Route path="/pancake-pages" element={<PancakeConfigPage />} />
                      <Route path="/quick-reply-images" element={<QuickReplyImagesPage />} />
                      <Route path="/chat-demo" element={<ChatDemoPage />} />
                      <Route path="/logs" element={<LogsPage />} />
                      <Route
                        path="/users"
                        element={
                          <RequireAdmin>
                            <UsersPage />
                          </RequireAdmin>
                        }
                      />
                      <Route path="*" element={<Navigate to="/products" replace />} />
                    </Routes>
                  </AppShell>
                </RequireAuth>
              }
            />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
};
export default App;
