import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './hooks/useAuth';
import { ThemeProvider } from './hooks/useTheme';
import { ToastProvider } from './hooks/useToast';
import { ErrorBoundary } from './components/UI';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { AdminLayout, InstructorLayout, StudentLayout } from './layouts/PortalLayout';
import { LandingPage } from './pages/LandingPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { InstructorDashboard } from './pages/InstructorDashboard';
import { InstructorCoursePage } from './pages/InstructorCoursePage';
import { QuizEditorPage } from './pages/QuizEditorPage';
import { StudentCatalogPage } from './pages/StudentCatalogPage';
import { StudentCoursePage } from './pages/StudentCoursePage';
import { QuizAttemptPage } from './pages/QuizAttemptPage';
import { QuizResultsPage } from './pages/QuizResultsPage';
import { BookmarksPage, MistakesPage, StudentProgressPage } from './pages/StudentProgressPage';
import { AdminPage } from './pages/AdminPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <BrowserRouter>
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />

                  {/* Instructor Portal */}
                  <Route element={<ProtectedRoute allowedRoles={['INSTRUCTOR', 'ADMIN']} />}>
                    <Route path="/instructor" element={<InstructorLayout />}>
                      <Route index element={<InstructorDashboard />} />
                      <Route path="courses/:courseId" element={<InstructorCoursePage />} />
                      <Route path="quizzes/:quizId" element={<QuizEditorPage />} />
                    </Route>
                  </Route>

                  {/* Student Portal */}
                  <Route element={<ProtectedRoute allowedRoles={['STUDENT', 'INSTRUCTOR', 'ADMIN']} />}>
                    <Route path="/student" element={<StudentLayout />}>
                      <Route index element={<StudentCatalogPage />} />
                      <Route path="courses/:courseId" element={<StudentCoursePage />} />
                      <Route path="attempts/:attemptId" element={<QuizAttemptPage />} />
                      <Route path="attempts/:attemptId/results" element={<QuizResultsPage />} />
                      <Route path="progress" element={<StudentProgressPage />} />
                      <Route path="bookmarks" element={<BookmarksPage />} />
                      <Route path="mistakes" element={<MistakesPage />} />
                    </Route>
                  </Route>

                  {/* Admin Portal */}
                  <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
                    <Route path="/admin" element={<AdminLayout />}>
                      <Route index element={<AdminPage />} />
                    </Route>
                  </Route>

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </BrowserRouter>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
