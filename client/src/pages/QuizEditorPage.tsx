import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiRequest, ApiError, parseJsonArray } from '../lib/api';
import { useToast } from '../hooks/useToast';
import { EmptyState, Skeleton } from '../components/UI';

export function QuizEditorPage() {
  const { quizId = '' } = useParams();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [showGen, setShowGen] = useState(false);
  const [selectedMats, setSelectedMats] = useState<string[]>([]);
  const [numQuestions, setNumQuestions] = useState(6);
  const [difficulty, setDifficulty] = useState<'EASY' | 'MEDIUM' | 'HARD' | 'MIXED'>('MIXED');
  const [types, setTypes] = useState<Array<'MCQ' | 'TRUE_FALSE' | 'MULTI_SELECT'>>(['MCQ', 'TRUE_FALSE']);
  const [topicHint, setTopicHint] = useState('');

  const [showManual, setShowManual] = useState(false);
  const [mType, setMType] = useState<'MCQ' | 'TRUE_FALSE' | 'MULTI_SELECT'>('MCQ');
  const [mDifficulty, setMDifficulty] = useState<'EASY' | 'MEDIUM' | 'HARD'>('MEDIUM');
  const [mText, setMText] = useState('');
  const [mOpts, setMOpts] = useState(['', '', '', '']);
  const [mCorrectIndexes, setMCorrectIndexes] = useState<number[]>([0]);
  const [mExp, setMExp] = useState('');
  const [mTopic, setMTopic] = useState('');

  // Quiz Settings state
  const [showSettings, setShowSettings] = useState(false);
  const [sTitle, setSTitle] = useState('');
  const [sDuration, setSDuration] = useState(20);
  const [sPassing, setSPassing] = useState(60);
  const [sMode, setSMode] = useState<'EXAM' | 'PRACTICE'>('EXAM');
  const [sMaxAttempts, setSMaxAttempts] = useState('');
  const [sShuffleQ, setSShuffleQ] = useState(true);
  const [sShuffleO, setSShuffleO] = useState(true);

  // Inline Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editOpts, setEditOpts] = useState<string[]>([]);
  const [editCorrect, setEditCorrect] = useState<number[]>([]);
  const [editExp, setEditExp] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['quiz', quizId],
    queryFn: () => apiRequest(`/quizzes/${quizId}`),
  });

  const courseId = data?.quiz?.course_id;
  const { data: courseData } = useQuery({
    queryKey: ['course', courseId],
    queryFn: () => apiRequest(`/courses/${courseId}`),
    enabled: Boolean(courseId),
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/quizzes/${quizId}/generate`, {
        method: 'POST',
        body: JSON.stringify({
          materialIds: selectedMats.length ? selectedMats : (courseData?.materials ?? []).map((m: any) => m.id),
          numQuestions,
          difficulty,
          types,
          topicHint: topicHint || undefined,
        }),
      }),
    onSuccess: (res) => {
      if (res.generatedCount === 0) {
        const reason = Array.isArray(res.dropReasons) && res.dropReasons.length > 0
          ? res.dropReasons[0]
          : 'No questions passed guardrail verification.';
        toast(`Could not generate valid questions: ${reason}`, 'error');
        return;
      }
      toast(
        `Generated ${res.generatedCount} questions (${res.droppedCount} dropped by guardrails).`,
        'success'
      );
      setShowGen(false);
      qc.invalidateQueries({ queryKey: ['quiz', quizId] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Generation failed', 'error'),
  });

  const updateQuestion = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      apiRequest(`/questions/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setEditingId(null);
      toast('Question updated', 'success');
      qc.invalidateQueries({ queryKey: ['quiz', quizId] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Update failed', 'error'),
  });

  const bulkStatus = useMutation({
    mutationFn: ({ questionIds, status }: { questionIds: string[]; status: 'APPROVED' | 'REJECTED' }) =>
      apiRequest(`/quizzes/${quizId}/questions/bulk-status`, {
        method: 'POST',
        body: JSON.stringify({ questionIds, status }),
      }),
    onSuccess: (res) => {
      toast(`Updated ${res.updatedCount} questions`, 'success');
      qc.invalidateQueries({ queryKey: ['quiz', quizId] });
    },
  });

  const regenerateQ = useMutation({
    mutationFn: (id: string) => apiRequest(`/questions/${id}/regenerate`, { method: 'POST' }),
    onSuccess: () => {
      toast('Question regenerated and reset to Pending review.', 'success');
      qc.invalidateQueries({ queryKey: ['quiz', quizId] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Regenerate failed', 'error'),
  });

  const deleteQ = useMutation({
    mutationFn: (id: string) => apiRequest(`/questions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Question deleted', 'info');
      qc.invalidateQueries({ queryKey: ['quiz', quizId] });
    },
  });

  const addManualQ = useMutation({
    mutationFn: () => {
      const options = mType === 'TRUE_FALSE' ? ['True', 'False'] : mOpts.map((o) => o.trim());
      return apiRequest(`/quizzes/${quizId}/questions`, {
        method: 'POST',
        body: JSON.stringify({
          type: mType,
          text: mText.trim(),
          options,
          correctIndexes: mCorrectIndexes,
          explanation: mExp.trim() || 'Instructor provided explanation.',
          difficulty: mDifficulty,
          topicTag: mTopic.trim() || undefined,
          status: 'APPROVED',
        }),
      });
    },
    onSuccess: () => {
      toast('Manual question added & approved!', 'success');
      setShowManual(false);
      setMText('');
      setMOpts(['', '', '', '']);
      setMCorrectIndexes([0]);
      setMExp('');
      setMTopic('');
      setMType('MCQ');
      setMDifficulty('MEDIUM');
      qc.invalidateQueries({ queryKey: ['quiz', quizId] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed to add question', 'error'),
  });

  const updateQuizSettings = useMutation({
    mutationFn: () =>
      apiRequest(`/quizzes/${quizId}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: sTitle.trim(),
          durationMinutes: Number(sDuration) || 20,
          passingScore: Number(sPassing),
          mode: sMode,
          maxAttempts: sMaxAttempts ? Number(sMaxAttempts) : null,
          shuffleQuestions: sShuffleQ,
          shuffleOptions: sShuffleO,
        }),
      }),
    onSuccess: () => {
      toast('Quiz settings saved!', 'success');
      setShowSettings(false);
      qc.invalidateQueries({ queryKey: ['quiz', quizId] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed to save settings', 'error'),
  });

  const publishQuiz = useMutation({
    mutationFn: (status: 'PUBLISHED' | 'DRAFT') =>
      apiRequest(`/quizzes/${quizId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: (_d, status) => {
      toast(`Quiz ${status === 'PUBLISHED' ? 'published' : 'unpublished'}!`, 'success');
      qc.invalidateQueries({ queryKey: ['quiz', quizId] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Cannot publish quiz', 'error'),
  });

  if (isLoading) return <div className="space-y-4"><Skeleton className="h-10 w-1/3" /><Skeleton className="h-64 w-full" /></div>;
  if (!data?.quiz) return <EmptyState title="Quiz not found" description="Unable to load this quiz." />;

  const { quiz, questions } = data;
  const approvedCount = questions.filter((q: any) => q.status === 'APPROVED').length;
  const pendingIds = questions.filter((q: any) => q.status === 'PENDING').map((q: any) => q.id);
  const rejectedCount = questions.filter((q: any) => q.status === 'REJECTED').length;
  const materials = courseData?.materials ?? [];
  const flaggedMaterials = materials.filter((m: any) => Boolean(m.injection_flagged));

  const startEdit = (q: any) => {
    setEditingId(q.id);
    setEditText(q.text);
    setEditOpts(parseJsonArray<string>(q.options));
    setEditCorrect(parseJsonArray<number>(q.correct_indexes));
    setEditExp(q.explanation || '');
  };

  return (
    <div className="space-y-6">
      {/* Header matching LearnForge design */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            <Link to={`/instructor/courses/${quiz.course_id}`} className="hover:text-brand-600">
              {quiz.course_title || 'Course'}
            </Link>{' '}
            / {quiz.title}
          </p>
          <h1 className="mt-1 text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Review AI-generated questions
          </h1>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            className="btn-secondary text-xs"
            onClick={() => {
              if (!showSettings) {
                setSTitle(quiz.title);
                setSDuration(Number(quiz.duration_minutes) || 20);
                setSPassing(Number(quiz.passing_score) || 60);
                setSMode(quiz.mode);
                setSMaxAttempts(quiz.max_attempts ? String(quiz.max_attempts) : '');
                setSShuffleQ(Boolean(quiz.shuffle_questions));
                setSShuffleO(Boolean(quiz.shuffle_options));
              }
              setShowSettings((v) => !v);
            }}
          >
            <Settings className="h-3.5 w-3.5" /> Settings
          </button>
          <button className="btn-secondary text-xs" onClick={() => setShowGen((v) => !v)}>
            <Sparkles className="h-3.5 w-3.5 text-brand-600" /> Generate AI
          </button>
          <button className="btn-secondary text-xs" onClick={() => setShowManual((v) => !v)}>
            <Plus className="h-3.5 w-3.5" /> Add manual
          </button>
          <button
            className="btn-primary text-xs px-5"
            onClick={() => publishQuiz.mutate(quiz.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED')}
          >
            {quiz.status === 'PUBLISHED' ? 'Unpublish quiz' : 'Publish quiz'}
          </button>
        </div>
      </div>

      {/* 4 Summary Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="stat-card">
          <p className="text-xs text-slate-500">Generated</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{questions.length}</p>
        </div>
        <div className="stat-card">
          <p className="text-xs text-slate-500">Approved</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{approvedCount}</p>
        </div>
        <div className="stat-card">
          <p className="text-xs text-slate-500">Pending</p>
          <p className="mt-1 text-2xl font-bold text-amber-600">{pendingIds.length}</p>
        </div>
        <div className="stat-card">
          <p className="text-xs text-slate-500">Rejected</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{rejectedCount}</p>
        </div>
      </div>

      {/* Amber Guardrail Notice Banner */}
      {flaggedMaterials.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <p>
            <strong className="font-semibold">Guardrail notice:</strong>{' '}
            Suspicious instruction-like text in {flaggedMaterials.map((m: any) => m.original_name).join(', ')} was neutralized before generation.
          </p>
          <Link to={`/instructor/courses/${quiz.course_id}`} className="text-xs font-semibold underline">
            View materials
          </Link>
        </div>
      )}

      {/* Quiz Settings Panel */}
      {showSettings && (
        <form
          className="card space-y-4 border-slate-300 dark:border-slate-700"
          onSubmit={(e) => {
            e.preventDefault();
            updateQuizSettings.mutate();
          }}
        >
          <h3 className="font-bold text-slate-900 dark:text-white">Quiz Settings</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <label className="label">Quiz Title</label>
              <input className="input" required minLength={3} value={sTitle} onChange={(e) => setSTitle(e.target.value)} />
            </div>
            <div>
              <label className="label">Mode</label>
              <select className="input" value={sMode} onChange={(e) => setSMode(e.target.value as any)}>
                <option value="EXAM">Exam (Timed)</option>
                <option value="PRACTICE">Practice</option>
              </select>
            </div>
            <div>
              <label className="label">Duration (minutes)</label>
              <input type="number" min={1} max={360} className="input" value={sDuration} onChange={(e) => setSDuration(Number(e.target.value))} />
            </div>
            <div>
              <label className="label">Passing Score (%)</label>
              <input type="number" min={0} max={100} className="input" value={sPassing} onChange={(e) => setSPassing(Number(e.target.value))} />
            </div>
            <div>
              <label className="label">Max Attempts (blank = unlimited)</label>
              <input type="number" min={1} max={50} className="input" placeholder="Unlimited" value={sMaxAttempts} onChange={(e) => setSMaxAttempts(e.target.value)} />
            </div>
            <div className="flex items-end gap-4 pb-2 md:col-span-2">
              <label className="inline-flex items-center gap-2 text-sm">
                <input type="checkbox" checked={sShuffleQ} onChange={(e) => setSShuffleQ(e.target.checked)} />
                Randomize questions
              </label>
              <label className="inline-flex items-center gap-2 text-sm">
                <input type="checkbox" checked={sShuffleO} onChange={(e) => setSShuffleO(e.target.checked)} />
                Randomize options
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary text-xs" onClick={() => setShowSettings(false)}>Cancel</button>
            <button type="submit" className="btn-primary text-xs" disabled={updateQuizSettings.isPending}>
              {updateQuizSettings.isPending ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      )}

      {/* AI Generation Dialog */}
      {showGen && (
        <div className="card border-brand-200 dark:border-brand-800 space-y-4">
          <h3 className="font-bold text-slate-900 dark:text-white">Generate guardrailed AI questions</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="label">Number of questions (5–20)</label>
              <input type="number" min={5} max={20} className="input" value={numQuestions} onChange={(e) => setNumQuestions(Number(e.target.value))} />
            </div>
            <div>
              <label className="label">Difficulty</label>
              <select className="input" value={difficulty} onChange={(e) => setDifficulty(e.target.value as any)}>
                <option value="MIXED">Mixed</option>
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </select>
            </div>
            <div>
              <label className="label">Topic hint (optional)</label>
              <input className="input" value={topicHint} onChange={(e) => setTopicHint(e.target.value)} placeholder="e.g., ACID transactions" />
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            {(['MCQ', 'TRUE_FALSE', 'MULTI_SELECT'] as const).map((t) => (
              <label key={t} className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={types.includes(t)}
                  onChange={(e) => {
                    if (e.target.checked) setTypes([...types, t]);
                    else if (types.length > 1) setTypes(types.filter((x) => x !== t));
                  }}
                />
                {t}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {materials.length === 0 ? (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                No study materials uploaded yet.{' '}
                <Link to={`/instructor/courses/${quiz.course_id}?tab=materials`} className="font-semibold underline">
                  Upload a PDF or DOCX first
                </Link>{' '}
                to generate AI questions.
              </p>
            ) : (
              materials.map((m: any) => (
                <label key={m.id} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={selectedMats.includes(m.id)}
                    onChange={(e) =>
                      setSelectedMats((prev) =>
                        e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id)
                      )
                    }
                  />
                  {m.title}
                </label>
              ))
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary text-xs" onClick={() => setShowGen(false)}>Cancel</button>
            <button
              className="btn-primary text-xs"
              disabled={generateMutation.isPending || materials.length === 0}
              onClick={() => generateMutation.mutate()}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {generateMutation.isPending ? 'Generating...' : 'Run AI pipeline'}
            </button>
          </div>
        </div>
      )}

      {/* Manual Question Form */}
      {showManual && (
        <form
          className="card space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (mCorrectIndexes.length === 0) {
              toast('Select at least one correct answer.', 'error');
              return;
            }
            addManualQ.mutate();
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-bold text-slate-900 dark:text-white">Add manual question</h3>
            <div className="flex flex-wrap gap-2">
              <select
                className="input py-1.5 text-xs w-36"
                value={mType}
                onChange={(e) => {
                  const nextType = e.target.value as 'MCQ' | 'TRUE_FALSE' | 'MULTI_SELECT';
                  setMType(nextType);
                  setMCorrectIndexes([0]);
                }}
              >
                <option value="MCQ">MCQ (Single)</option>
                <option value="TRUE_FALSE">True / False</option>
                <option value="MULTI_SELECT">Multi-Select</option>
              </select>
              <select
                className="input py-1.5 text-xs w-28"
                value={mDifficulty}
                onChange={(e) => setMDifficulty(e.target.value as 'EASY' | 'MEDIUM' | 'HARD')}
              >
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </select>
            </div>
          </div>

          <textarea
            className="input"
            required
            minLength={5}
            placeholder="Enter your question text..."
            value={mText}
            onChange={(e) => setMText(e.target.value)}
          />

          {mType === 'TRUE_FALSE' ? (
            <div className="flex gap-4">
              {['True', 'False'].map((label, idx) => (
                <label
                  key={label}
                  className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-sm cursor-pointer ${
                    mCorrectIndexes.includes(idx)
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold dark:bg-emerald-950/30 dark:text-emerald-200'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="tf-correct"
                    checked={mCorrectIndexes.includes(idx)}
                    onChange={() => setMCorrectIndexes([idx])}
                  />
                  {label}
                </label>
              ))}
            </div>
          ) : (
            <div className="space-y-1.5">
              <p className="text-xs text-slate-500">
                {mType === 'MULTI_SELECT'
                  ? 'Check all correct options.'
                  : 'Select the single correct option.'}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {mOpts.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    {mType === 'MULTI_SELECT' ? (
                      <input
                        type="checkbox"
                        checked={mCorrectIndexes.includes(idx)}
                        onChange={(e) =>
                          setMCorrectIndexes((prev) =>
                            e.target.checked ? [...prev, idx].sort((a, b) => a - b) : prev.filter((i) => i !== idx)
                          )
                        }
                        aria-label={`Option ${idx + 1} is correct`}
                      />
                    ) : (
                      <input
                        type="radio"
                        name="mcq-correct"
                        checked={mCorrectIndexes.includes(idx)}
                        onChange={() => setMCorrectIndexes([idx])}
                        aria-label={`Option ${idx + 1} is correct`}
                      />
                    )}
                    <input
                      className="input"
                      required
                      placeholder={`Option ${idx + 1}`}
                      value={opt}
                      onChange={(e) => {
                        const next = [...mOpts];
                        next[idx] = e.target.value;
                        setMOpts(next);
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <input className="input" placeholder="Explanation (optional)" value={mExp} onChange={(e) => setMExp(e.target.value)} />
            <input className="input" placeholder="Topic tag (optional)" value={mTopic} onChange={(e) => setMTopic(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary text-xs" onClick={() => setShowManual(false)}>Cancel</button>
            <button type="submit" className="btn-primary text-xs" disabled={addManualQ.isPending}>
              {addManualQ.isPending ? 'Saving...' : 'Save question'}
            </button>
          </div>
        </form>
      )}

      {/* Bulk Approve Bar */}
      {pendingIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-2.5 dark:border-amber-800 dark:bg-amber-950/30">
          <span className="text-xs font-medium text-amber-900 dark:text-amber-200">
            {pendingIds.length} question(s) waiting for review
          </span>
          <div className="flex gap-2">
            <button className="btn-emerald text-xs py-1.5 px-3" onClick={() => bulkStatus.mutate({ questionIds: pendingIds, status: 'APPROVED' })}>
              Approve all pending
            </button>
            <button className="btn-secondary text-xs py-1.5 px-3" onClick={() => bulkStatus.mutate({ questionIds: pendingIds, status: 'REJECTED' })}>
              Reject all
            </button>
          </div>
        </div>
      )}

      {/* Question Review Cards matching LearnForge */}
      {questions.length === 0 ? (
        <EmptyState
          title="No questions in this quiz"
          description="Use Generate AI above to create quote-verified questions from your course materials, or add one manually."
        />
      ) : (
        <div className="space-y-4">
          {questions.map((q: any, idx: number) => {
            const options = parseJsonArray<string>(q.options);
            const correct = parseJsonArray<number>(q.correct_indexes);
            const isEditing = editingId === q.id;
            const statusPill =
              q.status === 'APPROVED'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                : q.status === 'REJECTED'
                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
                  : 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300';

            return (
              <div key={q.id} className="card space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`badge ${statusPill}`}>
                      {q.status === 'PENDING' ? 'Pending review' : q.status === 'APPROVED' ? 'Approved' : 'Rejected'}
                    </span>
                    <span className="badge bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 capitalize">
                      {String(q.difficulty).toLowerCase()}
                    </span>
                  </div>
                  <span className="text-xs text-slate-400 font-medium">
                    Q{idx + 1} of {questions.length}
                  </span>
                </div>

                {isEditing ? (
                  <div className="space-y-3">
                    <textarea className="input" value={editText} onChange={(e) => setEditText(e.target.value)} />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {editOpts.map((opt, optIdx) => (
                        <div key={optIdx} className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={editCorrect.includes(optIdx)}
                            onChange={(e) =>
                              setEditCorrect((prev) =>
                                e.target.checked ? [...prev, optIdx] : prev.filter((i) => i !== optIdx)
                              )
                            }
                          />
                          <input
                            className="input"
                            value={opt}
                            onChange={(e) => {
                              const next = [...editOpts];
                              next[optIdx] = e.target.value;
                              setEditOpts(next);
                            }}
                          />
                        </div>
                      ))}
                    </div>
                    <input className="input" placeholder="Explanation" value={editExp} onChange={(e) => setEditExp(e.target.value)} />
                    <div className="flex gap-2">
                      <button
                        className="btn-emerald text-xs py-1.5"
                        onClick={() =>
                          updateQuestion.mutate({
                            id: q.id,
                            payload: { text: editText, options: editOpts, correctIndexes: editCorrect, explanation: editExp },
                          })
                        }
                      >
                        Save changes
                      </button>
                      <button className="btn-secondary text-xs py-1.5" onClick={() => setEditingId(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                      {q.text}
                    </h3>

                    {/* 2x2 Option Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {options.map((opt, optIdx) => {
                        const isCorrect = correct.includes(optIdx);
                        return (
                          <div
                            key={optIdx}
                            className={`rounded-lg border px-3.5 py-2.5 text-sm flex items-center justify-between gap-2 ${
                              isCorrect
                                ? 'border-emerald-300 bg-emerald-50/70 text-emerald-900 font-semibold dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200'
                                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                            }`}
                          >
                            <span>{opt}</span>
                            {isCorrect && <Check className="h-4 w-4 shrink-0 text-emerald-600" />}
                          </div>
                        );
                      })}
                    </div>

                    {/* Source Quote Strip */}
                    <div className="rounded-lg bg-slate-50 px-3.5 py-2 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">Source:</span>{' '}
                      {q.source_chunk_id ? `${q.source_chunk_id} · quote verified in material` : 'Manual question'}
                      {q.source_quote && <span className="italic"> — “{q.source_quote}”</span>}
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap gap-2">
                        <button
                          className="btn-emerald text-xs py-1.5 px-3.5"
                          onClick={() => updateQuestion.mutate({ id: q.id, payload: { status: 'APPROVED' } })}
                        >
                          Approve
                        </button>
                        <button className="btn-secondary text-xs py-1.5 px-3" onClick={() => startEdit(q)}>
                          Edit
                        </button>
                        <button
                          className="btn-secondary text-xs py-1.5 px-3"
                          onClick={() => updateQuestion.mutate({ id: q.id, payload: { status: 'REJECTED' } })}
                        >
                          Reject
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <button className="btn-secondary text-xs py-1.5 px-3" onClick={() => regenerateQ.mutate(q.id)}>
                          <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                        </button>
                        <button className="btn-secondary text-xs py-1.5 px-2.5 text-rose-600" onClick={() => deleteQ.mutate(q.id)} aria-label="Delete question">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
