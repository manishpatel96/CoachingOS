import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Clock,
  ShieldAlert,
  Lock,
  Flag,
  CheckCircle2,
  Download,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
} from 'lucide-react';
import api, { downloadProtectedFile } from '../services/api';
import { useToast } from '../components/ui/Toast';
import { Button, Card, CardContent, CardHeader, CardTitle, Badge, PageSkeleton } from '../components/ui/Primitives';

export default function TakeTestPage() {
  const { testId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [examData, setExamData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [reviews, setReviews] = useState({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [tabWarnings, setTabWarnings] = useState(0);
  const [copyBlocks, setCopyBlocks] = useState(0);
  const [resultData, setResultData] = useState(null);

  const attemptIdRef = useRef(null);
  const submittedRef = useRef(false);

  const loadResult = useCallback(async (attemptId) => {
    try {
      const res = await api.get(`/tests/attempts/${attemptId}/result`);
      setResultData(res.data.data);
    } catch {
      toast('Could not load evaluated result', 'error');
    }
  }, [toast]);

  const handleSubmit = useCallback(async () => {
    if (submittedRef.current || !attemptIdRef.current) return;
    submittedRef.current = true;
    try {
      await api.post(`/tests/attempts/${attemptIdRef.current}/submit`);
      toast('Exam submitted & evaluated! WhatsApp report sent to parent.');
      await loadResult(attemptIdRef.current);
    } catch (err) {
      submittedRef.current = false;
      toast(err.response?.data?.message || 'Submission failed', 'error');
    }
  }, [loadResult, toast]);

  useEffect(() => {
    api
      .post(`/tests/${testId}/start`)
      .then((res) => {
        const d = res.data.data;
        setExamData(d);
        attemptIdRef.current = d.attempt.id;
        setTabWarnings(d.attempt.tab_switch_count || 0);
        setCopyBlocks(d.attempt.copy_attempt_count || 0);

        const ansMap = {};
        const revMap = {};
        for (const sa of d.savedAnswers || []) {
          if (sa.selected_option) ansMap[sa.question_id] = sa.selected_option;
          if (sa.is_marked_review) revMap[sa.question_id] = true;
        }
        setAnswers(ansMap);
        setReviews(revMap);

        if (d.attempt.status !== 'in_progress') {
          submittedRef.current = true;
          loadResult(d.attempt.id);
        } else {
          const diffSec = Math.max(0, Math.floor((new Date(d.attempt.expires_at) - Date.now()) / 1000));
          setSecondsLeft(diffSec);
        }
      })
      .catch((err) => {
        toast(err.response?.data?.message || 'Unable to start online test', 'error');
      })
      .finally(() => setLoading(false));
  }, [testId, loadResult, toast]);

  // Countdown Timer
  useEffect(() => {
    if (!examData || submittedRef.current) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [examData, handleSubmit]);

  // Anti-Cheating: Tab-Switch & Window Blur Detection
  useEffect(() => {
    if (!examData?.test?.copy_protection_enabled || submittedRef.current) return;

    const reportCheat = async (eventType, details) => {
      if (!attemptIdRef.current || submittedRef.current) return;
      try {
        const res = await api.post(`/tests/attempts/${attemptIdRef.current}/anti-cheat`, {
          event_type: eventType,
          details,
        });
        const d = res.data.data;
        if (d.tabSwitchCount !== undefined) setTabWarnings(d.tabSwitchCount);
        if (d.copyAttemptCount !== undefined) setCopyBlocks(d.copyAttemptCount);
        if (d.autoSubmitted) {
          submittedRef.current = true;
          toast('Tab switch limit exceeded — Exam auto-submitted!', 'error');
          loadResult(attemptIdRef.current);
        }
      } catch {
        // ignore network hiccup
      }
    };

    const onVisibility = () => {
      if (document.hidden && !submittedRef.current) {
        toast('Warning: Tab switching is monitored and logged!', 'error');
        reportCheat('tab_switch', 'Switched browser tab during live test');
      }
    };

    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'u'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        toast('Copy/Paste is disabled during exam!', 'error');
        reportCheat('copy_blocked', `Blocked keyboard shortcut ${e.key}`);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [examData, loadResult, toast]);

  const selectOption = async (questionId, option) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }));
    try {
      await api.post(`/tests/attempts/${attemptIdRef.current}/answer`, {
        question_id: questionId,
        selected_option: option,
        is_marked_review: Boolean(reviews[questionId]),
      });
    } catch {
      // ignore
    }
  };

  const toggleReview = async (questionId) => {
    const nextRev = !reviews[questionId];
    setReviews((prev) => ({ ...prev, [questionId]: nextRev }));
    try {
      await api.post(`/tests/attempts/${attemptIdRef.current}/answer`, {
        question_id: questionId,
        selected_option: answers[questionId] || null,
        is_marked_review: nextRev,
      });
    } catch {
      // ignore
    }
  };

  const blockClipboard = (type) => (e) => {
    if (!examData?.test?.copy_protection_enabled) return;
    e.preventDefault();
    toast('Copy & Right-Click protection is active!', 'error');
    api
      .post(`/tests/attempts/${attemptIdRef.current}/anti-cheat`, {
        event_type: type,
        details: 'Blocked mouse/clipboard interaction',
      })
      .then((res) => setCopyBlocks(res.data.data.copyAttemptCount || 0))
      .catch(() => {});
  };

  if (loading) return <PageSkeleton />;
  if (!examData) {
    return (
      <Card className="p-10 text-center text-sm space-y-4">
        <div className="text-slate-600 font-medium">Exam not accessible or not currently active.</div>
        <div>
          <Button variant="secondary" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" /> Go Back
          </Button>
        </div>
      </Card>
    );
  }

  // Evaluated Result View
  if (resultData) {
    const att = resultData.attempt;
    return (
      <div className="max-w-4xl mx-auto space-y-6 animate-fade-up">
        <div className="relative overflow-hidden rounded-3xl brand-hero-bg p-7 text-white shadow-2xl flex flex-wrap items-center justify-between gap-4">
          <div className="animate-orb absolute -top-16 right-12 h-48 w-48 rounded-full bg-white/15 blur-3xl pointer-events-none" />
          <div className="relative z-10">
            <Badge className="bg-white/20 text-white border-white/25 mb-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> Automatically Evaluated
            </Badge>
            <h1 className="text-2xl font-extrabold">{resultData.test.title}</h1>
            <p className="text-xs text-emerald-100 mt-1">
              Rank #{att.rank_in_test} • Score: {att.score} / {att.max_score} ({att.percentage}%)
            </p>
          </div>
          <div className="relative z-10 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              className="btn-shine shadow-md"
              onClick={() =>
                downloadProtectedFile(`/tests/attempts/${att.id}/marksheet.pdf`, `Marksheet-${att.id}.pdf`).catch(() =>
                  toast('Failed to download marksheet PDF', 'error')
                )
              }
            >
              <Download className="h-4 w-4 text-blue-600" /> Download Marksheet PDF
            </Button>
            <Button onClick={() => navigate(-1)} className="bg-white/20 border-white/25 hover:bg-white/30">
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="p-4 text-center">
            <div className="text-xs text-slate-500">Exam Rank</div>
            <div className="text-2xl font-extrabold text-blue-700 mt-1">#{att.rank_in_test || '-'}</div>
          </Card>
          <Card className="p-4 text-center">
            <div className="text-xs text-slate-500">Accuracy</div>
            <div className="text-2xl font-extrabold text-emerald-600 mt-1">{att.correct_count} / {att.total_questions}</div>
          </Card>
          <Card className="p-4 text-center">
            <div className="text-xs text-slate-500">Anti-Cheat Flags</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">{att.tab_switch_count} tab / {att.copy_attempt_count} copy</div>
          </Card>
          <Card className="p-4 text-center">
            <div className="text-xs text-slate-500">Parent WhatsApp</div>
            <div className="mt-2 flex justify-center">
              <Badge tone="emerald"><MessageSquare className="h-3 w-3" /> {att.whatsapp_sent ? 'Dispatched' : 'Queued'}</Badge>
            </div>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Question &amp; Answer Key Review</CardTitle>
            {resultData.answerKeyProtected && <Badge tone="purple"><Lock className="h-3 w-3" /> Answer Key Protected Until Test Closes</Badge>}
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {resultData.answers.map((a, i) => (
              <div key={a.question_id} className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="font-bold text-slate-900">Q{i + 1}. {a.question_text}</span>
                  <Badge tone={a.is_correct ? 'emerald' : 'rose'}>
                    {a.is_correct ? `+${a.marks_awarded}` : a.marks_awarded} marks
                  </Badge>
                </div>
                <div className="text-slate-600">
                  Your Answer: <strong>{a.selected_option || 'Unattempted'}</strong>
                  {!resultData.answerKeyProtected && <> • Correct Key: <strong className="text-emerald-700">{a.correct_option}</strong></>}
                </div>
                {a.explanation && !resultData.answerKeyProtected && (
                  <div className="text-blue-700 bg-blue-50 rounded-lg px-2.5 py-1.5">{a.explanation}</div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  const questions = examData.questions || [];
  const q = questions[currentIdx];
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div
      onCopy={blockClipboard('copy_blocked')}
      onCut={blockClipboard('copy_blocked')}
      onContextMenu={blockClipboard('context_menu_blocked')}
      className="space-y-5 select-none"
    >
      {/* Top Proctoring & Countdown Bar */}
      <div className="rounded-2xl bg-slate-900 text-white px-5 py-3.5 shadow-lg flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-sm font-extrabold">{examData.test.title}</h1>
          <div className="text-[11px] text-slate-300 flex items-center gap-3 mt-0.5">
            <span className="flex items-center gap-1 text-emerald-400">
              <Lock className="h-3 w-3" /> Copy Protected
            </span>
            <span className="flex items-center gap-1 text-amber-300">
              <ShieldAlert className="h-3 w-3" /> Tab Switches: {tabWarnings}/{examData.test.tab_switch_limit} (Copy blocks: {copyBlocks})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-1.5 rounded-xl px-4 py-1.5 font-mono text-base font-extrabold ${secondsLeft < 120 ? 'bg-rose-600 animate-pulse' : 'bg-blue-600'}`}>
            <Clock className="h-4 w-4" /> {mm}:{ss}
          </div>
          <Button variant="emerald" size="sm" onClick={handleSubmit}>
            Submit Exam
          </Button>
        </div>
      </div>

      {/* Main Exam Area */}
      <div className="grid lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-8 p-6 flex flex-col justify-between min-h-[420px]">
          {q && (
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Badge tone="blue">Question {currentIdx + 1} of {questions.length}</Badge>
                  <Badge tone="slate">{q.topic}</Badge>
                </div>
                <span className="text-xs font-semibold text-slate-500">+{q.marks} / -{examData.test.negative_marking_enabled ? q.negative_marks : 0} marks</span>
              </div>

              <h2 className="text-base font-bold text-slate-900 leading-relaxed">{q.question_text}</h2>

              <div className="space-y-2.5">
                {[
                  ['A', q.option_a],
                  ['B', q.option_b],
                  ['C', q.option_c],
                  ['D', q.option_d],
                ].map(([optKey, optText]) => {
                  const chosen = answers[q.id] === optKey;
                  return (
                    <button
                      key={optKey}
                      onClick={() => selectOption(q.id, optKey)}
                      className={`w-full text-left rounded-2xl border p-3.5 text-sm transition-all flex items-center gap-3 cursor-pointer ${
                        chosen
                          ? 'bg-blue-50 border-blue-600 ring-2 ring-blue-500/20 text-blue-950 font-semibold'
                          : 'bg-white border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                          chosen ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {optKey}
                      </span>
                      <span>{optText}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            {q && (
              <Button variant="outline" size="sm" onClick={() => toggleReview(q.id)}>
                <Flag className="h-3.5 w-3.5" /> {reviews[q.id] ? 'Unmark Review' : 'Mark for Review'}
              </Button>
            )}
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={currentIdx === 0} onClick={() => setCurrentIdx((i) => i - 1)}>
                <ChevronLeft className="h-4 w-4" /> Previous
              </Button>
              {currentIdx < questions.length - 1 ? (
                <Button size="sm" onClick={() => setCurrentIdx((i) => i + 1)}>
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button variant="emerald" size="sm" onClick={handleSubmit}>
                  Finish &amp; Submit
                </Button>
              )}
            </div>
          </div>
        </Card>

        {/* Question Palette */}
        <Card className="lg:col-span-4 p-5 space-y-4 h-fit">
          <CardTitle>Question Palette (Autosaved)</CardTitle>
          <div className="grid grid-cols-5 gap-2">
            {questions.map((item, idx) => {
              const isAns = Boolean(answers[item.id]);
              const isRev = Boolean(reviews[item.id]);
              const isCur = idx === currentIdx;
              return (
                <button
                  key={item.id}
                  onClick={() => setCurrentIdx(idx)}
                  className={`h-10 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isCur
                      ? 'ring-2 ring-blue-600 bg-blue-600 text-white'
                      : isRev
                      ? 'bg-purple-100 text-purple-800 border border-purple-300'
                      : isAns
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <div className="pt-3 border-t border-slate-100 space-y-1.5 text-[11px] text-slate-600">
            <div className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-emerald-500" /> Answered ({Object.keys(answers).length})</div>
            <div className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-purple-200 border border-purple-400" /> Marked for Review</div>
            <div className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-slate-200" /> Unvisited / Pending</div>
          </div>
        </Card>
      </div>
    </div>
  );
}
