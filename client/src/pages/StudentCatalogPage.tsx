import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Search, ArrowRight, CheckCircle2 } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { useToast } from '../hooks/useToast';
import { EmptyState, Skeleton } from '../components/UI';
import { CourseCoverBanner } from '../components/CourseCoverBanner';

export function StudentCatalogPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [level, setLevel] = useState('');

  const { data: catData } = useQuery({
    queryKey: ['course-categories'],
    queryFn: () => apiRequest('/courses/categories'),
  });

  const queryString = new URLSearchParams({
    ...(search ? { search } : {}),
    ...(category ? { category } : {}),
    ...(level ? { level } : {}),
  }).toString();

  const { data, isLoading } = useQuery({
    queryKey: ['catalog-courses', queryString],
    queryFn: () => apiRequest(`/courses${queryString ? `?${queryString}` : ''}`),
  });

  const enrollMutation = useMutation({
    mutationFn: ({ id, enroll }: { id: string; enroll: boolean }) =>
      apiRequest(`/courses/${id}/enroll`, { method: enroll ? 'POST' : 'DELETE' }),
    onSuccess: (_d, vars) => {
      toast(vars.enroll ? 'Enrolled in course!' : 'Unenrolled from course.', 'success');
      qc.invalidateQueries({ queryKey: ['catalog-courses'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Action failed', 'error'),
  });

  const courses = data?.courses ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Course Catalog</h1>
        <p className="text-sm text-slate-500">Explore published courses, enroll to access materials, AI study chat, and assessments.</p>
      </div>

      <div className="card flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Search courses..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="input w-44" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All Categories</option>
          {(catData?.categories ?? []).map((cat: string) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
        <select className="input w-40" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">All Levels</option>
          <option value="BEGINNER">Beginner</option>
          <option value="INTERMEDIATE">Intermediate</option>
          <option value="ADVANCED">Advanced</option>
        </select>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-52 w-full rounded-xl" />)}
        </div>
      ) : courses.length === 0 ? (
        <EmptyState icon={<BookOpen className="h-10 w-10" />} title="No courses match your filters" description="Try clearing your search or selecting another category." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {courses.map((c: any) => {
            const enrolled = Boolean(c.is_enrolled);
            return (
              <div key={c.id} className="card p-0 overflow-hidden flex flex-col hover:shadow-md transition">
                <CourseCoverBanner
                  title={c.title}
                  category={c.category}
                  coverColor={c.cover_color}
                  badge={
                    enrolled ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 shadow-sm">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Enrolled
                      </span>
                    ) : undefined
                  }
                />
                <div className="p-5 flex-1 flex flex-col">
                  <span className="inline-flex w-fit items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {c.category} • {c.level}
                  </span>
                  <h3 className="mt-2 font-bold text-slate-900 dark:text-white">{c.title}</h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 line-clamp-2 flex-1">{c.description}</p>
                  <p className="mt-3 text-xs text-slate-500">By {c.instructor_name} • {c.material_count} materials • {c.published_quiz_count} quizzes</p>
                  <div className="mt-4 flex gap-2">
                    {enrolled ? (
                      <>
                        <Link to={`/student/courses/${c.id}`} className="btn-primary text-xs py-2 flex-1">
                          Open Course <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          className="btn-secondary text-xs py-2"
                          onClick={() => enrollMutation.mutate({ id: c.id, enroll: false })}
                        >
                          Leave
                        </button>
                      </>
                    ) : (
                      <button
                        className="btn-primary text-xs py-2 w-full"
                        onClick={() => enrollMutation.mutate({ id: c.id, enroll: true })}
                      >
                        Enroll Now
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
