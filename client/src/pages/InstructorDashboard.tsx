import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, FileText, Plus, Users, AlertCircle, ArrowRight } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { useToast } from '../hooks/useToast';
import { EmptyState, Skeleton, StatusBadge } from '../components/UI';
import { CourseCoverBanner } from '../components/CourseCoverBanner';

const COVER_COLORS = ['#2563eb', '#0d9488', '#7c3aed', '#e11d48', '#d97706', '#059669'];

export function InstructorDashboard() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Computer Science');
  const [level, setLevel] = useState<'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'>('BEGINNER');
  const [coverColor, setCoverColor] = useState(COVER_COLORS[0]);

  const { data: statsData } = useQuery({
    queryKey: ['instructor-stats'],
    queryFn: () => apiRequest('/courses/instructor/stats'),
  });

  const { data: coursesData, isLoading } = useQuery({
    queryKey: ['instructor-courses'],
    queryFn: () => apiRequest('/courses?mine=true'),
  });

  const createCourse = useMutation({
    mutationFn: () =>
      apiRequest('/courses', {
        method: 'POST',
        body: JSON.stringify({ title, description, category, level, coverColor }),
      }),
    onSuccess: () => {
      toast('Course created as draft!', 'success');
      qc.invalidateQueries({ queryKey: ['instructor-courses'] });
      qc.invalidateQueries({ queryKey: ['instructor-stats'] });
      setShowCreate(false);
      setTitle('');
      setDescription('');
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed to create course', 'error'),
  });

  const stats = statsData?.stats ?? {};
  const courses = coursesData?.courses ?? [];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Instructor Dashboard</h1>
          <p className="text-sm text-slate-500">Manage your courses, upload materials, and review AI-generated quizzes.</p>
        </div>
        <button className="btn-primary" onClick={() => setShowCreate(true)}>
          <Plus className="h-4 w-4" /> New Course
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Courses', value: stats.total_courses ?? 0, icon: <BookOpen className="h-5 w-5 text-brand-600" /> },
          { label: 'Enrolled Students', value: stats.total_enrollments ?? 0, icon: <Users className="h-5 w-5 text-teal-600" /> },
          { label: 'Uploaded Materials', value: stats.total_materials ?? 0, icon: <FileText className="h-5 w-5 text-indigo-600" /> },
          { label: 'Pending AI Questions', value: stats.pending_questions ?? 0, icon: <AlertCircle className="h-5 w-5 text-amber-600" /> },
        ].map((card) => (
          <div key={card.label} className="card flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{card.value}</p>
            </div>
            {card.icon}
          </div>
        ))}
      </div>

      {showCreate && (
        <form
          className="card space-y-4 border-brand-300 dark:border-brand-700"
          onSubmit={(e) => {
            e.preventDefault();
            createCourse.mutate();
          }}
        >
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Create New Course</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="label">Course Title</label>
              <input className="input" required minLength={3} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Distributed Systems Fundamentals" />
            </div>
            <div className="md:col-span-2">
              <label className="label">Description</label>
              <textarea className="input min-h-[80px]" required minLength={10} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe what students will learn..." />
            </div>
            <div>
              <label className="label">Category</label>
              <input className="input" required value={category} onChange={(e) => setCategory(e.target.value)} />
            </div>
            <div>
              <label className="label">Level</label>
              <select className="input" value={level} onChange={(e) => setLevel(e.target.value as any)}>
                <option value="BEGINNER">Beginner</option>
                <option value="INTERMEDIATE">Intermediate</option>
                <option value="ADVANCED">Advanced</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="label">Cover Color</label>
              <div className="flex gap-2">
                {COVER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCoverColor(c)}
                    className={`h-7 w-7 rounded-full border-2 ${coverColor === c ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                    aria-label={`Select color ${c}`}
                  />
                ))}
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={createCourse.isPending}>
              {createCourse.isPending ? 'Creating...' : 'Create Course'}
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-48 w-full rounded-xl" />)}
        </div>
      ) : courses.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-10 w-10" />}
          title="No courses yet"
          description="Create your first course to upload PDF/DOCX materials and generate AI-powered quizzes."
          action={<button className="btn-primary" onClick={() => setShowCreate(true)}><Plus className="h-4 w-4" /> Create Course</button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {courses.map((c: any) => (
            <div key={c.id} className="card p-0 overflow-hidden flex flex-col hover:shadow-md transition">
              <CourseCoverBanner
                title={c.title}
                category={c.category}
                coverColor={c.cover_color}
                badge={<StatusBadge status={c.status} />}
              />
              <div className="p-5 flex-1 flex flex-col">
                <span className="inline-flex w-fit items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {c.category} • {c.level}
                </span>
                <h3 className="mt-2 font-bold text-slate-900 dark:text-white line-clamp-1">{c.title}</h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 line-clamp-2 flex-1">{c.description}</p>
                <div className="mt-4 flex items-center gap-4 text-xs text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <span>{c.material_count} materials</span>
                  <span>{c.published_quiz_count} quizzes</span>
                  <span>{c.enrollment_count} students</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Link to={`/instructor/courses/${c.id}?tab=quizzes`} className="btn-primary text-xs py-1.5">
                    Quizzes &amp; AI
                  </Link>
                  <Link to={`/instructor/courses/${c.id}?tab=flashcards`} className="btn-secondary text-xs py-1.5">
                    Flashcards
                  </Link>
                </div>
                <Link to={`/instructor/courses/${c.id}`} className="btn-secondary mt-2 w-full text-xs py-1.5">
                  Manage Course <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
