import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Copy,
  Download,
  FileText,
  Layers,
  Megaphone,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest, ApiError, getApiUrl } from '../lib/api';
import { useToast } from '../hooks/useToast';
import { ConfirmDialog, EmptyState, Skeleton, StatusBadge } from '../components/UI';

type Tab = 'materials' | 'quizzes' | 'analytics' | 'roster' | 'announcements' | 'flashcards' | 'assistant';

export function InstructorCoursePage() {
  const { courseId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();

  const initialTab = (searchParams.get('tab') as Tab) || 'materials';
  const [tab, setTab] = useState<Tab>(
    ['materials', 'quizzes', 'analytics', 'roster', 'announcements', 'flashcards', 'assistant'].includes(initialTab)
      ? initialTab
      : 'materials'
  );
  useEffect(() => {
    const t = searchParams.get('tab') as Tab;
    if (t && ['materials', 'quizzes', 'analytics', 'roster', 'announcements', 'flashcards', 'assistant'].includes(t)) {
      setTab(t);
    }
  }, [searchParams]);
  const [quizTitle, setQuizTitle] = useState('');
  const [quizMode, setQuizMode] = useState<'EXAM' | 'PRACTICE'>('EXAM');
  const [quizDuration, setQuizDuration] = useState(20);
  const [quizPassingScore, setQuizPassingScore] = useState(60);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [fcFront, setFcFront] = useState('');
  const [fcBack, setFcBack] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [assistantDraft, setAssistantDraft] = useState<{ content: string; items?: string[] } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['course', courseId],
    queryFn: () => apiRequest(`/courses/${courseId}`),
  });

  const { data: analyticsData } = useQuery({
    queryKey: ['course-analytics', courseId],
    queryFn: () => apiRequest(`/courses/${courseId}/analytics`),
    enabled: tab === 'analytics',
  });

  const { data: rosterData } = useQuery({
    queryKey: ['course-roster', courseId],
    queryFn: () => apiRequest(`/courses/${courseId}/roster`),
    enabled: tab === 'roster',
  });

  const { data: flashcardData } = useQuery({
    queryKey: ['course-flashcards', courseId],
    queryFn: () => apiRequest(`/courses/${courseId}/flashcards`),
    enabled: tab === 'flashcards',
  });

  const publishCourse = useMutation({
    mutationFn: (status: 'PUBLISHED' | 'DRAFT') =>
      apiRequest(`/courses/${courseId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: (_d, status) => {
      toast(`Course ${status === 'PUBLISHED' ? 'published' : 'moved to draft'}!`, 'success');
      qc.invalidateQueries({ queryKey: ['course', courseId] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Status update failed', 'error'),
  });

  const deleteCourse = useMutation({
    mutationFn: () => apiRequest(`/courses/${courseId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Course deleted', 'info');
      navigate('/instructor');
    },
  });

  const uploadMaterial = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return apiRequest(`/courses/${courseId}/materials`, { method: 'POST', body: fd });
    },
    onSuccess: (res) => {
      const flagged = res.material?.injection_flagged;
      toast(
        flagged
          ? 'Material uploaded with PROMPT-INJECTION warning! Suspicious lines were neutralized.'
          : 'Material uploaded and indexed successfully.',
        flagged ? 'error' : 'success'
      );
      qc.invalidateQueries({ queryKey: ['course', courseId] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Upload failed', 'error'),
  });

  const deleteMaterial = useMutation({
    mutationFn: (id: string) => apiRequest(`/materials/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Material removed', 'info');
      qc.invalidateQueries({ queryKey: ['course', courseId] });
    },
  });

  const createQuiz = useMutation({
    mutationFn: () =>
      apiRequest(`/courses/${courseId}/quizzes`, {
        method: 'POST',
        body: JSON.stringify({
          title: quizTitle,
          mode: quizMode,
          durationMinutes: Number(quizDuration) || 20,
          passingScore: Number(quizPassingScore) || 60,
          shuffleQuestions: true,
          shuffleOptions: true,
        }),
      }),
    onSuccess: (res) => {
      toast('Quiz created!', 'success');
      setQuizTitle('');
      setQuizDuration(20);
      setQuizPassingScore(60);
      qc.invalidateQueries({ queryKey: ['course', courseId] });
      navigate(`/instructor/quizzes/${res.quiz.id}`);
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed to create quiz', 'error'),
  });

  const duplicateQuiz = useMutation({
    mutationFn: (quizId: string) => apiRequest(`/quizzes/${quizId}/duplicate`, { method: 'POST' }),
    onSuccess: () => {
      toast('Quiz duplicated as draft', 'success');
      qc.invalidateQueries({ queryKey: ['course', courseId] });
    },
  });

  const postAnnouncement = useMutation({
    mutationFn: () =>
      apiRequest(`/courses/${courseId}/announcements`, {
        method: 'POST',
        body: JSON.stringify({ title: annTitle, body: annBody }),
      }),
    onSuccess: () => {
      toast('Announcement posted', 'success');
      setAnnTitle('');
      setAnnBody('');
      qc.invalidateQueries({ queryKey: ['course', courseId] });
    },
  });

  const createManualFlashcard = useMutation({
    mutationFn: () =>
      apiRequest(`/courses/${courseId}/flashcards`, {
        method: 'POST',
        body: JSON.stringify({ front: fcFront, back: fcBack }),
      }),
    onSuccess: () => {
      toast('Flashcard added & approved!', 'success');
      setFcFront('');
      setFcBack('');
      qc.invalidateQueries({ queryKey: ['course-flashcards', courseId] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed to add flashcard', 'error'),
  });

  const generateFlashcards = useMutation({
    mutationFn: () => apiRequest(`/courses/${courseId}/flashcards/generate`, { method: 'POST', body: JSON.stringify({ count: 6 }) }),
    onSuccess: (res) => {
      toast(`Generated ${res.generatedCount} pending flashcards for review.`, 'success');
      qc.invalidateQueries({ queryKey: ['course-flashcards', courseId] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Flashcard generation failed', 'error'),
  });

  const setFlashcardStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiRequest(`/flashcards/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['course-flashcards', courseId] }),
  });

  const runAssistant = useMutation({
    mutationFn: (task: 'COURSE_DESCRIPTION' | 'LEARNING_OBJECTIVES' | 'STUDY_NOTES') =>
      apiRequest(`/courses/${courseId}/assistant`, { method: 'POST', body: JSON.stringify({ task }) }),
    onSuccess: (res) => setAssistantDraft(res.draft),
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Assistant failed', 'error'),
  });

  if (isLoading) return <div className="space-y-4"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-64 w-full" /></div>;
  if (!data?.course) return <EmptyState title="Course not found" description="This course may have been deleted." />;

  const { course, materials, quizzes, announcements } = data;
  const overview = analyticsData?.overview;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/instructor" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-brand-600 mb-2">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{course.title}</h1>
            <StatusBadge status={course.status} />
          </div>
          <p className="mt-1 text-sm text-slate-500">{course.category} • {course.level}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="btn-secondary"
            onClick={() => publishCourse.mutate(course.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED')}
          >
            {course.status === 'PUBLISHED' ? 'Unpublish' : 'Publish Course'}
          </button>
          <button className="btn-danger" onClick={() => setDeleteConfirm(true)}>
            <Trash2 className="h-4 w-4" /> Delete
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800 pb-px">
        {([
          { id: 'materials', label: 'Materials', icon: <FileText className="h-4 w-4" /> },
          { id: 'quizzes', label: 'Quizzes', icon: <Sparkles className="h-4 w-4" /> },
          { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
          { id: 'roster', label: 'Roster', icon: <Users className="h-4 w-4" /> },
          { id: 'announcements', label: 'Announcements', icon: <Megaphone className="h-4 w-4" /> },
          { id: 'flashcards', label: 'Flashcards', icon: <Layers className="h-4 w-4" /> },
          { id: 'assistant', label: 'AI Assistant', icon: <Sparkles className="h-4 w-4" /> },
        ] as Array<{ id: Tab; label: string; icon: React.ReactNode }>).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium border-b-2 transition ${
              tab === t.id
                ? 'border-brand-600 text-brand-600 dark:text-brand-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* MATERIALS TAB */}
      {tab === 'materials' && (
        <div className="space-y-4">
          <div className="card flex flex-wrap items-center justify-between gap-4 border-dashed border-2 border-slate-300 dark:border-slate-700">
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white">Upload PDF or DOCX Material</h3>
              <p className="text-xs text-slate-500">Max 10MB. Validated by extension, MIME, and magic bytes. Legacy .doc rejected.</p>
            </div>
            <label className="btn-primary cursor-pointer">
              <Upload className="h-4 w-4" />
              <span>{uploadMaterial.isPending ? 'Processing...' : 'Choose File'}</span>
              <input
                type="file"
                accept=".pdf,.docx"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadMaterial.mutate(file);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {materials.length === 0 ? (
            <EmptyState title="No materials uploaded" description="Upload a PDF or DOCX file to enable publishing and AI quiz generation." />
          ) : (
            <div className="space-y-2">
              {materials.map((m: any) => (
                <div key={m.id} className="card flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <FileText className="h-4 w-4 text-brand-600 shrink-0" />
                      <span className="font-medium text-slate-900 dark:text-white truncate">{m.title}</span>
                      {Boolean(m.injection_flagged) && (
                        <span className="badge bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300">
                          <AlertTriangle className="h-3 w-3" /> Prompt Injection Flagged
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{m.original_name} • {(m.size / 1024).toFixed(1)} KB</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <a href={getApiUrl(`/materials/${m.id}/download`)} className="btn-secondary text-xs py-1.5 px-3">
                      <Download className="h-3.5 w-3.5" /> Download
                    </a>
                    <button onClick={() => deleteMaterial.mutate(m.id)} className="btn-secondary text-xs py-1.5 px-2.5 text-rose-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* QUIZZES TAB */}
      {tab === 'quizzes' && (
        <div className="space-y-4">
          <form
            className="card flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              createQuiz.mutate();
            }}
          >
            <div className="flex-1 min-w-[200px]">
              <label className="label">New Quiz Title</label>
              <input className="input" required minLength={3} value={quizTitle} onChange={(e) => setQuizTitle(e.target.value)} placeholder="e.g., Midterm Assessment" />
            </div>
            <div className="w-40">
              <label className="label">Mode</label>
              <select className="input" value={quizMode} onChange={(e) => setQuizMode(e.target.value as any)}>
                <option value="EXAM">Exam (Timed)</option>
                <option value="PRACTICE">Practice</option>
              </select>
            </div>
            <div className="w-28">
              <label className="label">Duration (m)</label>
              <input
                type="number"
                min={1}
                max={360}
                className="input"
                value={quizDuration}
                onChange={(e) => setQuizDuration(Number(e.target.value))}
              />
            </div>
            <div className="w-28">
              <label className="label">Passing %</label>
              <input
                type="number"
                min={0}
                max={100}
                className="input"
                value={quizPassingScore}
                onChange={(e) => setQuizPassingScore(Number(e.target.value))}
              />
            </div>
            <button type="submit" className="btn-primary" disabled={createQuiz.isPending}>
              <Plus className="h-4 w-4" /> Create Quiz
            </button>
          </form>

          {quizzes.length === 0 ? (
            <EmptyState title="No quizzes yet" description="Create a quiz to generate AI questions and review them before publishing." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {quizzes.map((q: any) => (
                <div key={q.id} className="card space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-slate-900 dark:text-white">{q.title}</h3>
                    <div className="flex gap-1.5">
                      <StatusBadge status={q.mode} />
                      <StatusBadge status={q.status} />
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">
                    {q.duration_minutes} min • Passing {q.passing_score}% • {q.approved_question_count} approved / {q.pending_question_count} pending
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <Link to={`/instructor/quizzes/${q.id}`} className="btn-primary text-xs py-1.5 flex-1">
                      Open Review & AI Generator
                    </Link>
                    <button onClick={() => duplicateQuiz.mutate(q.id)} className="btn-secondary text-xs py-1.5 px-2.5" title="Duplicate quiz">
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ANALYTICS TAB (Recharts + MySQL 8 Window Functions) */}
      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Attempts', value: overview?.totalAttempts ?? 0 },
              { label: 'Avg / Median Score', value: `${overview?.averageScore ?? 0}% / ${overview?.medianScore ?? 0}%` },
              { label: 'Pass Rate', value: `${overview?.passRate ?? 0}%` },
              { label: 'Completion Rate', value: `${overview?.completionRate ?? 0}%` },
            ].map((s) => (
              <div key={s.label} className="card">
                <p className="text-xs text-slate-500">{s.label}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{s.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card">
              <h3 className="font-bold mb-4 text-slate-900 dark:text-white">Score Distribution</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analyticsData?.distribution ?? []}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="bucket" fontSize={12} />
                    <YAxis allowDecimals={false} fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <h3 className="font-bold mb-4 text-slate-900 dark:text-white">Attempts & Average Score Over Time</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={analyticsData?.overTime ?? []}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="day" fontSize={12} />
                    <YAxis fontSize={12} />
                    <Tooltip />
                    <Line type="monotone" dataKey="avg_score" stroke="#0d9488" strokeWidth={2.5} name="Avg Score %" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="card">
            <h3 className="font-bold mb-3 text-slate-900 dark:text-white">Most-Missed Questions (Difficulty Index)</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs uppercase text-slate-500">
                    <th className="py-2 pr-4">Question</th>
                    <th className="py-2 pr-4">Responses</th>
                    <th className="py-2 pr-4">Difficulty Index</th>
                    <th className="py-2">Percent Rank</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(analyticsData?.questionStats ?? []).map((qs: any) => (
                    <tr key={qs.id}>
                      <td className="py-2.5 pr-4 max-w-md truncate">{qs.text}</td>
                      <td className="py-2.5 pr-4">{qs.total_responses}</td>
                      <td className="py-2.5 pr-4 font-medium">{qs.difficulty_index}</td>
                      <td className="py-2.5">{qs.relative_rank}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ROSTER TAB */}
      {tab === 'roster' && (
        <div className="card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 dark:text-white">Enrolled Students</h3>
            <a href={getApiUrl(`/courses/${courseId}/roster/export`)} className="btn-secondary text-xs">
              <Download className="h-3.5 w-3.5" /> Export CSV
            </a>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs uppercase text-slate-500">
                  <th className="py-2 pr-4">Student</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Progress</th>
                  <th className="py-2 pr-4">Attempts</th>
                  <th className="py-2">Best Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(rosterData?.roster ?? []).map((r: any) => {
                  const pct = r.total_materials > 0 ? Math.round((r.completed_materials / r.total_materials) * 100) : 0;
                  return (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-4 font-medium">{r.name}</td>
                      <td className="py-2.5 pr-4 text-slate-500">{r.email}</td>
                      <td className="py-2.5 pr-4">{pct}% ({r.completed_materials}/{r.total_materials})</td>
                      <td className="py-2.5 pr-4">{r.attempts_count}</td>
                      <td className="py-2.5 font-semibold">{r.best_score !== null ? `${Number(r.best_score).toFixed(1)}%` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ANNOUNCEMENTS TAB */}
      {tab === 'announcements' && (
        <div className="space-y-4">
          <form
            className="card space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              postAnnouncement.mutate();
            }}
          >
            <h3 className="font-bold">Post Announcement</h3>
            <input className="input" required minLength={3} placeholder="Title" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} />
            <textarea className="input min-h-[70px]" required minLength={5} placeholder="Message to enrolled students..." value={annBody} onChange={(e) => setAnnBody(e.target.value)} />
            <button type="submit" className="btn-primary">Post Announcement</button>
          </form>
          {announcements.map((a: any) => (
            <div key={a.id} className="card">
              <h4 className="font-bold">{a.title}</h4>
              <p className="text-xs text-slate-500 mb-2">{a.author_name} • {new Date(a.created_at).toLocaleDateString()}</p>
              <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{a.body}</p>
            </div>
          ))}
        </div>
      )}

      {/* FLASHCARDS TAB */}
      {tab === 'flashcards' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500">
              Create flashcards manually below or generate them from uploaded materials with AI. Only approved cards are visible to students.
            </p>
            <button className="btn-primary text-xs" onClick={() => generateFlashcards.mutate()} disabled={generateFlashcards.isPending}>
              <Sparkles className="h-4 w-4" /> {generateFlashcards.isPending ? 'Generating...' : 'Generate Flashcards (AI)'}
            </button>
          </div>

          <form
            className="card space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              createManualFlashcard.mutate();
            }}
          >
            <h3 className="font-bold text-sm">Add Manual Flashcard</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                className="input"
                required
                minLength={3}
                placeholder="Front (Question / Concept)"
                value={fcFront}
                onChange={(e) => setFcFront(e.target.value)}
              />
              <input
                className="input"
                required
                minLength={3}
                placeholder="Back (Answer / Definition)"
                value={fcBack}
                onChange={(e) => setFcBack(e.target.value)}
              />
            </div>
            <button type="submit" className="btn-emerald text-xs" disabled={createManualFlashcard.isPending}>
              <Plus className="h-3.5 w-3.5" /> Add &amp; Approve Flashcard
            </button>
          </form>

          {(flashcardData?.flashcards ?? []).length === 0 ? (
            <EmptyState title="No flashcards yet" description="Add a flashcard manually above or click Generate Flashcards (AI)." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(flashcardData?.flashcards ?? []).map((fc: any) => (
                <div key={fc.id} className="card space-y-2">
                  <div className="flex justify-between items-start gap-2">
                    <p className="font-semibold text-sm">{fc.front}</p>
                    <StatusBadge status={fc.status} />
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{fc.back}</p>
                  <div className="flex gap-2 pt-2">
                    <button className="btn-emerald text-xs py-1 px-2.5" onClick={() => setFlashcardStatus.mutate({ id: fc.id, status: 'APPROVED' })}>Approve</button>
                    <button className="btn-secondary text-xs py-1 px-2.5" onClick={() => setFlashcardStatus.mutate({ id: fc.id, status: 'REJECTED' })}>Reject</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* AI COURSE ASSISTANT TAB */}
      {tab === 'assistant' && (
        <div className="card space-y-4">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white">AI Course Assistant (Drafts Only)</h3>
            <p className="text-xs text-slate-500">Generate grounded drafts directly from your uploaded materials.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-secondary" onClick={() => runAssistant.mutate('COURSE_DESCRIPTION')}>Draft Course Description</button>
            <button className="btn-secondary" onClick={() => runAssistant.mutate('LEARNING_OBJECTIVES')}>Draft Learning Objectives</button>
            <button className="btn-secondary" onClick={() => runAssistant.mutate('STUDY_NOTES')}>Draft Study Notes</button>
          </div>
          {assistantDraft && (
            <div className="rounded-lg border border-brand-200 bg-brand-50/50 p-4 dark:border-brand-800 dark:bg-brand-950/30 space-y-2">
              <p className="text-sm whitespace-pre-wrap">{assistantDraft.content}</p>
              {assistantDraft.items && (
                <ul className="list-disc pl-5 text-sm space-y-1">
                  {assistantDraft.items.map((item, idx) => <li key={idx}>{item}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={deleteConfirm}
        danger
        title="Delete this course?"
        description="All materials, quizzes, questions, and student attempts will be permanently removed."
        confirmLabel="Delete Course"
        onConfirm={() => deleteCourse.mutate()}
        onCancel={() => setDeleteConfirm(false)}
      />
    </div>
  );
}
