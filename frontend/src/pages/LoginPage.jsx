import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  GraduationCap,
  Sparkles,
  ArrowRight,
  Lock,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { useToast } from '../components/ui/Toast';
import { Button, Input, Select, Modal } from '../components/ui/Primitives';
import api from '../services/api';

function getLandingRoute(user) {
  if (user.roles?.includes('super_admin')) return '/platform';
  if (user.roles?.includes('parent')) return '/parent-portal';
  if (user.roles?.includes('student')) return '/student-portal';
  return '/dashboard';
}

export default function LoginPage() {
  const { login, registerInstitute } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = location.state?.from;

  const resolveDestination = (u) => {
    if (u.roles?.includes('super_admin')) return '/platform';
    if (u.roles?.includes('student')) {
      if (fromPath && (fromPath.startsWith('/student-portal') || fromPath.startsWith('/take-test'))) {
        return fromPath;
      }
      return '/student-portal';
    }
    if (u.roles?.includes('parent')) {
      if (fromPath && fromPath.startsWith('/parent-portal')) return fromPath;
      return '/parent-portal';
    }
    if (fromPath && !fromPath.startsWith('/platform')) return fromPath;
    return getLandingRoute(u);
  };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [registerOpen, setRegisterOpen] = useState(false);
  const [regForm, setRegForm] = useState({
    instituteName: '',
    ownerName: '',
    ownerEmail: '',
    ownerPhone: '',
    city: 'Ahmedabad',
    plan: 'growth',
    password: '',
  });

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStep, setForgotStep] = useState('request'); // 'request' | 'reset'
  const [resetToken, setResetToken] = useState('');
  const [isDevPreviewToken, setIsDevPreviewToken] = useState(false);
  const [newPass, setNewPass] = useState('');

  const handleLogin = async (e) => {
    e?.preventDefault();
    setSubmitting(true);
    try {
      const u = await login(email, password);
      toast(`Welcome back, ${u.name}!`);
      navigate(resolveDestination(u));
    } catch (err) {
      toast(err.response?.data?.message || 'Login failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterInstitute = async (e) => {
    e.preventDefault();
    try {
      const u = await registerInstitute(regForm);
      toast('Institute onboarded cleanly!');
      setRegisterOpen(false);
      navigate(getLandingRoute(u));
    } catch (err) {
      toast(err.response?.data?.message || 'Registration failed', 'error');
    }
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/auth/forgot-password', { email: forgotEmail });
      toast(res.data.message);
      if (import.meta.env.DEV && res.data.previewResetToken) {
        setResetToken(res.data.previewResetToken);
        setIsDevPreviewToken(true);
      } else {
        setIsDevPreviewToken(false);
      }
      setForgotStep('reset');
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to request password reset', 'error');
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    if (newPass.length < 8) {
      toast('Password must be at least 8 characters.', 'error');
      return;
    }
    try {
      await api.post('/auth/reset-password', { token: resetToken.trim(), newPassword: newPass });
      toast('Password updated! You can now sign in.');
      setForgotOpen(false);
      setForgotStep('request');
      setResetToken('');
      setNewPass('');
    } catch (err) {
      toast(err.response?.data?.message || 'Reset failed', 'error');
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50 overflow-hidden">
      {/* Left Brand Showcase */}
      <div className="relative lg:col-span-5 bg-gradient-to-br from-blue-700 via-indigo-800 to-slate-950 text-white p-8 lg:p-12 flex flex-col justify-between overflow-hidden">
        <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-blue-500/25 blur-3xl animate-float-slow pointer-events-none" />
        <div className="absolute bottom-10 -right-20 h-80 w-80 rounded-full bg-violet-500/20 blur-3xl animate-float-slow pointer-events-none" />

        <div className="relative z-10 animate-fade-up">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 shadow-lg">
              <GraduationCap className="h-6 w-6 text-white" />
            </div>
            <div>
              <span className="text-xl font-extrabold tracking-tight">CoachingOS</span>
              <div className="text-xs text-blue-200 font-medium">Multi-Tenant SaaS ERP + Online Test Platform</div>
            </div>
          </div>

          <h1 className="mt-10 text-3xl lg:text-4xl font-extrabold leading-tight tracking-tight">
            One Intelligent OS for Every Coaching Institute.
          </h1>
          <p className="mt-4 text-sm text-blue-100/90 leading-relaxed">
            Manage admissions, parent visits, UPI fees &amp; PDF receipts, daily attendance,
            online exams with anti-cheat, rank cards, notices, and workflow automation from one unified platform.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-3 text-xs">
            {[
              'Tenant-Isolated SaaS ERP',
              '8 Role-Based Portals',
              'AI MCQ & Online Test Engine',
              'UPI + Razorpay + PDF Receipts',
              'Rank Cards & Analytics',
              'Parent & Student Portals',
            ].map((item, idx) => (
              <div
                key={item}
                className={`flex items-center gap-2 rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 px-3 py-2.5 transition-all hover:bg-white/20 hover:translate-x-0.5 animate-fade-up stagger-${(idx % 6) + 1}`}
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                <span className="font-medium">{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 mt-8 pt-6 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-200">
          <Link
            to="/app/yuva-career-academy"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 border border-white/20 px-3.5 py-2 text-white font-semibold hover:bg-white/25 transition-all hover:scale-[1.02]"
          >
            White-Label Test Portal <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            to="/apply/yuva-career-academy"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 border border-white/20 px-3.5 py-2 text-white font-semibold hover:bg-white/25 transition-all hover:scale-[1.02]"
          >
            Online Admission Form <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Right Sign-in */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md space-y-5 animate-fade-up">
          <div className="rounded-3xl bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-xl shadow-slate-200/50 p-6 lg:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">Sign in to CoachingOS</h2>
                <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                  <Lock className="h-3 w-3 text-emerald-600" /> HttpOnly Cookie + CSRF Protected Session
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setRegisterOpen(true)}>
                + Onboard Institute
              </Button>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <Input
                label="Email Address"
                type="email"
                placeholder="you@institute.in"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Input
                label="Password"
                type="password"
                placeholder="Enter your password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setForgotStep('request');
                    setResetToken('');
                    setIsDevPreviewToken(false);
                    setForgotOpen(true);
                  }}
                  className="text-blue-600 font-semibold hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
                <Link
                  to="/activate-account"
                  className="inline-flex items-center gap-1 text-slate-600 hover:text-blue-700 font-semibold"
                >
                  <KeyRound className="h-3 w-3" /> Activate invite
                </Link>
              </div>
              <Button type="submit" disabled={submitting} size="lg" className="w-full">
                {submitting ? 'Signing in...' : 'Sign In to Workspace'}
              </Button>
            </form>
          </div>

          {import.meta.env.DEV && (
            <div className="rounded-2xl bg-slate-100 border border-slate-200 px-4 py-3 text-[11px] text-slate-600">
              Local development environment active. Seed test accounts locally via{' '}
              <code className="font-mono font-semibold text-slate-800">npm run seed:demo</code> in{' '}
              <code className="font-mono">backend/</code>.
            </div>
          )}
        </div>
      </div>

      {/* Register New Institute Modal */}
      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Onboard New Coaching Institute"
        subtitle="Creates a dedicated isolated tenant, main branch, default RBAC roles, and Owner account"
      >
        <form onSubmit={handleRegisterInstitute} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Input label="Institute Name" placeholder="e.g. Sankalp Career Institute" value={regForm.instituteName} onChange={(e) => setRegForm({ ...regForm, instituteName: e.target.value })} required />
            <Input label="City" value={regForm.city} onChange={(e) => setRegForm({ ...regForm, city: e.target.value })} required />
            <Input label="Owner Full Name" value={regForm.ownerName} onChange={(e) => setRegForm({ ...regForm, ownerName: e.target.value })} required />
            <Input label="Owner Phone" value={regForm.ownerPhone} onChange={(e) => setRegForm({ ...regForm, ownerPhone: e.target.value })} />
            <Input label="Owner Email" type="email" value={regForm.ownerEmail} onChange={(e) => setRegForm({ ...regForm, ownerEmail: e.target.value })} required />
            <Select label="SaaS Plan" value={regForm.plan} onChange={(e) => setRegForm({ ...regForm, plan: e.target.value })}>
              <option value="starter">Starter (14-Day Trial)</option>
              <option value="growth">Growth</option>
              <option value="enterprise">Enterprise</option>
            </Select>
          </div>
          <Input label="Owner Password (min 8 chars)" type="password" value={regForm.password} onChange={(e) => setRegForm({ ...regForm, password: e.target.value })} required />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setRegisterOpen(false)}>Cancel</Button>
            <Button type="submit">Create Institute Account</Button>
          </div>
        </form>
      </Modal>

      {/* Account Recovery Modal */}
      <Modal open={forgotOpen} onClose={() => setForgotOpen(false)} title="Account Recovery" subtitle="Reset your CoachingOS password cleanly" size="sm">
        {forgotStep === 'request' ? (
          <form onSubmit={handleForgot} className="space-y-4">
            <Input label="Registered Email" type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} required />
            <Button type="submit" className="w-full">Send Recovery Instructions</Button>
            <button
              type="button"
              onClick={() => setForgotStep('reset')}
              className="w-full text-center text-xs text-blue-600 hover:underline cursor-pointer"
            >
              Already have a reset token? Enter it manually
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            {isDevPreviewToken && resetToken && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-xs text-blue-800 break-all">
                Dev Recovery Token: <span className="font-mono font-semibold">{resetToken}</span>
              </div>
            )}
            <Input
              label="Recovery Token"
              placeholder="Paste the reset token sent to your email"
              value={resetToken}
              onChange={(e) => setResetToken(e.target.value)}
              required
            />
            <Input
              label="New Password (min 8 chars)"
              type="password"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              required
            />
            <Button type="submit" className="w-full">Reset Password</Button>
          </form>
        )}
      </Modal>
    </div>
  );
}
