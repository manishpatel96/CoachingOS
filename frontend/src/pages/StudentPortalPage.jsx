import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  GraduationCap,
  CalendarCheck,
  Award,
  IndianRupee,
  Download,
  ClipboardList,
  Sparkles,
  Play,
  Brain,
  Calendar,
  Megaphone,
  Plus,
  FileText,
  MessageSquare,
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
  Textarea,
  PageHero,
  formatINR,
} from '../components/ui/Primitives';

export default function StudentPortalPage() {
  const { toast } = useToast();
  const { hasRole, hasPermission } = useAuth();
  const canDownloadReceipt = hasRole('student') || hasRole('parent') || hasPermission('fees.view');
  const [dash, setDash] = useState(null);
  const [onlineTests, setOnlineTests] = useState([]);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    from_date: new Date().toISOString().slice(0, 10),
    to_date: new Date().toISOString().slice(0, 10),
    reason: '',
  });

  useEffect(() => {
    Promise.all([
      api.get('/portal/student'),
      api.get('/tests/student/available').catch(() => ({ data: { data: { tests: [] } } })),
    ])
      .then(([pRes, tRes]) => {
        setDash(pRes.data.data);
        setOnlineTests(tRes.data.data.tests || []);
      })
      .catch((err) => toast(err.response?.data?.message || 'Could not load student portal', 'error'));
  }, [toast]);

  const submitLeave = async (e) => {
    e.preventDefault();
    try {
      await api.post('/institute/leaves', {
        ...leaveForm,
        requester_type: 'student',
        student_id: dash.student.id,
        requester_name: dash.student.name,
      });
      toast('Leave application submitted for approval!');
      setLeaveOpen(false);
      setLeaveForm({ from_date: new Date().toISOString().slice(0, 10), to_date: new Date().toISOString().slice(0, 10), reason: '' });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to apply for leave', 'error');
    }
  };

  if (!dash) return <PageSkeleton />;

  const st = dash.student;
  const presentCnt = dash.attendance?.filter((a) => a.status === 'present' || a.status === 'late').length || 0;
  const attPct = dash.attendance?.length ? Math.round((presentCnt / dash.attendance.length) * 100) : 100;
  const due = Math.max(0, Number(dash.feeAccount?.net_fee || 0) - Number(dash.feeAccount?.paid_amount || 0));

  return (
    <div className="space-y-6">
      <PageHero
        badge="Student Learning & AI Test Portal"
        icon={GraduationCap}
        title="Welcome back,"
        highlight={st.name}
        subtitle={`Enrollment ID: ${st.enrollment_id} • ${st.batch_name || 'Assigned Batch'} (${st.timing_label || 'Regular'})`}
        pills={[
          { label: 'Attendance', value: `${attPct}%`, className: 'text-emerald-200' },
          { label: 'Live Online Tests', value: onlineTests.length, className: 'text-cyan-200' },
          { label: 'Fee Due', value: formatINR(due), className: 'text-amber-200' },
        ]}
        actions={
          <>
            <Link to="/chat">
              <Button size="sm" className="btn-shine shadow-md">
                <MessageSquare className="h-4 w-4" /> Chat with Faculty
              </Button>
            </Link>
            <Button variant="secondary" size="sm" onClick={() => setLeaveOpen(true)}>
              <Plus className="h-4 w-4 text-blue-600" /> Apply for Leave
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Attendance Rate" value={<AnimatedNumber value={attPct} suffix="%" />} subtext={`${presentCnt} / ${dash.attendance?.length || 0} sessions`} icon={CalendarCheck} tone="emerald" delayClass="stagger-1" />
        <StatCard title="Latest Exam Rank" value={`#${dash.results?.[0]?.rank_in_exam || '-'}`} subtext={`${dash.results?.[0]?.percentage || 0}% Score`} icon={Award} tone="purple" delayClass="stagger-2" />
        <StatCard title="Fee Balance" value={<AnimatedNumber value={due} prefix="₹" />} subtext={dash.feeAccount?.status || 'active'} icon={IndianRupee} tone="amber" delayClass="stagger-3" />
      </div>

      {/* AI Online Tests Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-violet-600" /> My AI Online Tests (Timer + Proctored)
          </CardTitle>
        </CardHeader>
        <CardContent className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {onlineTests.map((t) => (
            <div key={t.id} className="rounded-2xl border border-slate-200 p-4 text-xs space-y-2.5 card-interactive">
              <div className="flex justify-between items-center">
                <Badge pulse={t.status === 'live'} tone={t.status === 'live' ? 'emerald' : 'blue'}>{t.status}</Badge>
                <span className="text-slate-500 font-medium">{t.duration_minutes} mins • {t.question_count} Qs</span>
              </div>
              <div className="font-bold text-slate-900 text-sm">{t.title}</div>
              {t.attempt_id ? (
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="font-bold text-emerald-700">Score: {t.score}/{t.max_score} (Rank #{t.rank_in_test || '-'})</span>
                  <div className="flex gap-1.5">
                    <Link to={`/take-test/${t.id}`}><Button size="xs" variant="secondary">Review</Button></Link>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() =>
                        downloadProtectedFile(`/tests/attempts/${t.attempt_id}/marksheet.pdf`, `Marksheet-${st.enrollment_id}.pdf`).catch(
                          () => toast('Failed to download marksheet PDF', 'error')
                        )
                      }
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ) : (
                <Link to={`/take-test/${t.id}`}>
                  <Button size="xs" className="w-full"><Play className="h-3.5 w-3.5" /> Start Online Test</Button>
                </Link>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Award className="h-4 w-4 text-purple-600" /> Offline Exam Results &amp; Rank Cards</CardTitle></CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs">
            {dash.results?.map((r) => (
              <div key={r.id} className="py-3 px-2 rounded-xl hover:bg-purple-50/40 transition-colors flex items-center justify-between">
                <div>
                  <div className="font-bold text-slate-900">{r.exam_title}</div>
                  <div className="text-slate-500">{r.total_marks}/{r.max_total_marks} ({r.percentage}%) • Rank #{r.rank_in_exam}</div>
                </div>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    downloadProtectedFile(`/exams/${r.exam_id}/students/${st.id}/rank-card.pdf`, `RankCard-${st.enrollment_id}.pdf`).catch(
                      () => toast('Failed to download Rank Card PDF', 'error')
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" /> Rank Card PDF
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><ClipboardList className="h-4 w-4 text-blue-600" /> Active Assignments</CardTitle></CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs">
            {dash.assignments?.map((a) => (
              <div key={a.id} className="py-2.5 px-2 rounded-xl hover:bg-slate-50 transition-colors flex justify-between items-center">
                <div><div className="font-bold text-slate-900">{a.title}</div><div className="text-slate-500">{a.subject} • {a.description}</div></div>
                <Badge tone="blue">Due {new Date(a.due_date).toLocaleDateString('en-IN')}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Calendar className="h-4 w-4 text-emerald-600" /> Batch Timetable</CardTitle></CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs">
            {dash.timetable?.length ? dash.timetable.map((slot) => (
              <div key={slot.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <Badge tone="blue">{slot.day_of_week}</Badge>
                  <span className="ml-2 font-bold text-slate-900">{slot.subject_name}</span>
                  <span className="text-slate-500"> ({slot.teacher_name || 'Faculty'})</span>
                </div>
                <span className="font-mono text-slate-600">{slot.start_time.slice(0, 5)} – {slot.end_time.slice(0, 5)}</span>
              </div>
            )) : <p className="py-4 text-slate-400">No timetable slots assigned yet</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-4 w-4 text-indigo-600" /> Study Material &amp; Subject PDFs</CardTitle></CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs">
            {dash.studyMaterials?.length ? dash.studyMaterials.map((m) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{m.title}</div>
                  <div className="text-slate-500 truncate">
                    {m.subject_name || m.resource_type.replace('_', ' ')} • {m.author || 'Faculty'}
                    {m.file_size ? ` • ${(m.file_size / 1024).toFixed(0)} KB` : ''}
                  </div>
                </div>
                {m.has_file ? (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      downloadProtectedFile(m.download_url, m.file_name || `${m.title}.pdf`).catch(() =>
                        toast('Failed to download study PDF', 'error')
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" /> Download PDF
                  </Button>
                ) : m.file_url ? (
                  <a href={m.file_url} target="_blank" rel="noreferrer">
                    <Button size="xs" variant="outline">Open</Button>
                  </a>
                ) : (
                  <Badge tone="slate">{m.resource_type.replace('_', ' ')}</Badge>
                )}
              </div>
            )) : <p className="py-4 text-slate-400">No study PDFs uploaded for your batch yet</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Megaphone className="h-4 w-4 text-amber-600" /> Fee Receipts &amp; Institute Notices</CardTitle></CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs">
            {dash.payments?.slice(0, 3).map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-900">{formatINR(p.amount)}</span>
                  <span className="text-slate-500"> • {p.receipt_no}</span>
                </div>
                {canDownloadReceipt ? (
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() =>
                      downloadProtectedFile(`/fees/payments/${p.id}/receipt.pdf`, `Receipt-${p.receipt_no}.pdf`).catch(() =>
                        toast('Failed to download Receipt PDF', 'error')
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" /> Receipt PDF
                  </Button>
                ) : (
                  <Badge tone="slate">{p.verification_status}</Badge>
                )}
              </div>
            ))}
            {dash.notices?.slice(0, 3).map((n) => (
              <div key={`n-${n.id}`} className="py-2.5">
                <div className="font-bold text-blue-800">{n.title}</div>
                <div className="text-slate-600">{n.message}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Modal open={leaveOpen} onClose={() => setLeaveOpen(false)} title="Apply for Student Leave" size="sm">
        <form onSubmit={submitLeave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="From Date *" type="date" value={leaveForm.from_date} onChange={(e) => setLeaveForm({ ...leaveForm, from_date: e.target.value })} required />
            <Input label="To Date *" type="date" value={leaveForm.to_date} onChange={(e) => setLeaveForm({ ...leaveForm, to_date: e.target.value })} required />
          </div>
          <Textarea label="Reason *" rows={3} value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} required />
          <Button type="submit" className="w-full">Submit Leave Request</Button>
        </form>
      </Modal>
    </div>
  );
}
