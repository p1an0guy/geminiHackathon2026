import { Navigate } from 'react-router-dom';
import { useInterview } from '../context/InterviewContext';

interface Props {
  children: React.ReactNode;
  requireAuth?: boolean;
  requireProblem?: boolean;
  requireFeedback?: boolean;
}

// Placeholder: auth check will be wired in Task 2 via Supabase session
// For now, requireAuth is a no-op so routes are reachable during development
export default function ProtectedRoute({ children, requireProblem, requireFeedback }: Props) {
  const { state } = useInterview();

  if (requireProblem && !state.problem) {
    return <Navigate to="/setup" replace />;
  }

  if (requireFeedback && !state.feedback) {
    return <Navigate to="/setup" replace />;
  }

  return <>{children}</>;
}
