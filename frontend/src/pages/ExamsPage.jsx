import React, { useEffect, useState } from 'react';
import { Award, Plus, Download, CheckCircle2, ClipboardEdit, Trophy } from 'lucide-react';
import api, { downloadProtectedFile } from '../services/api';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../app/AuthContext';
import { Button, Card, CardContent, CardHeader, CardTitle, Badge, Modal, Input, Select, PageHero } from '../components/ui/Primitives';

export default function ExamsPage() {
  const { toast } = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('exams.manage');

  const [exams, setExams] = useState([]);
  const [batches, setBatches] = useState([]);
  const [selectedExam, setSelectedExam] = useState(null);
  const [results, setResults] = useState([]);
  const [marksEditor, setMarksEditor] = useState(null);
  const [marksGrid, setMarksGrid] = useState({});
  const [createOpen, setCreateOpen] = useState(false);

  const [form, setForm] = useState({
    title: '',
    batch_id: '',
    exam_type: 'unit_test',
    exam_date: new Date().toISOString().slice(0, 10),
    subjectsText: 'Mathematics:100:35, Science:100:35',
  });

  const loadExams = async () => {
    try {
      const [eRes, bRes] = await Promise.all([api.get('/exams'), api.get('/institute/batches')]);
      const list = eRes.data.data || [];
      setExams(list);
      setBatches(bRes.data.data || []);
      if (list[0] && !selectedExam) loadResults(list[0]);
    } catch {
      toast('Failed to load exams', 'error');
    }
  };

  useEffect(() => {
    loadExams();
  }, []);

  const loadResults = async (exam) => {
    setSelectedExam(exam);
    try {
      const res = await api.get(`/exams/${exam.id}/results`);
      setResults(res.data.data.results || []);
    } catch {
      setResults([]);
    }
  };

  const openMarksEditor = async (exam) => {
    try {
      const res = await api.get(`/exams/${exam.id}/marks`);
      const d = res.data.data;
      const grid = {};
      for (const m of d.marks || []) grid[`${m.student_id}-${m.exam_subject_id}`] = m.marks_obtained;
      setMarksGrid(grid);
      setMarksEditor(d);
    } catch {
      toast('Failed to open marks editor', 'error');
    }
  };

  const saveMarks = async () => {
    const entries = [];
    for (const st of marksEditor.students) {
      for (const sub of marksEditor.subjects) {
        const val = marksGrid[`${st.id}-${sub.id}`];
        if (val !== undefined && val !== '') {
          entries.push({ student_id: st.id, exam_subject_id: sub.id, marks_obtained: Number(val), is_absent: false });
        }
      }
    }
    try {
      await api.post(`/exams/${marksEditor.exam.id}/marks`, { entries });
      toast(`Saved ${entries.length} marks entries!`);
      setMarksEditor(null);
      loadExams();
    } catch (err) {
      toast(err.response?.data?.message || 'Save failed', 'error');
    }
  };

  const publishResults = async (examId) => {
    try {
      const res = await api.post(`/exams/${examId}/publish`);
      toast(`Published ranks for ${res.data.data.publishedStudents} students!`);
      loadExams();
      if (selectedExam?.id === examId) loadResults(selectedExam);
    } catch (err) {
      toast(err.response?.data?.message || 'Publish failed', 'error');
    }
  };

  const createExam = async (e) => {
    e.preventDefault();
    const subjects = form.subjectsText
      .split(',')
      .map((item) => {
        const [name, max, pass] = item.trim().split(':');
        return { subject_name: name?.trim() || 'Subject', max_marks: Number(max || 100), passing_marks: Number(pass || 35) };
      })
      .filter((s) => s.subject_name);

    try {
      await api.post('/exams', { title: form.title, batch_id: form.batch_id || null, exam_type: form.exam_type, exam_date: form.exam_date, subjects });
      toast('Exam created!');
      setCreateOpen(false);
      loadExams();
    } catch (err) {
      toast(err.response?.data?.message || 'Creation failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <PageHero
        badge="Offline Examination & Rank Engine"
        icon={Award}
        title="Examinations,"
        highlight="Marks & Rank Cards"
        subtitle="Schedule multi-subject exams, enter student marks rapidly, auto-calculate toppers and grades, and download Rank Card PDFs."
        pills={[
          { label: 'Exams', value: exams.length, className: 'text-cyan-200' },
          { label: 'Published', value: exams.filter((e) => e.status === 'published').length, className: 'text-emerald-200' },
          { label: 'Ranked Students', value: results.length, className: 'text-amber-200' },
        ]}
        actions={
          canManage && (
            <Button
              size="sm"
              className="btn-shine shadow-lg"
              onClick={() => {
                setForm({ ...form, batch_id: batches[0]?.id || '' });
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Create Exam
            </Button>
          )
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-3">
          {exams.map((ex) => (
            <Card
              key={ex.id}
              interactive
              onClick={() => loadResults(ex)}
              className={`p-4 transition-all ${
                selectedExam?.id === ex.id ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/20' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{ex.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{ex.batch_name || 'All Batches'} • {new Date(ex.exam_date).toLocaleDateString('en-IN')}</p>
                </div>
                <Badge pulse={ex.status === 'published'} tone={ex.status === 'published' ? 'emerald' : 'amber'}>
                  {ex.status.replace('_', ' ')}
                </Badge>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {ex.subjects?.map((s) => (
                  <span key={s.id} className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
                    {s.subject_name} ({s.max_marks})
                  </span>
                ))}
              </div>
              {canManage && (
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex gap-2">
                  <Button size="xs" variant="secondary" onClick={(ev) => { ev.stopPropagation(); openMarksEditor(ex); }}>
                    <ClipboardEdit className="h-3.5 w-3.5" /> Enter Marks
                  </Button>
                  <Button size="xs" variant="emerald" onClick={(ev) => { ev.stopPropagation(); publishResults(ex.id); }}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Calculate Ranks &amp; Publish
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>

        <div className="lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-500" />
                {selectedExam ? `${selectedExam.title} — Rank Leaderboard` : 'Select an Exam'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {results.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-500">
                        <th className="py-2 pr-3">Rank</th>
                        <th className="py-2 pr-3">Student</th>
                        <th className="py-2 pr-3">Marks</th>
                        <th className="py-2 pr-3">% / Grade</th>
                        <th className="py-2 pr-3">Result</th>
                        <th className="py-2 text-right">Rank Card</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {results.map((r) => {
                        const rankTone =
                          r.rank_in_exam === 1
                            ? 'bg-gradient-to-br from-amber-400 to-yellow-500 text-white shadow-sm'
                            : r.rank_in_exam === 2
                            ? 'bg-gradient-to-br from-slate-300 to-slate-400 text-white'
                            : r.rank_in_exam === 3
                            ? 'bg-gradient-to-br from-orange-400 to-amber-600 text-white'
                            : 'bg-blue-50 text-blue-700';
                        return (
                          <tr key={r.id} className="hover:bg-blue-50/40 transition-colors">
                            <td className="py-2.5 pr-3">
                              <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full font-extrabold text-[11px] ${rankTone}`}>
                                #{r.rank_in_exam}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="font-bold text-slate-900">{r.student_name}</div>
                              <div className="text-[11px] text-slate-500">{r.enrollment_id}</div>
                            </td>
                            <td className="py-2.5 pr-3 font-semibold">{r.total_marks} / {r.max_total_marks}</td>
                            <td className="py-2.5 pr-3 font-medium">{r.percentage}% ({r.grade})</td>
                            <td className="py-2.5 pr-3"><Badge tone={r.result_status === 'pass' ? 'emerald' : 'rose'}>{r.result_status}</Badge></td>
                            <td className="py-2.5 text-right">
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() =>
                                  downloadProtectedFile(`/exams/${r.exam_id}/students/${r.student_id}/rank-card.pdf`, `RankCard-${r.enrollment_id}.pdf`).catch(
                                    () => toast('Failed to download Rank Card PDF', 'error')
                                  )
                                }
                              >
                                <Download className="h-3.5 w-3.5" /> PDF
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-400">
                  No published results yet. Enter marks and click &ldquo;Calculate Ranks &amp; Publish&rdquo;.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New Exam" icon={Award} badge="Exam Scheduler">
        <form onSubmit={createExam} className="space-y-4">
          <Input label="Exam Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <div className="grid sm:grid-cols-3 gap-3">
            <Select label="Batch" value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })}>
              <option value="">All Batches</option>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
            <Select label="Type" value={form.exam_type} onChange={(e) => setForm({ ...form, exam_type: e.target.value })}>
              <option value="unit_test">Unit Test</option>
              <option value="mid_term">Mid Term</option>
              <option value="final">Final Exam</option>
              <option value="mock_test">Mock Test</option>
              <option value="weekly_test">Weekly Test</option>
            </Select>
            <Input label="Exam Date *" type="date" value={form.exam_date} onChange={(e) => setForm({ ...form, exam_date: e.target.value })} required />
          </div>
          <Input label="Subjects (Name:Max:Pass comma-separated)" value={form.subjectsText} onChange={(e) => setForm({ ...form, subjectsText: e.target.value })} required />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Create Exam</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(marksEditor)} onClose={() => setMarksEditor(null)} title={`Marks Entry: ${marksEditor?.exam?.title || ''}`} size="xl" icon={ClipboardEdit} badge="Score Sheet">
        {marksEditor && (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-2 pr-3">Student</th>
                    {marksEditor.subjects.map((sub) => <th key={sub.id} className="py-2 pr-3">{sub.subject_name} (/{sub.max_marks})</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {marksEditor.students.map((st) => (
                    <tr key={st.id}>
                      <td className="py-2 pr-3 font-semibold text-slate-900">{st.name} <span className="text-slate-400">({st.enrollment_id})</span></td>
                      {marksEditor.subjects.map((sub) => (
                        <td key={sub.id} className="py-2 pr-3">
                          <input
                            type="number"
                            min="0"
                            max={sub.max_marks}
                            value={marksGrid[`${st.id}-${sub.id}`] ?? ''}
                            onChange={(e) => setMarksGrid((prev) => ({ ...prev, [`${st.id}-${sub.id}`]: e.target.value }))}
                            className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setMarksEditor(null)}>Cancel</Button>
              <Button onClick={saveMarks}>Save Marks</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
