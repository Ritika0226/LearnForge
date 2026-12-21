import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Circle,
  Download,
  FileText,
  Layers,
  Megaphone,
  MessageSquareText,
  Play,
  Send,
  Trash2,
} from 'lucide-react';
import { apiRequest, ApiError, getApiUrl, parseJsonArray } from '../lib/api';
import { useToast } from '../hooks/useToast';
import { EmptyState, Skeleton, StatusBadge } from '../components/UI';

type Tab = 'learn' | 'quizzes' | 'chat' | 'flashcards' | 'announcements';

export function StudentCoursePage() {
  const { courseId = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [tab, setTab] = useState<Tab>('learn');
  const [chatInput, setChatInput] = useState('');
  const [flippedId, setFlippedId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['course', courseId],
    queryFn: () => apiRequest(`/courses/${courseId}`),
  });

  const { data: chatData } = useQuery({
    queryKey: ['course-chat', courseId],
    queryFn: () => apiRequest(`/courses/${courseId}/chat`),
    enabled: tab === 'chat',
  });

  const { data: fcData } = useQuery({
    queryKey: ['course-flashcards', courseId],
    queryFn: () => apiRequest(`/courses/${courseId}/flashcards`),
    enabled: tab === 'flashcards',
  });

  const toggleComplete = useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      apiRequest(`/materials/${id}/complete`, { method: 'POST', body: JSON.stringify({ completed }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['course', courseId] }),
  });

  const startQuiz = useMutation({
    mutationFn: (quizId: string) => apiRequest(`/quizzes/${quizId}/start`, { method: 'POST' }),
    onSuccess: (res) => navigate(`/student/attempts/${res.attempt.id}`),
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Unable to start quiz', 'error'),
  });

  const sendChat = useMutation({
    mutationFn: () =>
      apiRequest(`/courses/${courseId}/chat`, {
        method: 'POST',
        body: JSON.stringify({ message: chatInput }),
      }),
    onSuccess: () => {
      setChatInput('');
      qc.invalidateQueries({ queryKey: ['course-chat', courseId] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Chat error', 'error'),
  });

  const clearChat = useMutation({
    mutationFn: () => apiRequest(`/courses/${courseId}/chat`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['course-chat', courseId] }),
  });

  const setFcProgress = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'KNOWN' | 'NEEDS_REVIEW' }) =>
      apiRequest(`/flashcards/${id}/progress`, { method: 'POST', body: JSON.stringify({ status }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['course-flashcards', courseId] }),
  });

  if (isLoading) return <div className="space-y-4"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-64 w-full" /></div>;
  if (!data?.course) return <EmptyState title="Course not found" description="Enroll from the catalog to access this course." />;

  const { course, materials, quizzes, announcements } = data;
  const messages = chatData?.messages ?? [];
  const flashcards = fcData?.flashcards ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/student" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-brand-600 mb-2">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Catalog
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{course.title}</h1>
          <p className="text-sm text-slate-500">By {course.instructor_name} • {course.category} • {course.level}</p>
        </div>
        {course.progress_percent === 100 && (
          <a href={getApiUrl(`/courses/${courseId}/certificate`)} className="btn-primary text-xs">
            <Award className="h-4 w-4" /> Download Certificate (PDF)
          </a>
        )}
      </div>

      {/* Progress Bar */}
      <div className="card space-y-2 py-4">
        <div className="flex justify-between text-sm font-medium">
          <span>Course Progress</span>
          <span>{course.progress_percent}% ({course.completed_materials}/{course.total_materials} materials)</span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div className="h-full bg-brand-600 transition-all duration-300" style={{ width: `${course.progress_percent}%` }} />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800 pb-px">
        {([
          { id: 'learn', label: 'Materials', icon: <FileText className="h-4 w-4" /> },
          { id: 'quizzes', label: 'Quizzes', icon: <Play className="h-4 w-4" /> },
          { id: 'chat', label: 'AI Study Chat', icon: <MessageSquareText className="h-4 w-4" /> },
          { id: 'flashcards', label: 'Flashcards', icon: <Layers className="h-4 w-4" /> },
          { id: 'announcements', label: 'Announcements', icon: <Megaphone className="h-4 w-4" /> },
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

      {/* MATERIALS */}
      {tab === 'learn' && (
        <div className="space-y-3">
          {materials.map((m: any) => {
            const done = Boolean(m.completed);
            return (
              <div key={m.id} className="card flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => toggleComplete.mutate({ id: m.id, completed: !done })}
                    aria-label={done ? 'Mark incomplete' : 'Mark complete'}
                    className="text-brand-600"
                  >
                    {done ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <Circle className="h-5 w-5 text-slate-400" />}
                  </button>
                  <div>
                    <p className={`font-semibold ${done ? 'text-slate-500 line-through' : 'text-slate-900 dark:text-white'}`}>{m.title}</p>
                    <p className="text-xs text-slate-500">{m.original_name} • {(m.size / 1024).toFixed(1)} KB</p>
                  </div>
                </div>
                <a href={getApiUrl(`/materials/${m.id}/download`)} className="btn-secondary text-xs py-1.5">
                  <Download className="h-3.5 w-3.5" /> View / Download
                </a>
              </div>
            );
          })}
        </div>
      )}

      {/* QUIZZES */}
      {tab === 'quizzes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {quizzes.length === 0 ? (
            <EmptyState title="No published quizzes" description="Your instructor hasn't published any quizzes yet." />
          ) : (
            quizzes.map((q: any) => (
              <div key={q.id} className="card space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-slate-900 dark:text-white">{q.title}</h3>
                  <StatusBadge status={q.mode} />
                </div>
                <p className="text-xs text-slate-500">
                  {q.mode === 'PRACTICE' ? 'Untimed • Instant feedback' : `${q.duration_minutes} minutes`} • Passing {q.passing_score}% • {q.approved_question_count} questions
                </p>
                {q.my_best_score !== null && (
                  <p className="text-xs font-semibold text-emerald-600">
                    Best score: {Number(q.my_best_score).toFixed(1)}% ({q.my_attempts_count} attempt{q.my_attempts_count === 1 ? '' : 's'})
                  </p>
                )}
                <button className="btn-primary w-full text-xs" onClick={() => startQuiz.mutate(q.id)} disabled={startQuiz.isPending}>
                  <Play className="h-3.5 w-3.5" /> {q.mode === 'PRACTICE' ? 'Start Practice' : 'Start / Resume Exam'}
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* AI STUDY CHAT */}
      {tab === 'chat' && (
        <div className="card flex flex-col h-[500px] p-0 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3">
            <div>
              <h3 className="font-bold text-sm">Grounded AI Study Assistant</h3>
              <p className="text-[11px] text-slate-500">Answers ONLY from course materials with citations. Refuses off-topic & injection prompts.</p>
            </div>
            <button onClick={() => clearChat.mutate()} className="btn-secondary text-xs py-1 px-2">
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 ? (
              <p className="text-sm text-slate-400 text-center mt-10">Ask a question about the course materials (e.g., "What does 3NF remove?").</p>
            ) : (
              messages.map((msg: any) => {
                const cites = parseJsonArray<string>(msg.citations);
                return (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'USER' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-xl px-4 py-2.5 text-sm ${
                        msg.role === 'USER'
                          ? 'bg-brand-600 text-white'
                          : msg.refused
                            ? 'bg-amber-50 border border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200'
                            : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                      {cites.length > 0 && (
                        <p className="mt-1.5 text-[11px] opacity-75 font-mono">
                          Sources: {cites.join(', ')}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <form
            className="border-t border-slate-200 dark:border-slate-800 p-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (chatInput.trim().length >= 2) sendChat.mutate();
            }}
          >
            <input
              className="input flex-1"
              placeholder="Ask about this course..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
            />
            <button type="submit" className="btn-primary" disabled={sendChat.isPending || chatInput.trim().length < 2}>
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* FLASHCARDS */}
      {tab === 'flashcards' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {flashcards.length === 0 ? (
            <EmptyState title="No approved flashcards" description="Your instructor hasn't approved flashcards for this course yet." />
          ) : (
            flashcards.map((fc: any) => {
              const isFlipped = flippedId === fc.id;
              return (
                <div key={fc.id} className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setFlippedId(isFlipped ? null : fc.id)}
                    className="w-full h-44 card flex flex-col items-center justify-center text-center cursor-pointer hover:border-brand-400 transition"
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">
                      {isFlipped ? 'Answer (click to flip)' : 'Question (click to reveal)'}
                    </span>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {isFlipped ? fc.back : fc.front}
                    </p>
                  </button>
                  <div className="flex gap-2 justify-between items-center">
                    <span className="text-[11px] text-slate-500">Status: {fc.progress_status}</span>
                    <div className="flex gap-1.5">
                      <button className="btn-secondary text-xs py-1 px-2 text-emerald-700" onClick={() => setFcProgress.mutate({ id: fc.id, status: 'KNOWN' })}>
                        Known
                      </button>
                      <button className="btn-secondary text-xs py-1 px-2 text-amber-700" onClick={() => setFcProgress.mutate({ id: fc.id, status: 'NEEDS_REVIEW' })}>
                        Review
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ANNOUNCEMENTS */}
      {tab === 'announcements' && (
        <div className="space-y-3">
          {announcements.length === 0 ? (
            <EmptyState title="No announcements" description="Course updates from your instructor will appear here." />
          ) : (
            announcements.map((a: any) => (
              <div key={a.id} className="card">
                <h4 className="font-bold">{a.title}</h4>
                <p className="text-xs text-slate-500 mb-2">{a.author_name} • {new Date(a.created_at).toLocaleDateString()}</p>
                <p className="text-sm whitespace-pre-wrap">{a.body}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
