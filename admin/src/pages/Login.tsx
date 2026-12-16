import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { NotAdminError } from '../api/endpoints';
import { useAuth } from '../auth/AuthContext';
import { errorText } from '../lib/errors';
import { Banner, Field } from '../components/ui';

export function Login() {
  const { login, expired } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password);
    } catch (err) {
      if (err instanceof NotAdminError) {
        setError('У этого аккаунта нет доступа к админке.');
      } else if (err instanceof ApiError && err.status === 401) {
        setError('Неверный email или пароль.');
      } else {
        setError(errorText(err));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <form className="card login-card" onSubmit={(e) => void submit(e)}>
        <div className="brand" style={{ padding: 0 }}>
          <span className="brand-mark">S</span>
          <span>
            Say Ra <small>админка</small>
          </span>
        </div>
        <h1>Вход</h1>
        <p>Только для аккаунтов с ролью администратора.</p>
        {expired ? (
          <Banner kind="info">Сессия закончилась. Войди ещё раз.</Banner>
        ) : null}
        {error ? <Banner kind="error">{error}</Banner> : null}
        <Field label="Email">
          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </Field>
        <Field label="Пароль">
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        <button className="btn" type="submit" disabled={busy}>
          {busy ? 'Вхожу…' : 'Войти'}
        </button>
      </form>
    </div>
  );
}
