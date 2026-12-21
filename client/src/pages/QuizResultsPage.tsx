import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Bookmark, CheckCircle2, XCircle, Lock } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useToast } from '../hooks/useToast';
import { Skeleton, StatusBadge } from '../components/UI';

export function QuizResultsPage() {
  const { attemptId = '' } = useParams();
  const { toast } = useToast();

  const { data, isLoading } = useQuery({
    queryKey: ['attempt-results', attemptId],
    queryFn: () => apiRequest(`/attempts/${attemptId}`),
  });

  const bookmarkMutation = useMutation({
    mutationFn: (questionId: string) =>
      apiRequest(`/questions/${questionId}/bookmark`, { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: () => toast('Question bookmarked!', 'success'),
  });

  if (isLoading) return <div className="max-w-4xl mx-auto space-y-4"><Skeleton className="h-32 w-full" /><Skeleton className="h-64 w-full" /></div>;
  if (!data?.attempt) return <p className="text-center text-slate-500">Attempt not found.</p>;

  const { attempt, resultsHidden, hideReason, questions } = data;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Link to={`/student/courses/${attempt.courseId}`} className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-brand-600">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to {attempt.courseTitle}
      </Link>

      {resultsHidden ? (
        <div className="card text-center py-12 space-y-3">
          <Lock className="h-10 w-10 mx-auto text-slate-400" />
          <h1 className="text-xl font-bold">Submission Recorded</h1>
          <p className="text-sm text-slate-500">{hideReason}</p>
        </div>
      ) : (
        <>
          <div className="card flex flex-wrap items-center justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{attempt.quizTitle}</p>
              <h1 className="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
                {attempt.percentage}%{' '}
                <span className="text-lg font-medium text-slate-500">
                  ({attempt.score} / {attempt.total})
                </span>
              </h1>
              <div className="mt-2 flex items-center gap-2">
                <StatusBadge status={attempt.passed ? 'PASSED' : 'REJECTED'} />
                <StatusBadge status={attempt.status} />
                {attempt.tabSwitchCount > 0 && (
                  <span className="text-xs text-slate-500">Tab switches logged: {attempt.tabSwitchCount}</span>
                )}
              </div>
            </div>
            <Link to="/student/progress" className="btn-secondary">
              View All Progress
            </Link>
          </div>

          <div className="space-y-4">
            {questions.map((q: any, idx: number) => (
              <div key={q.id} className="card space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {q.isCorrect ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-600 shrink-0" />
                    )}
                    <span className="text-xs font-bold text-slate-500">Q{idx + 1}</span>
                    <span className="badge bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{q.type}</span>
                  </div>
                  <button onClick={() => bookmarkMutation.mutate(q.id)} className="btn-secondary text-xs py-1 px-2" title="Bookmark question">
                    <Bookmark className="h-3.5 w-3.5" /> Save
                  </button>
                </div>

                <p className="font-semibold text-slate-900 dark:text-white">{q.text}</p>

                <ul className="space-y-1.5 text-sm">
                  {q.options.map((opt: string, optIdx: number) => {
                    const isCorrect = q.correctIndexes.includes(optIdx);
                    const isSelected = q.selectedIndexes.includes(optIdx);
                    return (
                      <li
                        key={optIdx}
                        className={`rounded-lg border px-3 py-2 ${
                          isCorrect
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200 font-medium'
                            : isSelected
                              ? 'border-rose-300 bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
                              : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {String.fromCharCode(65 + optIdx)}. {opt}
                        {isCorrect && ' (Correct)'}
                        {isSelected && !isCorrect && ' (Your answer)'}
                      </li>
                    );
                  })}
                </ul>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  <strong>Explanation:</strong> {q.explanation}
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
