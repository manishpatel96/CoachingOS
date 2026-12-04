import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  GraduationCap,
  ShieldCheck,
  Building2,
  UserCheck,
  BookOpen,
  IndianRupee,
  HeartHandshake,
  Sparkles,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { useToast } from '../components/ui/Toast';
import { Button, Input, Select, Modal, Badge } from '../components/ui/Primitives';
import api from '../services/api';

const DEMO_ACCOUNTS = [
  {
    role: 'Super Admin',
    email: 'admin@coachingos.com',
    pass: 'Admin@CoachingOS123!',
    desc: 'All institutes & SaaS plans',
    icon: ShieldCheck,
    tone: 'bg-purple-50 text-purple-700 border-purple-200 group-hover:bg-purple-600 group-hover:text-white',
  },
  {
    role: 'Institute Owner',
    email: 'owner@yuvaacademy.in',
    pass: 'Demo@12345',
    desc: 'Yuva Career Academy (Full ERP)',
    icon: Building2,
    tone: 'bg-blue-50 text-blue-700 border-blue-200 group-hover:bg-blue-600 group-hover:text-white',
  },
  {
    role: 'Teacher',
    email: 'ria.sharma@yuvaacademy.in',
    pass: 'Demo@12345',
    desc: 'Attendance, marks & batches',
    icon: BookOpen,
    tone: 'bg-emerald-50 text-emerald-700 border-emerald-200 group-hover:bg-emerald-600 group-hover:text-white',
  },
  {
    role: 'Accountant',
    email: 'accounts@yuvaacademy.in',
    pass: 'Demo@12345',
    desc: 'Fees, UPI verify & receipts',
    icon: IndianRupee,
    tone: 'bg-amber-50 text-amber-700 border-amber-200 group-hover:bg-amber-600 group-hover:text-white',
  },
  {
    role: 'Receptionist',
    email: 'reception@yuvaacademy.in',
    pass: 'Demo@12345',
    desc: 'Enquiries, visits & admissions',
    icon: UserCheck,
    tone: 'bg-indigo-50 text-indigo-700 border-indigo-200 group-hover:bg-indigo-600 group-hover:text-white',
  },
  {
    role: 'Parent Portal',
    email: 'parent@yuvaacademy.in',
    pass: 'Demo@12345',
    desc: 'Child fees, UPI, rank card PDF',
    icon: HeartHandshake,
    tone: 'bg-rose-50 text-rose-700 border-rose-200 group-hover:bg-rose-600 group-hover:text-white',
  },
  {
    role: 'Student Portal',
    email: 'student@yuvaacademy.in',
    pass: 'Demo@12345',
    desc: 'Timetable, assignments & marks',
    icon: GraduationCap,
    tone: 'bg-sky-50 text-sky-700 border-sky-200 group-hover:bg-sky-600 group-hover:text-white',
  },
];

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
    if (fromPath && !u.roles?.includes('super_admin')) return fromPath;
    return getLandingRoute(u);
  };

  const [email, setEmail] = useState('owner@yuvaacademy.in');
  const [password, setPassword] = useState('Demo@12345');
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
  const [resetPreviewToken, setResetPreviewToken] = useState('');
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

  const quickLogin = async (demo) => {
    setEmail(demo.email);
    setPassword(demo.pass);
    setSubmitting(true);
    try {
      const u = await login(demo.email, demo.pass);
      toast(`Signed in as ${demo.role}`);
      navigate(resolveDestination(u));
    } catch (err) {
      toast(err.response?.data?.message || 'Quick login failed', 'error');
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
      if (res.data.previewResetToken) setResetPreviewToken(res.data.previewResetToken);
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to generate recovery token', 'error');
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    try {
      await api.post('/auth/reset-password', { token: resetPreviewToken, newPassword: newPass });
      toast('Password updated! You can now sign in.');
      setForgotOpen(false);
      setResetPreviewToken('');
      setNewPass('');
    } catch (err) {
      toast(err.response?.data?.message || 'Reset failed', 'error');
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50 overflow-hidden">
      {/* Left Brand Showcase */}
      <div className="relative lg:col-span-5 bg-gradient-to-br from-blue-700 via-indigo-800 to-slate-950 text-white p-8 lg:p-12 flex flex-col justify-between overflow-hidden">
        {/* Ambient Glow Orbs */}
        <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-blue-500/25 blur-3xl animate-float-slow pointer-events-none" />
        <div className="absolute bottom-10 -right-20 h-80 w-80 rounded-full bg-violet-500/20 blur-3xl animate-float-slow pointer-events-none" />

        <div className="relative z-10 animate-fade-up">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 shadow-lg">
              <GraduationCap className="h-6 w-6 text-white" />
            </div>
            <div>
              <span className="text-xl font-extrabold tracking-tight">CoachingOS</span>
              <div className="text-xs text-blue-200 font-medium">Multi-Tenant SaaS ERP + Parent Automation</div>
            </div>
          </div>

          <h1 className="mt-10 text-3xl lg:text-4xl font-extrabold leading-tight tracking-tight">
            One Intelligent OS for Every Coaching Institute.
          </h1>
          <p className="mt-4 text-sm text-blue-100/90 leading-relaxed">
            Manage admissions, parent visits, UPI fees &amp; PDF receipts, daily attendance with absent alerts,
            rank cards, WhatsApp/SMS notices, and Instagram auto-comments from a single unified platform.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-3 text-xs">
            {[
              'Tenant-Isolated MySQL SaaS',
              '8 Role-Based Portals',
              'UPI + Razorpay + PDF Receipts',
              'Rank Cards & Exam Analytics',
              'One-Click Parent Notices',
              'Instagram Auto-Reply Leads',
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
            White-Label Test App <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            to="/apply/yuva-career-academy"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 border border-white/20 px-3.5 py-2 text-white font-semibold hover:bg-white/25 transition-all hover:scale-[1.02]"
          >
            Online Admission Form <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Right Sign-in & Instant Role Demo */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-xl space-y-6 animate-fade-up">
          <div className="rounded-3xl bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-xl shadow-slate-200/50 p-6 lg:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">Sign in to CoachingOS</h2>
                <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                  <Lock className="h-3 w-3 text-emerald-600" /> JWT + HttpOnly Cookie + Bearer Auth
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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Input
                label="Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="text-blue-600 font-semibold hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
                <Badge tone="emerald" pulse>MySQL: coachingos_db</Badge>
              </div>
              <Button type="submit" disabled={submitting} size="lg" className="w-full">
                {submitting ? 'Signing in...' : 'Sign In to Workspace'}
              </Button>
            </form>
          </div>

          {/* 1-Click Role Switcher Cards */}
          <div className="rounded-3xl bg-white/95 border border-slate-200/80 shadow-md p-5">
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                1-Click Demo Login (Explore Every Role)
              </h3>
              <Badge tone="indigo">Yuva Career Academy</Badge>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {DEMO_ACCOUNTS.map((d) => {
                const Icon = d.icon;
                return (
                  <button
                    key={d.email}
                    type="button"
                    disabled={submitting}
                    onClick={() => quickLogin(d)}
                    className="group flex items-center gap-3 rounded-2xl border border-slate-200/90 bg-white p-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md hover:shadow-blue-500/10 cursor-pointer"
                  >
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors duration-200 ${d.tone}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 group-hover:text-blue-700 transition-colors">{d.role}</div>
                      <div className="text-[11px] text-slate-500 truncate">{d.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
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
          <Input label="Owner Password (min 6 chars)" type="password" value={regForm.password} onChange={(e) => setRegForm({ ...regForm, password: e.target.value })} required />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setRegisterOpen(false)}>Cancel</Button>
            <Button type="submit">Create Institute Account</Button>
          </div>
        </form>
      </Modal>

      {/* Account Recovery Modal */}
      <Modal open={forgotOpen} onClose={() => setForgotOpen(false)} title="Account Recovery" subtitle="Generate a password reset token for your CoachingOS account" size="sm">
        {!resetPreviewToken ? (
          <form onSubmit={handleForgot} className="space-y-4">
            <Input label="Registered Email" type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} required />
            <Button type="submit" className="w-full">Request Reset Token</Button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-xs text-blue-800 break-all">
              Dev Recovery Token: <span className="font-mono font-semibold">{resetPreviewToken}</span>
            </div>
            <Input label="New Password" type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} required />
            <Button type="submit" className="w-full">Reset Password</Button>
          </form>
        )}
      </Modal>
    </div>
  );
}
