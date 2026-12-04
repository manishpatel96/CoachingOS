import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  CalendarCheck,
  IndianRupee,
  Award,
  Megaphone,
  UserPlus,
  Clock,
  ArrowRight,
  PhoneCall,
  Sparkles,
  BarChart3,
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
  formatINR,
} from '../components/ui/Primitives';
import { MiniSparkline } from '../components/ui/Charts';

export default function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeForm, setNoticeForm] = useState({
    title: '',
    message: '',
    audience: 'all_parents',
    channel: 'all',
    priority: 'important',
  });

  const loadDashboard = async () => {
    try {
      const res = await api.get('/analytics/dashboard');
      setData(res.data.data);
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load dashboard', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const sendNotice = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/communication/notices', noticeForm);
      toast(`One-Click Notice dispatched to ${res.data.data.sentCount} recipients!`);
      setNoticeOpen(false);
      setNoticeForm({ title: '', message: '', audience: 'all_parents', channel: 'all', priority: 'important' });
      loadDashboard();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to send notice', 'error');
    }
  };

  if (loading) return <PageSkeleton />;

  const kpis = data?.kpis || {};
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';

  return (
    <div className="space-y-6">
      {/* Dynamic Hero Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-700 via-indigo-700 to-violet-700 p-6 text-white shadow-xl shadow-blue-600/15 animate-fade-up">
        <div className="absolute right-0 top-0 h-56 w-56 rounded-full bg-white/10 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-semibold mb-2">
              <Sparkles className="h-3 w-3 text-amber-300" /> {user?.tenant?.name || 'CoachingOS'} • Live Command Center
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              {greeting}, {user?.name}
            </h1>
            <p className="text-xs text-blue-100 mt-1">
              Track admissions, parent visits, fee collections, attendance alerts, and automation workflows in real time.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {hasPermission('communication.manage') && (
              <Button variant="secondary" onClick={() => setNoticeOpen(true)} className="shadow-md">
                <Megaphone className="h-4 w-4 text-blue-600" /> One-Click Notice
              </Button>
            )}
            {hasPermission('admissions.manage') && (
              <Link to="/admissions">
                <Button className="bg-white/20 hover:bg-white/30 border-white/25 backdrop-blur">
                  <UserPlus className="h-4 w-4" /> New Admission / Visit
                </Button>
              </Link>
            )}
            {hasPermission('analytics.view') && (
              <Link to="/reports">
                <Button className="bg-slate-900/50 hover:bg-slate-900/70 border-white/20">
                  <BarChart3 className="h-4 w-4" /> Full Analytics
                </Button>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Animated KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Active Students"
          value={<AnimatedNumber value={kpis.totalStudents || 0} />}
          subtext="↑ 8.5% this month"
          icon={Users}
          tone="blue"
          delayClass="stagger-1"
          rightSlot={<MiniSparkline data={[14, 17, 19, 20, 22, 24]} color="#2563eb" />}
        />
        <StatCard
          title="Average Attendance"
          value={<AnimatedNumber value={kpis.avgAttendance || 0} decimals={1} suffix="%" />}
          subtext="Auto-absent alerts active"
          icon={CalendarCheck}
          tone="emerald"
          delayClass="stagger-2"
          rightSlot={<MiniSparkline data={[82, 85, 84, 88, 87, 89]} color="#16a34a" />}
        />
        <StatCard
          title="Fees Collected"
          value={<AnimatedNumber value={kpis.feesCollected || 0} prefix="₹" />}
          subtext={`Pending: ${formatINR(kpis.pendingFees)}`}
          icon={IndianRupee}
          tone="amber"
          delayClass="stagger-3"
          rightSlot={<MiniSparkline data={[220, 310, 380, 440, 520, 610]} color="#d97706" />}
        />
        <StatCard
          title="Exam Pass Rate"
          value={<AnimatedNumber value={kpis.examPassRate || 0} decimals={1} suffix="%" />}
          subtext="Rank Cards Published"
          icon={Award}
          tone="purple"
          delayClass="stagger-4"
          rightSlot={<MiniSparkline data={[85, 88, 90, 91, 92, 92.4]} color="#9333ea" />}
        />
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-5">
          <Card className="animate-fade-up stagger-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PhoneCall className="h-4 w-4 text-blue-600" /> Parent Visits &amp; Follow-ups
              </CardTitle>
              <Link to="/admissions" className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1">
                Manage Visits <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs">
              {data?.upcomingVisits?.map((v) => (
                <div key={v.id} className="py-3 px-2 rounded-xl hover:bg-blue-50/40 transition-colors flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">
                      {v.parent_name} {v.student_name ? `(${v.student_name})` : ''}
                    </div>
                    <div className="text-slate-500 mt-0.5">{v.purpose} • {v.phone}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">{new Date(v.visit_date).toLocaleDateString('en-IN')}</span>
                    <Badge tone={v.status === 'completed' ? 'emerald' : 'blue'}>{v.status}</Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="grid sm:grid-cols-2 gap-5">
            <Card interactive className="animate-fade-up stagger-6">
              <CardHeader>
                <CardTitle>Recent Enquiries</CardTitle>
                <Link to="/admissions" className="text-xs font-semibold text-blue-600 hover:underline">View all</Link>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs">
                {data?.recentEnquiries?.map((e) => (
                  <div key={e.id} className="py-2.5 flex items-center justify-between hover:bg-slate-50/80 px-1.5 rounded-lg transition-colors">
                    <div>
                      <div className="font-semibold text-slate-900">{e.student_name}</div>
                      <div className="text-[11px] text-slate-500">{e.phone} • via {e.source}</div>
                    </div>
                    <Badge tone={e.source === 'instagram' ? 'purple' : 'blue'}>{e.status}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card interactive className="animate-fade-up stagger-6">
              <CardHeader>
                <CardTitle>Recent Fee Receipts</CardTitle>
                <Link to="/fees" className="text-xs font-semibold text-blue-600 hover:underline">Fees Desk</Link>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs">
                {data?.recentPayments?.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between hover:bg-slate-50/80 px-1.5 rounded-lg transition-colors">
                    <div>
                      <div className="font-semibold text-slate-900">{p.student_name}</div>
                      <div className="text-[11px] text-slate-500">{p.receipt_no} • {String(p.payment_method).toUpperCase()}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-slate-900">{formatINR(p.amount)}</div>
                      <Badge tone={p.verification_status === 'verified' ? 'emerald' : 'amber'}>
                        {p.verification_status === 'verified' ? 'Verified' : 'Verify UTR'}
                      </Badge>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-5">
          <Card className="animate-fade-up stagger-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Clock className="h-4 w-4 text-amber-600" /> Pending Tasks</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {data?.pendingTasks?.map((t) => (
                <Link
                  key={t.label}
                  to={t.route}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-xs transition-all duration-150 hover:translate-x-1 hover:border-blue-300 hover:bg-blue-50/60"
                >
                  <span className="font-semibold text-slate-700">{t.label}</span>
                  <Badge tone={t.tone}>{t.count}</Badge>
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card className="animate-fade-up stagger-6">
            <CardHeader>
              <CardTitle>Recent Broadcast Notices</CardTitle>
              <Link to="/communication" className="text-xs font-semibold text-blue-600 hover:underline">Open Hub</Link>
            </CardHeader>
            <CardContent className="space-y-3">
              {data?.recentNotices?.map((n) => (
                <div key={n.id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs hover:border-blue-200 hover:bg-white transition-all">
                  <div className="font-bold text-slate-900">{n.title}</div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Audience: {n.audience.replace('_', ' ')}</span>
                    <Badge tone="blue">{n.sent_count} sent</Badge>
                  </div>
                </div>
              ))}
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
      >
        <form onSubmit={sendNotice} className="space-y-4">
          <Input label="Notice Title *" placeholder="e.g. Tomorrow Extra Maths Doubt Session at 4 PM" value={noticeForm.title} onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })} required />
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
          <Textarea label="Message Content *" rows={4} placeholder="Write the full announcement for parents and students..." value={noticeForm.message} onChange={(e) => setNoticeForm({ ...noticeForm, message: e.target.value })} required />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setNoticeOpen(false)}>Cancel</Button>
            <Button type="submit"><Megaphone className="h-4 w-4" /> Broadcast Now</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
