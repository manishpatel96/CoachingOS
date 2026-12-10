import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Users,
  CalendarCheck,
  IndianRupee,
  Award,
  Megaphone,
  UserPlus,
  Clock,
  ArrowRight,
  ArrowUpRight,
  PhoneCall,
  BarChart3,
  RefreshCw,
  Brain,
  MessageSquare,
  BookOpen,
  Globe,
  ExternalLink,
  CheckCircle2,
  Layers,
  TrendingUp,
} from 'lucide-react';
import api from '../services/api';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../app/AuthContext';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  StatCard,
  AnimatedNumber,
  PageSkeleton,
  Badge,
  Modal,
  Input,
  Textarea,
  Select,
  EmptyState,
  formatINR,
  formatShortINR,
} from '../components/ui/Primitives';
import { MiniSparkline } from '../components/ui/Charts';

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sendingNotice, setSendingNotice] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeForm, setNoticeForm] = useState({
    title: '',
    message: '',
    audience: 'all_parents',
    channel: 'all',
    priority: 'important',
  });

  const loadDashboard = async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await api.get('/analytics/dashboard');
      setData(res.data.data);
      if (manual) toast('Dashboard telemetry refreshed');
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load dashboard', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const sendNotice = async (e) => {
    e.preventDefault();
    if (sendingNotice) return;
    setSendingNotice(true);
    try {
      const res = await api.post('/communication/notices', noticeForm);
      toast(`One-Click Notice dispatched to ${res.data.data.sentCount} recipients!`);
      setNoticeOpen(false);
      setNoticeForm({ title: '', message: '', audience: 'all_parents', channel: 'all', priority: 'important' });
      loadDashboard();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to send notice', 'error');
    } finally {
      setSendingNotice(false);
    }
  };

  if (loading) return <PageSkeleton />;

  const kpis = data?.kpis || {};
  const batches = data?.batchWisePerformance || [];
  const visits = data?.upcomingVisits || [];
  const enquiries = data?.recentEnquiries || [];
  const payments = data?.recentPayments || [];
  const notices = data?.recentNotices || [];
  const tasks = data?.pendingTasks || [];

  const totalCollected = Number(kpis.feesCollected || 0);
  const totalPending = Number(kpis.pendingFees || 0);
  const totalFeeVolume = totalCollected + totalPending;
  const recoveryPct = totalFeeVolume > 0 ? Math.round((totalCollected / totalFeeVolume) * 100) : 100;
  const totalPendingTasks = tasks.reduce((sum, t) => sum + Number(t.count || 0), 0);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
  const tenantSlug = user?.tenant?.slug;

  const canNavigateTask = (route) => {
    if (route === '/fees') return hasPermission('fees.view');
    if (route === '/admissions') return hasPermission('admissions.view');
    if (route === '/academics') return hasPermission('academics.view');
    return true;
  };

  const quickActions = [
    {
      label: 'AI MCQ Studio',
      sub: 'Generate & launch tests',
      to: '/ai-tests',
      icon: Brain,
      grad: 'from-violet-600 to-purple-600',
      show: hasPermission('exams.view'),
    },
    {
      label: 'Fees & UPI Desk',
      sub: `${formatShortINR(totalPending)} pending`,
      to: '/fees',
      icon: IndianRupee,
      grad: 'from-amber-500 to-orange-600',
      show: hasPermission('fees.view'),
    },
    {
      label: 'Daily Attendance',
      sub: `${kpis.avgAttendance || 0}% institute avg`,
      to: '/attendance',
      icon: CalendarCheck,
      grad: 'from-emerald-500 to-teal-600',
      show: hasPermission('attendance.view'),
    },
    {
      label: 'Admissions & Visits',
      sub: `${enquiries.length} recent leads`,
      to: '/admissions',
      icon: UserPlus,
      grad: 'from-blue-600 to-indigo-600',
      show: hasPermission('admissions.view'),
    },
    {
      label: 'Classes & Notes',
      sub: `${batches.length} active batches`,
      to: '/academics',
      icon: BookOpen,
      grad: 'from-cyan-600 to-blue-600',
      show: hasPermission('academics.view'),
    },
    {
      label: 'Live Doubt Chat',
      sub: 'Student & PDF messaging',
      to: '/chat',
      icon: MessageSquare,
      grad: 'from-pink-500 to-rose-600',
      show: true,
    },
  ].filter((item) => item.show);

  return (
    <div className="space-y-6">
      {/* Executive Theme-Reactive Command Center Hero */}
      <div className="relative overflow-hidden rounded-3xl brand-hero-bg p-6 sm:p-8 text-white shadow-2xl animate-fade-up">
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        />
        <div className="animate-orb absolute -top-20 right-14 h-64 w-64 rounded-full bg-white/15 blur-3xl pointer-events-none" />
        <div
          className="animate-orb absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none"
          style={{ animationDelay: '-5s' }}
        />

        <div className="relative z-10 grid lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-semibold text-blue-50 backdrop-blur-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
              {user?.tenant?.name || 'CoachingOS'} • Live Command Center
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
              {greeting},{' '}
              <span className="bg-gradient-to-r from-cyan-200 via-emerald-200 to-amber-200 bg-clip-text text-transparent">
                {user?.name}
              </span>
            </h1>

            <p className="text-xs sm:text-sm text-white/80 max-w-xl leading-relaxed">
              Manage student admissions, parent visits, UPI fee collections, attendance alerts, and AI online exams from one unified workspace.
            </p>

            {/* Quick Telemetry Strip */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] pt-0.5">
              <span className="rounded-xl bg-white/12 border border-white/15 px-3 py-1.5 font-semibold text-emerald-200 backdrop-blur-xs">
                {batches.length} Active Batches
              </span>
              <span className="rounded-xl bg-white/12 border border-white/15 px-3 py-1.5 font-semibold text-cyan-200 backdrop-blur-xs">
                Total Fee Volume: {formatShortINR(totalFeeVolume)}
              </span>
              <span className="rounded-xl bg-white/12 border border-white/15 px-3 py-1.5 font-semibold text-amber-200 backdrop-blur-xs">
                {totalPendingTasks} Pending Actions
              </span>
            </div>

            {/* Hero Actions */}
            <div className="pt-2 flex flex-wrap items-center gap-2.5">
              {hasPermission('communication.manage') && (
                <Button variant="secondary" onClick={() => setNoticeOpen(true)} className="shadow-lg btn-shine">
                  <Megaphone className="h-4 w-4 text-blue-600" /> One-Click Notice
                </Button>
              )}
              {hasPermission('admissions.manage') && (
                <Link to="/admissions">
                  <Button className="bg-white/18 hover:bg-white/28 border-white/25 backdrop-blur-xs">
                    <UserPlus className="h-4 w-4" /> New Admission / Visit
                  </Button>
                </Link>
              )}
              {hasPermission('analytics.view') && (
                <Link to="/reports">
                  <Button className="bg-slate-950/45 hover:bg-slate-950/65 border-white/20 backdrop-blur-xs">
                    <BarChart3 className="h-4 w-4" /> Full Analytics
                  </Button>
                </Link>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => loadDashboard(true)}
                disabled={refreshing}
                className="bg-white/12 text-white border-white/25 hover:bg-white/22 hover:text-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                {refreshing ? 'Syncing...' : 'Sync'}
              </Button>
            </div>
          </div>

          {/* Right Animated Fee Recovery & White-Label Deck */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-white/12 backdrop-blur-md border border-white/20 p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="relative h-16 w-16 shrink-0">
                    <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90">
                      <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="3.5" />
                      <circle
                        cx="18"
                        cy="18"
                        r="15.5"
                        fill="none"
                        stroke="#34d399"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeDasharray="97.4"
                        strokeDashoffset={97.4 - (97.4 * Math.min(100, recoveryPct)) / 100}
                        className="transition-all duration-1000 ease-out"
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center text-xs font-extrabold text-white">
                      {recoveryPct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-white/75">
                      Fee Collection Health
                    </div>
                    <div className="text-xl font-extrabold text-white mt-0.5">
                      {formatINR(totalCollected)}
                    </div>
                    <div className="text-[11px] text-amber-200 font-semibold">
                      Outstanding: {formatINR(totalPending)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-black/20 border border-white/12 px-3 py-2">
                  <div className="text-[10px] text-white/70 font-semibold">Attendance Rate</div>
                  <div className="text-sm font-extrabold text-emerald-300 mt-0.5">
                    {Number(kpis.avgAttendance || 0).toFixed(1)}% Present
                  </div>
                </div>
                <div className="rounded-xl bg-black/20 border border-white/12 px-3 py-2">
                  <div className="text-[10px] text-white/70 font-semibold">Exam Pass Rate</div>
                  <div className="text-sm font-extrabold text-cyan-200 mt-0.5">
                    {Number(kpis.examPassRate || 0).toFixed(1)}% Pass
                  </div>
                </div>
              </div>

              {tenantSlug && (
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/15">
                  <a
                    href={`/site/${tenantSlug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 px-2.5 py-1 text-[11px] font-semibold transition-colors"
                  >
                    <Globe className="h-3 w-3 text-emerald-300" /> Public Website <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                  <a
                    href={`/app/${tenantSlug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 px-2.5 py-1 text-[11px] font-semibold transition-colors"
                  >
                    <Brain className="h-3 w-3 text-violet-200" /> White-Label Test App <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Animated KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Active Students"
          value={<AnimatedNumber value={kpis.totalStudents || 0} />}
          subtext={`${batches.length} running batches`}
          icon={Users}
          tone="blue"
          delayClass="stagger-1"
          onClick={hasPermission('students.view') ? () => navigate('/students') : undefined}
          rightSlot={<MiniSparkline data={[14, 17, 19, 20, 22, Number(kpis.totalStudents || 24)]} color="#2563eb" />}
        />
        <StatCard
          title="Average Attendance"
          value={<AnimatedNumber value={kpis.avgAttendance || 0} decimals={1} suffix="%" />}
          subtext="WhatsApp absent alerts ready"
          icon={CalendarCheck}
          tone="emerald"
          delayClass="stagger-2"
          onClick={hasPermission('attendance.view') ? () => navigate('/attendance') : undefined}
          rightSlot={<MiniSparkline data={[82, 85, 84, 88, 87, Number(kpis.avgAttendance || 89)]} color="#16a34a" />}
        />
        <StatCard
          title="Fees Collected"
          value={<AnimatedNumber value={totalCollected} prefix="₹" />}
          subtext={`Pending: ${formatINR(totalPending)}`}
          icon={IndianRupee}
          tone="amber"
          delayClass="stagger-3"
          onClick={hasPermission('fees.view') ? () => navigate('/fees') : undefined}
          rightSlot={<MiniSparkline data={[220, 310, 380, 440, 520, Math.max(540, Math.round(totalCollected / 1000))]} color="#d97706" />}
        />
        <StatCard
          title="Exam Pass Rate"
          value={<AnimatedNumber value={kpis.examPassRate || 0} decimals={1} suffix="%" />}
          subtext="Rank cards & marksheets live"
          icon={Award}
          tone="purple"
          delayClass="stagger-4"
          onClick={hasPermission('exams.view') ? () => navigate('/exams') : undefined}
          rightSlot={<MiniSparkline data={[85, 88, 90, 91, 92, Number(kpis.examPassRate || 92.4)]} color="#9333ea" />}
        />
      </div>

      {/* Quick Launchpad Strip */}
      {quickActions.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 animate-fade-up stagger-4">
          {quickActions.map((qa) => (
            <Link
              key={qa.to}
              to={qa.to}
              className="group rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:border-blue-300"
            >
              <div className="flex items-center justify-between">
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${qa.grad} text-white shadow-sm transition-transform duration-200 group-hover:scale-110`}>
                  <qa.icon className="h-4 w-4" />
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-blue-600 transition-colors" />
              </div>
              <div className="mt-2.5 text-xs font-extrabold text-slate-900 truncate">{qa.label}</div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5">{qa.sub}</div>
            </Link>
          ))}
        </div>
      )}

      {/* Main Operational Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-5">
          {/* Batch-Wise Attendance & Academic Velocity */}
          <Card className="animate-fade-up stagger-5">
            <CardHeader className="border-b border-slate-100 pb-3">
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <TrendingUp className="h-4 w-4" />
                </span>
                Batch Performance &amp; Attendance Pulse
              </CardTitle>
              {hasPermission('analytics.view') && (
                <Link to="/reports" className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1">
                  Detailed Charts <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </CardHeader>
            <CardContent className="pt-4">
              {batches.length > 0 ? (
                <div className="grid sm:grid-cols-2 gap-3.5">
                  {batches.slice(0, 4).map((b) => (
                    <div
                      key={b.id}
                      className="rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50/80 to-white p-3.5 hover:border-blue-300 hover:shadow-sm transition-all"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-bold text-slate-900 text-xs truncate">{b.batchName}</div>
                        <Badge tone="blue">{b.totalStudents} students</Badge>
                      </div>
                      <div className="mt-3 space-y-2 text-[11px]">
                        <div>
                          <div className="flex justify-between text-slate-600 mb-1">
                            <span>Attendance</span>
                            <span className="font-bold text-emerald-700">{b.avgAttendance}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-700"
                              style={{ width: `${Math.min(100, Number(b.avgAttendance || 0))}%` }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-slate-600 mb-1">
                            <span>Avg Test Score • Pass {b.passRate}%</span>
                            <span className="font-bold text-indigo-700">{b.avgTestScore}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-600 transition-all duration-700"
                              style={{ width: `${Math.min(100, Number(b.avgTestScore || 0))}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Layers}
                  title="No active batches yet"
                  description="Create your first coaching batch under Classes & Academics to track batch performance."
                />
              )}
            </CardContent>
          </Card>

          {/* Parent Visits & Follow-ups */}
          <Card className="animate-fade-up stagger-5">
            <CardHeader className="border-b border-slate-100 pb-3">
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                  <PhoneCall className="h-4 w-4" />
                </span>
                Parent Visits &amp; Follow-ups
              </CardTitle>
              {hasPermission('admissions.view') && (
                <Link to="/admissions" className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1">
                  Manage Visits <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs pt-2">
              {visits.length > 0 ? (
                visits.map((v) => {
                  const initials = String(v.parent_name || 'P').slice(0, 2).toUpperCase();
                  return (
                    <div key={v.id} className="py-3 px-2 rounded-xl hover:bg-blue-50/40 transition-all flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white font-bold text-xs shadow-xs">
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {v.parent_name} {v.student_name ? `(${v.student_name})` : ''}
                          </div>
                          <div className="text-slate-500 mt-0.5 truncate">{v.purpose} • {v.phone}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-slate-400 font-medium">{new Date(v.visit_date).toLocaleDateString('en-IN')}</span>
                        <Badge pulse={v.status === 'scheduled'} tone={v.status === 'completed' || v.status === 'converted' ? 'emerald' : 'blue'}>
                          {v.status.replace('_', ' ')}
                        </Badge>
                      </div>
                    </div>
                  );
                })
              ) : (
                <EmptyState icon={PhoneCall} title="No parent visits scheduled" description="New walk-in and scheduled counseling visits will show here." />
              )}
            </CardContent>
          </Card>

          <div className="grid sm:grid-cols-2 gap-5">
            <Card interactive className="animate-fade-up stagger-6">
              <CardHeader className="border-b border-slate-100 pb-3">
                <CardTitle>Recent Enquiries</CardTitle>
                {hasPermission('admissions.view') && (
                  <Link to="/admissions" className="text-xs font-semibold text-blue-600 hover:underline">View all</Link>
                )}
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs pt-2">
                {enquiries.length > 0 ? (
                  enquiries.map((e) => (
                    <div key={e.id} className="py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50/80 px-2 rounded-xl transition-colors">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-purple-100 text-purple-700 font-bold text-[10px]">
                          {String(e.student_name || 'S').slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{e.student_name}</div>
                          <div className="text-[11px] text-slate-500 truncate">{e.phone} • via {e.source}</div>
                        </div>
                      </div>
                      <Badge tone={e.source === 'instagram' ? 'purple' : 'blue'}>{e.status}</Badge>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-slate-400">No recent enquiries</p>
                )}
              </CardContent>
            </Card>

            <Card interactive className="animate-fade-up stagger-6">
              <CardHeader className="border-b border-slate-100 pb-3">
                <CardTitle>Recent Fee Receipts</CardTitle>
                {hasPermission('fees.view') && (
                  <Link to="/fees" className="text-xs font-semibold text-blue-600 hover:underline">Fees Desk</Link>
                )}
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs pt-2">
                {payments.length > 0 ? (
                  payments.map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50/80 px-2 rounded-xl transition-colors">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{p.student_name}</div>
                        <div className="text-[11px] text-slate-500 font-mono truncate">{p.receipt_no} • {String(p.payment_method).toUpperCase()}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-extrabold text-slate-900">{formatINR(p.amount)}</div>
                        <Badge tone={p.verification_status === 'verified' ? 'emerald' : 'amber'}>
                          {p.verification_status === 'verified' ? 'Verified' : 'Verify UTR'}
                        </Badge>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-slate-400">No fee receipts yet</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Right Action Rail */}
        <div className="lg:col-span-4 space-y-5">
          <Card className="animate-fade-up stagger-5">
            <CardHeader className="border-b border-slate-100 pb-3">
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                  <Clock className="h-4 w-4" />
                </span>
                Pending Tasks
              </CardTitle>
              <Badge tone={totalPendingTasks > 0 ? 'amber' : 'emerald'}>{totalPendingTasks} open</Badge>
            </CardHeader>
            <CardContent className="space-y-2.5 pt-4">
              {tasks.map((t) => {
                const clickable = canNavigateTask(t.route);
                const inner = (
                  <>
                    <span className="font-semibold text-slate-700">{t.label}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge tone={t.tone}>{t.count}</Badge>
                      {clickable && <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-blue-600 transition-colors" />}
                    </div>
                  </>
                );
                return clickable ? (
                  <Link
                    key={t.label}
                    to={t.route}
                    className="group flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-xs transition-all duration-150 hover:translate-x-1 hover:border-blue-300 hover:bg-blue-50/60"
                  >
                    {inner}
                  </Link>
                ) : (
                  <div
                    key={t.label}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 text-xs opacity-80"
                  >
                    {inner}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card className="animate-fade-up stagger-6">
            <CardHeader className="border-b border-slate-100 pb-3">
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Megaphone className="h-4 w-4" />
                </span>
                Recent Broadcast Notices
              </CardTitle>
              {hasPermission('communication.view') && (
                <Link to="/communication" className="text-xs font-semibold text-blue-600 hover:underline">Open Hub</Link>
              )}
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              {notices.length > 0 ? (
                notices.map((n) => (
                  <div key={n.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs hover:border-blue-200 hover:bg-white hover:shadow-xs transition-all">
                    <div className="font-bold text-slate-900">{n.title}</div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="capitalize">{n.audience.replace('_', ' ')}</span>
                      <Badge tone="blue">{n.sent_count} sent</Badge>
                    </div>
                  </div>
                ))
              ) : (
                <p className="py-6 text-center text-xs text-slate-400">No broadcast notices sent yet</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* One-Click Notice Modal */}
      <Modal
        open={noticeOpen}
        onClose={() => setNoticeOpen(false)}
        title="One-Click Notice Broadcast"
        subtitle="Instantly sends in-app notification + WhatsApp/SMS log to selected parents/students"
        icon={Megaphone}
        badge="Instant Broadcast"
        size="md"
      >
        <form onSubmit={sendNotice} className="space-y-4">
          <Input
            label="Notice Title *"
            placeholder="e.g. Tomorrow Extra Maths Doubt Session at 4 PM"
            value={noticeForm.title}
            onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
            required
          />
          <div className="grid sm:grid-cols-3 gap-3">
            <Select label="Audience" value={noticeForm.audience} onChange={(e) => setNoticeForm({ ...noticeForm, audience: e.target.value })}>
              <option value="all_parents">All Parents</option>
              <option value="all_students">All Students</option>
              <option value="staff">All Staff</option>
              <option value="all">Everyone</option>
            </Select>
            <Select label="Delivery Channel" value={noticeForm.channel} onChange={(e) => setNoticeForm({ ...noticeForm, channel: e.target.value })}>
              <option value="all">WhatsApp + In-App</option>
              <option value="whatsapp">WhatsApp Only</option>
              <option value="sms">SMS Gateway</option>
              <option value="in_app">In-App Only</option>
            </Select>
            <Select label="Priority" value={noticeForm.priority} onChange={(e) => setNoticeForm({ ...noticeForm, priority: e.target.value })}>
              <option value="normal">Normal</option>
              <option value="important">Important</option>
              <option value="urgent">Urgent</option>
            </Select>
          </div>
          <Textarea
            label="Message Content *"
            rows={4}
            placeholder="Write the full announcement for parents and students..."
            value={noticeForm.message}
            onChange={(e) => setNoticeForm({ ...noticeForm, message: e.target.value })}
            required
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> Targets active users in portal
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => setNoticeOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={sendingNotice} className="btn-shine">
                <Megaphone className="h-4 w-4" /> {sendingNotice ? 'Broadcasting...' : 'Broadcast Now'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
