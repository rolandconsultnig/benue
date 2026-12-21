import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, KeyRound, ShieldCheck } from 'lucide-react';
import type { AuthSession } from '@cewers/shared';
import { api, storeSession } from '../api/client';
import { useAuthStore } from '../store/auth';
import './Login.css';

export default function ChangePasswordPage() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (newPassword !== confirmation) {
      setError('The new password and confirmation do not match.');
      return;
    }
    setLoading(true);
    try {
      const session = await api.post<AuthSession>('/api/auth/change-password', {
        currentPassword,
        newPassword,
      });
      storeSession(session);
      setUser(session.user);
      navigate('/app', { replace: true });
    } catch (err: any) {
      setError(err?.message || 'The password could not be changed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <header className="auth-header">
        <Link to={user?.mustChangePassword ? '/change-password' : '/app'} className="portal-brand" aria-label="CEWERS console">
          <span className="portal-brand-mark"><ShieldCheck size={23} strokeWidth={1.8} /></span>
          <span><span className="portal-brand-name">CEWERS</span><span className="portal-brand-subtitle">Account security</span></span>
        </Link>
      </header>
      <div className="auth-layout">
        <section className="auth-intro">
          <span>Private credentials</span>
          <h1>Set a password<br />only you know.</h1>
          <p>Use at least 12 characters with uppercase and lowercase letters and a number. Changing your password revokes other refresh sessions.</p>
        </section>
        <section className="auth-card" aria-labelledby="change-password-title">
          <div className="auth-card-heading"><span className="auth-card-icon"><KeyRound size={21} /></span><div><h2 id="change-password-title">Change password</h2><p>{user?.mustChangePassword ? 'Required before opening the operations console.' : 'Secure your CEWERS account.'}</p></div></div>
          {error && <div className="auth-error" role="alert"><AlertTriangle size={17} /><span>{error}</span></div>}
          <form onSubmit={handleSubmit} className="auth-form">
            <label>Current password<input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" required /></label>
            <label>New password<input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" minLength={12} maxLength={128} pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).+" title="At least 12 characters with uppercase, lowercase, and a number" required /></label>
            <label>Confirm new password<input type="password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="new-password" minLength={12} maxLength={128} required /></label>
            <button type="submit" disabled={loading}>{loading ? 'Updating password…' : <>Save new password <ArrowRight size={17} /></>}</button>
          </form>
        </section>
      </div>
    </main>
  );
}
