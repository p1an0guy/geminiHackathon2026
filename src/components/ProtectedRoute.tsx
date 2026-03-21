import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useInterview } from '../context/InterviewContext';

interface Props {
  children: React.ReactNode;
  requireAuth?: boolean;
  requireProblem?: boolean;
  requireFeedback?: boolean;
}

export default function ProtectedRoute({ children, requireAuth, requireProblem, requireFeedback }: Props) {
  const { user, loading } = useAuth();
  const { state } = useInterview();

  if (loading) return <div className="loading-screen">Loading...</div>;

  if (requireAuth && !user) return <Navigate to="/" replace />;

  if (requireProblem && !state.problem) return <Navigate to="/setup" replace />;

  if (requireFeedback && !state.feedback) return <Navigate to="/setup" replace />;

  return <>{children}</>;
}
