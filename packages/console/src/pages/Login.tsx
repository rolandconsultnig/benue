import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight, LockKeyhole, ShieldCheck, UserRound } from 'lucide-react';
import { useLogin } from '../api/hooks';
import { useAuthStore } from '../store/auth';
import { storeSession } from '../api/client';
import './Login.css';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const loginMut = useLogin();
  const setUser = useAuthStore((s) => s.setUser);
  const navigate = useNavigate();

  const performLogin = async (loginUsername: string, loginPass: string) => {
    setError('');
    setLoading(true);
    try {
      const session = await loginMut.mutateAsync({ username: loginUsername.trim().toLowerCase(), password: loginPass });
      storeSession(session);
      setUser(session.user);
      navigate(session.user.mustChangePassword ? '/change-password' : '/app', { replace: true });
    } catch (err: any) {
      setError(err?.message || 'We could not sign you in. Check your username and passcode.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLogin(username, password);
  };

  return (
    <main className="auth-page">
      <header className="auth-header">
        <Link to="/" className="portal-brand" aria-label="CEWERS public portal">
          <span className="portal-brand-mark"><ShieldCheck size={23} strokeWidth={1.8} /></span>
          <span><span className="portal-brand-name">CEWERS</span><span className="portal-brand-subtitle">Benue South · Zone C</span></span>
        </Link>
        <Link to="/" className="auth-back"><ArrowLeft size={16} /> Public portal</Link>
      </header>

      <div className="auth-layout">
        <section className="auth-intro">
          <span>Operations console</span>
          <h1>A clear picture.<br />A coordinated response.</h1>
          <p>Sign in to review incident reports, coordinate responders, and follow activity across Benue South.</p>
          <div><ShieldCheck size={18} /><span>Restricted to authorised CEWERS personnel.</span></div>
        </section>

        <section className="auth-card" aria-labelledby="sign-in-title">
          <div className="auth-card-heading"><span className="auth-card-icon"><UserRound size={21} /></span><div><h2 id="sign-in-title">Operator sign in</h2><p>Use your assigned username and passcode.</p></div></div>
          {error && <div className="auth-error" role="alert"><AlertTriangle size={17} /><span>{error}</span></div>}
          <form onSubmit={handleSubmit} className="auth-form">
            <label>Username<input type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. cyril.ops" autoComplete="username" autoCapitalize="none" spellCheck={false} minLength={3} maxLength={32} required /></label>
            <label>Passcode<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your passcode" autoComplete="current-password" required /></label>
            <button type="submit" disabled={loading}>{loading ? <><span className="auth-spinner" />Signing in…</> : <>Sign in to the console <ArrowRight size={17} /></>}</button>
          </form>
          <div className="auth-security"><LockKeyhole size={14} /> Your session is protected and encrypted.</div>
        </section>
      </div>
    </main>
  );
}
