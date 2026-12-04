import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Brain,
  Sparkles,
  FileCheck2,
  ShieldAlert,
  Plus,
  Play,
  Download,
  Send,
  Trash2,
  CheckCircle2,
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
  Badge,
  Tabs,
  Modal,
  Input,
  Select,
  Textarea,
  PageSkeleton,
} from '../components/ui/Primitives';

export default function AiTestsPage() {
  const { toast } = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('exams.manage');

  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('tests');
  const [tests, setTests] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [batches, setBatches] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);

  // AI Generator State
  const [aiForm, setAiForm] = useState({
    subject: 'Mathematics',
    topic: 'Quadratic Equations & Roots',
    difficulty: 'medium',
    count: 5,
    marks: 4,
    negative_marks: 1,
    custom_prompt: '',
  });
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiResults, setAiResults] = useState([]);
  const [aiProvider, setAiProvider] = useState('');

  // Create Test Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [testForm, setTestForm] = useState({
    title: '',
    subject: 'Mathematics',
    batch_id: '',
    duration_minutes: 20,
    passing_marks: 8,
    negative_marking_enabled: true,
    protect_answer_key: true,
    copy_protection_enabled: true,
    tab_switch_limit: 5,
    auto_whatsapp_result: true,
  });

  // Manual Question Modal
  const [qModalOpen, setQModalOpen] = useState(false);
  const [qForm, setQForm] = useState({
    subject: 'Mathematics',
    topic: '',
    difficulty: 'medium',
    question_text: '',
    option_a: '',
    option_b: '',
    option_c: '',
    option_d: '',
    correct_option: 'A',
    explanation: '',
    marks: 4,
    negative_marks: 1,
  });

  // Proctoring & Leaderboard State
  const [activeAnalyticsTestId, setActiveAnalyticsTestId] = useState('');
  const [analytics, setAnalytics] = useState(null);

  const loadAll = async () => {
    try {
      const [tRes, qRes, bRes] = await Promise.all([
        api.get('/tests'),
        api.get('/tests/questions'),
        api.get('/institute/batches'),
      ]);
      const tList = tRes.data.data || [];
      setTests(tList);
      setQuestions(qRes.data.data || []);
      setBatches(bRes.data.data || []);
      if (tList.length > 0 && !activeAnalyticsTestId) {
        const defaultT = tList.find((t) => t.attempt_count > 0) || tList[0];
        setActiveAnalyticsTestId(String(defaultT.id));
        loadAnalytics(defaultT.id);
      }
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load AI Test Studio', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadAnalytics = async (testId) => {
    if (!testId) return;
    try {
      const res = await api.get(`/tests/${testId}/analytics`);
      setAnalytics(res.data.data);
    } catch {
      setAnalytics(null);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleGenerateAi = async (e) => {
    e.preventDefault();
    setAiGenerating(true);
    try {
      const res = await api.post('/tests/ai-generate', { ...aiForm, auto_save: true });
      setAiResults(res.data.data.questions || []);
      setAiProvider(res.data.data.provider);
      toast(`Generated & saved ${res.data.data.questions.length} MCQs to Question Bank!`);
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'AI generation failed', 'error');
    } finally {
      setAiGenerating(false);
    }
  };

  const handleCreateTest = async (e) => {
    e.preventDefault();
    if (!selectedIds.length) {
      toast('Select at least 1 question from Question Bank first', 'error');
      return;
    }
    try {
      await api.post('/tests', {
        ...testForm,
        batch_id: testForm.batch_id || null,
        question_ids: selectedIds,
      });
      toast('Online AI Test created & published!');
      setCreateOpen(false);
      setSelectedIds([]);
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to create test', 'error');
    }
  };

  const toggleSelectQuestion = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const saveManualQuestion = async (e) => {
    e.preventDefault();
    try {
      await api.post('/tests/questions', qForm);
      toast('Question added to bank!');
      setQModalOpen(false);
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Save failed', 'error');
    }
  };

  const deleteQuestion = async (id) => {
    await api.delete(`/tests/questions/${id}`);
    toast('Question removed');
    loadAll();
  };

  const updateTestStatus = async (id, status) => {
    await api.patch(`/tests/${id}/status`, { status });
    toast(`Test status updated to ${status}`);
    loadAll();
  };

  const resetAttempt = async (attemptId) => {
    await api.delete(`/tests/attempts/${attemptId}`);
    toast('Student attempt reset cleanly');
    loadAnalytics(activeAnalyticsTestId);
    loadAll();
  };

  const dispatchBulkWhatsapp = async (testId) => {
    try {
      const res = await api.post(`/tests/${testId}/send-whatsapp`);
      toast(`Dispatched ${res.data.data.dispatched} parent WhatsApp test reports!`);
      loadAnalytics(testId);
    } catch {
      toast('Dispatch failed', 'error');
    }
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-gradient-to-r from-violet-700 via-indigo-700 to-blue-700 p-6 text-white shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-semibold mb-2">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" /> AI-Powered Online Test SaaS Studio
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight flex items-center gap-2">
            <Brain className="h-6 w-6" /> AI Question Generator &amp; Online Exam Engine
          </h1>
          <p className="text-xs text-indigo-100 mt-0.5">
            Generate MCQs with AI, enforce copy &amp; tab-switch anti-cheating, auto-rank students, and send WhatsApp results to parents
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setTab('ai')}>
              <Sparkles className="h-4 w-4 text-violet-600" /> AI MCQ Studio
            </Button>
            <Button
              size="sm"
              className="bg-white/20 hover:bg-white/30 border-white/25"
              onClick={() => {
                if (!selectedIds.length && questions.length) {
                  setSelectedIds(questions.slice(0, 5).map((q) => q.id));
                }
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Create Online Test
            </Button>
          </div>
        )}
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'tests', label: `Online Tests (${tests.length})`, icon: FileCheck2 },
          { key: 'ai', label: 'AI Question Generator', icon: Sparkles },
          { key: 'bank', label: `MCQ Question Bank (${questions.length})`, icon: Brain },
          { key: 'proctoring', label: 'Proctoring, Ranks & WhatsApp', icon: ShieldAlert },
        ]}
      />

      {tab === 'tests' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tests.map((t) => (
            <Card key={t.id} interactive className="overflow-hidden">
              <div
                className={`h-1.5 w-full ${
                  t.status === 'live'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                    : 'bg-gradient-to-r from-blue-600 to-indigo-600'
                }`}
              />
              <div className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge pulse={t.status === 'live'} tone={t.status === 'live' ? 'emerald' : t.status === 'completed' ? 'blue' : 'amber'}>
                      {t.status}
                    </Badge>
                    <h3 className="mt-2 text-sm font-bold text-slate-900">{t.title}</h3>
                    <p className="text-xs text-slate-500">{t.subject} • {t.batch_name || 'All Batches'}</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-100 p-2.5 text-center text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{t.question_count}</div>
                    <div className="text-[10px] text-slate-500">Questions</div>
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">{t.duration_minutes}m</div>
                    <div className="text-[10px] text-slate-500">Timer</div>
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">{t.attempt_count}</div>
                    <div className="text-[10px] text-slate-500">Attempts</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  {t.copy_protection_enabled ? <Badge tone="indigo">Copy Protected</Badge> : null}
                  {t.protect_answer_key ? <Badge tone="purple">Key Locked</Badge> : null}
                  {t.auto_whatsapp_result ? <Badge tone="emerald">Auto WhatsApp</Badge> : null}
                </div>

                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <Link to={`/take-test/${t.id}`}>
                    <Button size="xs">
                      <Play className="h-3.5 w-3.5" /> {t.status === 'live' ? 'Launch Exam Runner' : 'Preview Test'}
                    </Button>
                  </Link>
                  <div className="flex gap-1.5">
                    {canManage && t.status !== 'live' && (
                      <Button size="xs" variant="emerald" onClick={() => updateTestStatus(t.id, 'live')}>
                        Go Live
                      </Button>
                    )}
                    {canManage && t.status === 'live' && (
                      <Button size="xs" variant="outline" onClick={() => updateTestStatus(t.id, 'completed')}>
                        Complete
                      </Button>
                    )}
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => {
                        setActiveAnalyticsTestId(String(t.id));
                        loadAnalytics(t.id);
                        setTab('proctoring');
                      }}
                    >
                      Monitor
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === 'ai' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-violet-600" /> Generate AI MCQs (Gemini Studio)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleGenerateAi} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <Select label="Subject" value={aiForm.subject} onChange={(e) => setAiForm({ ...aiForm, subject: e.target.value })}>
                    <option value="Mathematics">Mathematics</option>
                    <option value="Physics">Physics</option>
                    <option value="Chemistry">Chemistry</option>
                    <option value="Biology">Biology</option>
                    <option value="English">English</option>
                  </Select>
                  <Select label="Difficulty" value={aiForm.difficulty} onChange={(e) => setAiForm({ ...aiForm, difficulty: e.target.value })}>
                    <option value="easy">Easy (Foundation)</option>
                    <option value="medium">Medium (Board / JEE Main)</option>
                    <option value="hard">Hard (JEE Adv / NEET)</option>
                  </Select>
                </div>
                <Input label="Topic / Chapter *" value={aiForm.topic} onChange={(e) => setAiForm({ ...aiForm, topic: e.target.value })} required />
                <div className="grid grid-cols-3 gap-3">
                  <Input label="Count" type="number" min="1" max="20" value={aiForm.count} onChange={(e) => setAiForm({ ...aiForm, count: e.target.value })} />
                  <Input label="+Marks" type="number" value={aiForm.marks} onChange={(e) => setAiForm({ ...aiForm, marks: e.target.value })} />
                  <Input label="-Negative" type="number" value={aiForm.negative_marks} onChange={(e) => setAiForm({ ...aiForm, negative_marks: e.target.value })} />
                </div>
                <Textarea label="Custom Instructions (optional)" rows={2} placeholder="e.g. Focus on numerical word problems and NCERT assertions..." value={aiForm.custom_prompt} onChange={(e) => setAiForm({ ...aiForm, custom_prompt: e.target.value })} />
                <Button type="submit" disabled={aiGenerating} className="w-full">
                  <Sparkles className="h-4 w-4" />
                  {aiGenerating ? 'Generating Questions...' : 'Generate MCQs & Save to Bank'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Generated AI Questions Preview</CardTitle>
              {aiResults.length > 0 && (
                <div className="flex items-center gap-2">
                  <Badge tone="purple">{aiProvider}</Badge>
                  <Button
                    size="xs"
                    onClick={() => {
                      setSelectedIds(aiResults.map((q) => q.id));
                      setTestForm((prev) => ({ ...prev, title: `${aiForm.subject}: ${aiForm.topic} AI Test`, subject: aiForm.subject }));
                      setCreateOpen(true);
                    }}
                  >
                    Create Test from These ({aiResults.length})
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-3 max-h-[540px] overflow-y-auto">
              {aiResults.length ? (
                aiResults.map((q, idx) => (
                  <div key={q.id || idx} className="rounded-2xl border border-slate-200 p-4 text-xs space-y-2 bg-slate-50/50">
                    <div className="flex justify-between">
                      <span className="font-bold text-slate-900">Q{idx + 1}. {q.question_text}</span>
                      <Badge tone="emerald">Key: {q.correct_option}</Badge>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-1.5 text-slate-700">
                      <div className={q.correct_option === 'A' ? 'font-bold text-emerald-700' : ''}>A) {q.option_a}</div>
                      <div className={q.correct_option === 'B' ? 'font-bold text-emerald-700' : ''}>B) {q.option_b}</div>
                      <div className={q.correct_option === 'C' ? 'font-bold text-emerald-700' : ''}>C) {q.option_c}</div>
                      <div className={q.correct_option === 'D' ? 'font-bold text-emerald-700' : ''}>D) {q.option_d}</div>
                    </div>
                    {q.explanation && <div className="text-[11px] text-blue-700 bg-blue-50 rounded-lg px-2.5 py-1.5">Explanation: {q.explanation}</div>}
                  </div>
                ))
              ) : (
                <div className="py-16 text-center text-xs text-slate-400">
                  Choose a subject &amp; topic and click &ldquo;Generate MCQs &amp; Save to Bank&rdquo;.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'bank' && (
        <Card>
          <CardHeader>
            <CardTitle>MCQ Question Bank ({selectedIds.length} selected for new test)</CardTitle>
            <div className="flex gap-2">
              {selectedIds.length > 0 && canManage && (
                <Button size="xs" onClick={() => setCreateOpen(true)}>
                  Build Test ({selectedIds.length})
                </Button>
              )}
              {canManage && (
                <Button size="xs" variant="secondary" onClick={() => setQModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Add Manual MCQ
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs">
            {questions.map((q) => {
              const checked = selectedIds.includes(q.id);
              return (
                <div key={q.id} className="py-3 flex items-start justify-between gap-3 hover:bg-blue-50/30 px-2 rounded-xl transition-colors">
                  <label className="flex items-start gap-3 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelectQuestion(q.id)}
                      className="mt-1 rounded border-slate-300"
                    />
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="blue">{q.subject}</Badge>
                        <Badge tone="slate">{q.topic}</Badge>
                        <Badge tone={q.source === 'ai_generated' ? 'purple' : 'emerald'}>{q.source.replace('_', ' ')}</Badge>
                        <span className="text-[11px] text-slate-400">+{q.marks} / -{q.negative_marks}</span>
                      </div>
                      <div className="font-semibold text-slate-900">{q.question_text}</div>
                      <div className="text-[11px] text-slate-500">
                        A: {q.option_a} | B: {q.option_b} | C: {q.option_c} | D: {q.option_d} • <strong className="text-emerald-700">Key: {q.correct_option}</strong>
                      </div>
                    </div>
                  </label>
                  {canManage && (
                    <button onClick={() => deleteQuestion(q.id)} className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {tab === 'proctoring' && (
        <div className="space-y-5">
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <Select
              value={activeAnalyticsTestId}
              onChange={(e) => {
                setActiveAnalyticsTestId(e.target.value);
                loadAnalytics(e.target.value);
              }}
              className="w-80"
            >
              {tests.map((t) => <option key={t.id} value={t.id}>{t.title} ({t.attempt_count} attempts)</option>)}
            </Select>
            {activeAnalyticsTestId && canManage && (
              <Button size="sm" variant="emerald" onClick={() => dispatchBulkWhatsapp(activeAnalyticsTestId)}>
                <Send className="h-4 w-4" /> Send All Results to Parents via WhatsApp
              </Button>
            )}
          </Card>

          <div className="grid lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7">
              <CardHeader><CardTitle>Student Results, Ranks &amp; Anti-Cheat Trust Score</CardTitle></CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-500">
                        <th className="py-2 pr-2">Rank</th>
                        <th className="py-2 pr-2">Student</th>
                        <th className="py-2 pr-2">Score</th>
                        <th className="py-2 pr-2">Tab Switches</th>
                        <th className="py-2 pr-2">WhatsApp</th>
                        <th className="py-2 text-right">Marksheet</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analytics?.attempts?.map((a) => (
                        <tr key={a.id} className="hover:bg-blue-50/30 transition-colors">
                          <td className="py-2.5 pr-2 font-extrabold text-blue-700">#{a.rank_in_test || '-'}</td>
                          <td className="py-2.5 pr-2">
                            <div className="font-bold text-slate-900">{a.student_name}</div>
                            <div className="text-[11px] text-slate-500">{a.enrollment_id}</div>
                          </td>
                          <td className="py-2.5 pr-2 font-bold">{a.score}/{a.max_score} ({a.percentage}%)</td>
                          <td className="py-2.5 pr-2">
                            <Badge tone={a.tab_switch_count > 0 ? 'rose' : 'emerald'}>
                              {a.tab_switch_count} tab / {a.copy_attempt_count} copy
                            </Badge>
                          </td>
                          <td className="py-2.5 pr-2">
                            <Badge tone={a.whatsapp_sent ? 'emerald' : 'amber'}>
                              {a.whatsapp_sent ? 'Sent' : 'Pending'}
                            </Badge>
                          </td>
                          <td className="py-2.5 text-right">
                            <div className="inline-flex gap-1">
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() => downloadProtectedFile(`/tests/attempts/${a.id}/marksheet.pdf`, `Marksheet-${a.enrollment_id}.pdf`)}
                              >
                                <Download className="h-3.5 w-3.5" /> PDF
                              </Button>
                              {canManage && (
                                <Button size="xs" variant="ghost" onClick={() => resetAttempt(a.id)} title="Reset Attempt">
                                  <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            <div className="lg:col-span-5 space-y-5">
              <Card>
                <CardHeader><CardTitle className="flex items-center gap-2"><ShieldAlert className="h-4 w-4 text-rose-600" /> Anti-Cheating Violation Logs</CardTitle></CardHeader>
                <CardContent className="divide-y divide-slate-100 text-xs max-h-60 overflow-y-auto">
                  {analytics?.antiCheatLogs?.length ? analytics.antiCheatLogs.map((l) => (
                    <div key={l.id} className="py-2 flex justify-between">
                      <div>
                        <span className="font-bold text-slate-900">{l.student_name}</span> •{' '}
                        <span className="text-rose-600 font-semibold">{l.event_type.replace('_', ' ')}</span>
                      </div>
                      <span className="text-slate-400">{new Date(l.created_at).toLocaleTimeString('en-IN')}</span>
                    </div>
                  )) : <p className="py-6 text-center text-slate-400">Zero cheating violations recorded</p>}
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle className="flex items-center gap-2"><MessageSquare className="h-4 w-4 text-emerald-600" /> WhatsApp Parent Queue</CardTitle></CardHeader>
                <CardContent className="divide-y divide-slate-100 text-xs max-h-60 overflow-y-auto">
                  {analytics?.whatsappQueue?.map((w) => (
                    <div key={w.id} className="py-2">
                      <div className="flex justify-between">
                        <span className="font-bold text-slate-900">{w.parent_name} ({w.parent_phone})</span>
                        <Badge tone="emerald"><CheckCircle2 className="h-3 w-3" /> {w.status}</Badge>
                      </div>
                      <p className="text-slate-600 mt-0.5">{w.payload_text}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* Create Test Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Build & Schedule Online AI Test" subtitle={`${selectedIds.length} questions attached`}>
        <form onSubmit={handleCreateTest} className="space-y-4">
          <Input label="Test Title *" value={testForm.title} onChange={(e) => setTestForm({ ...testForm, title: e.target.value })} required />
          <div className="grid sm:grid-cols-3 gap-3">
            <Input label="Subject *" value={testForm.subject} onChange={(e) => setTestForm({ ...testForm, subject: e.target.value })} required />
            <Select label="Assign Batch" value={testForm.batch_id} onChange={(e) => setTestForm({ ...testForm, batch_id: e.target.value })}>
              <option value="">All Batches</option>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
            <Input label="Duration (minutes)" type="number" value={testForm.duration_minutes} onChange={(e) => setTestForm({ ...testForm, duration_minutes: e.target.value })} required />
          </div>
          <div className="grid sm:grid-cols-2 gap-3 text-xs pt-1">
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5 cursor-pointer">
              <input type="checkbox" checked={testForm.copy_protection_enabled} onChange={(e) => setTestForm({ ...testForm, copy_protection_enabled: e.target.checked })} />
              Copy / Right-Click Protection + Tab-Switch Detection
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5 cursor-pointer">
              <input type="checkbox" checked={testForm.protect_answer_key} onChange={(e) => setTestForm({ ...testForm, protect_answer_key: e.target.checked })} />
              Answer Key Protection (Hide during active test)
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5 cursor-pointer">
              <input type="checkbox" checked={testForm.negative_marking_enabled} onChange={(e) => setTestForm({ ...testForm, negative_marking_enabled: e.target.checked })} />
              Enable Negative Marking
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5 cursor-pointer">
              <input type="checkbox" checked={testForm.auto_whatsapp_result} onChange={(e) => setTestForm({ ...testForm, auto_whatsapp_result: e.target.checked })} />
              Auto-Send WhatsApp Result to Parent on Submit
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Publish Live Test</Button>
          </div>
        </form>
      </Modal>

      {/* Add Manual MCQ Modal */}
      <Modal open={qModalOpen} onClose={() => setQModalOpen(false)} title="Add MCQ to Question Bank">
        <form onSubmit={saveManualQuestion} className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <Input label="Subject *" value={qForm.subject} onChange={(e) => setQForm({ ...qForm, subject: e.target.value })} required />
            <Input label="Topic *" value={qForm.topic} onChange={(e) => setQForm({ ...qForm, topic: e.target.value })} required />
            <Select label="Correct Option" value={qForm.correct_option} onChange={(e) => setQForm({ ...qForm, correct_option: e.target.value })}>
              <option value="A">Option A</option>
              <option value="B">Option B</option>
              <option value="C">Option C</option>
              <option value="D">Option D</option>
            </Select>
          </div>
          <Textarea label="Question Text *" rows={2} value={qForm.question_text} onChange={(e) => setQForm({ ...qForm, question_text: e.target.value })} required />
          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Option A *" value={qForm.option_a} onChange={(e) => setQForm({ ...qForm, option_a: e.target.value })} required />
            <Input label="Option B *" value={qForm.option_b} onChange={(e) => setQForm({ ...qForm, option_b: e.target.value })} required />
            <Input label="Option C *" value={qForm.option_c} onChange={(e) => setQForm({ ...qForm, option_c: e.target.value })} required />
            <Input label="Option D *" value={qForm.option_d} onChange={(e) => setQForm({ ...qForm, option_d: e.target.value })} required />
          </div>
          <Input label="Explanation" value={qForm.explanation} onChange={(e) => setQForm({ ...qForm, explanation: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setQModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Question</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
