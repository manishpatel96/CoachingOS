import React, { useEffect, useState } from 'react';
import { BookOpen, Plus, Calendar, ClipboardList, FileText, Library, Building2, Download, Trash2, Upload } from 'lucide-react';
import api, { downloadProtectedFile } from '../services/api';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../app/AuthContext';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Badge,
  Tabs,
  Modal,
  Input,
  Select,
  Textarea,
  PageHero,
  PageSkeleton,
  formatINR,
} from '../components/ui/Primitives';

export default function AcademicsPage() {
  const { toast } = useToast();
  const { user, hasPermission } = useAuth();
  const canManage = hasPermission('academics.manage');

  const [tab, setTab] = useState('batches');
  const [loading, setLoading] = useState(true);
  const [branches, setBranches] = useState([]);
  const [courses, setCourses] = useState([]);
  const [batches, setBatches] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [timetable, setTimetable] = useState([]);
  const [lessonPlans, setLessonPlans] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [library, setLibrary] = useState([]);

  const [modalType, setModalType] = useState(null);
  const [form, setForm] = useState({});
  const [libraryFile, setLibraryFile] = useState(null);
  const [onlyMyTimetable, setOnlyMyTimetable] = useState(false);

  const loadAll = async () => {
    try {
      const [bRes, cRes, btRes, tRes, ttRes, lpRes, asRes, lvRes, lbRes] = await Promise.all([
        api.get('/institute/branches'),
        api.get('/institute/courses'),
        api.get('/institute/batches'),
        api.get('/users/teachers'),
        api.get('/institute/timetable'),
        api.get('/institute/lesson-plans'),
        api.get('/institute/assignments'),
        api.get('/institute/leaves'),
        api.get('/institute/library'),
      ]);
      setBranches(bRes.data.data);
      setCourses(cRes.data.data);
      setBatches(btRes.data.data);
      setTeachers(tRes.data.data);
      setTimetable(ttRes.data.data);
      setLessonPlans(lpRes.data.data);
      setAssignments(asRes.data.data);
      setLeaves(lvRes.data.data);
      setLibrary(lbRes.data.data);
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load academics data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (modalType === 'library' && libraryFile) {
        const fd = new FormData();
        fd.append('file', libraryFile);
        fd.append('title', form.title || '');
        if (form.author) fd.append('author', form.author);
        if (form.subject_name) fd.append('subject_name', form.subject_name);
        if (form.course_id) fd.append('course_id', form.course_id);
        if (form.batch_id) fd.append('batch_id', form.batch_id);
        fd.append('resource_type', form.resource_type || 'pdf_notes');
        fd.append('total_copies', String(form.total_copies || 1));
        await api.post('/institute/library/upload', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        const endpointMap = {
          batch: '/institute/batches',
          course: '/institute/courses',
          branch: '/institute/branches',
          timetable: '/institute/timetable',
          lessonPlan: '/institute/lesson-plans',
          assignment: '/institute/assignments',
          library: '/institute/library',
          leave: '/institute/leaves',
        };
        await api.post(endpointMap[modalType], form);
      }
      toast('Saved cleanly!');
      setModalType(null);
      setForm({});
      setLibraryFile(null);
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Save failed', 'error');
    }
  };

  const toggleCourseStatus = async (course) => {
    const nextStatus = course.course_status === 'upcoming' ? 'ongoing' : 'upcoming';
    try {
      await api.patch(`/institute/courses/${course.id}`, { course_status: nextStatus });
      toast(`Course marked as ${nextStatus}`);
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Update failed', 'error');
    }
  };

  const deleteTimetableSlot = async (id) => {
    try {
      await api.delete(`/institute/timetable/${id}`);
      toast('Timetable slot removed');
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Delete failed', 'error');
    }
  };

  const deleteLibraryItem = async (id) => {
    try {
      await api.delete(`/institute/library/${id}`);
      toast('Study resource removed');
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Delete failed', 'error');
    }
  };

  const updateLessonStatus = async (id, status) => {
    try {
      await api.patch(`/institute/lesson-plans/${id}`, { status });
      toast(`Lesson plan marked ${status.replace('_', ' ')}`);
      loadAll();
    } catch {
      toast('Failed to update status', 'error');
    }
  };

  const handleLeaveAction = async (id, status) => {
    try {
      await api.patch(`/institute/leaves/${id}`, { status });
      toast(`Leave request ${status}`);
      loadAll();
    } catch {
      toast('Action failed', 'error');
    }
  };

  if (loading) return <PageSkeleton />;

  const accents = [
    'from-blue-500 to-indigo-600',
    'from-emerald-500 to-teal-600',
    'from-purple-500 to-violet-600',
    'from-amber-500 to-orange-500',
    'from-rose-500 to-pink-600',
    'from-cyan-500 to-blue-600',
  ];

  return (
    <div className="space-y-5">
      <PageHero
        badge="Courses, Batches & Study Material"
        icon={BookOpen}
        title="Classes, Courses"
        highlight="& Academics"
        subtitle="Manage branches, ongoing and upcoming courses, batches, class timetables, lesson plans, assignments, leave approvals & PDF library."
        pills={[
          { label: 'Courses', value: courses.length, className: 'text-cyan-200' },
          { label: 'Batches', value: batches.length, className: 'text-emerald-200' },
          { label: 'PDF Materials', value: library.length, className: 'text-amber-200' },
        ]}
        actions={
          canManage && (
            <>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setForm({ branch_id: branches[0]?.id, course_id: courses[0]?.id, max_capacity: 40 });
                  setModalType('batch');
                }}
              >
                <Plus className="h-3.5 w-3.5 text-blue-600" /> New Batch
              </Button>
              <Button
                size="sm"
                className="btn-shine shadow-lg"
                onClick={() => {
                  setForm({ duration_months: 12, default_fee: 35000 });
                  setModalType('course');
                }}
              >
                <Plus className="h-3.5 w-3.5" /> New Course
              </Button>
            </>
          )
        }
      />

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'batches', label: `Batches (${batches.length})`, icon: BookOpen },
          { key: 'courses', label: `Courses (${courses.length})`, icon: ClipboardList },
          { key: 'branches', label: 'Branches', icon: Building2 },
          { key: 'timetable', label: 'Timetable', icon: Calendar },
          { key: 'lessons', label: 'Lesson Plans', icon: FileText },
          { key: 'assignments', label: 'Assignments', icon: ClipboardList },
          { key: 'leaves', label: 'Leave Requests', icon: Calendar },
          { key: 'library', label: 'Library & Notes', icon: Library },
        ]}
      />

      {tab === 'batches' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {batches.map((b, i) => {
            const pct = Math.min(100, Math.round(((b.student_count || 0) / (b.max_capacity || 40)) * 100));
            return (
              <Card key={b.id} interactive className={`overflow-hidden animate-fade-up stagger-${(i % 6) + 1}`}>
                <div className={`h-1.5 w-full bg-gradient-to-r ${accents[i % accents.length]}`} />
                <div className="p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <Badge tone="blue">{b.code}</Badge>
                      <h3 className="mt-2 text-sm font-bold text-slate-900">{b.name}</h3>
                      <p className="text-xs text-slate-500">{b.course_name} • {b.branch_name}</p>
                    </div>
                    <Badge tone="emerald">{b.student_count} / {b.max_capacity}</Badge>
                  </div>
                  <div className="mt-3">
                    <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                      <span>Seat Occupancy</span>
                      <span className="font-semibold text-slate-700">{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full rounded-full bg-gradient-to-r ${accents[i % accents.length]}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-1 text-xs text-slate-600">
                    <div>Faculty: <span className="font-semibold text-slate-900">{b.teacher_name || 'Unassigned'}</span></div>
                    <div>Schedule: <span className="font-medium text-slate-800">{b.timing_label || 'TBD'}</span></div>
                    <div>Room: <span className="font-medium text-slate-800">{b.room_no || '-'}</span></div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {tab === 'courses' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {courses.map((c, i) => (
            <Card key={c.id} interactive className="overflow-hidden animate-fade-up">
              <div className={`h-1.5 w-full bg-gradient-to-r ${accents[(i + 2) % accents.length]}`} />
              <div className="p-5">
                <div className="flex justify-between items-start gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="indigo">{c.category || 'Course'}</Badge>
                    <Badge tone={c.course_status === 'upcoming' ? 'amber' : 'emerald'}>
                      {c.course_status || 'ongoing'}
                    </Badge>
                  </div>
                  <span className="text-sm font-extrabold text-blue-700">{formatINR(c.default_fee)}</span>
                </div>
                <h3 className="mt-2.5 text-sm font-bold text-slate-900">{c.name}</h3>
                <p className="text-xs text-slate-500 mt-1">{c.description}</p>
                {c.start_date && (
                  <p className="text-[11px] font-semibold text-amber-700 mt-1.5">
                    Starts: {new Date(c.start_date).toLocaleDateString('en-IN')}
                  </p>
                )}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span className="font-medium">{c.duration_months} months • {c.batch_count} batches</span>
                  {canManage && (
                    <button
                      onClick={() => toggleCourseStatus(c)}
                      className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      Mark {c.course_status === 'upcoming' ? 'Ongoing' : 'Upcoming'}
                    </button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === 'branches' && (
        <Card>
          <CardHeader>
            <CardTitle>Institute Branches</CardTitle>
            {canManage && (
              <Button size="xs" onClick={() => { setForm({ is_main: false }); setModalType('branch'); }}>
                <Plus className="h-3.5 w-3.5" /> Add Branch
              </Button>
            )}
          </CardHeader>
          <CardContent className="grid sm:grid-cols-2 gap-4">
            {branches.map((br) => (
              <div key={br.id} className="rounded-2xl border border-slate-200 p-4 text-xs space-y-1.5 card-interactive">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-900">{br.name}</span>
                  <Badge tone={br.is_main ? 'blue' : 'slate'}>{br.is_main ? 'Main Campus' : br.code}</Badge>
                </div>
                <p className="text-slate-500">{br.address}, {br.city}</p>
                <p className="text-slate-600">Phone: {br.phone}</p>
                <div className="pt-2 text-blue-700 font-semibold">
                  {br.batch_count} active batches • {br.student_count} active students
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'timetable' && (
        <Card>
          <CardHeader>
            <CardTitle>Weekly Batch Timetable</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyMyTimetable(!onlyMyTimetable)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  onlyMyTimetable ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {onlyMyTimetable ? 'Showing My Classes' : 'All Assigned Classes'}
              </button>
              {canManage && (
                <Button size="xs" onClick={() => { setForm({ batch_id: batches[0]?.id, day_of_week: 'Mon', start_time: '16:00', end_time: '17:30' }); setModalType('timetable'); }}>
                  <Plus className="h-3.5 w-3.5" /> Add Slot
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-2 pr-3">Day</th>
                    <th className="py-2 pr-3">Time</th>
                    <th className="py-2 pr-3">Batch</th>
                    <th className="py-2 pr-3">Subject</th>
                    <th className="py-2 pr-3">Faculty</th>
                    <th className="py-2 pr-3">Room</th>
                    {canManage && <th className="py-2 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(onlyMyTimetable ? timetable.filter((t) => Number(t.teacher_user_id) === Number(user?.id)) : timetable).map((t) => (
                    <tr key={t.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-2.5 pr-3"><Badge tone="blue">{t.day_of_week}</Badge></td>
                      <td className="py-2.5 pr-3 font-mono">{t.start_time.slice(0, 5)} – {t.end_time.slice(0, 5)}</td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">{t.batch_name}</td>
                      <td className="py-2.5 pr-3">{t.subject_name}</td>
                      <td className="py-2.5 pr-3">{t.teacher_name || 'Faculty'}</td>
                      <td className="py-2.5 pr-3">{t.room_no || '-'}</td>
                      {canManage && (
                        <td className="py-2.5 text-right">
                          <button onClick={() => deleteTimetableSlot(t.id)} className="text-rose-500 hover:text-rose-700 cursor-pointer" title="Remove slot">
                            <Trash2 className="h-3.5 w-3.5 inline" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {tab === 'lessons' && (
        <Card>
          <CardHeader>
            <CardTitle>Lesson Plans &amp; Syllabus Progress</CardTitle>
            {canManage && (
              <Button size="xs" onClick={() => { setForm({ batch_id: batches[0]?.id, plan_date: new Date().toISOString().slice(0, 10), status: 'planned' }); setModalType('lessonPlan'); }}>
                <Plus className="h-3.5 w-3.5" /> Add Lesson Plan
              </Button>
            )}
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs">
            {lessonPlans.map((lp) => (
              <div key={lp.id} className="py-3 px-2 rounded-xl hover:bg-slate-50 transition-colors flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">{lp.title}</div>
                  <div className="text-slate-500 mt-0.5">{lp.batch_name} • {lp.subject} ({lp.chapter}) • {lp.notes}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">{new Date(lp.plan_date).toLocaleDateString('en-IN')}</span>
                  {canManage ? (
                    <select
                      value={lp.status}
                      onChange={(e) => updateLessonStatus(lp.id, e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium capitalize cursor-pointer"
                    >
                      <option value="planned">Planned</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                  ) : (
                    <Badge tone={lp.status === 'completed' ? 'emerald' : 'amber'}>{lp.status.replace('_', ' ')}</Badge>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'assignments' && (
        <Card>
          <CardHeader>
            <CardTitle>Homework &amp; Assignments</CardTitle>
            {canManage && (
              <Button size="xs" onClick={() => { setForm({ batch_id: batches[0]?.id, due_date: new Date().toISOString().slice(0, 10), max_marks: 25 }); setModalType('assignment'); }}>
                <Plus className="h-3.5 w-3.5" /> Create Assignment
              </Button>
            )}
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs">
            {assignments.map((a) => (
              <div key={a.id} className="py-3 px-2 rounded-xl hover:bg-slate-50 transition-colors flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">{a.title}</div>
                  <div className="text-slate-500 mt-0.5">{a.batch_name} • {a.subject} • {a.description}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="blue">Due {new Date(a.due_date).toLocaleDateString('en-IN')}</Badge>
                  <Badge tone="slate">{a.max_marks} Marks</Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'leaves' && (
        <Card>
          <CardHeader>
            <CardTitle>Student &amp; Staff Leave Requests</CardTitle>
            <Button
              size="xs"
              onClick={() => {
                setForm({
                  requester_type: 'staff',
                  from_date: new Date().toISOString().slice(0, 10),
                  to_date: new Date().toISOString().slice(0, 10),
                });
                setModalType('leave');
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Request Leave
            </Button>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs">
            {leaves.map((lv) => (
              <div key={lv.id} className="py-3 px-2 rounded-xl hover:bg-slate-50 transition-colors flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900">{lv.requester_name} <Badge tone="slate">{lv.requester_type}</Badge></div>
                  <div className="text-slate-500 mt-0.5">
                    {new Date(lv.from_date).toLocaleDateString('en-IN')} to {new Date(lv.to_date).toLocaleDateString('en-IN')} • {lv.reason}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={lv.status === 'approved' ? 'emerald' : lv.status === 'rejected' ? 'rose' : 'amber'}>{lv.status}</Badge>
                  {canManage && lv.status === 'pending' && (
                    <>
                      <Button size="xs" variant="emerald" onClick={() => handleLeaveAction(lv.id, 'approved')}>Approve</Button>
                      <Button size="xs" variant="danger" onClick={() => handleLeaveAction(lv.id, 'rejected')}>Reject</Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'library' && (
        <Card>
          <CardHeader>
            <CardTitle>Study Material, PDF Notes &amp; Library</CardTitle>
            {canManage && (
              <Button size="xs" onClick={() => { setLibraryFile(null); setForm({ resource_type: 'pdf_notes', total_copies: 1, batch_id: batches[0]?.id || '', course_id: courses[0]?.id || '' }); setModalType('library'); }}>
                <Upload className="h-3.5 w-3.5" /> Upload PDF / Resource
              </Button>
            )}
          </CardHeader>
          <CardContent className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {library.map((item) => (
              <div key={item.id} className="rounded-2xl border border-slate-200 p-4 text-xs space-y-2 card-interactive flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center gap-2">
                    <Badge tone="indigo">{item.resource_type.replace('_', ' ')}</Badge>
                    {item.subject_name ? <Badge tone="blue">{item.subject_name}</Badge> : <span className="font-mono text-slate-400">{item.isbn_or_code}</span>}
                  </div>
                  <div className="font-bold text-slate-900 text-sm">{item.title}</div>
                  <div className="text-slate-500">By {item.uploaded_by_name || item.author || 'Faculty'} • {item.batch_name || item.course_name || 'All Batches'}</div>
                  {item.file_name && (
                    <div className="text-[11px] text-blue-700 font-medium truncate">
                      {item.file_name} {item.file_size ? `(${(item.file_size / 1024).toFixed(0)} KB)` : ''}
                    </div>
                  )}
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  {item.has_file ? (
                    <Button size="xs" variant="secondary" onClick={() => downloadProtectedFile(item.download_url, item.file_name || `${item.title}.pdf`)}>
                      <Download className="h-3.5 w-3.5" /> Download PDF
                    </Button>
                  ) : (
                    <span className="text-emerald-700 font-semibold">Available: {item.available_copies}/{item.total_copies}</span>
                  )}
                  {canManage && (
                    <Button size="xs" variant="outline" onClick={() => deleteLibraryItem(item.id)}>
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Modal open={Boolean(modalType)} onClose={() => setModalType(null)} title={`Create ${modalType || ''}`}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {modalType === 'batch' && (
            <div className="grid sm:grid-cols-2 gap-3">
              <Input label="Batch Name *" value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              <Input label="Batch Code *" value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
              <Select label="Branch *" value={form.branch_id || ''} onChange={(e) => setForm({ ...form, branch_id: e.target.value })}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
              <Select label="Course *" value={form.course_id || ''} onChange={(e) => setForm({ ...form, course_id: e.target.value })}>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <Select label="Lead Teacher" value={form.teacher_user_id || ''} onChange={(e) => setForm({ ...form, teacher_user_id: e.target.value })}>
                <option value="">Select Teacher</option>
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
              <Input label="Timing Label" placeholder="Mon-Sat 04:00 PM - 06:00 PM" value={form.timing_label || ''} onChange={(e) => setForm({ ...form, timing_label: e.target.value })} />
            </div>
          )}
          {modalType === 'course' && (
            <div className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <Input label="Course Name *" value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                <Input label="Course Code *" value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
                <Input label="Category" placeholder="JEE / NEET / Foundation" value={form.category || ''} onChange={(e) => setForm({ ...form, category: e.target.value })} />
                <Input label="Default Fee (INR) *" type="number" value={form.default_fee || ''} onChange={(e) => setForm({ ...form, default_fee: e.target.value })} required />
                <Select label="Course Status" value={form.course_status || 'ongoing'} onChange={(e) => setForm({ ...form, course_status: e.target.value })}>
                  <option value="ongoing">Ongoing Course</option>
                  <option value="upcoming">Upcoming Launch</option>
                  <option value="completed">Completed</option>
                </Select>
                <Input label="Start Date (for Upcoming)" type="date" value={form.start_date || ''} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
              </div>
              <Input label="Lead Instructors" placeholder="Ms. Ria Sharma, Mr. Arun Patel" value={form.instructor_names || ''} onChange={(e) => setForm({ ...form, instructor_names: e.target.value })} />
              <Textarea label="Course Highlights (comma-separated)" placeholder="Daily DPPs, Weekly AI CBT Test, PDF Notes" value={form.highlights || ''} onChange={(e) => setForm({ ...form, highlights: e.target.value })} />
            </div>
          )}
          {modalType === 'branch' && (
            <div className="grid sm:grid-cols-2 gap-3">
              <Input label="Branch Name *" value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              <Input label="Code *" value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
              <Input label="City" value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              <Input label="Phone" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          )}
          {modalType === 'timetable' && (
            <div className="grid sm:grid-cols-2 gap-3">
              <Select label="Batch" value={form.batch_id || ''} onChange={(e) => setForm({ ...form, batch_id: e.target.value })}>
                {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
              <Select label="Day" value={form.day_of_week || 'Mon'} onChange={(e) => setForm({ ...form, day_of_week: e.target.value })}>
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <option key={d} value={d}>{d}</option>)}
              </Select>
              <Input label="Subject *" value={form.subject_name || ''} onChange={(e) => setForm({ ...form, subject_name: e.target.value })} required />
              <Input label="Room No" value={form.room_no || ''} onChange={(e) => setForm({ ...form, room_no: e.target.value })} />
              <Input label="Start Time" type="time" value={form.start_time || '16:00'} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
              <Input label="End Time" type="time" value={form.end_time || '17:30'} onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
            </div>
          )}
          {modalType === 'lessonPlan' && (
            <div className="space-y-3">
              <Select label="Batch" value={form.batch_id || ''} onChange={(e) => setForm({ ...form, batch_id: e.target.value })}>
                {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
              <Input label="Topic Title *" value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              <div className="grid sm:grid-cols-2 gap-3">
                <Input label="Subject *" value={form.subject || ''} onChange={(e) => setForm({ ...form, subject: e.target.value })} required />
                <Input label="Date *" type="date" value={form.plan_date || ''} onChange={(e) => setForm({ ...form, plan_date: e.target.value })} required />
              </div>
              <Textarea label="Notes" value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
          )}
          {modalType === 'assignment' && (
            <div className="space-y-3">
              <Select label="Batch" value={form.batch_id || ''} onChange={(e) => setForm({ ...form, batch_id: e.target.value })}>
                {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
              <Input label="Assignment Title *" value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              <div className="grid sm:grid-cols-3 gap-3">
                <Input label="Subject *" value={form.subject || ''} onChange={(e) => setForm({ ...form, subject: e.target.value })} required />
                <Input label="Due Date *" type="date" value={form.due_date || ''} onChange={(e) => setForm({ ...form, due_date: e.target.value })} required />
                <Input label="Max Marks" type="number" value={form.max_marks || 25} onChange={(e) => setForm({ ...form, max_marks: e.target.value })} />
              </div>
              <Textarea label="Instructions" value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
          )}
          {modalType === 'library' && (
            <div className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <Input label="Title *" value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
                <Input label="Subject Name" placeholder="Physics / Mathematics" value={form.subject_name || ''} onChange={(e) => setForm({ ...form, subject_name: e.target.value })} />
                <Select label="Type" value={form.resource_type || 'pdf_notes'} onChange={(e) => setForm({ ...form, resource_type: e.target.value })}>
                  <option value="pdf_notes">PDF Notes</option>
                  <option value="test_paper">Test Paper</option>
                  <option value="book">Book</option>
                  <option value="video">Video Lecture</option>
                </Select>
                <Select label="Target Batch" value={form.batch_id || ''} onChange={(e) => setForm({ ...form, batch_id: e.target.value })}>
                  <option value="">All Batches</option>
                  {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
                <Select label="Course (Optional)" value={form.course_id || ''} onChange={(e) => setForm({ ...form, course_id: e.target.value })}>
                  <option value="">All Courses</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
                <Input label="Author / Faculty" value={form.author || ''} onChange={(e) => setForm({ ...form, author: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Upload PDF / Document (up to 15 MB)</label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setLibraryFile(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-xl file:border-0 file:bg-blue-50 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100 border border-slate-200 rounded-xl p-1.5"
                />
              </div>
            </div>
          )}
          {modalType === 'leave' && (
            <div className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <Input label="Requester Name *" value={form.requester_name || ''} onChange={(e) => setForm({ ...form, requester_name: e.target.value })} placeholder="Leave blank to use your name" />
                <Select label="Type" value={form.requester_type || 'staff'} onChange={(e) => setForm({ ...form, requester_type: e.target.value })}>
                  <option value="staff">Staff</option>
                  <option value="student">Student</option>
                </Select>
                <Input label="From Date *" type="date" value={form.from_date || ''} onChange={(e) => setForm({ ...form, from_date: e.target.value })} required />
                <Input label="To Date *" type="date" value={form.to_date || ''} onChange={(e) => setForm({ ...form, to_date: e.target.value })} required />
              </div>
              <Textarea label="Reason *" value={form.reason || ''} onChange={(e) => setForm({ ...form, reason: e.target.value })} required />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalType(null)}>Cancel</Button>
            <Button type="submit">Save</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
