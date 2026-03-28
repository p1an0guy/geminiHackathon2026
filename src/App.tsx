import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { InterviewProvider } from './context/InterviewContext';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import HomeScreen from './screens/HomeScreen';

const SetupScreen = lazy(() => import('./screens/SetupScreen'));
const PreInterviewScreen = lazy(() => import('./screens/PreInterviewScreen'));
const InterviewScreen = lazy(() => import('./screens/InterviewScreen'));
const FeedbackScreen = lazy(() => import('./screens/FeedbackScreen'));

function Loading() {
  return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', color: 'var(--text-muted)' }}>Loading…</div>;
}

export default function App() {
  return (
    <AuthProvider>
      <InterviewProvider>
        <BrowserRouter>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/" element={<HomeScreen />} />
              <Route
                path="/setup"
                element={
                  <ProtectedRoute requireAuth>
                    <SetupScreen />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/pre-interview"
                element={
                  <ProtectedRoute requireAuth requireProblem>
                    <PreInterviewScreen />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/interview"
                element={
                  <ProtectedRoute requireAuth requireProblem>
                    <InterviewScreen />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/feedback"
                element={
                  <ProtectedRoute requireAuth requireFeedback>
                    <FeedbackScreen />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </InterviewProvider>
    </AuthProvider>
  );
}
