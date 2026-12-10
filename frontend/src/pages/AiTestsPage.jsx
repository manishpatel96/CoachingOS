import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Brain,
  Sparkles,
  FileCheck2,
  ShieldAlert,
  ShieldCheck,
  Plus,
  Play,
  Download,
  Send,
  Trash2,
  CheckCircle2,
  MessageSquare,
  Search,
  Copy,
  LayoutGrid,
  List,
  Clock,
  Award,
  Lock,
  Trophy,
  RefreshCw,
  Eye,
  EyeOff,
  BookOpen,
  Layers,
  Zap,
  Filter,
  CheckSquare,
  Pencil,
  History,
  Save,
  RotateCcw,
  Cpu,
  X,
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
  Badge,
  Tabs,
  Modal,
  Input,
  Select,
  Textarea,
  PageHero,
  PageSkeleton,
  EmptyState,
  AnimatedNumber,
  cn,
} from '../components/ui/Primitives';
import { MiniSparkline } from '../components/ui/Charts';

const AI_PRESETS = [
  { label: 'Maths • Quadratics', subject: 'Mathematics', topic: 'Quadratic Equations & Roots', difficulty: 'medium' },
  { label: 'Physics • Electrostatics', subject: 'Physics', topic: 'Electrostatics & Gauss Law', difficulty: 'hard' },
  { label: 'Chemistry • Organic', subject: 'Chemistry', topic: 'Hydrocarbons & Reaction Mechanisms', difficulty: 'medium' },
  { label: 'Biology • Genetics', subject: 'Biology', topic: 'Genetics & DNA Replication', difficulty: 'medium' },
  { label: 'English • Grammar', subject: 'English', topic: 'Tense Transformation & Grammar', difficulty: 'easy' },
  { label: 'Reasoning • Aptitude', subject: 'Reasoning & Aptitude', topic: 'Number Series & Logical Syllogism', difficulty: 'medium' },
  { label: 'CS • Algorithms & SQL', subject: 'Computer Science', topic: 'Data Structures & SQL Queries', difficulty: 'medium' },
  { label: 'GK & Polity', subject: 'General Knowledge', topic: 'Indian Polity, ISRO & Economy', difficulty: 'easy' },
];

function formatProviderLabel(provider) {
  const p = String(provider || '').toLowerCase();
  if (p.includes('gemini')) return 'Gemini 2.0 Flash';
  if (p.includes('bank')) return 'Recent Question Bank';
  if (p.includes('coachingos')) return 'CoachingOS Smart AI';
  return provider || 'AI Studio Engine';
}

const DIFFICULTY_META = {
  easy: { label: 'Easy', tag: 'Foundation', pill: 'emerald' },
  medium: { label: 'Medium', tag: 'Board / JEE', pill: 'blue' },
  hard: { label: 'Hard', tag: 'JEE Adv / NEET', pill: 'purple' },
};

const STATUS_META = {
  live: { tone: 'emerald', bar: 'from-emerald-500 via-teal-500 to-cyan-500', label: 'Live' },
  completed: { tone: 'blue', bar: 'from-blue-600 via-indigo-600 to-violet-600', label: 'Completed' },
  scheduled: { tone: 'purple', bar: 'from-violet-500 to-fuchsia-600', label: 'Scheduled' },
  draft: { tone: 'amber', bar: 'from-amber-500 to-orange-500', label: 'Draft' },
};

const EMPTY_Q_FORM = {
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
};

