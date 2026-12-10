import React, { useEffect, useMemo, useState } from 'react';
import {
  HeartHandshake,
  IndianRupee,
  CalendarCheck,
  Award,
  Download,
  PhoneCall,
  BookOpen,
  QrCode,
  CheckCircle2,
  Brain,
  Calendar,
  Clock,
  RefreshCw,
  FileText,
  ClipboardList,
  MessageSquare,
  Search,
  Copy,
  Lock,
  Plus,
  LayoutDashboard,
} from 'lucide-react';
import api, { downloadProtectedFile } from '../services/api';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../app/AuthContext';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  StatCard,
  AnimatedNumber,
  PageSkeleton,
  Badge,
  Modal,
  Input,
  Select,
  Textarea,
  Tabs,
  PageHero,
  EmptyState,
  formatINR,
  cn,
} from '../components/ui/Primitives';
import { MiniSparkline } from '../components/ui/Charts';

const STATUS_BADGE = {
  present: { tone: 'emerald', label: 'Present' },
  late: { tone: 'amber', label: 'Late' },
  absent: { tone: 'rose', label: 'Absent' },
  leave: { tone: 'blue', label: 'Leave' },
};

export default function ParentPortalPage() {
  const { toast } = useToast();
  const { hasPermission, hasRole } = useAuth();

  const canPayFees = hasRole('parent') || hasRole('student') || hasPermission('fees.manage');
  const canDownloadReceipts = hasRole('parent') || hasRole('student') || hasPermission('fees.view');

  const [children, setChildren] = useState([]);
  const [activeStudentId, setActiveStudentId] = useState('');
  const [dash, setDash] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState('overview');

  // Test Search & Filter
  const [testSearch, setTestSearch] = useState('');
  const [testFilter, setTestFilter] = useState('all');

  // Checkout Modal
  const [payOpen, setPayOpen] = useState(false);
  const [upiIntent, setUpiIntent] = useState(null);
  const [utrRef, setUtrRef] = useState('');
  const [payAmount, setPayAmount] = useState(6000);
  const [payInstallmentId, setPayInstallmentId] = useState(null);

  // Leave Modal
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveSubmitting, setLeaveSubmitting] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    from_date: new Date().toISOString().slice(0, 10),
    to_date: new Date().toISOString().slice(0, 10),
    reason: '',
  });

  const loadPortal = async (studentId = '', { silent = false } = {}) => {
    if (silent) setRefreshing(true);
    try {
      const res = await api.get('/portal/parent', { params: studentId ? { studentId } : {} });
      setChildren(res.data.data.children || []);
      const ad = res.data.data.activeDashboard;
      setDash(ad);
      if (ad?.student?.id) setActiveStudentId(String(ad.student.id));
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load Parent Dashboard', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadPortal();
  }, []);

  const openUpiCheckout = async (amt, installmentId = null) => {
    if (!canPayFees) {
      toast('Fee checkout is restricted to Parents, Students, or Finance admins', 'info');
      return;
    }
    const dueAmt =
      amt ||
      Math.max(1000, Number(dash?.feeAccount?.net_fee || 0) - Number(dash?.feeAccount?.paid_amount || 0));
    setPayAmount(dueAmt);
    setPayInstallmentId(installmentId);
    setPayOpen(true);
    try {
      const res = await api.post('/fees/upi-intent', {
        student_id: dash.student.id,
        installment_id: installmentId,
        amount: dueAmt,
      });
      setUpiIntent(res.data.data);
      setUtrRef(`UTR${Date.now().toString().slice(-8)}`);
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to initialize UPI', 'error');
    }
  };

  const submitUpiPayment = async (instantDemo = false) => {
    if (!payAmount || Number(payAmount) <= 0) {
      toast('Enter a valid payment amount', 'error');
      return;
    }
    try {
      const res = await api.post('/fees/submit-upi', {
        student_id: dash.student.id,
        installment_id: payInstallmentId || undefined,
        amount: Number(payAmount),
        payment_method: instantDemo ? 'razorpay' : 'upi',
        transaction_ref: utrRef || `RZP${Date.now().toString().slice(-8)}`,
        instant_razorpay_demo: Boolean(import.meta.env.DEV && instantDemo),
      });
      toast(
        res.data.data.isMock
          ? `Mock Sandbox Payment recorded (Dev Mode)! Receipt ${res.data.data.receiptNo}`
          : 'UPI UTR Submitted for Accountant Verification!'
      );
      setPayOpen(false);
      loadPortal(activeStudentId, { silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Payment failed', 'error');
    }
  };

  const submitLeaveRequest = async (e) => {
    e.preventDefault();
    if (!dash?.student?.id) return;
    setLeaveSubmitting(true);
    try {
      await api.post('/institute/leaves', {
        student_id: dash.student.id,
        requester_name: dash.student.name,
        requester_type: 'student',
        from_date: leaveForm.from_date,
        to_date: leaveForm.to_date,
        reason: leaveForm.reason,
      });
      toast('Leave request submitted for batch teacher approval!');
      setLeaveOpen(false);
      setLeaveForm((p) => ({ ...p, reason: '' }));
      loadPortal(activeStudentId, { silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to submit leave request', 'error');
    } finally {
      setLeaveSubmitting(false);
    }
  };

  const filteredOnlineTests = useMemo(() => {
    const list = dash?.onlineTests || [];
    const q = testSearch.trim().toLowerCase();
    return list.filter((ot) => {
      const done = Boolean(ot.attempt_id && ot.attempt_status !== 'in_progress');
      if (testFilter === 'attempted' && !done) return false;
      if (testFilter === 'pending' && done) return false;
      if (q && !`${ot.title || ''} ${ot.subject || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [dash?.onlineTests, testSearch, testFilter]);

  if (loading) return <PageSkeleton />;

  if (!dash) {
    return (
      <div className="space-y-5">
        <PageHero
          badge="Parent Connect Portal"
          icon={HeartHandshake}
          title="Parent Dashboard"
          highlight="Overview"
          subtitle="Track your child’s daily attendance, online/offline test results, fees, study notes, and teacher updates."
        />
        <Card>
          <EmptyState
            icon={HeartHandshake}
            title="No linked student profile found yet"
            description="Ask your institute administrator to link your parent account to your child’s admission profile."
          />
        </Card>
      </div>
    );
  }

  const st = dash.student;
  const netFee = Number(dash.feeAccount?.net_fee || 0);
  const paidFee = Number(dash.feeAccount?.paid_amount || 0);
  const dueBalance = Math.max(0, netFee - paidFee);
  const feePaidPct = netFee > 0 ? Math.min(100, Math.round((paidFee / netFee) * 100)) : 100;

  const attendanceList = dash.attendance || [];
  const presentCnt = attendanceList.filter((a) => a.status === 'present' || a.status === 'late').length;
  const absentCnt = attendanceList.filter((a) => a.status === 'absent').length;
  const attPct = attendanceList.length ? Math.round((presentCnt / attendanceList.length) * 100) : 100;

  const onlineTests = dash.onlineTests || [];
  const attemptedOnline = onlineTests.filter((ot) => ot.attempt_id && ot.attempt_status !== 'in_progress');
  const results = dash.results || [];
  const studyMaterials = dash.studyMaterials || [];
  const lessonPlans = dash.lessonPlans || [];
  const assignments = dash.assignments || [];
  const installments = dash.installments || [];
  const payments = dash.payments || [];
  const timetable = dash.timetable || [];
  const leaveRequests = dash.leaveRequests || [];
  const commLogs = dash.commLogs || [];
  const notices = dash.notices || [];

  const latestOfflineRank = results[0]?.rank_in_exam;
  const latestOnlineRank = attemptedOnline[0]?.rank_in_test;
  const displayRank = latestOfflineRank || latestOnlineRank || '-';
  const displayScoreText = results[0]
    ? `${results[0].percentage}% (${results[0].grade})`
    : attemptedOnline[0]
    ? `${attemptedOnline[0].percentage}% (Online)`
    : 'No exams published';

  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (attPct / 100) * ringCircumference;

  return (
    <div className="space-y-5">
      <PageHero
        badge="Parent Connect Portal • Real-Time Child Telemetry"
        icon={HeartHandshake}
        title="Parent Dashboard —"
        highlight={st.name}
        subtitle={`${st.enrollment_id} • ${st.batch_name || 'Assigned Batch'} (${st.timing_label || 'Regular'}) • ${st.institute_name}`}
        pills={[
          { label: 'Attendance (30d)', value: `${attPct}%`, className: 'text-emerald-200' },
          { label: 'Fee Due', value: formatINR(dueBalance), className: 'text-amber-200' },
          { label: 'Latest Rank', value: `#${displayRank}`, className: 'text-cyan-200' },
          { label: 'Study PDFs', value: studyMaterials.length, className: 'text-pink-200' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {children.length > 0 && (
              <div className="min-w-[215px]">
                <select
                  value={activeStudentId}
                  onChange={(e) => {
                    setActiveStudentId(e.target.value);
                    loadPortal(e.target.value, { silent: true });
                  }}
                  className="w-full rounded-xl bg-white/95 text-slate-900 border border-white px-3 py-1.5 text-xs font-semibold shadow-md focus:outline-none"
                >
                  {children.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.enrollment_id})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => loadPortal(activeStudentId, { silent: true })}
              className="bg-white/12 text-white border-white/25 hover:bg-white/20 hover:text-white"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
              Sync
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setLeaveOpen(true)}>
              <Calendar className="h-3.5 w-3.5 text-blue-600" /> Request Leave
            </Button>
            {dueBalance > 0 && canPayFees && (
              <Button size="sm" className="btn-shine shadow-lg" onClick={() => openUpiCheckout(dueBalance)}>
                <QrCode className="h-4 w-4" /> Pay {formatINR(dueBalance)}
              </Button>
            )}
          </div>
        }
        rightPanel={
          <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="relative h-20 w-20 shrink-0 flex items-center justify-center">
                  <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
                    <circle
                      cx="40"
                      cy="40"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(255,255,255,0.16)"
                      strokeWidth="7"
                    />
                    <circle
                      cx="40"
                      cy="40"
                      r={ringRadius}
                      fill="none"
                      stroke={attPct >= 80 ? '#34d399' : '#fbbf24'}
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="transition-all duration-700"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-base font-extrabold leading-none">{attPct}%</span>
                    <span className="text-[9px] uppercase tracking-wider text-emerald-200 mt-0.5">Attend</span>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-200">
                    Student Progress Pulse
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {presentCnt} of {attendanceList.length} Sessions Present
                  </div>
                  <div className="text-[11px] text-white/75 mt-0.5">
                    Fee Progress: {feePaidPct}% cleared
                  </div>
                </div>
              </div>
              <Badge
                tone={dueBalance === 0 ? 'emerald' : 'amber'}
                pulse={dueBalance === 0}
                className="bg-emerald-500/20 text-emerald-100 border-emerald-300/40 shrink-0"
              >
                {dueBalance === 0 ? 'Paid ✓' : 'Due'}
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-center">
                <div className="text-sm font-extrabold text-white">{attemptedOnline.length}</div>
                <div className="text-[10px] text-cyan-100">Tests Done</div>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-center">
                <div className="text-sm font-extrabold text-white">{studyMaterials.length + lessonPlans.length}</div>
                <div className="text-[10px] text-emerald-100">Notes &amp; PDFs</div>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-center">
                <div className="text-sm font-extrabold text-white">{assignments.length}</div>
                <div className="text-[10px] text-amber-100">Homework</div>
              </div>
            </div>
          </div>
        }
      />

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Assigned Faculty"
          value={<span className="text-base">{st.batch_teacher_name || 'Faculty'}</span>}
          subtext={st.batch_teacher_phone || st.institute_phone || 'Assigned Mentor'}
          icon={BookOpen}
          tone="blue"
          delayClass="delay-1"
          onClick={() => setTab('notes')}
        />
        <StatCard
          title="Attendance (Last 30d)"
          value={<AnimatedNumber value={attPct} suffix="%" />}
          subtext={`${presentCnt} present • ${absentCnt} absent`}
          icon={CalendarCheck}
          tone="emerald"
          rightSlot={<MiniSparkline data={[76, 80, 84, 82, 86, Math.max(1, attPct)]} color="#059669" />}
          delayClass="delay-2"
          onClick={() => setTab('attendance')}
        />
        <StatCard
          title="Fee Balance Due"
          value={<AnimatedNumber value={dueBalance} prefix="₹" />}
          subtext={
            dueBalance > 0
              ? canPayFees
                ? 'Click to pay via UPI / Razorpay'
                : `Paid ${formatINR(paidFee)}`
              : 'All Fees Cleared'
          }
          icon={IndianRupee}
          tone="amber"
          delayClass="delay-3"
          onClick={() => (dueBalance > 0 && canPayFees ? openUpiCheckout(dueBalance) : setTab('fees'))}
          rightSlot={
            dueBalance > 0 && canPayFees ? (
              <Button
                size="xs"
                onClick={(e) => {
                  e.stopPropagation();
                  openUpiCheckout(dueBalance);
                }}
              >
                <QrCode className="h-3.5 w-3.5" /> Pay
              </Button>
            ) : (
              <Badge tone={dueBalance === 0 ? 'emerald' : 'amber'}>{dueBalance === 0 ? 'Paid' : 'Due'}</Badge>
            )
          }
        />
        <StatCard
          title="Latest Exam Rank"
          value={`#${displayRank}`}
          subtext={displayScoreText}
          icon={Award}
          tone="purple"
          rightSlot={<MiniSparkline data={[72, 78, 81, 84, 88, 92]} color="#7c3aed" />}
          delayClass="delay-4"
          onClick={() => setTab('results')}
        />
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'overview', label: 'Overview', icon: LayoutDashboard },
          { key: 'results', label: `Tests & Results (${onlineTests.length + results.length})`, icon: Brain },
          { key: 'attendance', label: 'Attendance & Timetable', icon: CalendarCheck },
          { key: 'fees', label: `Fees & Receipts (${payments.length})`, icon: IndianRupee },
          { key: 'notes', label: `Notes & Homework (${studyMaterials.length + lessonPlans.length + assignments.length})`, icon: FileText },
          { key: 'notices', label: `Messages & Notices (${commLogs.length + notices.length})`, icon: PhoneCall },
        ]}
      />

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="grid lg:grid-cols-12 gap-5 animate-fade-in">
          <div className="lg:col-span-7 space-y-5">
            <Card className="overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-violet-600 to-indigo-600" />
              <CardHeader className="flex-wrap gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Brain className="h-4 w-4 text-violet-600" /> Recent AI Tests &amp; Marksheet PDFs
                </CardTitle>
                <Button size="xs" variant="secondary" onClick={() => setTab('results')}>
                  View All ({onlineTests.length})
                </Button>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs">
                {onlineTests.length ? (
                  onlineTests.slice(0, 4).map((ot) => {
                    const done = ot.attempt_id && ot.attempt_status !== 'in_progress';
                    return (
                      <div
                        key={ot.id}
                        className="py-3 px-2 rounded-xl hover:bg-violet-50/40 transition-colors flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-slate-900">{ot.title}</div>
                          <div className="text-slate-500 mt-0.5">
                            {done
                              ? `Score: ${ot.score}/${ot.max_score} (${ot.percentage}%) • Rank #${ot.rank_in_test || '-'} • Anti-Cheat: ${ot.tab_switch_count} tab`
                              : `${ot.subject} • ${ot.duration_minutes} mins • Pending Attempt`}
                          </div>
                        </div>
                        {done ? (
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() =>
                              downloadProtectedFile(
                                `/tests/attempts/${ot.attempt_id}/marksheet.pdf`,
                                `Test-Marksheet-${st.enrollment_id}.pdf`
                              ).catch(() => toast('Failed to download marksheet PDF', 'error'))
                            }
                          >
                            <Download className="h-3.5 w-3.5" /> Marksheet PDF
                          </Button>
                        ) : (
                          <Badge tone="amber">{ot.attempt_status === 'in_progress' ? 'In Progress' : ot.status}</Badge>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <p className="py-6 text-center text-slate-400">No online tests published yet</p>
                )}
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-purple-600 to-pink-500" />
              <CardHeader className="flex-wrap gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-purple-600" /> Offline Exam Results &amp; Rank Cards
                </CardTitle>
                <Button size="xs" variant="secondary" onClick={() => setTab('fees')}>
                  Fee Receipts ({payments.length})
                </Button>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs">
                {results.length ? (
                  results.slice(0, 4).map((r) => (
                    <div
                      key={r.id}
                      className="py-3 px-2 rounded-xl hover:bg-purple-50/40 transition-colors flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{r.exam_title}</div>
                        <div className="text-slate-500">
                          Marks: {r.total_marks}/{r.max_total_marks} • {r.percentage}% • Rank #{r.rank_in_exam}
                        </div>
                      </div>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() =>
                          downloadProtectedFile(
                            `/exams/${r.exam_id}/students/${st.id}/rank-card.pdf`,
                            `RankCard-${st.enrollment_id}.pdf`
                          ).catch(() => toast('Failed to download Rank Card PDF', 'error'))
                        }
                      >
                        <Download className="h-3.5 w-3.5" /> Rank Card PDF
                      </Button>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-slate-400">No published offline results yet</p>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <Card className="overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-blue-600 to-cyan-500" />
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-blue-600" /> Study Material PDFs &amp; Lesson Notes
                </CardTitle>
                <Button size="xs" variant="secondary" onClick={() => setTab('notes')}>
                  All Notes ({studyMaterials.length + lessonPlans.length})
                </Button>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs">
                {studyMaterials.slice(0, 3).map((m) => (
                  <div key={`mat-${m.id}`} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{m.title}</div>
                      <div className="text-slate-500 truncate">
                        {m.subject_name || m.batch_name || 'Study Note'} • PDF Resource
                      </div>
                    </div>
                    {m.download_url && (
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() =>
                          downloadProtectedFile(m.download_url, m.file_name || `${m.title}.pdf`).catch(() =>
                            toast('Failed to download PDF notes', 'error')
                          )
                        }
                      >
                        <Download className="h-3.5 w-3.5" /> PDF
                      </Button>
                    )}
                  </div>
                ))}
                {lessonPlans.slice(0, 3).map((lp) => (
                  <div key={`lp-${lp.id}`} className="py-2.5">
                    <div className="font-bold text-slate-900">{lp.title}</div>
                    <div className="text-slate-500">{lp.subject} • {lp.notes}</div>
                  </div>
                ))}
                {studyMaterials.length === 0 && lessonPlans.length === 0 && (
                  <p className="py-6 text-center text-slate-400">No study notes shared for this batch yet</p>
                )}
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-emerald-500 to-teal-500" />
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <PhoneCall className="h-4 w-4 text-indigo-600" /> Calls, WhatsApp &amp; Notices
                </CardTitle>
                <Button size="xs" variant="secondary" onClick={() => setTab('notices')}>
                  View All
                </Button>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs max-h-72 overflow-y-auto">
                {commLogs.slice(0, 4).map((c) => (
                  <div key={c.id} className="py-2.5">
                    <div className="flex justify-between gap-2">
                      <span className="font-bold text-slate-900">{c.subject}</span>
                      <Badge tone="blue">{c.channel}</Badge>
                    </div>
                    <p className="text-slate-600 mt-0.5">{c.message}</p>
                  </div>
                ))}
                {notices.slice(0, 3).map((n) => (
                  <div key={`n-${n.id}`} className="py-2.5">
                    <div className="font-bold text-blue-800">Notice: {n.title}</div>
                    <p className="text-slate-600">{n.message}</p>
                  </div>
                ))}
                {commLogs.length === 0 && notices.length === 0 && (
                  <p className="py-6 text-center text-slate-400">No messages or notices yet</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: TESTS & RESULTS */}
      {tab === 'results' && (
        <div className="space-y-5 animate-fade-in">
          <Card className="overflow-hidden">
            <div className="h-1 w-full bg-gradient-to-r from-violet-600 to-indigo-600" />
            <CardHeader className="flex-wrap gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Brain className="h-4 w-4 text-violet-600" /> AI Online Tests &amp; Marksheet PDFs
                </CardTitle>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Scores, ranks, anti-cheat tab counts, and instant official marksheet PDFs
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={testSearch}
                    onChange={(e) => setTestSearch(e.target.value)}
                    placeholder="Search test title..."
                    className="rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="flex gap-1 bg-slate-100 p-0.5 rounded-xl text-[11px]">
                  {[
                    { k: 'all', l: `All (${onlineTests.length})` },
                    { k: 'attempted', l: `Attempted (${attemptedOnline.length})` },
                    { k: 'pending', l: `Pending (${onlineTests.length - attemptedOnline.length})` },
                  ].map((f) => (
                    <button
                      key={f.k}
                      type="button"
                      onClick={() => setTestFilter(f.k)}
                      className={cn(
                        'px-2.5 py-1 rounded-lg font-semibold cursor-pointer',
                        testFilter === f.k ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600'
                      )}
                    >
                      {f.l}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {filteredOnlineTests.length ? (
                filteredOnlineTests.map((ot) => {
                  const done = ot.attempt_id && ot.attempt_status !== 'in_progress';
                  return (
                    <div
                      key={ot.id}
                      className="rounded-2xl border border-slate-200/80 p-3.5 hover:border-violet-200 hover:bg-violet-50/20 flex flex-wrap items-center justify-between gap-3 transition-colors"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">{ot.title}</span>
                          <Badge tone="blue">{ot.subject}</Badge>
                          {done && <Badge tone="emerald">Rank #{ot.rank_in_test || '-'}</Badge>}
                        </div>
                        <div className="text-slate-500">
                          {done
                            ? `Score: ${ot.score}/${ot.max_score} (${ot.percentage}%) • Anti-Cheat: ${ot.tab_switch_count} tab switches`
                            : `${ot.duration_minutes} mins • Not submitted yet`}
                        </div>
                      </div>
                      {done ? (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() =>
                            downloadProtectedFile(
                              `/tests/attempts/${ot.attempt_id}/marksheet.pdf`,
                              `Test-Marksheet-${st.enrollment_id}.pdf`
                            ).catch(() => toast('Failed to download marksheet PDF', 'error'))
                          }
                        >
                          <Download className="h-3.5 w-3.5" /> Marksheet PDF
                        </Button>
                      ) : (
                        <Badge tone="amber">{ot.attempt_status === 'in_progress' ? 'In Progress' : ot.status}</Badge>
                      )}
                    </div>
                  );
                })
              ) : (
                <EmptyState icon={Brain} title="No tests match filter" description="Adjust search or filter chips above." />
              )}
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <div className="h-1 w-full bg-gradient-to-r from-purple-600 to-pink-500" />
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Award className="h-4 w-4 text-purple-600" /> Offline Exam Results &amp; Rank Card PDFs
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs">
              {results.length ? (
                results.map((r) => (
                  <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{r.exam_title}</div>
                      <div className="text-slate-500">
                        Marks: {r.total_marks}/{r.max_total_marks} ({r.percentage}%) • Grade {r.grade} • Rank #{r.rank_in_exam}
                      </div>
                    </div>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() =>
                        downloadProtectedFile(
                          `/exams/${r.exam_id}/students/${st.id}/rank-card.pdf`,
                          `RankCard-${st.enrollment_id}.pdf`
                        ).catch(() => toast('Failed to download Rank Card PDF', 'error'))
                      }
                    >
                      <Download className="h-3.5 w-3.5" /> Rank Card PDF
                    </Button>
                  </div>
                ))
              ) : (
                <p className="py-6 text-center text-slate-400">No published offline results yet</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: ATTENDANCE & TIMETABLE */}
      {tab === 'attendance' && (
        <div className="grid lg:grid-cols-12 gap-5 animate-fade-in">
          <Card className="lg:col-span-7 overflow-hidden">
            <div className="h-1 w-full bg-gradient-to-r from-emerald-500 to-teal-500" />
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <CalendarCheck className="h-4 w-4 text-emerald-600" /> Last 30 Sessions Register
                </CardTitle>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {presentCnt} present • {absentCnt} absent ({attPct}% attendance rate)
                </p>
              </div>
            </CardHeader>
            <CardContent className="grid sm:grid-cols-2 gap-2.5 text-xs max-h-[520px] overflow-y-auto">
              {attendanceList.length ? (
                attendanceList.map((a, idx) => {
                  const sMeta = STATUS_BADGE[a.status] || STATUS_BADGE.present;
                  return (
                    <div
                      key={`${a.attendance_date}-${idx}`}
                      className="rounded-xl border border-slate-200/80 p-3 flex items-center justify-between gap-2 bg-slate-50/50"
                    >
                      <div>
                        <div className="font-bold text-slate-900">
                          {new Date(a.attendance_date).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </div>
                        {a.remarks && <div className="text-[11px] text-slate-500">{a.remarks}</div>}
                      </div>
                      <Badge tone={sMeta.tone}>{sMeta.label}</Badge>
                    </div>
                  );
                })
              ) : (
                <div className="col-span-2 py-8 text-center text-slate-400">No attendance sessions logged yet</div>
              )}
            </CardContent>
          </Card>

          <div className="lg:col-span-5 space-y-5">
            <Card className="overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-blue-600 to-indigo-600" />
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-blue-600" /> Weekly Batch Timetable
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {timetable.length ? (
                  timetable.map((slot) => (
                    <div
                      key={slot.id}
                      className="rounded-xl border border-slate-200/80 p-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{slot.subject}</div>
                        <div className="text-[11px] text-slate-500">
                          {slot.start_time} – {slot.end_time} • {slot.room_no || 'Main Hall'}
                        </div>
                      </div>
                      <Badge tone="blue">{slot.day_of_week}</Badge>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-slate-400">Timetable slots will appear once scheduled</p>
                )}
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-amber-500 to-orange-500" />
              <CardHeader>
                <CardTitle>Leave Applications ({leaveRequests.length})</CardTitle>
                <Button size="xs" onClick={() => setLeaveOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Apply Leave
                </Button>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs">
                {leaveRequests.length ? (
                  leaveRequests.map((lv) => (
                    <div key={lv.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900">
                          {new Date(lv.from_date).toLocaleDateString('en-IN')} – {new Date(lv.to_date).toLocaleDateString('en-IN')}
                        </div>
                        <div className="text-slate-500">{lv.reason}</div>
                      </div>
                      <Badge tone={lv.status === 'approved' ? 'emerald' : lv.status === 'rejected' ? 'rose' : 'amber'}>
                        {lv.status}
                      </Badge>
                    </div>
                  ))
                ) : (
                  <p className="py-5 text-center text-slate-400">No leave applications submitted</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 4: FEES & RECEIPTS */}
      {tab === 'fees' && (
        <div className="space-y-5 animate-fade-in">
          <div className="grid sm:grid-cols-3 gap-4">
            <Card className="p-4">
              <div className="text-xs text-slate-500 font-semibold">Net Course Fee</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">{formatINR(netFee)}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-slate-500 font-semibold">Total Verified Paid</div>
              <div className="text-xl font-extrabold text-emerald-700 mt-1">{formatINR(paidFee)}</div>
            </Card>
            <Card className="p-4 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs text-slate-500 font-semibold">Balance Remaining</div>
                <div className="text-xl font-extrabold text-amber-700 mt-1">{formatINR(dueBalance)}</div>
              </div>
              {dueBalance > 0 && canPayFees && (
                <Button size="sm" className="btn-shine" onClick={() => openUpiCheckout(dueBalance)}>
                  <QrCode className="h-4 w-4" /> Pay UPI
                </Button>
              )}
            </Card>
          </div>

          <div className="grid lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-6 overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-amber-500 to-orange-500" />
              <CardHeader><CardTitle>Installment Schedule ({installments.length})</CardTitle></CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs">
                {installments.length ? (
                  installments.map((inst) => {
                    const rem = Math.max(0, Number(inst.amount || 0) - Number(inst.paid_amount || 0));
                    return (
                      <div key={inst.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-bold text-slate-900">
                            Installment #{inst.installment_no} • Due {new Date(inst.due_date).toLocaleDateString('en-IN')}
                          </div>
                          <div className="text-slate-500">
                            Total: {formatINR(inst.amount)} • Paid: {formatINR(inst.paid_amount)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge tone={inst.status === 'paid' ? 'emerald' : inst.status === 'overdue' ? 'rose' : 'amber'}>
                            {inst.status}
                          </Badge>
                          {rem > 0 && canPayFees && (
                            <Button size="xs" onClick={() => openUpiCheckout(rem, inst.id)}>
                              Pay {formatINR(rem)}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="py-6 text-center text-slate-400">No installments scheduled</p>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-6 overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-emerald-500 to-teal-500" />
              <CardHeader><CardTitle>Fee Payments &amp; Receipts ({payments.length})</CardTitle></CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs">
                {payments.length ? (
                  payments.map((p) => (
                    <div key={p.id} className="py-3 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900">
                          {formatINR(p.amount)}{' '}
                          <span className="font-mono text-slate-500">({p.receipt_no})</span>
                        </div>
                        <div className="text-slate-500">
                          {String(p.payment_method).toUpperCase()} • {new Date(p.paid_at).toLocaleDateString('en-IN')}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={p.verification_status === 'verified' ? 'emerald' : 'amber'}>
                          {p.verification_status}
                        </Badge>
                        {canDownloadReceipts ? (
                          <Button
                            size="xs"
                            variant="secondary"
                            onClick={() =>
                              downloadProtectedFile(
                                `/fees/payments/${p.id}/receipt.pdf`,
                                `Receipt-${p.receipt_no}.pdf`
                              ).catch(() => toast('Failed to download receipt PDF', 'error'))
                            }
                          >
                            <Download className="h-3.5 w-3.5" /> PDF
                          </Button>
                        ) : (
                          <Badge tone="slate">
                            <Lock className="h-3 w-3" /> Finance
                          </Badge>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-slate-400">No payments recorded yet</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 5: STUDY NOTES & HOMEWORK */}
      {tab === 'notes' && (
        <div className="grid lg:grid-cols-12 gap-5 animate-fade-in">
          <Card className="lg:col-span-6 overflow-hidden">
            <div className="h-1 w-full bg-gradient-to-r from-blue-600 to-indigo-600" />
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600" /> PDF Study Material Notes ({studyMaterials.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs">
              {studyMaterials.length ? (
                studyMaterials.map((m) => (
                  <div key={m.id} className="py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">{m.title}</div>
                      <div className="text-slate-500">
                        {m.subject_name || m.batch_name || 'Study Resource'} • Uploaded by {m.author || 'Faculty'}
                      </div>
                    </div>
                    {m.download_url && (
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() =>
                          downloadProtectedFile(m.download_url, m.file_name || `${m.title}.pdf`).catch(() =>
                            toast('Failed to download study material', 'error')
                          )
                        }
                      >
                        <Download className="h-3.5 w-3.5" /> PDF
                      </Button>
                    )}
                  </div>
                ))
              ) : (
                <p className="py-6 text-center text-slate-400">No PDF study notes uploaded for this batch yet</p>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-6 overflow-hidden">
            <div className="h-1 w-full bg-gradient-to-r from-violet-600 to-purple-500" />
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-violet-600" /> Homework &amp; Lesson Plans
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs space-y-1">
              {assignments.map((a) => (
                <div key={`hw-${a.id}`} className="py-2.5 flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{a.title}</div>
                    <div className="text-slate-500">{a.subject} • {a.description}</div>
                  </div>
                  <Badge tone="amber">Due {new Date(a.due_date).toLocaleDateString('en-IN')}</Badge>
                </div>
              ))}
              {lessonPlans.map((lp) => (
                <div key={`lp-${lp.id}`} className="py-2.5">
                  <div className="font-bold text-slate-900">{lp.title}</div>
                  <div className="text-slate-500">{lp.subject} • {lp.notes}</div>
                </div>
              ))}
              {assignments.length === 0 && lessonPlans.length === 0 && (
                <p className="py-6 text-center text-slate-400">No homework or lesson plans assigned yet</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 6: MESSAGES & NOTICES */}
      {tab === 'notices' && (
        <div className="grid lg:grid-cols-12 gap-5 animate-fade-in">
          <Card className="lg:col-span-6 overflow-hidden">
            <div className="h-1 w-full bg-gradient-to-r from-indigo-600 to-blue-500" />
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PhoneCall className="h-4 w-4 text-indigo-600" /> Calls, WhatsApp &amp; SMS Logs ({commLogs.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs max-h-[500px] overflow-y-auto">
              {commLogs.length ? (
                commLogs.map((c) => (
                  <div key={c.id} className="py-3 space-y-1">
                    <div className="flex justify-between gap-2">
                      <span className="font-bold text-slate-900">{c.subject}</span>
                      <Badge tone="blue">{c.channel}</Badge>
                    </div>
                    <p className="text-slate-600">{c.message}</p>
                    <div className="text-[10px] text-slate-400">{new Date(c.created_at).toLocaleString('en-IN')}</div>
                  </div>
                ))
              ) : (
                <p className="py-6 text-center text-slate-400">No communication logs recorded yet</p>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-6 overflow-hidden">
            <div className="h-1 w-full bg-gradient-to-r from-emerald-500 to-teal-500" />
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-emerald-600" /> Institute &amp; Batch Notices ({notices.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs max-h-[500px] overflow-y-auto">
              {notices.length ? (
                notices.map((n) => (
                  <div key={n.id} className="py-3 space-y-1">
                    <div className="flex justify-between gap-2">
                      <span className="font-bold text-blue-800">{n.title}</span>
                      <Badge tone="emerald">{n.channel}</Badge>
                    </div>
                    <p className="text-slate-600">{n.message}</p>
                    <div className="text-[10px] text-slate-400">{new Date(n.created_at).toLocaleString('en-IN')}</div>
                  </div>
                ))
              ) : (
                <p className="py-6 text-center text-slate-400">No notices sent yet</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* UPI / Fee Checkout Modal */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Pay Coaching Fees Online (UPI / Razorpay)"
        subtitle={`Student: ${st.name} (${st.enrollment_id})`}
        size="sm"
        icon={QrCode}
        badge="Secure Checkout"
      >
        <div className="space-y-4 text-xs">
          <Input label="Amount to Pay (INR)" type="number" min="1" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          {upiIntent && (
            <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-blue-900">UPI ID: {upiIntent.upiId}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator?.clipboard?.writeText(upiIntent.upiId);
                    toast('UPI ID copied');
                  }}
                  className="text-blue-700 font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <Copy className="h-3 w-3" /> Copy
                </button>
              </div>
              <div className="font-mono text-[11px] break-all text-blue-700">{upiIntent.upiUri}</div>
            </div>
          )}
          <Input label="Enter UPI Transaction UTR Reference" value={utrRef} onChange={(e) => setUtrRef(e.target.value)} />
          <div className="grid grid-cols-1 gap-2">
            {import.meta.env.DEV && upiIntent?.allowDemoPayment && (
              <Button onClick={() => submitUpiPayment(true)} className="bg-gradient-to-r from-amber-500 to-orange-500 border-amber-500">
                <CheckCircle2 className="h-4 w-4" /> Mock Sandbox Pay (Local Dev Only)
              </Button>
            )}
            <Button onClick={() => submitUpiPayment(false)} variant="primary">
              Submit UTR for Accountant Verification
            </Button>
          </div>
        </div>
      </Modal>

      {/* Request Student Leave Modal */}
      <Modal
        open={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        title="Submit Student Leave Request"
        subtitle={`Applying leave for ${st.name} (${st.enrollment_id})`}
        size="sm"
        icon={Calendar}
        badge="Attendance Excusal"
      >
        <form onSubmit={submitLeaveRequest} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="From Date *"
              type="date"
              value={leaveForm.from_date}
              onChange={(e) => setLeaveForm({ ...leaveForm, from_date: e.target.value })}
              required
            />
            <Input
              label="To Date *"
              type="date"
              value={leaveForm.to_date}
              onChange={(e) => setLeaveForm({ ...leaveForm, to_date: e.target.value })}
              required
            />
          </div>
          <Textarea
            label="Reason for Leave *"
            rows={3}
            placeholder="e.g. Family function or medical checkup..."
            value={leaveForm.reason}
            onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
            required
          />
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => setLeaveOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={leaveSubmitting} className="btn-shine">
              {leaveSubmitting ? 'Submitting...' : 'Submit Leave Request'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
