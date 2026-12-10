import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  GraduationCap,
  Sparkles,
  ArrowRight,
  Lock,
  KeyRound,
  Mail,
  Eye,
  EyeOff,
  ShieldCheck,
  Building2,
  Users,
  BookOpen,
  IndianRupee,
  HeartHandshake,
  Brain,
  MessagesSquare,
  Globe,
  Zap,
  Copy,
  Check,
  CheckCircle2,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { useToast } from '../components/ui/Toast';
import { Button, Input, Select, Modal } from '../components/ui/Primitives';
import api from '../services/api';

function getLandingRoute(user) {
  if (user.roles?.includes('super_admin')) return '/platform';
  if (user.roles?.includes('parent')) return '/parent-portal';
  if (user.roles?.includes('student')) return '/student-portal';
  if (
    user.roles?.includes('teacher') &&
    !user.roles?.includes('institute_owner') &&
    !user.roles?.includes('branch_admin')
  ) {
    return '/faculty-dashboard';
  }
  return '/dashboard';
}

const SHOWCASE_MODULES = [
  {
    id: 'tests',
    label: 'AI MCQ & CBT Tests',
    icon: Brain,
    title: 'Gemini AI Test Builder & Proctoring',
    description: 'Generate curated JEE/NEET MCQs in seconds with timer, tab-switch lock, auto-ranking, and instant Rank Card PDFs.',
    metric: 'Auto-Rank + Copy Guard',
    badge: 'Live Engine',
    accent: 'from-cyan-400 to-blue-400',
  },
  {
    id: 'faculty',
    label: 'Faculty & PDF Notes',
    icon: BookOpen,
    title: 'Dedicated Faculty Command Workspace',
    description: 'Mark daily batch attendance with instant WhatsApp absent alerts, upload syllabus PDFs, manage timetables & publish marks.',
    metric: '1-Click PDF Distribution',
    badge: 'Faculty Portal',
    accent: 'from-emerald-400 to-teal-300',
  },
  {
    id: 'chat',
    label: 'Live Doubt Chat',
    icon: MessagesSquare,
    title: 'Real-Time Socket.IO Chat & PDF Sharing',
    description: 'Instant batch doubt rooms and direct teacher–student threads with verified PDF study notes and typing presence.',
    metric: 'Instant WebSocket Sync',
    badge: 'Socket.IO',
    accent: 'from-violet-400 to-fuchsia-400',
  },
  {
    id: 'fees',
    label: 'UPI & SaaS Billing',
    icon: IndianRupee,
    title: 'Installments, UPI, Razorpay & Receipts',
    description: 'Automated fee reminders, cryptographic Razorpay verification, numbered receipt PDFs, and multi-institute SaaS invoicing.',
    metric: 'Verified Payment Proofs',
    badge: 'Finance Suite',
    accent: 'from-amber-300 to-orange-400',
  },
  {
    id: 'website',
    label: 'Public Coaching Site',
    icon: Globe,
    title: 'Branded Website & Online Admissions',
    description: 'Dedicated public coaching site showcasing ongoing & upcoming batches, faculty profiles, AI test portal & lead capture.',
    metric: 'Zero-Code Branding',
    badge: 'White-Label',
    accent: 'from-pink-400 to-rose-400',
  },
  {
    id: 'portals',
    label: '8 Role-Based Portals',
    icon: ShieldCheck,
    title: 'Strict Tenant & Batch Isolation',
    description: 'Fine-grained RBAC across Super Admin, Owners, Branch Heads, Reception, Accounts, Faculty, Students & Parents.',
    metric: 'HttpOnly + CSRF Safe',
    badge: 'Enterprise Auth',
    accent: 'from-indigo-300 to-sky-300',
  },
];

