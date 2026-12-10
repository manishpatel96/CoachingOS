import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CalendarCheck,
  Calendar,
  Award,
  FileUp,
  MessageSquare,
  Users,
  Clock,
  Brain,
  Download,
  Plus,
  Sparkles,
  CheckCircle2,
  Trash2,
  RefreshCw,
  ArrowUpRight,
  ArrowRight,
  FileText,
} from 'lucide-react';
import api, { downloadProtectedFile } from '../services/api';
import { useAuth } from '../app/AuthContext';
import { useToast } from '../components/ui/Toast';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  StatCard,
  AnimatedNumber,
  Badge,
  Modal,
  Input,
  Select,
  PageHero,
  PageSkeleton,
  EmptyState,
} from '../components/ui/Primitives';
import { MiniSparkline } from '../components/ui/Charts';

export default function FacultyDashboardPage() {
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const { toast } = useToast();

  const canManageAcademics = hasPermission('academics.manage');
  const canAttendance = hasPermission('attendance.view');
  const canExams = hasPermission('exams.view');
  const canStudents = hasPermission('students.view');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [scheduleMode, setScheduleMode] = useState('today');
  const [initializedSchedule, setInitializedSchedule] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [slotOpen, setSlotOpen] = useState(false);

  const [noteForm, setNoteForm] = useState({
    title: '',
    subject_name: '',
    batch_id: '',
    resource_type: 'pdf_notes',
  });
  const [noteFile, setNoteFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  const [slotForm, setSlotForm] = useState({
    batch_id: '',
    day_of_week: 'Mon',
    subject_name: '',
    start_time: '16:00',
    end_time: '17:30',
    room_no: '',
  });

  const loadData = async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await api.get('/analytics/faculty-dashboard');
      const d = res.data.data;
      setData(d);
      if (!initializedSchedule) {
        if ((d.todaySlots?.length || 0) === 0 && (d.timetable?.length || 0) > 0) {
          setScheduleMode('week');
        }
        setInitializedSchedule(true);
      }
      if (d.batches?.[0]) {
        setNoteForm((p) => ({ ...p, batch_id: p.batch_id || String(d.batches[0].id) }));
        setSlotForm((p) => ({ ...p, batch_id: p.batch_id || String(d.batches[0].id) }));
      }
      if (manual) toast('Faculty workspace synced cleanly');
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load faculty dashboard', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const uploadNotes = async (e) => {
    e.preventDefault();
    if (!noteFile) {
      toast('Please select a PDF or study material file', 'error');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', noteFile);
      fd.append('title', noteForm.title);
      if (noteForm.subject_name) fd.append('subject_name', noteForm.subject_name);
      if (noteForm.batch_id) fd.append('batch_id', noteForm.batch_id);
      fd.append('resource_type', noteForm.resource_type);

      await api.post('/institute/library/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast('Study PDF uploaded & batch students notified!');
      setUploadOpen(false);
      setNoteForm({
        title: '',
        subject_name: '',
        batch_id: data?.batches?.[0]?.id ? String(data.batches[0].id) : '',
        resource_type: 'pdf_notes',
      });
      setNoteFile(null);
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const addTimetableSlot = async (e) => {
    e.preventDefault();
    try {
      await api.post('/institute/timetable', slotForm);
      toast('Timetable slot added!');
      setSlotOpen(false);
      setSlotForm((p) => ({ ...p, subject_name: '', room_no: '' }));
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to add timetable slot', 'error');
    }
  };

  const deleteNote = async (id) => {
    try {
      await api.delete(`/institute/library/${id}`);
      toast('Study material removed');
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Delete failed', 'error');
    }
  };

  if (loading) return <PageSkeleton />;

  const stats = data?.stats || {};
  const batches = data?.batches || [];
  const timetableAll = data?.timetable || [];
  const todaySlots = data?.todaySlots || [];
  const visibleSlots = scheduleMode === 'today' ? todaySlots : timetableAll;

  const markedBatchesCount = batches.filter((b) => Number(b.today_marked_count || 0) > 0).length;
  const attendanceMarkedPct = batches.length > 0 ? Math.round((markedBatchesCount / batches.length) * 100) : 100;

  const quickActions = [
    {
      label: 'Mark Attendance',
      sub: `${markedBatchesCount}/${batches.length} batches done`,
      icon: CalendarCheck,
      grad: 'from-emerald-500 to-teal-600',
      to: '/attendance',
      show: canAttendance,
    },
    {
      label: 'AI Test Generator',
      sub: `${data?.onlineTests?.length || 0} active online tests`,
      icon: Brain,
      grad: 'from-violet-600 to-purple-600',
      to: '/ai-tests',
      show: canExams,
    },
    {
      label: 'Publish Exam Marks',
      sub: `${stats.pendingExamsCount || 0} pending publish`,
      icon: Award,
      grad: 'from-amber-500 to-orange-600',
      to: '/exams',
      show: canExams,
    },
    {
      label: 'Upload PDF Notes',
      sub: `${stats.notesCount || 0} shared with batches`,
      icon: FileUp,
      grad: 'from-blue-600 to-indigo-600',
      onClick: () => setUploadOpen(true),
      show: canManageAcademics,
    },
    {
      label: 'Student Doubt Chat',
      sub: `${stats.unreadChatCount || 0} unread messages`,
      icon: MessageSquare,
      grad: 'from-pink-500 to-rose-600',
      to: '/chat',
      show: true,
    },
    {
      label: 'Add Class Slot',
      sub: `${timetableAll.length} weekly slots`,
      icon: Calendar,
      grad: 'from-cyan-600 to-blue-600',
      onClick: () => setSlotOpen(true),
      show: canManageAcademics,
    },
  ].filter((q) => q.show);

  return (
    <div className="space-y-6">
      <PageHero
        badge={`Dedicated Faculty Workspace • ${data?.todayDay}`}
        icon={Sparkles}
        title="Welcome back,"
        highlight={user?.name}
        subtitle="Manage assigned batch attendance, publish exam marks, upload PDF study notes, check your timetable & chat live with students."
        pills={[
          { label: 'Batches', value: stats.assignedBatchesCount || 0, className: 'text-cyan-200' },
          { label: 'Weekly Slots', value: timetableAll.length, className: 'text-emerald-200' },
          { label: 'Pending Marks', value: stats.pendingExamsCount || 0, className: 'text-amber-200' },
        ]}
        actions={
          <>
            {canManageAcademics && (
              <Button variant="secondary" size="sm" onClick={() => setUploadOpen(true)} className="btn-shine shadow-md">
                <FileUp className="h-4 w-4 text-blue-600" /> Upload PDF Notes
              </Button>
            )}
            {canAttendance && (
              <Link to="/attendance">
                <Button size="sm" variant="emerald" className="shadow-md">
                  <CalendarCheck className="h-4 w-4" /> Mark Attendance
                </Button>
              </Link>
            )}
            <Link to="/chat">
              <Button size="sm" className="bg-slate-950/45 border-white/25 hover:bg-slate-950/65 backdrop-blur-xs">
                <MessageSquare className="h-4 w-4" /> Chat{' '}
                {stats.unreadChatCount > 0 ? `(${stats.unreadChatCount})` : ''}
              </Button>
            </Link>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => loadData(true)}
              disabled={refreshing}
              className="bg-white/12 text-white border-white/25 hover:bg-white/22 hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Sync
            </Button>
          </>
        }
        rightPanel={
          <div className="rounded-2xl bg-white/12 backdrop-blur-md border border-white/20 p-4 sm:p-5 shadow-xl space-y-3.5">
            <div className="flex items-center gap-3.5">
              <div className="relative h-14 w-14 shrink-0">
                <svg viewBox="0 0 36 36" className="h-14 w-14 -rotate-90">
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
                    strokeDashoffset={97.4 - (97.4 * Math.min(100, attendanceMarkedPct)) / 100}
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center text-[11px] font-extrabold text-white">
                  {attendanceMarkedPct}%
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-white/75">
                  Daily Register Progress
                </div>
                <div className="text-lg font-extrabold text-white truncate">
                  {markedBatchesCount} of {batches.length} Batches Marked
                </div>
                <div className="text-[11px] text-emerald-300 font-semibold">
                  Teaching {stats.totalStudentsCount || 0} active students
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-xl bg-black/20 border border-white/12 px-3 py-1.5">
                <span className="text-white/70">Study PDFs:</span>{' '}
                <strong className="text-cyan-200">{stats.notesCount || 0} shared</strong>
              </div>
              <div className="rounded-xl bg-black/20 border border-white/12 px-3 py-1.5">
                <span className="text-white/70">Unread Doubts:</span>{' '}
                <strong className="text-amber-300">{stats.unreadChatCount || 0}</strong>
              </div>
            </div>
          </div>
        }
      />

      {/* Aligned 5 KPI Cards with Sparklines & Subtexts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          title="Assigned Batches"
          value={<AnimatedNumber value={stats.assignedBatchesCount || 0} />}
          subtext={`${markedBatchesCount}/${batches.length} marked today`}
          icon={BookOpen}
          tone="blue"
          delayClass="stagger-1"
          onClick={() => navigate('/academics')}
          rightSlot={<MiniSparkline width={56} data={[1, 2, 2, 2, Math.max(2, stats.assignedBatchesCount || 2)]} color="#2563eb" />}
        />
        <StatCard
          title="Students Taught"
          value={<AnimatedNumber value={stats.totalStudentsCount || 0} />}
          subtext="Across active cohorts"
          icon={Users}
          tone="emerald"
          delayClass="stagger-2"
          onClick={canStudents ? () => navigate('/students') : undefined}
          rightSlot={<MiniSparkline width={56} data={[4, 6, 7, 8, Math.max(5, stats.totalStudentsCount || 9)]} color="#16a34a" />}
        />
        <StatCard
          title="Classes Today"
          value={<AnimatedNumber value={stats.classesTodayCount || 0} />}
          subtext={`${timetableAll.length} weekly slots (${data?.todayDay})`}
          icon={Calendar}
          tone="blue"
          delayClass="stagger-3"
          onClick={() => setScheduleMode((m) => (m === 'today' ? 'week' : 'today'))}
          rightSlot={<MiniSparkline width={56} data={[1, 2, 1, 2, Math.max(1, stats.classesTodayCount || 1)]} color="#4f46e5" />}
        />
        <StatCard
          title="Pending Exams"
          value={<AnimatedNumber value={stats.pendingExamsCount || 0} />}
          subtext="Marks / publish queue"
          icon={Award}
          tone="amber"
          delayClass="stagger-4"
          onClick={canExams ? () => navigate('/exams') : undefined}
          rightSlot={<MiniSparkline width={56} data={[2, 1, 2, 1, stats.pendingExamsCount || 0]} color="#d97706" />}
        />
        <StatCard
          title="Uploaded Notes"
          value={<AnimatedNumber value={stats.notesCount || 0} />}
          subtext={`${stats.unreadChatCount || 0} unread chat`}
          icon={FileUp}
          tone="purple"
          delayClass="stagger-5"
          onClick={canManageAcademics ? () => setUploadOpen(true) : undefined}
          rightSlot={<MiniSparkline width={56} data={[1, 2, 3, 3, Math.max(2, stats.notesCount || 4)]} color="#9333ea" />}
        />
      </div>

      {/* Quick Teaching Actions Strip */}
      {quickActions.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 animate-fade-up stagger-4">
          {quickActions.map((qa) => {
            const inner = (
              <>
                <div className="flex items-center justify-between">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${qa.grad} text-white shadow-sm transition-transform duration-200 group-hover:scale-110`}
                  >
                    <qa.icon className="h-4 w-4" />
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-blue-600 transition-colors" />
                </div>
                <div className="mt-2.5 text-xs font-extrabold text-slate-900 truncate">{qa.label}</div>
                <div className="text-[11px] text-slate-500 truncate mt-0.5">{qa.sub}</div>
              </>
            );
            const cls =
              'group text-left rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:border-blue-300 cursor-pointer';
            return qa.to ? (
              <Link key={qa.label} to={qa.to} className={cls}>
                {inner}
              </Link>
            ) : (
              <button key={qa.label} type="button" onClick={qa.onClick} className={cls}>
                {inner}
              </button>
            );
          })}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5">
        {/* My Teaching Timetable */}
        <Card className="lg:col-span-6 animate-fade-up stagger-5">
          <CardHeader className="border-b border-slate-100 pb-3 flex-wrap gap-2">
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <Calendar className="h-4 w-4" />
              </span>
              My Teaching Timetable
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setScheduleMode('today')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer transition-all ${
                    scheduleMode === 'today' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Today ({todaySlots.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleMode('week')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer transition-all ${
                    scheduleMode === 'week' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Full Week ({timetableAll.length})
                </button>
              </div>
              {canManageAcademics && (
                <Button size="xs" variant="outline" onClick={() => setSlotOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Add Slot
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs pt-2 max-h-80 overflow-y-auto">
            {visibleSlots.length ? (
              visibleSlots.map((slot) => {
                const isToday = slot.day_of_week === data?.todayDay;
                return (
                  <div
                    key={slot.id}
                    className="py-3 px-2 rounded-xl hover:bg-blue-50/40 transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Badge pulse={isToday} tone={isToday ? 'emerald' : 'blue'}>
                        {slot.day_of_week}
                      </Badge>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{slot.subject_name}</div>
                        <div className="text-slate-500 truncate">
                          {slot.batch_name} {slot.room_no ? `• ${slot.room_no}` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono font-semibold text-slate-700 shrink-0 flex items-center gap-1 rounded-lg bg-slate-100/80 px-2.5 py-1">
                      <Clock className="h-3 w-3 text-blue-600" />
                      {slot.start_time.slice(0, 5)} – {slot.end_time.slice(0, 5)}
                    </span>
                  </div>
                );
              })
            ) : (
              <EmptyState
                icon={Calendar}
                title={`No classes scheduled for ${scheduleMode === 'today' ? data?.todayDay : 'this week'}`}
                description={
                  scheduleMode === 'today' && timetableAll.length > 0
                    ? `You have ${timetableAll.length} classes scheduled on other weekdays.`
                    : 'Add your batch schedule slots cleanly to keep students notified.'
                }
                action={
                  scheduleMode === 'today' && timetableAll.length > 0 ? (
                    <Button size="xs" variant="secondary" onClick={() => setScheduleMode('week')}>
                      View Full Week ({timetableAll.length} Slots) <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  ) : (
                    canManageAcademics && (
                      <Button size="xs" onClick={() => setSlotOpen(true)}>
                        <Plus className="h-3.5 w-3.5" /> Add Class Slot
                      </Button>
                    )
                  )
                }
              />
            )}
          </CardContent>
        </Card>

        {/* Assigned Batches & Daily Attendance Status */}
        <Card className="lg:col-span-6 animate-fade-up stagger-5">
          <CardHeader className="border-b border-slate-100 pb-3">
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <CalendarCheck className="h-4 w-4" />
              </span>
              Assigned Batches &amp; Today&apos;s Attendance
            </CardTitle>
            {canAttendance && (
              <Link to="/attendance" className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1">
                Open Register <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </CardHeader>
          <CardContent className="space-y-3 text-xs pt-4">
            {batches.length ? (
              batches.map((b) => {
                const marked = Number(b.today_marked_count || 0) > 0;
                const presentCnt = Number(b.today_present_count || 0);
                const markedCnt = Number(b.today_marked_count || 0);
                const pct = markedCnt > 0 ? Math.round((presentCnt / markedCnt) * 100) : 0;
                return (
                  <div
                    key={b.id}
                    className="rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50/70 to-white p-3.5 hover:border-blue-300 hover:shadow-xs transition-all space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                          {b.name}
                          <Badge tone="blue">{b.student_count} Students</Badge>
                        </div>
                        <div className="text-slate-500 mt-0.5 text-[11px]">
                          {b.course_name} • {b.timing_label || 'Schedule TBD'}
                        </div>
                      </div>
                      <div>
                        {marked ? (
                          <Badge tone="emerald" pulse>
                            <CheckCircle2 className="h-3 w-3" /> {presentCnt}/{markedCnt} Present ({pct}%)
                          </Badge>
                        ) : (
                          canAttendance && (
                            <Link to="/attendance">
                              <Button size="xs" variant="emerald" className="btn-shine">
                                <CalendarCheck className="h-3.5 w-3.5" /> Mark Today
                              </Button>
                            </Link>
                          )
                        )}
                      </div>
                    </div>
                    {marked && (
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-700"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <EmptyState icon={BookOpen} title="No batches assigned yet" description="Contact your institute admin to link batches to your faculty account." />
            )}
          </CardContent>
        </Card>

        {/* Exams & Marks Publishing */}
        <Card className="lg:col-span-6 animate-fade-up stagger-6">
          <CardHeader className="border-b border-slate-100 pb-3">
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
                <Award className="h-4 w-4" />
              </span>
              Offline Exams &amp; Marks Publishing
            </CardTitle>
            {canExams && (
              <Link to="/exams" className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1">
                Manage All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs pt-2">
            {data?.exams?.length ? (
              data.exams.slice(0, 6).map((ex) => (
                <div key={ex.id} className="py-3 px-2 rounded-xl hover:bg-purple-50/30 transition-colors flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{ex.title}</div>
                    <div className="text-slate-500 mt-0.5">
                      {ex.batch_name || 'All Batches'} • {ex.entered_students || 0} marks entered
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone={ex.status === 'published' ? 'emerald' : 'amber'}>{ex.status.replace('_', ' ')}</Badge>
                    {canExams && (
                      <Link to="/exams">
                        <Button size="xs" variant="outline">{ex.status === 'published' ? 'View' : 'Publish'}</Button>
                      </Link>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <EmptyState icon={Award} title="No exams created yet" description="Schedule unit tests or mock exams for your assigned batches." />
            )}
          </CardContent>
        </Card>

        {/* Study Notes & PDF Uploads */}
        <Card className="lg:col-span-6 animate-fade-up stagger-6">
          <CardHeader className="border-b border-slate-100 pb-3">
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <FileText className="h-4 w-4" />
              </span>
              Uploaded Study Material &amp; PDFs
            </CardTitle>
            {canManageAcademics && (
              <Button size="xs" onClick={() => setUploadOpen(true)} className="btn-shine">
                <Plus className="h-3.5 w-3.5" /> Upload PDF
              </Button>
            )}
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs pt-2">
            {data?.studyMaterials?.length ? (
              data.studyMaterials.slice(0, 6).map((m) => (
                <div key={m.id} className="py-3 px-2 rounded-xl hover:bg-indigo-50/30 transition-colors flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{m.title}</div>
                    <div className="text-slate-500 truncate mt-0.5">
                      {m.subject_name || m.resource_type.replace('_', ' ')} • {m.batch_name || m.course_name || 'All Batches'}
                      {m.file_size ? ` • ${(m.file_size / 1024).toFixed(0)} KB` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {m.has_file && (
                      <Button
                        size="xs"
                        variant="secondary"
                        onClick={() =>
                          downloadProtectedFile(m.download_url, m.file_name || `${m.title}.pdf`).catch(() =>
                            toast('Failed to download PDF', 'error')
                          )
                        }
                      >
                        <Download className="h-3.5 w-3.5 text-blue-600" /> PDF
                      </Button>
                    )}
                    {canManageAcademics && (
                      <Button size="xs" variant="ghost" onClick={() => deleteNote(m.id)} title="Remove material">
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <EmptyState
                icon={FileUp}
                title="No PDF study notes uploaded yet"
                description="Share chapter notes, formula sheets, and PYQ PDFs directly with your batches."
              />
            )}
          </CardContent>
        </Card>

        {/* AI Online Tests Quick View */}
        {data?.onlineTests?.length > 0 && (
          <Card className="lg:col-span-12 animate-fade-up stagger-6">
            <CardHeader className="border-b border-slate-100 pb-3">
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                  <Brain className="h-4 w-4" />
                </span>
                Recent AI Online Tests
              </CardTitle>
              {canExams && (
                <Link to="/ai-tests" className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1">
                  Open AI Studio <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </CardHeader>
            <CardContent className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs pt-4">
              {data.onlineTests.map((t) => (
                <Link
                  key={t.id}
                  to="/ai-tests"
                  className="group rounded-2xl border border-slate-200/90 bg-slate-50/50 p-4 flex items-center justify-between gap-3 hover:bg-white hover:border-violet-300 hover:shadow-md transition-all hover:-translate-y-0.5"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate group-hover:text-violet-700 transition-colors">
                      {t.title}
                    </div>
                    <div className="text-slate-500 mt-1">
                      {t.subject} • {t.submission_count || 0} submissions
                    </div>
                  </div>
                  <Badge pulse={t.status === 'live'} tone={t.status === 'live' ? 'emerald' : 'blue'}>
                    {t.status}
                  </Badge>
                </Link>
              ))}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Upload PDF Study Notes Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Study Notes / PDF"
        subtitle="Shares notes instantly inside batch Student & Parent Portals"
        icon={FileUp}
        badge="Study Material"
      >
        <form onSubmit={uploadNotes} className="space-y-4">
          <Input
            label="Note Title *"
            placeholder="Chapter 4 - Electrostatics Formulas & PYQs"
            value={noteForm.title}
            onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
            required
          />
          <div className="grid sm:grid-cols-2 gap-3">
            <Input
              label="Subject"
              placeholder="Physics / Maths"
              value={noteForm.subject_name}
              onChange={(e) => setNoteForm({ ...noteForm, subject_name: e.target.value })}
            />
            <Select label="Target Batch" value={noteForm.batch_id} onChange={(e) => setNoteForm({ ...noteForm, batch_id: e.target.value })}>
              <option value="">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">PDF / Study Document *</label>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.webp"
              onChange={(e) => setNoteFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-xl file:border-0 file:bg-blue-50 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100 border border-slate-200 rounded-xl p-1.5 cursor-pointer"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={uploading} className="btn-shine">
              <FileUp className="h-4 w-4" /> {uploading ? 'Uploading...' : 'Upload & Share with Batch'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Timetable Slot Modal */}
      <Modal
        open={slotOpen}
        onClose={() => setSlotOpen(false)}
        title="Add Timetable Slot"
        subtitle="Schedule a recurring weekly lecture for your assigned batch"
        icon={Calendar}
        badge="Class Schedule"
      >
        <form onSubmit={addTimetableSlot} className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <Select label="Batch *" value={slotForm.batch_id} onChange={(e) => setSlotForm({ ...slotForm, batch_id: e.target.value })}>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
            <Select label="Day *" value={slotForm.day_of_week} onChange={(e) => setSlotForm({ ...slotForm, day_of_week: e.target.value })}>
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <option key={d} value={d}>{d}</option>)}
            </Select>
            <Input label="Subject *" value={slotForm.subject_name} onChange={(e) => setSlotForm({ ...slotForm, subject_name: e.target.value })} required />
            <Input label="Room No" value={slotForm.room_no} onChange={(e) => setSlotForm({ ...slotForm, room_no: e.target.value })} />
            <Input label="Start Time" type="time" value={slotForm.start_time} onChange={(e) => setSlotForm({ ...slotForm, start_time: e.target.value })} />
            <Input label="End Time" type="time" value={slotForm.end_time} onChange={(e) => setSlotForm({ ...slotForm, end_time: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={() => setSlotOpen(false)}>Cancel</Button>
            <Button type="submit" className="btn-shine">Save Slot</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
