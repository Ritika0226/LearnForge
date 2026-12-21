import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Flag } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { useToast } from '../hooks/useToast';
import { ConfirmDialog, Skeleton } from '../components/UI';

function formatTimer(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')} left`;
}

export function QuizAttemptPage() {
  const { attemptId = '' } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, { selected: number[]; flagged: boolean }>>({});
  const [feedbackMap, setFeedbackMap] = useState<Record<string, { isCorrect: boolean; explanation: string }>>({});
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const autoSubmittedRef = useRef(false);

  const { data, isLoading } = useQuery({
    queryKey: ['attempt', attemptId],
    queryFn: () => apiRequest(`/attempts/${attemptId}`),
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (data?.attempt && data.attempt.status !== 'IN_PROGRESS') {
      navigate(`/student/attempts/${attemptId}/results`, { replace: true });
    }
  }, [data, attemptId, navigate]);

  useEffect(() => {
    if (data?.answers) {
      const map: Record<string, { selected: number[]; flagged: boolean }> = {};
      for (const a of data.answers) {
        map[a.questionId] = { selected: a.selectedDisplayIndexes, flagged: Boolean(a.flagged) };
      }
      setAnswers(map);
    }
  }, [data?.answers]);

  useEffect(() => {
    if (!data?.attempt?.expiresAt || !data?.serverTime) return;
    const offset = new Date(data.serverTime).getTime() - Date.now();
    const expiry = new Date(data.attempt.expiresAt).getTime();

    const tick = () => {
      const left = expiry - (Date.now() + offset);
      setRemainingMs(left);
      if (left <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        submitMutation.mutate();
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.attempt?.expiresAt, data?.serverTime]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && data?.attempt?.status === 'IN_PROGRESS') {
        apiRequest(`/attempts/${attemptId}/event`, {
          method: 'POST',
          body: JSON.stringify({ eventType: 'TAB_SWITCH' }),
        }).catch(() => undefined);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [attemptId, data?.attempt?.status]);

  const saveAnswer = useMutation({
    mutationFn: (payload: { questionId: string; selectedDisplayIndexes: number[]; flagged: boolean }) =>
      apiRequest(`/attempts/${attemptId}/answer`, { method: 'PUT', body: JSON.stringify(payload) }),
    onSuccess: (res, vars) => {
      if (res.practiceFeedback) {
        setFeedbackMap((prev) => ({ ...prev, [vars.questionId]: res.practiceFeedback }));
      }
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Autosave failed', 'error'),
  });

  const submitMutation = useMutation({
    mutationFn: () => apiRequest(`/attempts/${attemptId}/submit`, { method: 'POST' }),
    onSuccess: () => {
      toast('Quiz submitted!', 'success');
      navigate(`/student/attempts/${attemptId}/results`, { replace: true });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Submit failed', 'error'),
  });

  if (isLoading || !data?.questions) {
    return <div className="max-w-5xl mx-auto space-y-4"><Skeleton className="h-14 w-full" /><Skeleton className="h-96 w-full" /></div>;
  }

  const { quiz, questions } = data;
  const q = questions[currentIdx];
  const currentState = answers[q.id] ?? { selected: [], flagged: false };

  const handleSelect = (optIdx: number) => {
    let nextSelected: number[];
    if (q.type === 'MULTI_SELECT') {
      nextSelected = currentState.selected.includes(optIdx)
        ? currentState.selected.filter((i) => i !== optIdx)
        : [...currentState.selected, optIdx];
    } else {
      nextSelected = [optIdx];
    }
    setAnswers((prev) => ({ ...prev, [q.id]: { ...currentState, selected: nextSelected } }));
    saveAnswer.mutate({
      questionId: q.id,
      selectedDisplayIndexes: nextSelected,
      flagged: currentState.flagged,
    });
  };

  const handleToggleFlag = () => {
    const nextFlag = !currentState.flagged;
    setAnswers((prev) => ({ ...prev, [q.id]: { ...currentState, flagged: nextFlag } }));
    saveAnswer.mutate({
      questionId: q.id,
      selectedDisplayIndexes: currentState.selected,
      flagged: nextFlag,
    });
  };

  const answeredCount = questions.filter((item: any) => (answers[item.id]?.selected?.length ?? 0) > 0).length;
  const feedback = feedbackMap[q.id];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Top Bar matching LearnForge Student Timed Quiz */}
      <div className="card py-3.5 px-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-bold text-slate-900 dark:text-white">{quiz.title}</span>
          <span className="badge bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300">
            {quiz.mode === 'EXAM' ? 'Exam mode' : 'Practice mode'}
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-xs text-slate-400">
            {saveAnswer.isPending ? 'Saving...' : 'Answers autosaved'}
          </span>
          {quiz.mode === 'EXAM' && remainingMs !== null && (
            <div
              className={`rounded-full px-4 py-1.5 text-sm font-bold tabular-nums ${
                remainingMs < 60000
                  ? 'bg-rose-600 text-white'
                  : 'bg-[#0f172a] text-white dark:bg-white dark:text-slate-900'
              }`}
            >
              {formatTimer(remainingMs)}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Left Question Navigator */}
        <div className="card space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Questions</h3>
          <div className="grid grid-cols-5 gap-2">
            {questions.map((item: any, idx: number) => {
              const st = answers[item.id];
              const isAnswered = (st?.selected?.length ?? 0) > 0;
              const isFlagged = Boolean(st?.flagged);
              const isCurrent = currentIdx === idx;
              return (
                <button
                  key={item.id}
                  onClick={() => setCurrentIdx(idx)}
                  className={`h-9 rounded-lg text-xs font-semibold border transition ${
                    isCurrent
                      ? 'bg-brand-600 border-brand-600 text-white shadow-sm'
                      : isFlagged
                        ? 'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
                        : isAnswered
                          ? 'bg-brand-50 border-brand-200 text-brand-700 dark:bg-brand-900/20 dark:text-brand-300'
                          : 'bg-white border-slate-200 text-slate-700 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Blue: answered · Amber: flagged · Indigo: current
          </p>
        </div>

        {/* Main Question Card */}
        <div className="lg:col-span-3 card p-6 md:p-8 flex flex-col justify-between min-h-[420px] space-y-6">
          <div className="space-y-5">
            <p className="text-xs font-medium text-slate-500">
              Question {currentIdx + 1} of {questions.length}
              {q.type === 'MULTI_SELECT' ? ' · Select all that apply' : ''}
            </p>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white leading-snug">
              {q.text}
            </h2>

            <div className="space-y-2.5 pt-1">
              {q.options.map((opt: string, optIdx: number) => {
                const selected = currentState.selected.includes(optIdx);
                return (
                  <button
                    key={optIdx}
                    type="button"
                    onClick={() => handleSelect(optIdx)}
                    className={`w-full text-left rounded-xl border px-4 py-3.5 text-sm transition flex items-center gap-3.5 ${
                      selected
                        ? 'border-brand-500 bg-brand-50/70 text-slate-900 font-medium dark:bg-brand-900/20 dark:text-white'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    <span
                      className={`h-4 w-4 shrink-0 border-2 flex items-center justify-center ${
                        q.type === 'MULTI_SELECT' ? 'rounded' : 'rounded-full'
                      } ${selected ? 'border-brand-600' : 'border-slate-300 dark:border-slate-600'}`}
                    >
                      {selected && (
                        <span
                          className={`h-2 w-2 bg-brand-600 ${
                            q.type === 'MULTI_SELECT' ? 'rounded-[2px]' : 'rounded-full'
                          }`}
                        />
                      )}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>

            {quiz.mode === 'PRACTICE' && feedback && (
              <div className={`rounded-xl border p-4 text-sm ${
                feedback.isCorrect
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
              }`}>
                <p className="font-bold">{feedback.isCorrect ? 'Correct!' : 'Not quite right'}</p>
                <p className="mt-1">{feedback.explanation}</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex gap-2">
              <button
                className="btn-secondary text-xs"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => i - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                onClick={handleToggleFlag}
                className={`btn-secondary text-xs ${
                  currentState.flagged ? 'border-amber-300 bg-amber-50 text-amber-800' : ''
                }`}
              >
                <Flag className="h-3.5 w-3.5" /> {currentState.flagged ? 'Flagged' : 'Flag for review'}
              </button>
            </div>
            <div className="flex gap-2">
              {currentIdx < questions.length - 1 && (
                <button className="btn-secondary text-xs" onClick={() => setCurrentIdx((i) => i + 1)}>
                  Next
                </button>
              )}
              <button className="btn-primary text-xs px-5" onClick={() => setConfirmSubmit(true)}>
                Submit quiz
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmSubmit}
        title="Submit your quiz?"
        description={`You have answered ${answeredCount} of ${questions.length} questions. Once submitted, your score will be finalized on the server.`}
        confirmLabel={submitMutation.isPending ? 'Submitting...' : 'Submit final answers'}
        onConfirm={() => {
          setConfirmSubmit(false);
          submitMutation.mutate();
        }}
        onCancel={() => setConfirmSubmit(false)}
      />
    </div>
  );
}
