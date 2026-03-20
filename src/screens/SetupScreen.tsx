import { useAuth } from '../context/AuthContext';

export default function SetupScreen() {
  const { signOut } = useAuth();
  return (
    <div>
      <p>SetupScreen — coming in Task 3</p>
      <button onClick={signOut}>Log out</button>
    </div>
  );
}