export default function LoginPage() {
  const { login, registerInstitute } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = location.state?.from;

  const resolveDestination = (u) => {
    if (u.roles?.includes('super_admin')) return '/platform';
    if (u.roles?.includes('student')) {
      if (fromPath && (fromPath.startsWith('/student-portal') || fromPath.startsWith('/take-test') || fromPath.startsWith('/chat'))) {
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
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activeShowcaseIdx, setActiveShowcaseIdx] = useState(0);
  const [fillFlash, setFillFlash] = useState(false);

  // Dev-only states (only used inside DEV panel)
  const [devCategory, setDevCategory] = useState('all');
  const [copiedEmail, setCopiedEmail] = useState('');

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
  const [forgotStep, setForgotStep] = useState('request');
  const [resetToken, setResetToken] = useState('');
  const [isDevPreviewToken, setIsDevPreviewToken] = useState(false);
  const [newPass, setNewPass] = useState('');

  useEffect(() => {
    const id = setInterval(() => {
      setActiveShowcaseIdx((prev) => (prev + 1) % SHOWCASE_MODULES.length);
    }, 4800);
    return () => clearInterval(id);
  }, []);

  const performLoginWith = async (targetEmail, targetPassword) => {
    setSubmitting(true);
    try {
      const u = await login(targetEmail, targetPassword);
      toast(`Welcome back, ${u.name}!`);
      navigate(resolveDestination(u));
    } catch (err) {
      toast(err.response?.data?.message || 'Login failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e) => {
    e?.preventDefault();
    await performLoginWith(email, password);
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

  const activeModule = SHOWCASE_MODULES[activeShowcaseIdx];
  const ActiveShowcaseIcon = activeModule.icon;

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50 overflow-x-hidden">
      {/* Left Interactive Hero Showcase */}
      <div className="relative lg:col-span-5 bg-gradient-to-br from-slate-950 via-indigo-950 to-blue-900 animate-aurora text-white p-7 sm:p-10 lg:p-11 flex flex-col justify-between overflow-hidden">
        {/* Decorative Subtle Grid & Animated Ambient Orbs */}
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />
        <div className="animate-orb absolute -top-20 -left-16 h-72 w-72 rounded-full bg-blue-500/30 blur-3xl pointer-events-none" />
        <div
          className="animate-orb absolute top-1/3 -right-24 h-80 w-80 rounded-full bg-violet-500/25 blur-3xl pointer-events-none"
          style={{ animationDelay: '-4s' }}
        />
        <div
          className="animate-orb absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none"
          style={{ animationDelay: '-7s' }}
        />

        <div className="relative z-10 space-y-7 animate-fade-up">
          {/* Brand Header */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 border border-white/25 shadow-lg shadow-blue-500/30 transition-transform duration-300 hover:scale-105">
                <GraduationCap className="h-6 w-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xl font-extrabold tracking-tight">CoachingOS</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" /> LIVE SaaS
                  </span>
                </div>
                <div className="text-xs text-blue-200/90 font-medium">Multi-Tenant ERP • AI Test App • Live Doubt Chat</div>
              </div>
            </div>
          </div>

          {/* Headline */}
          <div>
            <h1 className="text-3xl sm:text-4xl font-extrabold leading-[1.15] tracking-tight">
              One Intelligent OS for{' '}
              <span className="bg-gradient-to-r from-cyan-300 via-blue-200 to-violet-300 bg-clip-text text-transparent">
                Modern Coaching Institutes.
              </span>
            </h1>
            <p className="mt-3.5 text-sm text-slate-300 leading-relaxed max-w-lg">
              Manage public admissions, faculty timetables, PDF study notes, daily attendance alerts,
              AI proctored tests, Razorpay fees &amp; real-time Socket.IO student chat in one platform.
            </p>
          </div>

          {/* Interactive Module Switcher Pills */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            {SHOWCASE_MODULES.map((mod, idx) => {
              const Icon = mod.icon;
              const isSelected = idx === activeShowcaseIdx;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setActiveShowcaseIdx(idx)}
                  className={`group flex items-center gap-2 rounded-xl px-3 py-2.5 text-left transition-all duration-200 cursor-pointer border ${
                    isSelected
                      ? 'bg-white/20 border-white/40 text-white shadow-md shadow-indigo-950/40 scale-[1.01]'
                      : 'bg-white/8 border-white/10 text-blue-100/90 hover:bg-white/15 hover:border-white/25'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 shrink-0 transition-transform group-hover:scale-110 ${isSelected ? 'text-amber-300' : 'text-blue-300'}`} />
                  <span className="font-semibold truncate">{mod.label}</span>
                </button>
              );
            })}
          </div>

          {/* Dynamic Animated Feature Spotlight Card */}
          <div
            key={activeModule.id}
            className="rounded-2xl bg-white/12 backdrop-blur-md border border-white/20 p-4 shadow-xl animate-scale-in"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br ${activeModule.accent} text-slate-950 shadow-sm`}>
                  <ActiveShowcaseIcon className="h-4 w-4" />
                </span>
                <span className="text-xs font-extrabold tracking-tight text-white">{activeModule.title}</span>
              </div>
              <span className="rounded-full bg-white/15 border border-white/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                {activeModule.badge}
              </span>
            </div>
            <p className="text-xs text-slate-200/95 leading-relaxed">{activeModule.description}</p>
            <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5" /> {activeModule.metric}
              </span>
              <div className="flex items-center gap-1">
                {SHOWCASE_MODULES.map((m, i) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-label={m.label}
                    onClick={() => setActiveShowcaseIdx(i)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      i === activeShowcaseIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/35 hover:bg-white/60'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Public Portal Links */}
        <div className="relative z-10 mt-8 pt-5 border-t border-white/15">
          <div className="text-[10px] font-bold uppercase tracking-wider text-blue-200/80 mb-2.5">
            Live Institute Public Experience (No Login Needed)
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              to="/site/yuva-career-academy"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 border border-white/25 px-3 py-2 text-white font-semibold hover:bg-white hover:text-slate-900 transition-all hover:-translate-y-0.5"
            >
              <Globe className="h-3.5 w-3.5" /> Institute Website <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/app/yuva-career-academy"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 border border-white/25 px-3 py-2 text-white font-semibold hover:bg-white hover:text-slate-900 transition-all hover:-translate-y-0.5"
            >
              <Brain className="h-3.5 w-3.5" /> Test App <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/apply/yuva-career-academy"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 border border-white/25 px-3 py-2 text-white font-semibold hover:bg-white hover:text-slate-900 transition-all hover:-translate-y-0.5"
            >
              <UserPlus className="h-3.5 w-3.5" /> Online Admission <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Right Workspace Sign-in + Dev Role Switcher */}
      <div className="relative lg:col-span-7 flex items-center justify-center p-5 sm:p-8 lg:p-10 overflow-y-auto">
        <div
          className="absolute -top-28 right-0 h-80 w-80 rounded-full bg-indigo-200/35 blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute bottom-0 left-10 h-72 w-72 rounded-full bg-blue-200/30 blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10 w-full max-w-2xl space-y-5 animate-fade-up">
          {/* Primary Glass Sign-In Card */}
          <div
            className={`relative overflow-hidden rounded-3xl bg-white/95 backdrop-blur-xl border transition-all duration-300 shadow-2xl shadow-slate-200/70 p-6 sm:p-8 ${
              fillFlash ? 'border-blue-500 ring-4 ring-blue-500/15' : 'border-slate-200/80'
            }`}
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 absolute top-0 left-0" />

            <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pt-1">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 mb-2">
                  <Lock className="h-3 w-3" /> HttpOnly Cookie + CSRF Protected Session
                </div>
                <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                  Sign in to CoachingOS
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Enter your workspace email &amp; password, or pick a seeded demo persona below.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRegisterOpen(true)}
                className="shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" /> Onboard Institute
              </Button>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      placeholder="you@institute.in"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setForgotStep('request');
                    setResetToken('');
                    setIsDevPreviewToken(false);
                    setForgotOpen(true);
                  }}
                  className="text-blue-600 font-semibold hover:text-blue-700 hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
                <Link
                  to="/activate-account"
                  className="inline-flex items-center gap-1 text-slate-600 hover:text-blue-700 font-semibold transition-colors"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Activate invitation link
                </Link>
              </div>

              <Button type="submit" disabled={submitting} size="lg" className="w-full btn-shine py-3 text-sm">
                {submitting ? 'Authenticating Session...' : 'Sign In to Workspace'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </div>

          {/* Dev-Only Interactive Role Demo Switcher (stripped completely from production dist/) */}
          {import.meta.env.DEV &&
            (() => {
              const demoRoles = [
                {
                  group: 'staff',
                  role: 'Super Admin',
                  email: 'admin@coachingos.com',
                  pass: 'Admin@CoachingOS123!',
                  badge: 'Platform SaaS',
                  icon: ShieldCheck,
                  ring: 'from-slate-800 to-slate-950',
                  pill: 'bg-slate-900 text-white',
                },
                {
                  group: 'staff',
                  role: 'Institute Owner',
                  email: 'owner@yuvaacademy.in',
                  pass: 'Demo@12345',
                  badge: 'Yuva ERP',
                  icon: Building2,
                  ring: 'from-blue-600 to-indigo-600',
                  pill: 'bg-blue-50 text-blue-700 border border-blue-200',
                },
                {
                  group: 'staff',
                  role: 'Branch Admin',
                  email: 'branch@yuvaacademy.in',
                  pass: 'Demo@12345',
                  badge: 'Satellite',
                  icon: Building2,
                  ring: 'from-indigo-500 to-violet-600',
                  pill: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
                },
                {
                  group: 'academic',
                  role: 'Teacher / Faculty',
                  email: 'ria.sharma@yuvaacademy.in',
                  pass: 'Demo@12345',
                  badge: 'Faculty Hub',
                  icon: BookOpen,
                  ring: 'from-cyan-500 to-blue-600',
                  pill: 'bg-cyan-50 text-cyan-700 border border-cyan-200',
                },
                {
                  group: 'staff',
                  role: 'Receptionist',
                  email: 'reception@yuvaacademy.in',
                  pass: 'Demo@12345',
                  badge: 'Admissions',
                  icon: Users,
                  ring: 'from-teal-500 to-emerald-600',
                  pill: 'bg-teal-50 text-teal-700 border border-teal-200',
                },
                {
                  group: 'staff',
                  role: 'Accountant',
                  email: 'accounts@yuvaacademy.in',
                  pass: 'Demo@12345',
                  badge: 'Fees & UPI',
                  icon: IndianRupee,
                  ring: 'from-amber-500 to-orange-600',
                  pill: 'bg-amber-50 text-amber-700 border border-amber-200',
                },
                {
                  group: 'portals',
                  role: 'Student Portal',
                  email: 'student@yuvaacademy.in',
                  pass: 'Demo@12345',
                  badge: 'Aarav Shah',
                  icon: GraduationCap,
                  ring: 'from-emerald-500 to-teal-600',
                  pill: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
                },
                {
                  group: 'portals',
                  role: 'Parent Portal',
                  email: 'parent@yuvaacademy.in',
                  pass: 'Demo@12345',
                  badge: 'Ramesh Shah',
                  icon: HeartHandshake,
                  ring: 'from-purple-500 to-fuchsia-600',
                  pill: 'bg-purple-50 text-purple-700 border border-purple-200',
                },
                {
                  group: 'staff',
                  role: 'Institute 2 Owner',
                  email: 'owner@apexscience.in',
                  pass: 'Demo@12345',
                  badge: 'Apex Tenant',
                  icon: ShieldCheck,
                  ring: 'from-rose-500 to-pink-600',
                  pill: 'bg-rose-50 text-rose-700 border border-rose-200',
                },
              ];

              const filtered =
                devCategory === 'all' ? demoRoles : demoRoles.filter((d) => d.group === devCategory);

              const fillCredentials = (acc) => {
                setEmail(acc.email);
                setPassword(acc.pass);
                setFillFlash(true);
                setTimeout(() => setFillFlash(false), 650);
                toast(`${acc.role} credentials filled`);
              };

              const copyCreds = async (e, acc) => {
                e.stopPropagation();
                try {
                  await navigator.clipboard.writeText(`${acc.email}\n${acc.pass}`);
                  setCopiedEmail(acc.email);
                  setTimeout(() => setCopiedEmail(''), 1600);
                  toast(`Copied ${acc.role} email & password`);
                } catch {
                  fillCredentials(acc);
                }
              };

              return (
                <div className="rounded-3xl bg-white/90 backdrop-blur-md border border-slate-200/90 shadow-lg shadow-slate-200/40 p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-extrabold text-slate-900">
                          All Role Demo Credentials
                        </h3>
                        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          DEV QUICK ACCESS
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Click any card to auto-fill, or hit <span className="font-semibold text-blue-600">Instant Login</span> to enter immediately.
                      </p>
                    </div>

                    <div className="inline-flex rounded-xl bg-slate-100 p-1 text-[11px] font-semibold">
                      {[
                        { key: 'all', label: 'All (9)' },
                        { key: 'staff', label: 'Admin & Staff' },
                        { key: 'academic', label: 'Faculty' },
                        { key: 'portals', label: 'Student & Parent' },
                      ].map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setDevCategory(tab.key)}
                          className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                            devCategory === tab.key
                              ? 'bg-white text-blue-700 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {filtered.map((acc) => {
                      const RoleIcon = acc.icon;
                      const selected = email === acc.email;
                      const copied = copiedEmail === acc.email;
                      return (
                        <div
                          key={acc.email}
                          role="button"
                          tabIndex={0}
                          onClick={() => fillCredentials(acc)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              fillCredentials(acc);
                            }
                          }}
                          className={`group rounded-2xl border p-3 transition-all duration-200 cursor-pointer flex flex-col justify-between gap-2 ${
                            selected
                              ? 'border-blue-500 bg-blue-50/70 ring-2 ring-blue-500/20 shadow-sm'
                              : 'border-slate-200/90 bg-slate-50/70 hover:bg-white hover:border-blue-300 hover:shadow-md hover:-translate-y-0.5'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${acc.ring} text-white shadow-xs`}
                                >
                                  <RoleIcon className="h-3.5 w-3.5" />
                                </span>
                                <span className="text-xs font-bold text-slate-900 truncate">{acc.role}</span>
                              </div>
                              <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold shrink-0 ${acc.pill}`}>
                                {acc.badge}
                              </span>
                            </div>

                            <div className="mt-2 space-y-0.5 font-mono text-[10px]">
                              <div className="text-slate-700 truncate font-medium">{acc.email}</div>
                              <div className="text-slate-500 truncate">{acc.pass}</div>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => copyCreds(e, acc)}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 transition-colors cursor-pointer"
                            >
                              {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                              {copied ? 'Copied' : 'Copy'}
                            </button>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={(e) => {
                                e.stopPropagation();
                                setEmail(acc.email);
                                setPassword(acc.pass);
                                performLoginWith(acc.email, acc.pass);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600/10 hover:bg-blue-600 text-blue-700 hover:text-white px-2.5 py-1 text-[10px] font-bold transition-all cursor-pointer disabled:opacity-50"
                            >
                              <Zap className="h-3 w-3" /> Instant Login
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
        </div>
      </div>

      {/* Register New Institute Modal */}
      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Onboard New Coaching Institute"
        subtitle="Creates a dedicated isolated tenant, main branch, default RBAC roles, and Owner account"
        icon={Building2}
        badge="Self-Service SaaS"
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
      <Modal open={forgotOpen} onClose={() => setForgotOpen(false)} title="Account Recovery" subtitle="Reset your CoachingOS password cleanly" size="sm" icon={KeyRound}>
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
