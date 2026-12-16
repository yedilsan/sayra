import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { Layout } from './components/Layout';
import { AacCards } from './pages/AacCards';
import { AacCategories } from './pages/AacCategories';
import { Exercises } from './pages/Exercises';
import { ExerciseTypes } from './pages/ExerciseTypes';
import { Login } from './pages/Login';
import { Specialists } from './pages/Specialists';
import { Users } from './pages/Users';

export function App() {
  const { session } = useAuth();
  if (!session) {
    return <Login />;
  }
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/specialists" element={<Specialists />} />
        <Route path="/exercises" element={<Exercises />} />
        <Route path="/exercises/types" element={<ExerciseTypes />} />
        <Route path="/aac" element={<AacCards />} />
        <Route path="/aac/categories" element={<AacCategories />} />
        <Route path="/users" element={<Users />} />
        <Route path="*" element={<Navigate to="/specialists" replace />} />
      </Route>
    </Routes>
  );
}