export default function AiTestsPage() {
  const { toast } = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('exams.manage');
  const canSendWhatsapp = hasPermission('communication.manage');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState('tests');
  const [tests, setTests] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [batches, setBatches] = useState([]);
  const [aiJobs, setAiJobs] = useState([]);
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  // Online Tests filters & view mode
  const [testSearch, setTestSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [viewMode, setViewMode] = useState('cards');
  const [confirmDeleteTestId, setConfirmDeleteTestId] = useState(null);

  // Test Paper Preview Modal
  const [paperModalOpen, setPaperModalOpen] = useState(false);
  const [paperData, setPaperData] = useState(null);
  const [paperLoading, setPaperLoading] = useState(false);

  // Question Bank filters
  const [bankSearch, setBankSearch] = useState('');
  const [bankSubject, setBankSubject] = useState('all');
  const [bankDifficulty, setBankDifficulty] = useState('all');
  const [bankSource, setBankSource] = useState('all');

  // AI Generator State
  const [aiForm, setAiForm] = useState({
    subject: 'Mathematics',
    topic: 'Quadratic Equations & Roots',
    difficulty: 'medium',
    count: 5,
    marks: 4,
    negative_marks: 1,
    custom_prompt: '',
    auto_save: true,
  });
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiSavingBulk, setAiSavingBulk] = useState(false);
  const [aiResults, setAiResults] = useState([]);
  const [aiProvider, setAiProvider] = useState('');
  const [showAiKeys, setShowAiKeys] = useState(true);

  // Create Test Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [modalQuickGenerating, setModalQuickGenerating] = useState(false);
  const [modalPickExpanded, setModalPickExpanded] = useState(false);
  const [modalBankSearch, setModalBankSearch] = useState('');
  const [testForm, setTestForm] = useState({
    title: '',
    subject: 'Mathematics',
    batch_id: '',
    duration_minutes: 20,
    passing_marks: 8,
    negative_marking_enabled: true,
    protect_answer_key: true,
    copy_protection_enabled: true,
    shuffle_questions: true,
    tab_switch_limit: 5,
    auto_whatsapp_result: true,
    status: 'live',
  });

  // Manual / Edit Question Modal
  const [qModalOpen, setQModalOpen] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [editingPreviewIndex, setEditingPreviewIndex] = useState(null);
  const [qForm, setQForm] = useState(EMPTY_Q_FORM);

  // Proctoring & Leaderboard State
  const [activeAnalyticsTestId, setActiveAnalyticsTestId] = useState('');
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  const loadAnalytics = async (testId) => {
    if (!testId) return;
    setAnalyticsLoading(true);
    try {
      const res = await api.get(`/tests/${testId}/analytics`);
      setAnalytics(res.data.data);
    } catch {
      setAnalytics(null);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const loadAll = async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    try {
      const [tRes, qRes, bRes, jobsRes] = await Promise.all([
        api.get('/tests'),
        api.get('/tests/questions'),
        api.get('/institute/batches'),
        api.get('/tests/ai-jobs').catch(() => ({ data: { data: { jobs: [], hasGeminiKey: false } } })),
      ]);
      const tList = tRes.data.data || [];
      setTests(tList);
      setQuestions(qRes.data.data || []);
      setBatches(bRes.data.data || []);
      setAiJobs(jobsRes.data?.data?.jobs || []);
      setHasGeminiKey(Boolean(jobsRes.data?.data?.hasGeminiKey));
      if (tList.length > 0 && !activeAnalyticsTestId) {
        const defaultT = tList.find((t) => Number(t.attempt_count || 0) > 0) || tList[0];
        setActiveAnalyticsTestId(String(defaultT.id));
        loadAnalytics(defaultT.id);
      }
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load AI Test Studio', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const stats = useMemo(() => {
    const totalTests = tests.length;
    const liveTests = tests.filter((t) => t.status === 'live').length;
    const completedTests = tests.filter((t) => t.status === 'completed').length;
    const draftTests = tests.filter((t) => t.status === 'draft' || t.status === 'scheduled').length;
    const aiQuestions = questions.filter((q) => q.source === 'ai_generated').length;
    const manualQuestions = Math.max(0, questions.length - aiQuestions);
    const totalAttempts = tests.reduce((sum, t) => sum + Number(t.attempt_count || 0), 0);
    const protectedTests = tests.filter((t) => Boolean(t.copy_protection_enabled)).length;
    const whatsappTests = tests.filter((t) => Boolean(t.auto_whatsapp_result)).length;
    const livePct = totalTests ? Math.round((liveTests / totalTests) * 100) : 0;

    return {
      totalTests,
      liveTests,
      completedTests,
      draftTests,
      aiQuestions,
      manualQuestions,
      totalAttempts,
      protectedTests,
      whatsappTests,
      livePct,
    };
  }, [tests, questions]);

  const recentAiBankQuestions = useMemo(
    () => questions.filter((q) => q.source === 'ai_generated').slice(0, 4),
    [questions]
  );

  const uniqueSubjects = useMemo(() => {
    const set = new Set([
      ...tests.map((t) => t.subject).filter(Boolean),
      ...questions.map((q) => q.subject).filter(Boolean),
    ]);
    return Array.from(set).sort();
  }, [tests, questions]);

  const filteredTests = useMemo(() => {
    const q = testSearch.trim().toLowerCase();
    return tests.filter((t) => {
      if (statusFilter === 'draft') {
        if (t.status !== 'draft' && t.status !== 'scheduled') return false;
      } else if (statusFilter !== 'all' && t.status !== statusFilter) {
        return false;
      }
      if (subjectFilter !== 'all' && t.subject !== subjectFilter) return false;
      if (q) {
        const hay = `${t.title || ''} ${t.subject || ''} ${t.batch_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tests, testSearch, statusFilter, subjectFilter]);

  const filteredBankQuestions = useMemo(() => {
    const qText = bankSearch.trim().toLowerCase();
    return questions.filter((q) => {
      if (bankSubject !== 'all' && q.subject !== bankSubject) return false;
      if (bankDifficulty !== 'all' && q.difficulty !== bankDifficulty) return false;
      if (bankSource !== 'all' && q.source !== bankSource) return false;
      if (qText) {
        const hay = `${q.question_text || ''} ${q.topic || ''} ${q.subject || ''}`.toLowerCase();
        if (!hay.includes(qText)) return false;
      }
      return true;
    });
  }, [questions, bankSearch, bankSubject, bankDifficulty, bankSource]);

  const selectedQuestionMarks = useMemo(() => {
    const idSet = new Set(selectedIds);
    return questions
      .filter((q) => idSet.has(q.id))
      .reduce((sum, q) => sum + Number(q.marks || 4), 0);
  }, [questions, selectedIds]);

  const analyticsSummary = useMemo(() => {
    const list = analytics?.attempts || [];
    const total = list.length;
    const avgPct = total
      ? Math.round(list.reduce((s, a) => s + Number(a.percentage || 0), 0) / total)
      : 0;
    const cleanCount = list.filter(
      (a) => Number(a.tab_switch_count || 0) === 0 && Number(a.copy_attempt_count || 0) === 0
    ).length;
    const sentCount = list.filter((a) => Boolean(a.whatsapp_sent)).length;
    return { total, avgPct, cleanCount, sentCount };
  }, [analytics]);

  const unsavedPreviewQuestions = useMemo(
    () => aiResults.filter((q) => !q.id),
    [aiResults]
  );

  const handleGenerateAi = async (e) => {
    e.preventDefault();
    setAiGenerating(true);
    try {
      const res = await api.post('/tests/ai-generate', aiForm);
      const generated = res.data.data.questions || [];
      setAiResults(generated);
      setAiProvider(res.data.data.provider || 'coachingos_ai_studio_engine');
      toast(
        aiForm.auto_save
          ? `Generated & saved ${generated.length} MCQs to Question Bank!`
          : `Generated ${generated.length} MCQs in review mode — inspect & save to Bank.`
      );
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'AI generation failed', 'error');
    } finally {
      setAiGenerating(false);
    }
  };

  const savePreviewQuestionsToBank = async ({ openBuilder = false } = {}) => {
    if (!aiResults.length) return;
    const unsavedIndices = [];
    const unsavedPayloads = [];
    aiResults.forEach((q, idx) => {
      if (!q.id) {
        unsavedIndices.push(idx);
        unsavedPayloads.push({
          subject: q.subject || aiForm.subject,
          topic: q.topic || aiForm.topic,
          difficulty: q.difficulty || aiForm.difficulty,
          question_text: q.question_text,
          option_a: q.option_a,
          option_b: q.option_b,
          option_c: q.option_c,
          option_d: q.option_d,
          correct_option: q.correct_option,
          explanation: q.explanation || '',
          marks: Number(q.marks || aiForm.marks || 4),
          negative_marks: Number(q.negative_marks ?? aiForm.negative_marks ?? 1),
          source: 'ai_generated',
        });
      }
    });

    let updatedResults = [...aiResults];
    if (unsavedPayloads.length > 0) {
      setAiSavingBulk(true);
      try {
        const res = await api.post('/tests/questions/bulk', { questions: unsavedPayloads });
        const savedRows = res.data.data || [];
        unsavedIndices.forEach((origIdx, sIdx) => {
          if (savedRows[sIdx]) {
            updatedResults[origIdx] = savedRows[sIdx];
          }
        });
        setAiResults(updatedResults);
        toast(`Saved ${savedRows.length} curated AI questions to Question Bank!`);
        await loadAll({ silent: true });
      } catch (err) {
        toast(err.response?.data?.message || 'Failed to save preview questions', 'error');
        setAiSavingBulk(false);
        return;
      } finally {
        setAiSavingBulk(false);
      }
    }

    if (openBuilder) {
      const ids = updatedResults.map((q) => q.id).filter(Boolean);
      const totalM = updatedResults.reduce((s, q) => s + Number(q.marks || 4), 0);
      setSelectedIds(ids);
      setTestForm((prev) => ({
        ...prev,
        title: `${aiForm.subject}: ${aiForm.topic} AI Test`,
        subject: aiForm.subject,
        passing_marks: Math.max(4, Math.round(totalM * 0.4)),
      }));
      setCreateOpen(true);
    }
  };

  const handleCreateTest = async (e) => {
    e.preventDefault();
    if (!selectedIds.length) {
      toast('Attach or quick-generate at least 1 MCQ above before creating the test', 'error');
      return;
    }
    try {
      const res = await api.post('/tests', {
        ...testForm,
        batch_id: testForm.batch_id || null,
        question_ids: selectedIds,
      });
      const createdId = res.data?.data?.id;
      toast('Online AI Test created & published!');
      setCreateOpen(false);
      setSelectedIds([]);
      setTab('tests');
      if (createdId) {
        setActiveAnalyticsTestId(String(createdId));
        loadAnalytics(createdId);
      }
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to create test', 'error');
    }
  };

  const quickGenerateAndAttachInModal = async () => {
    const subj = (testForm.subject || 'Mathematics').trim();
    const topic = (testForm.title || `${subj} Mock Test`).trim();
    setModalQuickGenerating(true);
    try {
      const res = await api.post('/tests/ai-generate', {
        subject: subj,
        topic,
        difficulty: 'medium',
        count: 5,
        marks: 4,
        negative_marks: 1,
        auto_save: true,
      });
      const createdQs = res.data?.data?.questions || [];
      const newIds = createdQs.map((q) => q.id).filter(Boolean);
      setSelectedIds((prev) => Array.from(new Set([...prev, ...newIds])));
      if (!testForm.title.trim()) {
        setTestForm((prev) => ({
          ...prev,
          title: `${subj}: Practice Mock Test`,
          passing_marks: Math.max(4, Math.round(newIds.length * 4 * 0.4)),
        }));
      }
      toast(`Generated & attached ${newIds.length} ${subj} MCQs!`);
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Quick AI generation failed', 'error');
    } finally {
      setModalQuickGenerating(false);
    }
  };

  const toggleSelectQuestion = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllFiltered = () => {
    const filteredIds = filteredBankQuestions.map((q) => q.id);
    if (!filteredIds.length) return;
    const allSelected = filteredIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const openAddManualQuestion = () => {
    setEditingQuestionId(null);
    setEditingPreviewIndex(null);
    setQForm(EMPTY_Q_FORM);
    setQModalOpen(true);
  };

  const openEditQuestionModal = (q, previewIndex = null) => {
    setEditingQuestionId(q.id || null);
    setEditingPreviewIndex(previewIndex);
    setQForm({
      subject: q.subject || 'Mathematics',
      topic: q.topic || '',
      difficulty: q.difficulty || 'medium',
      question_text: q.question_text || '',
      option_a: q.option_a || '',
      option_b: q.option_b || '',
      option_c: q.option_c || '',
      option_d: q.option_d || '',
      correct_option: q.correct_option || 'A',
      explanation: q.explanation || '',
      marks: q.marks || 4,
      negative_marks: q.negative_marks ?? 1,
    });
    setQModalOpen(true);
  };

  const saveQuestionForm = async (e) => {
    e.preventDefault();
    try {
      if (editingPreviewIndex !== null && !editingQuestionId) {
        // Updating an unsaved preview item locally
        setAiResults((prev) =>
          prev.map((item, i) => (i === editingPreviewIndex ? { ...item, ...qForm } : item))
        );
        toast('Preview question updated!');
        setQModalOpen(false);
        return;
      }

      if (editingQuestionId) {
        const res = await api.patch(`/tests/questions/${editingQuestionId}`, qForm);
        const updatedRow = res.data.data;
        setAiResults((prev) =>
          prev.map((item) => (item.id === editingQuestionId ? { ...item, ...updatedRow } : item))
        );
        toast('Question updated in Question Bank!');
      } else {
        await api.post('/tests/questions', qForm);
        toast('New question added to Question Bank!');
      }
      setQModalOpen(false);
      setEditingQuestionId(null);
      setEditingPreviewIndex(null);
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Save failed', 'error');
    }
  };

  const deleteQuestion = async (id) => {
    try {
      await api.delete(`/tests/questions/${id}`);
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      setAiResults((prev) => prev.filter((q) => q.id !== id));
      toast('Question removed from Question Bank');
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to delete question', 'error');
    }
  };

  const inspectTestPaper = async (testId) => {
    setPaperModalOpen(true);
    setPaperLoading(true);
    setPaperData(null);
    try {
      const res = await api.get(`/tests/${testId}/questions`);
      setPaperData(res.data.data);
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load test paper', 'error');
      setPaperModalOpen(false);
    } finally {
      setPaperLoading(false);
    }
  };

  const deleteTest = async (testId) => {
    try {
      await api.delete(`/tests/${testId}`);
      setConfirmDeleteTestId(null);
      if (String(activeAnalyticsTestId) === String(testId)) {
        setActiveAnalyticsTestId('');
        setAnalytics(null);
      }
      toast('Online test removed');
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to delete test', 'error');
    }
  };

  const updateTestStatus = async (id, status) => {
    try {
      await api.patch(`/tests/${id}/status`, { status });
      toast(`Test status updated to ${status}`);
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to update status', 'error');
    }
  };

  const resetAttempt = async (attemptId) => {
    try {
      await api.delete(`/tests/attempts/${attemptId}`);
      toast('Student attempt reset cleanly');
      loadAnalytics(activeAnalyticsTestId);
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to reset attempt', 'error');
    }
  };

  const dispatchBulkWhatsapp = async (testId) => {
    try {
      const res = await api.post(`/tests/${testId}/send-whatsapp`);
      toast(`Queued ${res.data.data.dispatched} parent WhatsApp test reports!`);
      loadAnalytics(testId);
    } catch (err) {
      toast(err.response?.data?.message || 'WhatsApp dispatch failed', 'error');
    }
  };

  const copyExamLink = async (testId, title) => {
    const url = `${window.location.origin}/take-test/${testId}`;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        toast(`Exam link copied for "${title}"`);
      } else {
        toast(`Exam route: /take-test/${testId}`);
      }
    } catch {
      toast(`Exam route: /take-test/${testId}`);
    }
  };

  const copyPreviewMcqs = async () => {
    if (!aiResults.length) return;
    const formatted = aiResults
      .map(
        (q, i) =>
          `Q${i + 1}. ${q.question_text}\nA) ${q.option_a}\nB) ${q.option_b}\nC) ${q.option_c}\nD) ${q.option_d}\nAnswer: ${q.correct_option}`
      )
      .join('\n\n');
    try {
      await navigator?.clipboard?.writeText(formatted);
      toast(`Copied ${aiResults.length} formatted MCQs to clipboard`);
    } catch {
      toast('Clipboard permission unavailable in browser', 'info');
    }
  };

  const openCreateModalWithFallback = () => {
    let targetIds = selectedIds;
    if (!targetIds.length && questions.length) {
      targetIds = questions.slice(0, 5).map((q) => q.id);
      setSelectedIds(targetIds);
    }
    const idSet = new Set(targetIds);
    const picked = questions.filter((q) => idSet.has(q.id));
    const totalM = picked.reduce((s, q) => s + Number(q.marks || 4), 0);
    if (picked.length > 0) {
      setTestForm((prev) => ({
        ...prev,
        subject: prev.subject || picked[0].subject || 'Mathematics',
        passing_marks: totalM > 0 ? Math.max(4, Math.round(totalM * 0.4)) : prev.passing_marks,
      }));
    }
    setCreateOpen(true);
  };

  if (loading) return <PageSkeleton />;

  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (stats.livePct / 100) * ringCircumference;
  const activePipelineStep = createOpen ? 4 : aiResults.length > 0 ? 3 : aiGenerating ? 2 : 1;

  return (
    <div className="space-y-5">
      <PageHero
        badge={hasGeminiKey ? 'Gemini AI + Exam Engine Studio' : 'AI-Powered Online Test SaaS Studio'}
        icon={Brain}
        title="AI Question Generator"
        highlight="& Exam Engine"
        subtitle="Generate syllabus MCQs with AI, enforce copy & tab-switch anti-cheating, auto-rank students, and dispatch WhatsApp results to parents."
        pills={[
          { label: 'Online Tests', value: stats.totalTests, className: 'text-cyan-200' },
          { label: 'MCQ Bank', value: questions.length, className: 'text-emerald-200' },
          { label: 'Live Now', value: stats.liveTests, className: 'text-amber-200' },
        ]}
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => loadAll({ silent: true })}
              className="bg-white/12 text-white border-white/25 hover:bg-white/20 hover:text-white"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
              Sync Studio
            </Button>
            {canManage && (
              <>
                <Button variant="secondary" size="sm" onClick={() => setTab('ai')}>
                  <Sparkles className="h-4 w-4 text-violet-600" /> AI MCQ Studio
                </Button>
                <Button size="sm" className="btn-shine shadow-lg" onClick={openCreateModalWithFallback}>
                  <Plus className="h-4 w-4" /> Create Online Test
                </Button>
              </>
            )}
          </>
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
                      stroke="#34d399"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="transition-all duration-700"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-base font-extrabold leading-none">{stats.livePct}%</span>
                    <span className="text-[9px] uppercase tracking-wider text-emerald-200 mt-0.5">Live</span>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-200">
                    Exam Engine Pulse
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {stats.liveTests} of {stats.totalTests} Tests Live
                  </div>
                  <div className="text-[11px] text-white/75 mt-0.5">
                    {stats.protectedTests} anti-cheat locked
                  </div>
                </div>
              </div>
              <Badge tone="emerald" pulse className="bg-emerald-500/20 text-emerald-100 border-emerald-300/40 shrink-0">
                {hasGeminiKey ? 'Gemini Live' : 'Smart AI'}
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-center">
                <div className="text-sm font-extrabold text-white">{stats.aiQuestions}</div>
                <div className="text-[10px] text-cyan-100">AI MCQs</div>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-center">
                <div className="text-sm font-extrabold text-white">{stats.totalAttempts}</div>
                <div className="text-[10px] text-emerald-100">Attempts</div>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-center">
                <div className="text-sm font-extrabold text-white">{stats.whatsappTests}</div>
                <div className="text-[10px] text-amber-100">Auto Notify</div>
              </div>
            </div>
          </div>
        }
      />

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          tone="blue"
          icon={FileCheck2}
          title="Published & Live Tests"
          value={<AnimatedNumber value={stats.liveTests} />}
          subtext={`${stats.totalTests} total • ${stats.draftTests} draft/sched`}
          rightSlot={
            <MiniSparkline
              data={stats.liveTests > 0 ? [4, 7, 6, 10, 13, stats.liveTests] : [0, 0, 0, 0, 0, 0]}
              color="#2563eb"
            />
          }
          delayClass="delay-1"
          onClick={() => {
            setTab('tests');
            setStatusFilter('live');
          }}
        />
        <StatCard
          tone="purple"
          icon={Brain}
          title="MCQ Question Bank"
          value={<AnimatedNumber value={questions.length} />}
          subtext={`${stats.aiQuestions} AI • ${stats.manualQuestions} Manual`}
          rightSlot={
            <MiniSparkline
              data={questions.length > 0 ? [8, 15, 22, 29, 36, questions.length] : [0, 0, 0, 0, 0, 0]}
              color="#7c3aed"
            />
          }
          delayClass="delay-2"
          onClick={() => setTab('bank')}
        />
        <StatCard
          tone="emerald"
          icon={Award}
          title="Student Attempts"
          value={<AnimatedNumber value={stats.totalAttempts} />}
          subtext={`${stats.completedTests} completed tests`}
          rightSlot={
            <MiniSparkline
              data={stats.totalAttempts > 0 ? [2, 5, 4, 8, 9, stats.totalAttempts] : [0, 0, 0, 0, 0, 0]}
              color="#059669"
            />
          }
          delayClass="delay-3"
          onClick={() => setTab('proctoring')}
        />
        <StatCard
          tone="amber"
          icon={ShieldCheck}
          title="Anti-Cheat Guarded"
          value={<AnimatedNumber value={stats.protectedTests} />}
          subtext={`${stats.whatsappTests} auto WhatsApp report`}
          rightSlot={
            <MiniSparkline
              data={stats.protectedTests > 0 ? [3, 6, 8, 11, 14, stats.protectedTests] : [0, 0, 0, 0, 0, 0]}
              color="#d97706"
            />
          }
          delayClass="delay-4"
          onClick={() => setTab('proctoring')}
        />
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'tests', label: `Online Tests (${tests.length})`, icon: FileCheck2 },
          ...(canManage ? [{ key: 'ai', label: 'AI Question Generator', icon: Sparkles }] : []),
          { key: 'bank', label: `MCQ Question Bank (${questions.length})`, icon: Brain },
          { key: 'proctoring', label: 'Proctoring, Ranks & WhatsApp', icon: ShieldAlert },
        ]}
      />

      {/* TAB 1: ONLINE TESTS */}
      {tab === 'tests' && (
        <div className="space-y-4 animate-fade-in">
          <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
              <div className="relative flex-1 min-w-[210px] max-w-sm">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={testSearch}
                  onChange={(e) => setTestSearch(e.target.value)}
                  placeholder="Search test title, subject or batch..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-3 focus:ring-blue-500/15 transition-all"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/60">
                {[
                  { key: 'all', label: `All (${stats.totalTests})` },
                  { key: 'live', label: `Live (${stats.liveTests})` },
                  { key: 'completed', label: `Completed (${stats.completedTests})` },
                  { key: 'draft', label: `Draft (${stats.draftTests})` },
                ].map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setStatusFilter(chip.key)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer',
                      statusFilter === chip.key
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Filter className="h-3.5 w-3.5" />
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="all">All Subjects</option>
                  {uniqueSubjects.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={cn(
                    'flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer',
                    viewMode === 'cards' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                  )}
                >
                  <LayoutGrid className="h-3.5 w-3.5" /> Cards
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={cn(
                    'flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer',
                    viewMode === 'table' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                  )}
                >
                  <List className="h-3.5 w-3.5" /> Compact
                </button>
              </div>
            </div>
          </Card>

          {tests.length === 0 ? (
            <Card className="overflow-hidden">
              <div className="h-1.5 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-500" />
              <div className="p-6 sm:p-8 flex flex-wrap items-center justify-between gap-5">
                <div className="space-y-2 max-w-xl">
                  <Badge tone={questions.length > 0 ? 'emerald' : 'purple'}>
                    {questions.length > 0
                      ? `${questions.length} MCQs Ready in Question Bank`
                      : 'Get Started in 60 Seconds'}
                  </Badge>
                  <h3 className="text-lg font-extrabold text-slate-900">
                    {questions.length > 0
                      ? 'Assemble Your First Proctored Online Test Now'
                      : 'Create Your First AI-Powered Online Test'}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {questions.length > 0
                      ? `You already have ${questions.length} MCQs saved in your Question Bank. Publish a timed online exam with anti-cheating copy lock, tab-switch guard, and automated WhatsApp parent scorecards.`
                      : 'Generate syllabus MCQs in 1 click using Gemini / CoachingOS Smart AI, or build an exam directly with our quick generator.'}
                  </p>
                </div>
                {canManage && (
                  <div className="flex flex-wrap gap-2.5">
                    <Button variant="secondary" size="sm" onClick={() => setTab('ai')}>
                      <Sparkles className="h-4 w-4 text-violet-600" /> Open AI MCQ Studio
                    </Button>
                    <Button size="sm" className="btn-shine shadow-md" onClick={openCreateModalWithFallback}>
                      <Plus className="h-4 w-4" />{' '}
                      {questions.length > 0
                        ? `Build Test from Bank (${Math.min(5, questions.length)} MCQs)`
                        : 'Create First Online Test'}
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          ) : filteredTests.length === 0 ? (
            <Card>
              <EmptyState
                icon={FileCheck2}
                title="No matching online tests found"
                description="Try clearing search/status filters or create a brand-new AI test from the Question Bank."
                action={
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setTestSearch('');
                        setStatusFilter('all');
                        setSubjectFilter('all');
                      }}
                    >
                      Reset Filters
                    </Button>
                    {canManage && (
                      <Button size="sm" onClick={openCreateModalWithFallback}>
                        <Plus className="h-4 w-4" /> Create Online Test
                      </Button>
                    )}
                  </div>
                }
              />
            </Card>
          ) : viewMode === 'cards' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTests.map((t) => {
                const stMeta = STATUS_META[t.status] || STATUS_META.draft;
                const confirmingDel = confirmDeleteTestId === t.id;
                return (
                  <Card key={t.id} interactive className="overflow-hidden flex flex-col justify-between group">
                    <div>
                      <div className={`h-1.5 w-full bg-gradient-to-r ${stMeta.bar}`} />
                      <div className="p-5 space-y-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge pulse={t.status === 'live'} tone={stMeta.tone}>
                                {t.status}
                              </Badge>
                              <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-md">
                                #{t.id}
                              </span>
                            </div>
                            <h3 className="mt-2 text-sm font-bold text-slate-900 group-hover:text-blue-700 transition-colors line-clamp-1">
                              {t.title}
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 truncate">
                              <BookOpen className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              <span>{t.subject}</span>
                              <span>•</span>
                              <span className="truncate">{t.batch_name || 'All Batches'}</span>
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => inspectTestPaper(t.id)}
                              title="Inspect Question Paper"
                              className="p-1.5 rounded-lg border border-slate-200/80 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 hover:border-indigo-200 transition-colors cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => copyExamLink(t.id, t.title)}
                              title="Copy Student Exam Link"
                              className="p-1.5 rounded-lg border border-slate-200/80 text-slate-500 hover:text-blue-700 hover:bg-blue-50 hover:border-blue-200 transition-colors cursor-pointer"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            {canManage && (
                              confirmingDel ? (
                                <button
                                  type="button"
                                  onClick={() => deleteTest(t.id)}
                                  onMouseLeave={() => setConfirmDeleteTestId(null)}
                                  className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold hover:bg-rose-700 transition-colors cursor-pointer"
                                >
                                  Delete?
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteTestId(t.id)}
                                  title="Delete Test"
                                  className="p-1.5 rounded-lg border border-slate-200/80 text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-4 gap-2 rounded-xl bg-slate-50/90 border border-slate-200/70 p-2.5 text-center text-xs">
                          <div>
                            <div className="font-extrabold text-slate-900">{t.question_count}</div>
                            <div className="text-[10px] text-slate-500">MCQs</div>
                          </div>
                          <div>
                            <div className="font-extrabold text-slate-900">{t.duration_minutes}m</div>
                            <div className="text-[10px] text-slate-500">Timer</div>
                          </div>
                          <div>
                            <div className="font-extrabold text-slate-900">{t.total_marks || t.question_count * 4}</div>
                            <div className="text-[10px] text-slate-500">Marks</div>
                          </div>
                          <div>
                            <div className="font-extrabold text-blue-700">{t.attempt_count}</div>
                            <div className="text-[10px] text-slate-500">Attempts</div>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[10px]">
                          {t.copy_protection_enabled ? (
                            <Badge tone="indigo">
                              <ShieldCheck className="h-3 w-3" /> Copy &amp; Tab ({t.tab_switch_limit || 5})
                            </Badge>
                          ) : null}
                          {t.protect_answer_key ? (
                            <Badge tone="purple">
                              <Lock className="h-3 w-3" /> Key Locked
                            </Badge>
                          ) : null}
                          {t.auto_whatsapp_result ? (
                            <Badge tone="emerald">
                              <MessageSquare className="h-3 w-3" /> Auto WhatsApp
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="px-5 pb-4 pt-3 border-t border-slate-100 bg-slate-50/40 flex flex-wrap items-center justify-between gap-2">
                      {t.status === 'live' || t.status === 'completed' ? (
                        <Link to={`/take-test/${t.id}`}>
                          <Button size="xs" className={t.status === 'live' ? 'btn-shine' : ''}>
                            <Play className="h-3.5 w-3.5" />{' '}
                            {t.status === 'live' ? 'Launch Exam Runner' : 'View Result Runner'}
                          </Button>
                        </Link>
                      ) : (
                        <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                          Set Live to Run
                        </span>
                      )}

                      <div className="flex items-center gap-1.5">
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
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-600">
                      <th className="py-3 px-4 font-bold">Test Title &amp; Subject</th>
                      <th className="py-3 px-3 font-bold">Batch</th>
                      <th className="py-3 px-3 font-bold">Specs</th>
                      <th className="py-3 px-3 font-bold">Security Rules</th>
                      <th className="py-3 px-3 font-bold">Status</th>
                      <th className="py-3 px-4 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTests.map((t) => {
                      const stMeta = STATUS_META[t.status] || STATUS_META.draft;
                      return (
                        <tr key={t.id} className="hover:bg-blue-50/35 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{t.title}</div>
                            <div className="text-[11px] text-slate-500">
                              #{t.id} • {t.subject}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-slate-700 font-medium">{t.batch_name || 'All Batches'}</td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-800">
                              {t.question_count} MCQs • {t.duration_minutes}m
                            </div>
                            <div className="text-[11px] text-slate-500">{t.attempt_count} attempts</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-wrap gap-1">
                              {t.copy_protection_enabled ? <Badge tone="indigo">Copy Lock</Badge> : null}
                              {t.protect_answer_key ? <Badge tone="purple">Key Lock</Badge> : null}
                              {t.auto_whatsapp_result ? <Badge tone="emerald">WhatsApp</Badge> : null}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <Badge pulse={t.status === 'live'} tone={stMeta.tone}>
                              {t.status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button size="xs" variant="outline" onClick={() => inspectTestPaper(t.id)}>
                                <Eye className="h-3 w-3" /> Paper
                              </Button>
                              {(t.status === 'live' || t.status === 'completed') && (
                                <Link to={`/take-test/${t.id}`}>
                                  <Button size="xs">
                                    <Play className="h-3 w-3" /> Runner
                                  </Button>
                                </Link>
                              )}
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
                              {canManage && (
                                <Button size="xs" variant="ghost" onClick={() => deleteTest(t.id)} title="Delete Test">
                                  <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: AI QUESTION GENERATOR */}
      {tab === 'ai' && canManage && (
        <div className="grid lg:grid-cols-12 gap-5 animate-fade-in">
          {/* LEFT: AI CONFIGURATOR + HISTORY */}
          <div className="lg:col-span-5 space-y-4">
            <Card className="overflow-hidden">
              <div className="h-1.5 w-full bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600" />
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      Gemini AI MCQ Studio
                      <Badge tone={hasGeminiKey ? 'emerald' : 'purple'}>
                        {hasGeminiKey ? 'Gemini Live' : 'Smart Engine'}
                      </Badge>
                    </div>
                    <div className="text-[11px] font-normal text-slate-500">
                      Generate chapter-wise MCQs with marking &amp; explanations
                    </div>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Quick Syllabus Presets
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {AI_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          setAiForm((prev) => ({
                            ...prev,
                            subject: preset.subject,
                            topic: preset.topic,
                            difficulty: preset.difficulty,
                          }))
                        }
                        className={cn(
                          'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer',
                          aiForm.topic === preset.topic
                            ? 'border-violet-500 bg-violet-600 text-white shadow-xs'
                            : 'border-violet-200/80 bg-violet-50/70 hover:bg-violet-100 text-violet-700'
                        )}
                      >
                        <Zap className="h-3 w-3" /> {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form onSubmit={handleGenerateAi} className="space-y-3.5">
                  <Select
                    label="Subject"
                    value={aiForm.subject}
                    onChange={(e) => setAiForm({ ...aiForm, subject: e.target.value })}
                  >
                    <option value="Mathematics">Mathematics</option>
                    <option value="Physics">Physics</option>
                    <option value="Chemistry">Chemistry</option>
                    <option value="Biology">Biology</option>
                    <option value="English">English</option>
                    <option value="Reasoning & Aptitude">Reasoning &amp; Aptitude</option>
                    <option value="Computer Science">Computer Science</option>
                    <option value="General Knowledge">General Knowledge</option>
                  </Select>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">Difficulty Level</label>
                    <div className="grid grid-cols-3 gap-2">
                      {['easy', 'medium', 'hard'].map((lvl) => {
                        const active = aiForm.difficulty === lvl;
                        return (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => setAiForm({ ...aiForm, difficulty: lvl })}
                            className={cn(
                              'rounded-xl border p-2.5 text-left transition-all cursor-pointer',
                              active
                                ? 'border-violet-500 bg-violet-50/90 ring-2 ring-violet-500/20 shadow-2xs'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            )}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold capitalize text-slate-900">
                                {DIFFICULTY_META[lvl].label}
                              </span>
                              {active && <span className="h-2 w-2 rounded-full bg-violet-600" />}
                            </div>
                            <div className="text-[10px] font-medium text-slate-500 mt-0.5">
                              {DIFFICULTY_META[lvl].tag}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Input
                    label="Topic / Chapter *"
                    value={aiForm.topic}
                    onChange={(e) => setAiForm({ ...aiForm, topic: e.target.value })}
                    required
                  />

                  <div className="grid grid-cols-3 gap-3">
                    <Input
                      label="Count"
                      type="number"
                      min="1"
                      max="20"
                      value={aiForm.count}
                      onChange={(e) => setAiForm({ ...aiForm, count: e.target.value })}
                    />
                    <Input
                      label="+Marks"
                      type="number"
                      min="1"
                      value={aiForm.marks}
                      onChange={(e) => setAiForm({ ...aiForm, marks: e.target.value })}
                    />
                    <Input
                      label="-Negative"
                      type="number"
                      min="0"
                      value={aiForm.negative_marks}
                      onChange={(e) => setAiForm({ ...aiForm, negative_marks: e.target.value })}
                    />
                  </div>

                  <div className="rounded-xl bg-gradient-to-r from-indigo-50 via-violet-50 to-purple-50 border border-indigo-200/70 px-3 py-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-indigo-900">Paper Blueprint</span>
                    <span className="font-bold text-violet-700">
                      {aiForm.count || 0} MCQs × +{aiForm.marks || 0} / -{aiForm.negative_marks || 0} ={' '}
                      {Number(aiForm.count || 0) * Number(aiForm.marks || 0)} Marks
                    </span>
                  </div>

                  <Textarea
                    label="Custom Instructions (optional)"
                    rows={2}
                    placeholder="e.g. Focus on numerical word problems and NCERT assertion-reason style..."
                    value={aiForm.custom_prompt}
                    onChange={(e) => setAiForm({ ...aiForm, custom_prompt: e.target.value })}
                  />

                  <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs cursor-pointer hover:border-violet-300 transition-colors">
                    <div>
                      <div className="font-semibold text-slate-800">Auto-Save Generated MCQs to Bank</div>
                      <div className="text-[10px] text-slate-500">
                        Turn off to review &amp; edit questions before saving
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={aiForm.auto_save}
                      onChange={(e) => setAiForm({ ...aiForm, auto_save: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                    />
                  </label>

                  <Button type="submit" disabled={aiGenerating} className="w-full btn-shine">
                    <Sparkles className={cn('h-4 w-4', aiGenerating && 'animate-spin')} />
                    {aiGenerating
                      ? 'Synthesizing MCQs with AI...'
                      : aiForm.auto_save
                      ? 'Generate MCQs & Save to Bank'
                      : 'Generate MCQs for Preview'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Recent AI Runs */}
            {aiJobs.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-xs">
                    <History className="h-4 w-4 text-indigo-600" /> Recent AI Generation Runs
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 max-h-48 overflow-y-auto text-xs">
                  {aiJobs.slice(0, 5).map((job) => (
                    <button
                      key={job.id}
                      type="button"
                      onClick={() =>
                        setAiForm((prev) => ({
                          ...prev,
                          subject: job.subject,
                          topic: job.topic,
                          difficulty: job.difficulty || 'medium',
                          count: job.generated_count || 5,
                        }))
                      }
                      className="w-full text-left rounded-xl border border-slate-200/80 hover:border-violet-300 hover:bg-violet-50/40 px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 truncate">{job.topic}</div>
                        <div className="text-[10px] text-slate-500">
                          {job.subject} • {job.difficulty} • {job.generated_count} MCQs
                        </div>
                      </div>
                      <Badge tone="purple" className="shrink-0">Load</Badge>
                    </button>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>

          {/* RIGHT: DYNAMIC WORKFLOW & GENERATED MCQS PREVIEW */}
          <Card className="lg:col-span-7 overflow-hidden flex flex-col">
            <div className="h-1.5 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />
            <CardHeader className="flex-wrap gap-2 border-b border-slate-100 pb-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  Generated AI Questions Preview
                  {aiResults.length > 0 && <Badge tone="blue">{aiResults.length} ready</Badge>}
                </CardTitle>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Review solutions, edit inline, save to Question Bank, or assemble directly into a live test
                </p>
              </div>
              {aiResults.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {aiProvider && (
                    <Badge tone="purple" className="normal-case">
                      {formatProviderLabel(aiProvider)}
                    </Badge>
                  )}
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => setShowAiKeys((v) => !v)}
                  >
                    {showAiKeys ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showAiKeys ? 'Hide Keys' : 'Reveal Keys'}
                  </Button>
                  <Button size="xs" variant="secondary" onClick={copyPreviewMcqs} title="Copy Formatted Quiz Text">
                    <Copy className="h-3.5 w-3.5" /> Copy Text
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => setAiResults([])}
                    title="Clear Preview"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Clear
                  </Button>
                  {unsavedPreviewQuestions.length > 0 && (
                    <Button
                      size="xs"
                      variant="emerald"
                      disabled={aiSavingBulk}
                      onClick={() => savePreviewQuestionsToBank({ openBuilder: false })}
                    >
                      <Save className="h-3.5 w-3.5" />
                      {aiSavingBulk ? 'Saving...' : `Save All (${unsavedPreviewQuestions.length})`}
                    </Button>
                  )}
                  <Button
                    size="xs"
                    className="btn-shine"
                    disabled={aiSavingBulk}
                    onClick={() => savePreviewQuestionsToBank({ openBuilder: true })}
                  >
                    <Plus className="h-3.5 w-3.5" /> Create Test ({aiResults.length})
                  </Button>
                </div>
              )}
            </CardHeader>

            {/* Interactive 4-Step Studio Pipeline Strip */}
            <div className="px-5 py-2.5 bg-slate-50/70 border-b border-slate-100 grid grid-cols-4 gap-2 text-[11px]">
              {[
                { step: 1, label: '1. Blueprint' },
                { step: 2, label: '2. AI Synthesis' },
                { step: 3, label: '3. Review & Edit' },
                { step: 4, label: '4. Live Test' },
              ].map((item) => {
                const done = activePipelineStep > item.step;
                const current = activePipelineStep === item.step;
                return (
                  <div
                    key={item.step}
                    className={cn(
                      'rounded-lg px-2.5 py-1.5 font-semibold text-center border transition-all',
                      current
                        ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                        : done
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-white text-slate-500 border-slate-200/80'
                    )}
                  >
                    {item.label}
                  </div>
                );
              })}
            </div>

            <CardContent className="space-y-3 flex-1 max-h-[680px] overflow-y-auto pt-4">
              {aiGenerating ? (
                <div className="space-y-3 py-4">
                  <div className="rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white p-4 flex items-center gap-3 shadow-md">
                    <Cpu className="h-6 w-6 animate-pulse text-cyan-200 shrink-0" />
                    <div>
                      <div className="text-sm font-bold">
                        Generating {aiForm.count} {aiForm.difficulty} {aiForm.subject} MCQs...
                      </div>
                      <div className="text-xs text-violet-100">
                        Crafting topic assertions, distractors, and step-by-step explanations for &ldquo;{aiForm.topic}&rdquo;
                      </div>
                    </div>
                  </div>
                  {[1, 2, 3].map((k) => (
                    <div key={k} className="h-32 rounded-2xl skeleton-shimmer" />
                  ))}
                </div>
              ) : aiResults.length > 0 ? (
                aiResults.map((q, idx) => (
                  <div
                    key={q.id || `preview-${idx}`}
                    className="rounded-2xl border border-slate-200/90 p-4 text-xs space-y-2.5 bg-gradient-to-br from-slate-50/70 to-white hover:border-blue-200 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center justify-center rounded-md bg-blue-600 text-white px-1.5 py-0.5 text-[10px] font-bold">
                            Q{idx + 1}
                          </span>
                          {q.topic && <Badge tone="slate">{q.topic}</Badge>}
                          <Badge tone={DIFFICULTY_META[q.difficulty]?.pill || 'blue'}>
                            {q.difficulty || aiForm.difficulty}
                          </Badge>
                          <span className="text-[10px] font-semibold text-slate-500">
                            +{q.marks ?? aiForm.marks} / -{q.negative_marks ?? aiForm.negative_marks}
                          </span>
                        </div>
                        <div className="font-bold text-slate-900 leading-relaxed">{q.question_text}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {q.id ? (
                          <Badge tone="emerald">Saved</Badge>
                        ) : (
                          <Badge tone="amber">Draft Preview</Badge>
                        )}
                        {showAiKeys && <Badge tone="blue">Key: {q.correct_option}</Badge>}
                        <button
                          type="button"
                          onClick={() => openEditQuestionModal(q, idx)}
                          title="Edit Question"
                          className="p-1 rounded-lg border border-slate-200 text-slate-500 hover:text-blue-700 hover:bg-blue-50 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAiResults((prev) => prev.filter((_, rIdx) => rIdx !== idx))
                          }
                          title="Remove from Preview"
                          className="p-1 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-2">
                      {[
                        { key: 'A', val: q.option_a },
                        { key: 'B', val: q.option_b },
                        { key: 'C', val: q.option_c },
                        { key: 'D', val: q.option_d },
                      ].map((opt) => {
                        const isCorrect = showAiKeys && q.correct_option === opt.key;
                        return (
                          <div
                            key={opt.key}
                            className={cn(
                              'flex items-center gap-2 rounded-xl border px-3 py-2 transition-colors',
                              isCorrect
                                ? 'border-emerald-300 bg-emerald-50/90 text-emerald-800 font-semibold'
                                : 'border-slate-200/80 bg-white text-slate-700'
                            )}
                          >
                            <span
                              className={cn(
                                'h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0',
                                isCorrect ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                              )}
                            >
                              {opt.key}
                            </span>
                            <span>{opt.val}</span>
                          </div>
                        );
                      })}
                    </div>

                    {showAiKeys && q.explanation && (
                      <div className="text-[11px] text-blue-800 bg-blue-50/80 border border-blue-100 rounded-xl px-3 py-2">
                        <strong>Explanation:</strong> {q.explanation}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-gradient-to-br from-violet-50 via-indigo-50/70 to-blue-50 border border-violet-200/70 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 max-w-md">
                      <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-violet-900">
                        <Sparkles className="h-4 w-4 text-violet-600" /> Instant Syllabus Synthesis Ready
                      </div>
                      <p className="text-xs text-slate-600">
                        Click a preset or customize parameters on the left to generate fresh MCQs for{' '}
                        <strong>{aiForm.subject}</strong> — {aiForm.topic}.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={(e) => handleGenerateAi(e)}
                      className="btn-shine"
                    >
                      <Zap className="h-3.5 w-3.5" /> Quick Generate {aiForm.count} MCQs
                    </Button>
                  </div>

                  {recentAiBankQuestions.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700">
                          Latest AI MCQs Saved in Your Question Bank
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setAiResults(recentAiBankQuestions);
                            setAiProvider('question_bank_recent');
                          }}
                          className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          Load into Preview ({recentAiBankQuestions.length})
                        </button>
                      </div>
                      {recentAiBankQuestions.map((q) => (
                        <div
                          key={q.id}
                          className="rounded-xl border border-slate-200/80 bg-white p-3 text-xs space-y-1.5 hover:border-violet-200 transition-colors"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone="blue">{q.subject}</Badge>
                              <Badge tone="slate">{q.topic}</Badge>
                              <Badge tone={DIFFICULTY_META[q.difficulty]?.pill || 'slate'}>{q.difficulty}</Badge>
                            </div>
                            <span className="text-[11px] font-bold text-emerald-700">Key: {q.correct_option}</span>
                          </div>
                          <div className="font-semibold text-slate-800">{q.question_text}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: MCQ QUESTION BANK */}
      {tab === 'bank' && (
        <div className="space-y-4 animate-fade-in">
          {selectedIds.length > 0 && canManage && (
            <div className="rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white p-4 shadow-lg flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="h-9 w-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center">
                  <Layers className="h-4 w-4 text-cyan-200" />
                </span>
                <div>
                  <div className="text-sm font-extrabold">
                    {selectedIds.length} Question{selectedIds.length > 1 ? 's' : ''} Selected • Total {selectedQuestionMarks} Marks
                  </div>
                  <div className="text-[11px] text-blue-100">
                    Ready to assemble into a timed, anti-cheat proctored online test
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => setSelectedIds([])}
                  className="bg-white/15 text-white border-white/25 hover:bg-white/25 hover:text-white"
                >
                  Clear ({selectedIds.length})
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setCreateOpen(true)} className="shadow-md">
                  <Plus className="h-4 w-4 text-blue-700" /> Build Test ({selectedIds.length})
                </Button>
              </div>
            </div>
          )}

          <Card>
            <CardHeader className="flex-wrap gap-3">
              <div>
                <CardTitle>MCQ Question Bank ({filteredBankQuestions.length} shown)</CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select, edit, or curate questions from AI &amp; manual inventory to publish a new online exam
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="xs" variant="outline" onClick={toggleSelectAllFiltered}>
                  <CheckSquare className="h-3.5 w-3.5" />{' '}
                  {filteredBankQuestions.length > 0 && filteredBankQuestions.every((q) => selectedIds.includes(q.id))
                    ? 'Deselect Filtered'
                    : `Select Filtered (${filteredBankQuestions.length})`}
                </Button>
                {canManage && (
                  <Button size="xs" variant="secondary" onClick={openAddManualQuestion}>
                    <Plus className="h-3.5 w-3.5" /> Add Manual MCQ
                  </Button>
                )}
              </div>
            </CardHeader>

            <div className="px-5 pb-3 pt-1 flex flex-wrap items-center gap-2.5 border-b border-slate-100">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder="Search question text or topic..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <select
                value={bankSubject}
                onChange={(e) => setBankSubject(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="all">All Subjects</option>
                {uniqueSubjects.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>

              <select
                value={bankDifficulty}
                onChange={(e) => setBankDifficulty(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="all">All Difficulty</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>

              <select
                value={bankSource}
                onChange={(e) => setBankSource(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="all">All Sources</option>
                <option value="ai_generated">AI Generated</option>
                <option value="manual">Manual Added</option>
              </select>
            </div>

            <CardContent className="space-y-2.5 pt-4 text-xs">
              {filteredBankQuestions.length === 0 ? (
                <EmptyState
                  icon={Brain}
                  title="No questions match these filters"
                  description="Adjust filters above or generate fresh syllabus MCQs using AI MCQ Studio."
                  action={
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => {
                        setBankSearch('');
                        setBankSubject('all');
                        setBankDifficulty('all');
                        setBankSource('all');
                      }}
                    >
                      Clear Filters
                    </Button>
                  }
                />
              ) : (
                filteredBankQuestions.map((q) => {
                  const checked = selectedIds.includes(q.id);
                  return (
                    <div
                      key={q.id}
                      className={cn(
                        'rounded-2xl border p-3.5 flex items-start justify-between gap-3 transition-all',
                        checked
                          ? 'border-blue-400 bg-blue-50/45 ring-2 ring-blue-500/15'
                          : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                      )}
                    >
                      <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectQuestion(q.id)}
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone="blue">{q.subject}</Badge>
                            <Badge tone="slate">{q.topic}</Badge>
                            <Badge tone={DIFFICULTY_META[q.difficulty]?.pill || 'slate'}>{q.difficulty}</Badge>
                            <Badge tone={q.source === 'ai_generated' ? 'purple' : 'emerald'}>
                              {q.source.replace('_', ' ')}
                            </Badge>
                            <span className="text-[11px] font-semibold text-slate-500">
                              +{q.marks} / -{q.negative_marks}
                            </span>
                          </div>
                          <div className="font-bold text-slate-900 leading-snug">{q.question_text}</div>
                          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-1.5 text-[11px] pt-0.5">
                            {[
                              { k: 'A', v: q.option_a },
                              { k: 'B', v: q.option_b },
                              { k: 'C', v: q.option_c },
                              { k: 'D', v: q.option_d },
                            ].map((opt) => (
                              <span
                                key={opt.k}
                                className={cn(
                                  'rounded-lg px-2 py-1 border truncate',
                                  q.correct_option === opt.k
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-bold'
                                    : 'bg-slate-50/80 border-slate-100 text-slate-600'
                                )}
                              >
                                {opt.k}: {opt.v}
                              </span>
                            ))}
                          </div>
                        </div>
                      </label>
                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditQuestionModal(q)}
                            title="Edit Question"
                            className="p-2 rounded-xl text-slate-400 hover:text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteQuestion(q.id)}
                            title="Delete Question"
                            className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: PROCTORING, RANKS & WHATSAPP */}
      {tab === 'proctoring' && (
        <div className="space-y-5 animate-fade-in">
          {tests.length === 0 ? (
            <Card className="overflow-hidden">
              <div className="h-1.5 w-full bg-gradient-to-r from-indigo-600 via-violet-600 to-emerald-500" />
              <div className="p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-xl">
                    <Badge tone="purple">Proctoring, Auto-Rank &amp; Parent Reports Ready</Badge>
                    <h3 className="text-lg font-extrabold text-slate-900">
                      Publish Your First Online Test to Unlock Live Proctoring
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Once an exam goes live, CoachingOS automatically tracks tab-switch &amp; copy attempts, computes batch ranks, generates marksheet PDFs, and queues WhatsApp result alerts to parents.
                    </p>
                  </div>
                  {canManage && (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" size="sm" onClick={() => setTab('ai')}>
                        <Sparkles className="h-4 w-4 text-violet-600" /> Open AI MCQ Studio
                      </Button>
                      <Button size="sm" className="btn-shine" onClick={openCreateModalWithFallback}>
                        <Plus className="h-4 w-4" /> Create First Online Test
                      </Button>
                    </div>
                  )}
                </div>

                <div className="grid sm:grid-cols-3 gap-4 text-xs">
                  <div className="rounded-2xl border border-violet-200/80 bg-gradient-to-br from-violet-50/80 to-white p-4 space-y-1.5">
                    <div className="flex items-center gap-2 font-bold text-violet-900">
                      <span className="h-6 w-6 rounded-lg bg-violet-600 text-white flex items-center justify-center text-[11px]">1</span>
                      Generate AI Question Bank
                    </div>
                    <p className="text-slate-600">
                      Create syllabus-aligned MCQs in seconds for Maths, Physics, Chemistry, Biology, English, or Reasoning.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/80 to-white p-4 space-y-1.5">
                    <div className="flex items-center gap-2 font-bold text-blue-900">
                      <span className="h-6 w-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-[11px]">2</span>
                      Enforce Proctoring Rules
                    </div>
                    <p className="text-slate-600">
                      Lock answer keys during live exams, block right-click/copy actions, and set max tab-switch violation limits.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 to-white p-4 space-y-1.5">
                    <div className="flex items-center gap-2 font-bold text-emerald-900">
                      <span className="h-6 w-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center text-[11px]">3</span>
                      Rankings &amp; WhatsApp Dispatch
                    </div>
                    <p className="text-slate-600">
                      Download individual Marksheet PDFs and notify parents in one click with score, percentage, and rank.
                    </p>
                  </div>
                </div>
              </div>
            </Card>
          ) : (
            <>
              <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Select
                    value={activeAnalyticsTestId}
                    onChange={(e) => {
                      setActiveAnalyticsTestId(e.target.value);
                      loadAnalytics(e.target.value);
                    }}
                    className="w-72 sm:w-96"
                  >
                    {tests.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} — {t.subject} ({t.attempt_count} attempts • {t.status})
                      </option>
                    ))}
                  </Select>
                  {activeAnalyticsTestId && (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => loadAnalytics(activeAnalyticsTestId)}
                      >
                        <RefreshCw className={cn('h-3.5 w-3.5', analyticsLoading && 'animate-spin')} /> Refresh
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const found = tests.find((x) => String(x.id) === String(activeAnalyticsTestId));
                          copyExamLink(activeAnalyticsTestId, found?.title || 'Online Test');
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" /> Share Link
                      </Button>
                    </>
                  )}
                </div>

                {activeAnalyticsTestId && canSendWhatsapp && (
                  <Button size="sm" variant="emerald" onClick={() => dispatchBulkWhatsapp(activeAnalyticsTestId)}>
                    <Send className="h-4 w-4" /> Send All Results to Parents via WhatsApp
                  </Button>
                )}
              </Card>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Card className="p-3.5 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500">Test Submissions</div>
                    <div className="text-xl font-extrabold text-slate-900 mt-0.5">{analyticsSummary.total}</div>
                  </div>
                  <FileCheck2 className="h-7 w-7 text-blue-500 opacity-80" />
                </Card>
                <Card className="p-3.5 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500">Class Average</div>
                    <div className="text-xl font-extrabold text-indigo-700 mt-0.5">{analyticsSummary.avgPct}%</div>
                  </div>
                  <Trophy className="h-7 w-7 text-indigo-500 opacity-80" />
                </Card>
                <Card className="p-3.5 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500">Clean Integrity</div>
                    <div className="text-xl font-extrabold text-emerald-700 mt-0.5">
                      {analyticsSummary.total > 0
                        ? `${analyticsSummary.cleanCount}/${analyticsSummary.total}`
                        : analytics?.test?.copy_protection_enabled
                        ? 'Shield Active'
                        : 'Standard'}
                    </div>
                  </div>
                  <ShieldCheck className="h-7 w-7 text-emerald-500 opacity-80" />
                </Card>
                <Card className="p-3.5 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500">WhatsApp Reports</div>
                    <div className="text-xl font-extrabold text-teal-700 mt-0.5">
                      {analyticsSummary.total > 0
                        ? `${analyticsSummary.sentCount}/${analyticsSummary.total}`
                        : analytics?.test?.auto_whatsapp_result
                        ? 'Auto Ready'
                        : 'Manual'}
                    </div>
                  </div>
                  <MessageSquare className="h-7 w-7 text-teal-500 opacity-80" />
                </Card>
              </div>
            </>
          )}

          {tests.length > 0 && (
          <div className="grid lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7 overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-blue-600 to-indigo-600" />
              <CardHeader>
                <CardTitle>Student Results, Ranks &amp; Anti-Cheat Trust Score</CardTitle>
              </CardHeader>
              <CardContent>
                {analytics?.attempts?.length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 text-slate-500">
                          <th className="py-2.5 pr-2">Rank</th>
                          <th className="py-2.5 pr-2">Student</th>
                          <th className="py-2.5 pr-2">Score &amp; Accuracy</th>
                          <th className="py-2.5 pr-2">Trust Guard</th>
                          <th className="py-2.5 pr-2">WhatsApp</th>
                          <th className="py-2.5 text-right">Marksheet</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {analytics.attempts.map((a) => {
                          const isClean = Number(a.tab_switch_count || 0) === 0 && Number(a.copy_attempt_count || 0) === 0;
                          const pct = Math.max(0, Math.min(100, Number(a.percentage || 0)));
                          return (
                            <tr key={a.id} className="hover:bg-blue-50/30 transition-colors">
                              <td className="py-3 pr-2">
                                <span
                                  className={cn(
                                    'inline-flex items-center justify-center rounded-lg px-2 py-0.5 font-extrabold',
                                    a.rank_in_test === 1
                                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                      : a.rank_in_test === 2
                                      ? 'bg-slate-200 text-slate-800'
                                      : a.rank_in_test === 3
                                      ? 'bg-orange-100 text-orange-800'
                                      : 'text-blue-700'
                                  )}
                                >
                                  #{a.rank_in_test || '-'}
                                </span>
                              </td>
                              <td className="py-3 pr-2">
                                <div className="font-bold text-slate-900">{a.student_name}</div>
                                <div className="text-[11px] text-slate-500">{a.enrollment_id}</div>
                              </td>
                              <td className="py-3 pr-2">
                                <div className="font-bold text-slate-900">
                                  {a.score}/{a.max_score} ({pct}%)
                                </div>
                                <div className="mt-1 h-1.5 w-24 rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className={cn(
                                      'h-full rounded-full transition-all duration-500',
                                      pct >= 75 ? 'bg-emerald-500' : pct >= 40 ? 'bg-blue-500' : 'bg-rose-500'
                                    )}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </td>
                              <td className="py-3 pr-2">
                                <Badge tone={isClean ? 'emerald' : 'rose'}>
                                  {isClean ? '100% Clean' : `${a.tab_switch_count} tab / ${a.copy_attempt_count} copy`}
                                </Badge>
                              </td>
                              <td className="py-3 pr-2">
                                <Badge tone={a.whatsapp_sent ? 'emerald' : 'amber'}>
                                  {a.whatsapp_sent ? 'Sent' : 'Pending'}
                                </Badge>
                              </td>
                              <td className="py-3 text-right">
                                <div className="inline-flex gap-1">
                                  <Button
                                    size="xs"
                                    variant="outline"
                                    onClick={() =>
                                      downloadProtectedFile(
                                        `/tests/attempts/${a.id}/marksheet.pdf`,
                                        `Marksheet-${a.enrollment_id}.pdf`
                                      ).catch(() => toast('Failed to download marksheet PDF', 'error'))
                                    }
                                  >
                                    <Download className="h-3.5 w-3.5" /> PDF
                                  </Button>
                                  {canManage && (
                                    <Button
                                      size="xs"
                                      variant="ghost"
                                      onClick={() => resetAttempt(a.id)}
                                      title="Reset Student Attempt"
                                    >
                                      <RotateCcw className="h-3.5 w-3.5 text-rose-600" />
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState
                    icon={Trophy}
                    title="No submissions recorded for this test yet"
                    description="Share the Student Exam Runner link or launch the test runner below to preview live proctoring."
                    action={
                      activeAnalyticsTestId && (
                        <div className="flex flex-wrap justify-center gap-2">
                          <Link to={`/take-test/${activeAnalyticsTestId}`}>
                            <Button size="xs" className="btn-shine">
                              <Play className="h-3.5 w-3.5" /> Launch Exam Runner
                            </Button>
                          </Link>
                          <Button
                            size="xs"
                            variant="secondary"
                            onClick={() => copyExamLink(activeAnalyticsTestId, analytics?.test?.title || 'Online Test')}
                          >
                            <Copy className="h-3.5 w-3.5" /> Copy Student Link
                          </Button>
                        </div>
                      )
                    }
                  />
                )}
              </CardContent>
            </Card>

            <div className="lg:col-span-5 space-y-5">
              <Card className="overflow-hidden">
                <div className="h-1 w-full bg-gradient-to-r from-rose-500 to-orange-500" />
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-rose-600" /> Anti-Cheating Violation Logs
                  </CardTitle>
                </CardHeader>
                <CardContent className="divide-y divide-slate-100 text-xs max-h-60 overflow-y-auto">
                  {analytics?.antiCheatLogs?.length ? (
                    analytics.antiCheatLogs.map((l) => (
                      <div key={l.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" />
                          <span className="font-bold text-slate-900 truncate">{l.student_name}</span>
                          <Badge tone="rose">{l.event_type.replace('_', ' ')}</Badge>
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0 flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date(l.created_at).toLocaleTimeString('en-IN')}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="py-6 text-center text-slate-400">Zero cheating violations recorded</p>
                  )}
                </CardContent>
              </Card>

              <Card className="overflow-hidden">
                <div className="h-1 w-full bg-gradient-to-r from-emerald-500 to-teal-500" />
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-emerald-600" /> WhatsApp Parent Queue
                  </CardTitle>
                </CardHeader>
                <CardContent className="divide-y divide-slate-100 text-xs max-h-60 overflow-y-auto">
                  {analytics?.whatsappQueue?.length ? (
                    analytics.whatsappQueue.map((w) => (
                      <div key={w.id} className="py-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 truncate">
                            {w.parent_name} ({w.parent_phone})
                          </span>
                          <Badge tone="emerald">
                            <CheckCircle2 className="h-3 w-3" /> {w.status}
                          </Badge>
                        </div>
                        <p className="text-slate-600 bg-emerald-50/50 border border-emerald-100 rounded-lg px-2.5 py-1.5">
                          {w.payload_text}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="py-6 text-center text-slate-400">No WhatsApp dispatches yet</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
          )}
        </div>
      )}

      {/* Inspect Test Question Paper Modal */}
      <Modal
        open={paperModalOpen}
        onClose={() => setPaperModalOpen(false)}
        title={paperData?.test?.title || 'Online Test Question Paper'}
        subtitle={
          paperData?.test
            ? `${paperData.test.subject} • ${paperData.questions.length} Questions • ${paperData.test.duration_minutes} mins`
            : 'Loading exam paper...'
        }
        icon={Eye}
        badge={paperData?.test?.status || 'Paper Preview'}
        size="lg"
      >
        {paperLoading ? (
          <div className="space-y-3 py-4">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-24 rounded-2xl skeleton-shimmer" />
            ))}
          </div>
        ) : paperData ? (
          <div className="space-y-3.5 max-h-[65vh] overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="blue">{paperData.test.batch_name || 'All Batches'}</Badge>
                <Badge tone="emerald">Passing: {paperData.test.passing_marks} / {paperData.test.total_marks}</Badge>
                {paperData.test.copy_protection_enabled ? <Badge tone="indigo">Copy Lock ON</Badge> : null}
                {paperData.test.protect_answer_key ? <Badge tone="purple">Key Shield ON</Badge> : null}
              </div>
              {(paperData.test.status === 'live' || paperData.test.status === 'completed') && (
                <Link to={`/take-test/${paperData.test.id}`}>
                  <Button size="xs" className="btn-shine">
                    <Play className="h-3.5 w-3.5" /> Open Exam Runner
                  </Button>
                </Link>
              )}
            </div>

            {paperData.questions.map((q, i) => (
              <div key={q.id} className="rounded-2xl border border-slate-200 p-3.5 text-xs space-y-2 bg-white">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-slate-900">
                    Q{i + 1}. {q.question_text}
                  </div>
                  <Badge tone="emerald" className="shrink-0">Key: {q.correct_option}</Badge>
                </div>
                <div className="grid sm:grid-cols-2 gap-1.5 text-[11px]">
                  {[
                    { k: 'A', v: q.option_a },
                    { k: 'B', v: q.option_b },
                    { k: 'C', v: q.option_c },
                    { k: 'D', v: q.option_d },
                  ].map((opt) => (
                    <div
                      key={opt.k}
                      className={cn(
                        'rounded-lg px-2.5 py-1.5 border',
                        q.correct_option === opt.k
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-semibold'
                          : 'bg-slate-50 border-slate-100 text-slate-700'
                      )}
                    >
                      {opt.k}) {opt.v}
                    </div>
                  ))}
                </div>
                {q.explanation && (
                  <div className="text-[11px] text-blue-700 bg-blue-50/70 rounded-lg px-2.5 py-1.5">
                    Explanation: {q.explanation}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : null}
      </Modal>

      {/* Create Test Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Build & Schedule Online AI Test"
        subtitle={`${selectedIds.length} questions • ${selectedQuestionMarks} total marks`}
        icon={Brain}
        badge="Proctored Exam"
        size="lg"
      >
        <form onSubmit={handleCreateTest} className="space-y-4">
          {/* Interactive Question Basket & Inline Quick-Attach */}
          <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-violet-50/80 p-3.5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge tone={selectedIds.length > 0 ? 'emerald' : 'amber'}>
                  {selectedIds.length} MCQs Attached
                </Badge>
                <span className="font-bold text-slate-900">
                  Max Marks: {selectedQuestionMarks}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  disabled={modalQuickGenerating}
                  onClick={quickGenerateAndAttachInModal}
                >
                  <Sparkles className={cn('h-3.5 w-3.5 text-violet-600', modalQuickGenerating && 'animate-spin')} />
                  {modalQuickGenerating ? 'Generating...' : '+ Quick AI 5 MCQs'}
                </Button>
                {questions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setModalPickExpanded((v) => !v)}
                    className="font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    {modalPickExpanded ? 'Hide Bank Picker' : `Pick from Bank (${questions.length})`}
                  </button>
                )}
              </div>
            </div>

            {questions.length === 0 && (
              <div className="rounded-xl bg-white/90 border border-amber-200 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="text-slate-700">
                  <strong>Question Bank is empty for this institute.</strong> Click <strong>+ Quick AI 5 MCQs</strong> above to auto-generate &amp; attach 5 MCQs in 1 second, or create manually.
                </div>
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setCreateOpen(false);
                      openAddManualQuestion();
                    }}
                  >
                    <Plus className="h-3 w-3" /> Manual MCQ
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="secondary"
                    onClick={() => {
                      setCreateOpen(false);
                      setTab('ai');
                    }}
                  >
                    AI Studio
                  </Button>
                </div>
              </div>
            )}

            {modalPickExpanded && questions.length > 0 && (
              <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    value={modalBankSearch}
                    onChange={(e) => setModalBankSearch(e.target.value)}
                    placeholder="Filter bank questions..."
                    className="flex-1 min-w-[160px] rounded-lg border border-slate-200 px-2.5 py-1 text-xs focus:border-blue-500 focus:outline-none"
                  />
                  <div className="flex gap-1.5">
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => setSelectedIds(questions.slice(0, 5).map((q) => q.id))}
                    >
                      Select 5
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => setSelectedIds([])}
                    >
                      Clear
                    </Button>
                  </div>
                </div>
                <div className="max-h-36 overflow-y-auto divide-y divide-slate-100">
                  {questions
                    .filter((q) => {
                      const s = modalBankSearch.trim().toLowerCase();
                      return !s || `${q.question_text} ${q.subject} ${q.topic}`.toLowerCase().includes(s);
                    })
                    .map((q) => (
                      <label key={q.id} className="flex items-start gap-2 py-1.5 px-1 hover:bg-blue-50/40 rounded cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(q.id)}
                          onChange={() => toggleSelectQuestion(q.id)}
                          className="mt-0.5 rounded border-slate-300"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-800 truncate">{q.question_text}</div>
                          <div className="text-[10px] text-slate-500">{q.subject} • {q.topic} • +{q.marks}</div>
                        </div>
                      </label>
                    ))}
                </div>
              </div>
            )}
          </div>

          <Input
            label="Test Title *"
            placeholder="e.g. Weekly Physics Mock Test — Rotational Dynamics"
            value={testForm.title}
            onChange={(e) => setTestForm({ ...testForm, title: e.target.value })}
            required
          />

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Input
              label="Subject *"
              value={testForm.subject}
              onChange={(e) => setTestForm({ ...testForm, subject: e.target.value })}
              required
            />
            <Select
              label="Assign Batch"
              value={testForm.batch_id}
              onChange={(e) => setTestForm({ ...testForm, batch_id: e.target.value })}
            >
              <option value="">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
            <Input
              label="Duration (mins)"
              type="number"
              min="1"
              max="240"
              value={testForm.duration_minutes}
              onChange={(e) => setTestForm({ ...testForm, duration_minutes: e.target.value })}
              required
            />
            <Select
              label="Launch Status"
              value={testForm.status}
              onChange={(e) => setTestForm({ ...testForm, status: e.target.value })}
            >
              <option value="live">Live Immediately</option>
              <option value="scheduled">Scheduled</option>
              <option value="draft">Save as Draft</option>
            </Select>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <Input
              label="Passing Marks"
              type="number"
              min="0"
              value={testForm.passing_marks}
              onChange={(e) => setTestForm({ ...testForm, passing_marks: e.target.value })}
            />
            <Input
              label="Max Tab-Switch Violations"
              type="number"
              min="1"
              max="50"
              value={testForm.tab_switch_limit}
              onChange={(e) => setTestForm({ ...testForm, tab_switch_limit: e.target.value })}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
            <span className="font-semibold text-slate-600">Exam Security Rules</span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setTestForm((p) => ({
                    ...p,
                    copy_protection_enabled: true,
                    protect_answer_key: true,
                    negative_marking_enabled: true,
                    auto_whatsapp_result: true,
                    tab_switch_limit: 3,
                  }))
                }
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
              >
                Strict JEE/NEET Preset
              </button>
              <button
                type="button"
                onClick={() =>
                  setTestForm((p) => ({
                    ...p,
                    copy_protection_enabled: false,
                    protect_answer_key: false,
                    negative_marking_enabled: false,
                    tab_switch_limit: 15,
                  }))
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Practice Quiz Mode
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 hover:border-blue-300 bg-slate-50/50 p-3 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={testForm.copy_protection_enabled}
                onChange={(e) => setTestForm({ ...testForm, copy_protection_enabled: e.target.checked })}
              />
              <span>Copy / Right-Click Lock + Tab-Switch Detection</span>
            </label>
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 hover:border-blue-300 bg-slate-50/50 p-3 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={testForm.protect_answer_key}
                onChange={(e) => setTestForm({ ...testForm, protect_answer_key: e.target.checked })}
              />
              <span>Answer Key Protection (Hide during live test)</span>
            </label>
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 hover:border-blue-300 bg-slate-50/50 p-3 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={testForm.negative_marking_enabled}
                onChange={(e) => setTestForm({ ...testForm, negative_marking_enabled: e.target.checked })}
              />
              <span>Enable Negative Marking</span>
            </label>
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 hover:border-blue-300 bg-slate-50/50 p-3 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={testForm.auto_whatsapp_result}
                onChange={(e) => setTestForm({ ...testForm, auto_whatsapp_result: e.target.checked })}
              />
              <span>Auto-Send WhatsApp Result to Parent on Submit</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <span className="text-[11px] text-slate-500">
              {selectedIds.length > 0
                ? `${selectedIds.length} MCQs ready (${selectedQuestionMarks} total marks)`
                : 'Attach or click "+ Quick AI 5 MCQs" first'}
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!selectedIds.length} className="btn-shine">
                <Sparkles className="h-4 w-4" /> Create &amp; Publish Test
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Add / Edit MCQ Modal */}
      <Modal
        open={qModalOpen}
        onClose={() => {
          setQModalOpen(false);
          setEditingQuestionId(null);
          setEditingPreviewIndex(null);
        }}
        title={
          editingQuestionId || editingPreviewIndex !== null
            ? 'Edit MCQ Question'
            : 'Add MCQ to Question Bank'
        }
        subtitle="Configure subject, options, correct answer key, marks & explanation"
        icon={editingQuestionId || editingPreviewIndex !== null ? Pencil : Plus}
        badge="Question Bank"
        size="lg"
      >
        <form onSubmit={saveQuestionForm} className="space-y-3.5">
          <div className="grid sm:grid-cols-3 gap-3">
            <Input
              label="Subject *"
              value={qForm.subject}
              onChange={(e) => setQForm({ ...qForm, subject: e.target.value })}
              required
            />
            <Input
              label="Topic *"
              placeholder="e.g. Laws of Motion"
              value={qForm.topic}
              onChange={(e) => setQForm({ ...qForm, topic: e.target.value })}
              required
            />
            <Select
              label="Difficulty"
              value={qForm.difficulty}
              onChange={(e) => setQForm({ ...qForm, difficulty: e.target.value })}
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </Select>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <Select
              label="Correct Option *"
              value={qForm.correct_option}
              onChange={(e) => setQForm({ ...qForm, correct_option: e.target.value })}
            >
              <option value="A">Option A</option>
              <option value="B">Option B</option>
              <option value="C">Option C</option>
              <option value="D">Option D</option>
            </Select>
            <Input
              label="+Marks"
              type="number"
              min="1"
              value={qForm.marks}
              onChange={(e) => setQForm({ ...qForm, marks: e.target.value })}
              required
            />
            <Input
              label="-Negative Marks"
              type="number"
              min="0"
              value={qForm.negative_marks}
              onChange={(e) => setQForm({ ...qForm, negative_marks: e.target.value })}
              required
            />
          </div>

          <Textarea
            label="Question Text *"
            rows={2}
            value={qForm.question_text}
            onChange={(e) => setQForm({ ...qForm, question_text: e.target.value })}
            required
          />

          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Option A *" value={qForm.option_a} onChange={(e) => setQForm({ ...qForm, option_a: e.target.value })} required />
            <Input label="Option B *" value={qForm.option_b} onChange={(e) => setQForm({ ...qForm, option_b: e.target.value })} required />
            <Input label="Option C *" value={qForm.option_c} onChange={(e) => setQForm({ ...qForm, option_c: e.target.value })} required />
            <Input label="Option D *" value={qForm.option_d} onChange={(e) => setQForm({ ...qForm, option_d: e.target.value })} required />
          </div>

          <Input
            label="Solution / Explanation (optional)"
            value={qForm.explanation}
            onChange={(e) => setQForm({ ...qForm, explanation: e.target.value })}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setQModalOpen(false);
                setEditingQuestionId(null);
                setEditingPreviewIndex(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" className="btn-shine">
              {editingQuestionId || editingPreviewIndex !== null ? 'Save Changes' : 'Save Question to Bank'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
