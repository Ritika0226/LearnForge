import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Line, LineChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Award, Trash2 } from 'lucide-react';
import { apiRequest, getApiUrl, parseJsonArray } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { EmptyState, Skeleton } from '../components/UI';

export function StudentProgressPage() {
  const { user } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ['my-history'],
    queryFn: () => apiRequest('/attempts/me/history'),
  });

  const { data: coursesData } = useQuery({
    queryKey: ['my-enrolled-courses'],
    queryFn: () => apiRequest('/courses?mine=true'),
  });

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  const attempts = data?.attempts ?? [];
  const courses = coursesData?.courses ?? [];
  const summary = data?.summary ?? { totalAttempts: 0, passedCount: 0, bestScore: 0, avgScore: 0 };

  const chartData = [...attempts].reverse().map((a: any, i: number) => ({
    label: `#${i + 1}`,
    score: Number(a.percentage ?? 0),
    quiz: a.quiz_title,
  }));

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-slate-500">Welcome back, {user?.name}</p>
        <h1 className="mt-1 text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          My progress
        </h1>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="stat-card">
          <p className="text-xs text-slate-500">Courses enrolled</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{courses.length}</p>
        </div>
        <div className="stat-card">
          <p className="text-xs text-slate-500">Average score</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{summary.avgScore}%</p>
        </div>
        <div className="stat-card">
          <p className="text-xs text-slate-500">Best score</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{summary.bestScore}%</p>
        </div>
        <div className="stat-card">
          <p className="text-xs text-slate-500">Passed quizzes</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{summary.passedCount}</p>
        </div>
      </div>

      {/* Score Chart + Course Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card lg:col-span-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Score over time</h3>
          {chartData.length > 0 ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} vertical={false} />
                  <XAxis dataKey="label" fontSize={12} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} fontSize={12} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="score" stroke="#4f46e5" strokeWidth={2.5} dot={{ r: 4, fill: '#4f46e5' }} name="Score %" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">
              Complete a quiz to see your score trend.
            </div>
          )}
        </div>

        <div className="card flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Enrolled courses</h3>
            {courses.length === 0 ? (
              <p className="text-xs text-slate-400">No enrolled courses yet.</p>
            ) : (
              courses.slice(0, 4).map((c: any) => (
                <div key={c.id} className="space-y-1.5">
                  <div className="flex justify-between text-xs font-medium">
                    <Link to={`/student/courses/${c.id}`} className="truncate hover:text-brand-600 pr-2">
                      {c.title}
                    </Link>
                    <span className="text-slate-500">{c.material_count} items</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand-600"
                      style={{ width: c.published_quiz_count > 0 ? '70%' : '35%' }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
          {courses[0] && (
            <a href={getApiUrl(`/courses/${courses[0].id}/certificate`)} className="btn-emerald w-full text-xs py-2.5">
              <Award className="h-4 w-4" /> Download certificate
            </a>
          )}
        </div>
      </div>

      {/* Recent Attempts Table */}
      <div className="card">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Recent attempts</h3>
        {attempts.length === 0 ? (
          <EmptyState title="No quiz attempts yet" description="Enroll in a course and take your first quiz to see your progress." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Recent attempt</th>
                  <th className="py-2.5 pr-4">Score</th>
                  <th className="py-2.5 pr-4">Result</th>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {attempts.map((a: any) => (
                  <tr key={a.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">
                      {a.course_title} · {a.quiz_title}
                    </td>
                    <td className="py-3 pr-4 font-semibold">{Number(a.percentage).toFixed(0)}%</td>
                    <td className="py-3 pr-4">
                      <span className={`font-semibold text-xs ${a.passed ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {a.passed ? 'Passed' : 'Retry'}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500">
                      {a.submitted_at ? new Date(a.submitted_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—'}
                    </td>
                    <td className="py-3 text-right">
                      <Link to={`/student/attempts/${a.id}/results`} className="text-brand-600 text-xs font-semibold hover:underline">
                        View results
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function BookmarksPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['bookmarks'],
    queryFn: () => apiRequest('/bookmarks'),
  });
  const remove = useMutation({
    mutationFn: (qId: string) => apiRequest(`/questions/${qId}/bookmark`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bookmarks'] }),
  });

  if (isLoading) return <Skeleton className="h-48 w-full" />;
  const items = data?.bookmarks ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold tracking-tight">Bookmarked questions</h1>
      {items.length === 0 ? (
        <EmptyState title="No bookmarks yet" description="Save challenging questions from your quiz results to review later." />
      ) : (
        <div className="space-y-4">
          {items.map((b: any) => (
            <div key={b.id} className="card space-y-2">
              <div className="flex justify-between items-start gap-2">
                <span className="text-xs font-medium text-brand-600">{b.course_title} · {b.difficulty}</span>
                <button className="btn-secondary text-xs py-1 px-2" onClick={() => remove.mutate(b.question_id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="font-semibold">{b.text}</p>
              <p className="text-xs text-slate-500"><strong>Explanation:</strong> {b.explanation}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MistakesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['mistakes'],
    queryFn: () => apiRequest('/attempts/me/mistakes'),
  });

  if (isLoading) return <Skeleton className="h-48 w-full" />;
  const items = data?.mistakes ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold tracking-tight">Review mistakes</h1>
      {items.length === 0 ? (
        <EmptyState title="No missed questions!" description="Great work! Questions you miss on future quizzes will appear here for targeted review." />
      ) : (
        <div className="space-y-4">
          {items.map((m: any) => {
            const opts = parseJsonArray<string>(m.options);
            const correct = parseJsonArray<number>(m.correct_indexes);
            return (
              <div key={m.question_id} className="card space-y-2">
                <p className="text-xs text-slate-500">{m.course_title} · {m.quiz_title}</p>
                <p className="font-semibold">{m.text}</p>
                <p className="text-sm text-emerald-700 dark:text-emerald-400">
                  Correct answer(s): {correct.map((i) => opts[i]).join(', ')}
                </p>
                <p className="text-xs text-slate-500">{m.explanation}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
