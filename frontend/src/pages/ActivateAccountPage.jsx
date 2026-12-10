import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldCheck, KeyRound, ArrowLeft, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../components/ui/Toast';
import { Button, Input } from '../components/ui/Primitives';

export default function ActivateAccountPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [token, setToken] = useState(searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast('Password must be at least 8 characters long.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast('Passwords do not match.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/auth/accept-invite', { token: token.trim(), newPassword });
      setDone(true);
      toast('Account activated! You can now sign in with your new password.');
      setTimeout(() => navigate('/login'), 1500);
    } catch (err) {
      toast(err.response?.data?.message || 'Unable to activate account', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen brand-hero-bg flex items-center justify-center p-6 overflow-hidden">
      <div className="animate-orb absolute -top-24 -left-16 h-72 w-72 rounded-full bg-white/10 blur-3xl pointer-events-none" />
      <div className="animate-orb absolute -bottom-24 right-0 h-80 w-80 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none" style={{ animationDelay: '-4s' }} />
      <div className="relative z-10 w-full max-w-md rounded-3xl bg-white/96 backdrop-blur-md border border-white/70 shadow-2xl p-8 space-y-6 animate-scale-in">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shadow-md">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Activate Your Account</h1>
            <p className="text-xs text-slate-500">Set a personal password for your CoachingOS portal</p>
          </div>
        </div>

        {done ? (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-800 flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Password saved cleanly!</div>
              <div className="mt-1">Redirecting you to the CoachingOS sign-in screen...</div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Invitation Token"
              placeholder="Paste the setup token from your invite email"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              required
            />
            <Input
              label="New Password (min 8 characters)"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <Input
              label="Confirm Password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
            <Button type="submit" disabled={submitting} size="lg" className="w-full">
              <ShieldCheck className="h-4 w-4" />
              {submitting ? 'Activating...' : 'Set Password & Activate'}
            </Button>
          </form>
        )}

        <div className="pt-2 border-t border-slate-100 text-xs flex justify-between items-center">
          <Link to="/login" className="inline-flex items-center gap-1.5 text-slate-600 hover:text-blue-700 font-semibold">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
