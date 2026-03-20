import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { InterviewProvider } from './context/InterviewContext';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import HomeScreen from './screens/HomeScreen';
import SetupScreen from './screens/SetupScreen';
import PreInterviewScreen from './screens/PreInterviewScreen';
import InterviewScreen from './screens/InterviewScreen';
import FeedbackScreen from './screens/FeedbackScreen';

export default function App() {
  return (
    <AuthProvider>
      <InterviewProvider>
        <BrowserRouter>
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
        </BrowserRouter>
      </InterviewProvider>
    </AuthProvider>
  );
}
