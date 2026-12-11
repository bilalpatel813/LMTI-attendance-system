import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../../app/providers/AuthProvider';
import { Button } from '../../../components/common/Button';
import { Input } from '../../../components/common/Input';

export const Login = () => {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.title = 'Login | Lalji Mehrotra Technical Institute Attendance System';
  }, []);

  if (user) return <Navigate to="/dashboard" replace />;

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!username.trim()) errs.username = 'Username is required';
    if (!password) errs.password = 'Password is required';
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;
    setError('');
    setLoading(true);
    try {
      await login(username.trim(), password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid username or password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="card login-card">
        <img className="logo" src="/assets/logo.png" alt="Lalji Mehrotra Technical Institute logo" />
        <h1>Lalji Mehrotra Technical Institute Attendance System</h1>
        <p className="login-sub">Sign in with your institute credentials</p>

        {error && (
          <div className="error-banner" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={submit} noValidate>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            <Input
              label="Username"
              name="username"
              autoComplete="username"
              placeholder="e.g. admin"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              error={fieldErrors.username}
            />
            <div>
              <label className="field" htmlFor="password">
                Password
              </label>
              <div className="pw-wrap">
                <input
                  id="password"
                  className="input"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ paddingRight: 40 }}
                />
                <button
                  type="button"
                  className="pw-toggle"
                  onClick={() => setShowPw((s) => !s)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {fieldErrors.password && <div className="field-error">{fieldErrors.password}</div>}
            </div>
            <Button type="submit" variant="primary" disabled={loading} style={{ width: '100%', padding: 10 }}>
              {loading ? 'Signing in…' : 'Sign in'}
            </Button>
          </div>
        </form>

        <div style={{ textAlign: 'center', marginTop: 14 }}>
          <Link to="/forgot-password">Forgot password?</Link>
        </div>

        <details className="demo-creds">
          <summary>Demo credentials</summary>
          <table>
            <thead>
              <tr>
                <th>Username</th>
                <th>Password</th>
                <th>Role</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>admin</td>
                <td>admin123</td>
                <td>Admin</td>
              </tr>
              <tr>
                <td>principal</td>
                <td>principal123</td>
                <td>Principal</td>
              </tr>
              <tr>
                <td>teacher1</td>
                <td>teacher123</td>
                <td>Teacher</td>
              </tr>
              <tr>
                <td>RACS-001</td>
                <td>student123</td>
                <td>Student</td>
              </tr>
            </tbody>
          </table>
          <p style={{ margin: '8px 0 0', color: 'var(--muted)' }}>
            You can also sign in as any teacher (teacher2…teacher12 / teacher123) or any student roll number / student123.
          </p>
        </details>
      </div>
    </div>
  );
};
