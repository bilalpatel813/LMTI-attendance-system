import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/common/Button';
import { Input } from '../../../components/common/Input';
import { authService } from '../services/authService';

export const ForgotPassword = () => {
  const [username, setUsername] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!username.trim()) {
      setError('Please enter your username.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await authService.requestPasswordReset(username.trim());
      setSent(true);
    } catch {
      setError('Could not process the request. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="card login-card">
        <img className="logo" src="/assets/logo.png" alt="Lalji Mehrotra Technical Institute logo" />
        <h1>Forgot password</h1>
        <p className="login-sub">Enter your username and we will send reset instructions.</p>

        {sent ? (
          <>
            <div className="error-banner" style={{ background: '#e6f7ef', borderColor: '#bfe6d2', color: '#138454' }} role="status">
              If an account exists for “{username}”, reset instructions have been sent.
            </div>
            <Link to="/login" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
              Back to login
            </Link>
          </>
        ) : (
          <>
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
                  placeholder="Your username or roll number"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
                <Button type="submit" variant="primary" disabled={loading} style={{ width: '100%', padding: 10 }}>
                  {loading ? 'Sending…' : 'Send reset instructions'}
                </Button>
              </div>
            </form>
            <div style={{ textAlign: 'center', marginTop: 14 }}>
              <Link to="/login">Back to login</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
