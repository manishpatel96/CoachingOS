import React, { useEffect, useState } from 'react';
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
  Sparkles,
  Brain,
} from 'lucide-react';
import api, { downloadProtectedFile } from '../services/api';
import { useToast } from '../components/ui/Toast';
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
  formatINR,
} from '../components/ui/Primitives';

export default function ParentPortalPage() {
  const { toast } = useToast();
  const [children, setChildren] = useState([]);
  const [activeStudentId, setActiveStudentId] = useState('');
  const [dash, setDash] = useState(null);

  const [payOpen, setPayOpen] = useState(false);
  const [upiIntent, setUpiIntent] = useState(null);
  const [utrRef, setUtrRef] = useState('');
  const [payAmount, setPayAmount] = useState(6000);

  const loadPortal = async (studentId = '') => {
    try {
      const res = await api.get('/portal/parent', { params: studentId ? { studentId } : {} });
      setChildren(res.data.data.children || []);
      const ad = res.data.data.activeDashboard;
      setDash(ad);
      if (ad?.student?.id) setActiveStudentId(String(ad.student.id));
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load Parent Dashboard', 'error');
    }
  };

  useEffect(() => {
    loadPortal();
  }, []);

  const openUpiCheckout = async (amt) => {
    const dueAmt = amt || Math.max(1000, Number(dash?.feeAccount?.net_fee || 0) - Number(dash?.feeAccount?.paid_amount || 0));
    setPayAmount(dueAmt);
    setPayOpen(true);
    try {
      const res = await api.post('/fees/upi-intent', { student_id: dash.student.id, amount: dueAmt });
      setUpiIntent(res.data.data);
      setUtrRef(`UTR${Date.now().toString().slice(-8)}`);
    } catch {
      toast('Failed to initialize UPI', 'error');
    }
  };

  const submitUpiPayment = async (instantDemo = false) => {
    try {
      const res = await api.post('/fees/submit-upi', {
        student_id: dash.student.id,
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
      loadPortal(activeStudentId);
    } catch (err) {
      toast(err.response?.data?.message || 'Payment failed', 'error');
    }
  };

  if (!dash) return <PageSkeleton />;

  const st = dash.student;
  const dueBalance = Math.max(0, Number(dash.feeAccount?.net_fee || 0) - Number(dash.feeAccount?.paid_amount || 0));
  const presentCnt = dash.attendance?.filter((a) => a.status === 'present' || a.status === 'late').length || 0;
  const attPct = dash.attendance?.length ? Math.round((presentCnt / dash.attendance.length) * 100) : 100;

  return (
    <div className="space-y-6">
      {/* Warm Gradient Hero */}
      <div className="rounded-3xl bg-gradient-to-r from-rose-600 via-pink-600 to-indigo-700 p-6 text-white shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-semibold mb-2">
            <Sparkles className="h-3 w-3 text-amber-300" /> Parent Connect Portal
          </div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <HeartHandshake className="h-6 w-6" /> Parent Dashboard — {st.name}
          </h1>
          <p className="text-xs text-pink-100 mt-0.5">
            {st.enrollment_id} • {st.batch_name || 'Assigned Batch'} ({st.timing_label})
          </p>
        </div>

        {children.length > 0 && (
          <div className="min-w-[240px]">
            <Select
              value={activeStudentId}
              onChange={(e) => {
                setActiveStudentId(e.target.value);
                loadPortal(e.target.value);
              }}
              className="bg-white/95 text-slate-900 border-white"
            >
              {children.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.enrollment_id})</option>)}
            </Select>
          </div>
        )}
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Assigned Faculty"
          value={<span className="text-base">{st.batch_teacher_name || 'Faculty'}</span>}
          subtext={st.batch_teacher_phone || st.institute_phone}
          icon={BookOpen}
          tone="blue"
          delayClass="stagger-1"
        />
        <StatCard
          title="Attendance (Last 30d)"
          value={<AnimatedNumber value={attPct} suffix="%" />}
          subtext={`${presentCnt} of ${dash.attendance?.length || 0} sessions present`}
          icon={CalendarCheck}
          tone="emerald"
          delayClass="stagger-2"
        />
        <StatCard
          title="Fee Balance Due"
          value={<AnimatedNumber value={dueBalance} prefix="₹" />}
          subtext={dueBalance > 0 ? 'Click below to pay via UPI' : 'All Fees Cleared'}
          icon={IndianRupee}
          tone="amber"
          delayClass="stagger-3"
          rightSlot={
            dueBalance > 0 ? (
              <Button size="xs" onClick={() => openUpiCheckout(dueBalance)}><QrCode className="h-3.5 w-3.5" /> Pay</Button>
            ) : (
              <Badge tone="emerald">Paid</Badge>
            )
          }
        />
        <StatCard
          title="Latest Exam Rank"
          value={`#${dash.results?.[0]?.rank_in_exam || '-'}`}
          subtext={dash.results?.[0] ? `${dash.results[0].percentage}% (${dash.results[0].grade})` : 'No exams published'}
          icon={Award}
          tone="purple"
          delayClass="stagger-4"
        />
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Brain className="h-4 w-4 text-violet-600" /> AI Online Tests &amp; Marksheet PDFs</CardTitle></CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs">
              {dash.onlineTests?.length ? dash.onlineTests.map((ot) => (
                <div key={ot.id} className="py-3 px-2 rounded-xl hover:bg-violet-50/40 transition-colors flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{ot.title}</div>
                    <div className="text-slate-500">
                      {ot.attempt_id
                        ? `Score: ${ot.score}/${ot.max_score} (${ot.percentage}%) • Rank #${ot.rank_in_test || '-'} • Anti-Cheat: ${ot.tab_switch_count} tab`
                        : `${ot.subject} • ${ot.duration_minutes} mins (Pending Attempt)`}
                    </div>
                  </div>
                  {ot.attempt_id ? (
                    <Button size="xs" variant="outline" onClick={() => downloadProtectedFile(`/tests/attempts/${ot.attempt_id}/marksheet.pdf`, `Test-Marksheet-${st.enrollment_id}.pdf`)}>
                      <Download className="h-3.5 w-3.5" /> Marksheet PDF
                    </Button>
                  ) : (
                    <Badge tone="amber">{ot.status}</Badge>
                  )}
                </div>
              )) : <p className="py-4 text-slate-400">No online tests available yet</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Award className="h-4 w-4 text-purple-600" /> Offline Exam Results &amp; Rank Card PDFs</CardTitle></CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs">
              {dash.results?.length ? dash.results.map((r) => (
                <div key={r.id} className="py-3 px-2 rounded-xl hover:bg-purple-50/40 transition-colors flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-900">{r.exam_title}</div>
                    <div className="text-slate-500">Marks: {r.total_marks}/{r.max_total_marks} • {r.percentage}% • Rank #{r.rank_in_exam}</div>
                  </div>
                  <Button size="xs" variant="outline" onClick={() => downloadProtectedFile(`/exams/${r.exam_id}/students/${st.id}/rank-card.pdf`, `RankCard-${st.enrollment_id}.pdf`)}>
                    <Download className="h-3.5 w-3.5" /> Rank Card PDF
                  </Button>
                </div>
              )) : <p className="py-4 text-slate-400">No published results yet</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><IndianRupee className="h-4 w-4 text-emerald-600" /> Fee Payments &amp; Receipts</CardTitle></CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs">
              {dash.payments?.map((p) => (
                <div key={p.id} className="py-2.5 px-2 rounded-xl hover:bg-slate-50 transition-colors flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-900">{formatINR(p.amount)} <span className="font-mono text-slate-500">({p.receipt_no})</span></div>
                    <div className="text-slate-500">{String(p.payment_method).toUpperCase()} • {new Date(p.paid_at).toLocaleDateString('en-IN')}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={p.verification_status === 'verified' ? 'emerald' : 'amber'}>{p.verification_status}</Badge>
                    <Button size="xs" variant="secondary" onClick={() => downloadProtectedFile(`/fees/payments/${p.id}/receipt.pdf`, `Receipt-${p.receipt_no}.pdf`)}>
                      <Download className="h-3.5 w-3.5" /> PDF
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><BookOpen className="h-4 w-4 text-blue-600" /> Teacher Lesson Notes</CardTitle></CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs">
              {dash.lessonPlans?.map((lp) => (
                <div key={lp.id} className="py-2.5">
                  <div className="font-bold text-slate-900">{lp.title}</div>
                  <div className="text-slate-500">{lp.subject} • {lp.notes}</div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><PhoneCall className="h-4 w-4 text-indigo-600" /> Calls, WhatsApp &amp; Notices</CardTitle></CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs">
              {dash.commLogs?.map((c) => (
                <div key={c.id} className="py-2.5">
                  <div className="flex justify-between"><span className="font-bold text-slate-900">{c.subject}</span><Badge tone="blue">{c.channel}</Badge></div>
                  <p className="text-slate-600 mt-0.5">{c.message}</p>
                </div>
              ))}
              {dash.notices?.slice(0, 3).map((n) => (
                <div key={`n-${n.id}`} className="py-2.5">
                  <div className="font-bold text-blue-800">Notice: {n.title}</div>
                  <p className="text-slate-600">{n.message}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Pay Coaching Fees Online (UPI / Razorpay)" subtitle={`Student: ${st.name} (${st.enrollment_id})`} size="sm">
        <div className="space-y-4 text-xs">
          <Input label="Amount to Pay (INR)" type="number" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          {upiIntent && (
            <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 space-y-1.5">
              <div className="font-bold text-blue-900">Scan / Pay to Institute UPI: {upiIntent.upiId}</div>
              <div className="font-mono text-[11px] break-all text-blue-700">{upiIntent.upiUri}</div>
            </div>
          )}
          <Input label="Enter UPI Transaction UTR Reference" value={utrRef} onChange={(e) => setUtrRef(e.target.value)} />
          <div className="grid grid-cols-1 gap-2">
            {import.meta.env.DEV && upiIntent?.allowDemoPayment && (
              <Button onClick={() => submitUpiPayment(true)} variant="amber">
                <CheckCircle2 className="h-4 w-4" /> Mock Sandbox Pay (Local Dev Only)
              </Button>
            )}
            <Button onClick={() => submitUpiPayment(false)} variant="primary">
              Submit UTR for Accountant Verification
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
