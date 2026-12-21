import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Check,
  FileCheck2,
  MessageSquareText,
  Moon,
  ShieldCheck,
  Sun,
  Timer,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { LearnForgeLogo } from '../components/LearnForgeLogo';
import { FloatingBooks3D } from '../components/FloatingBooks3D';

interface ProofItem {
  id: number;
  question: string;
  answer: string;
  pageLabel: string;
}

const PROOF_ITEMS: ProofItem[] = [
  {
    id: 1,
    question: 'Which join returns only rows that match in both tables?',
    answer: 'INNER JOIN',
    pageLabel: 'Quote found on p. 12',
  },
  {
    id: 2,
    question: 'In a LEFT JOIN, what do unmatched right-table columns contain?',
    answer: 'NULL',
    pageLabel: 'Quote found on p. 12',
  },
  {
    id: 3,
    question: 'What does a CROSS JOIN produce?',
    answer: 'Every pairing of rows from both tables',
    pageLabel: 'Quote found on p. 12',
  },
];

const FEATURES = [
  {
    icon: FileCheck2,
    tag: 'AI Grounding',
    title: 'Quote-verified questions',
    description:
      'Every AI-generated question must cite a verbatim passage from your uploaded PDF or DOCX before it is saved.',
  },
  {
    icon: ShieldCheck,
    tag: 'Security',
    title: 'Prompt-injection guardrails',
    description:
      'Uploaded files are scanned before chunking, and suspicious override lines are flagged and neutralized.',
  },
  {
    icon: UserCheck,
    tag: 'Review Gate',
    title: 'Approve before publishing',
    description:
      'All AI drafts stay pending until an instructor reviews, edits, or approves them. Zero-approved quizzes cannot go live.',
  },
  {
    icon: Timer,
    tag: 'Assessments',
    title: 'Timed & randomized exams',
    description:
      'Server-authoritative UTC deadlines, per-attempt question and option shuffling, autosave, and server-side grading.',
  },
  {
    icon: MessageSquareText,
    tag: 'Study Tools',
    title: 'Grounded chat & flashcards',
    description:
      'Students ask questions answered from course materials with citations, plus flip-card flashcards, bookmarks, and mistake review.',
  },
  {
    icon: BarChart3,
    tag: 'Insights',
    title: 'Analytics & PDF certificates',
    description:
      'Track score distributions, most-missed questions, and CSV rosters, and issue dynamic completion certificates.',
  },
];

const STEPS = [
  {
    num: 'Step 1',
    title: 'Upload',
    description: 'Add a PDF or DOCX course guide.',
  },
  {
    num: 'Step 2',
    title: 'Generate',
    description:
      'Each question is kept only if its quote is found in your document. Hidden text in uploads cannot change the questions.',
  },
  {
    num: 'Step 3',
    title: 'Review',
    description: 'Approve, edit, or reject every question before students can see it.',
  },
  {
    num: 'Step 4',
    title: 'Publish',
    description:
      'Run timed exams that are graded on the server, including MySQL queries, then see how each question performed.',
  },
];

const HAND_FONT = { fontFamily: "'Caveat', 'Segoe Print', 'Bradley Hand', cursive" };

export function LandingPage() {
  const { user } = useAuth();
  const { dark, toggle } = useTheme();
  const dashboardPath =
    user?.role === 'ADMIN' ? '/admin' : user?.role === 'INSTRUCTOR' ? '/instructor' : '/student';

  const [selectedId, setSelectedId] = useState<number>(1);
  const [approvedIds, setApprovedIds] = useState<number[]>([1, 2]);
  const [published, setPublished] = useState(false);

  const toggleApprove = (id: number) => {
    setPublished(false);
    setApprovedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const approvedCount = approvedIds.length;
  const allApproved = approvedCount === PROOF_ITEMS.length;

  const gridBgStyle: React.CSSProperties = dark
    ? {
        backgroundColor: '#0a0f1f',
        backgroundImage:
          'linear-gradient(to right, rgba(148,163,184,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.08) 1px, transparent 1px)',
        backgroundSize: '36px 36px',
      }
    : {
        backgroundColor: '#f4f6fb',
        backgroundImage:
          'linear-gradient(to right, rgba(100,116,139,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(100,116,139,0.12) 1px, transparent 1px)',
        backgroundSize: '36px 36px',
      };

  const linedPaperStyle: React.CSSProperties = dark
    ? {
        backgroundImage:
          'repeating-linear-gradient(to bottom, transparent 0px, transparent 35px, rgba(148,163,184,0.14) 36px)',
      }
    : {
        backgroundImage:
          'repeating-linear-gradient(to bottom, transparent 0px, transparent 35px, rgba(148,163,184,0.28) 36px)',
      };

  const neoBtnPrimary =
    'inline-flex items-center justify-center rounded-md border-2 border-[#0f172a] bg-[#2f45f6] px-5 py-2.5 text-sm font-bold text-white shadow-[3px_3px_0_#0f172a] transition hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0_#0f172a] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none dark:border-white dark:bg-[#8da2ff] dark:text-[#0a0f1f] dark:shadow-[3px_3px_0_#ffffff] dark:hover:shadow-[4px_4px_0_#ffffff]';

  const neoBtnSecondary =
    'inline-flex items-center justify-center rounded-md border-2 border-[#0f172a] bg-white px-5 py-2.5 text-sm font-bold text-[#0f172a] shadow-[3px_3px_0_#0f172a] transition hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0_#0f172a] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none dark:border-white dark:bg-[#111931] dark:text-white dark:shadow-[3px_3px_0_#ffffff] dark:hover:shadow-[4px_4px_0_#ffffff]';

  const highlightClass = (id: number) =>
    selectedId === id
      ? 'bg-[#facc15] text-[#0f172a] px-1 py-0.5 rounded-sm font-medium'
      : 'bg-[#fef08a]/90 text-[#0f172a] hover:bg-[#facc15] px-1 py-0.5 rounded-sm transition';

  const badgeClass = (id: number) =>
    `inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold align-middle ml-1 transition ${
      selectedId === id
        ? 'bg-[#0f172a] text-white ring-2 ring-[#2f45f6] scale-110'
        : 'bg-[#0f172a] text-white opacity-90'
    }`;

  return (
    <div style={gridBgStyle} className="min-h-screen overflow-x-clip text-[#0f172a] dark:text-slate-100">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 pb-16">
        {/* Header */}
        <header className="pt-7 pb-10 sm:pb-14 flex items-center justify-between gap-4">
          <Link to="/" className="inline-flex items-center">
            <LearnForgeLogo size="md" inverted={dark} />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-bold text-[#334155] dark:text-slate-200">
            <a href="#features" className="hover:text-[#2f45f6] dark:hover:text-[#8da2ff] transition">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#2f45f6] dark:hover:text-[#8da2ff] transition">
              How it works
            </a>
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              onClick={toggle}
              aria-label="Toggle theme"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border-2 border-[#0f172a] bg-white text-[#0f172a] shadow-[2px_2px_0_#0f172a] transition hover:-translate-y-[1px] dark:border-white dark:bg-[#111931] dark:text-white dark:shadow-[2px_2px_0_#ffffff]"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {user ? (
              <Link to={dashboardPath} className={neoBtnPrimary}>
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className={`${neoBtnSecondary} px-4 py-2`}>
                  Sign in
                </Link>
                <Link to="/register" className={`${neoBtnPrimary} px-4 py-2`}>
                  Get started
                </Link>
              </>
            )}
          </div>
        </header>

        {/* Hero Section */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-6 items-center">
          <div className="lg:col-span-7 max-w-2xl space-y-5">
            <h1 className="text-[44px] sm:text-6xl font-extrabold tracking-[-0.03em] leading-[1.03] text-[#0f172a] dark:text-white">
              Quiz questions that show their proof.
            </h1>
            <p className="text-base sm:text-lg leading-relaxed text-[#475569] dark:text-slate-300 max-w-xl">
              Upload a PDF or DOCX guide. LearnForge writes questions, links each answer to
              a quote in your material, and keeps every question in draft until you approve it.
            </p>
            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link to={user ? dashboardPath : '/register'} className={neoBtnPrimary}>
                Create free account
              </Link>
              <Link to="/login" className={neoBtnSecondary}>
                Try demo accounts
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <FloatingBooks3D />
          </div>
        </section>

        {/* Interactive Exam-Paper Proof Showcase */}
        <section className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Lined Paper Document Card */}
          <div className="lg:col-span-6">
            <div className="relative rounded-sm border-2 border-[#0f172a] bg-white shadow-[7px_7px_0_#0f172a] dark:border-slate-200 dark:bg-[#10182b] dark:shadow-[7px_7px_0_rgba(148,163,184,0.35)] overflow-hidden">
              {/* Red vertical margin line */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 left-9 w-[1.5px] bg-[#ef4444]/60"
              />
              {/* Second faint notebook rule */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 left-10 w-[1px] bg-[#ef4444]/25"
              />

              {/* Red handwritten hint */}
              <span
                style={HAND_FONT}
                className="pointer-events-none absolute top-3 right-5 text-lg font-bold text-[#dc2626] dark:text-[#fb7185] -rotate-2"
              >
                tap a quote
              </span>

              <div
                style={linedPaperStyle}
                className="relative pl-14 pr-6 pt-9 pb-8 text-[15px] leading-[36px] text-[#1e293b] dark:text-slate-100"
              >
                <p className="text-xs font-semibold text-[#64748b] dark:text-slate-400 leading-[36px]">
                  Unit 4 – Joins.pdf, page 12
                </p>

                <p className="text-[15px] sm:text-[15.5px] leading-[36px]">
                  Joins combine rows from two tables.{' '}
                  <button
                    type="button"
                    onClick={() => setSelectedId(1)}
                    className={`inline text-left cursor-pointer ${highlightClass(1)}`}
                  >
                    An INNER JOIN returns only the rows where the join condition matches in both tables.
                  </button>
                  <span className={badgeClass(1)}>1</span>{' '}
                  A LEFT JOIN keeps every row from the left table.{' '}
                  <button
                    type="button"
                    onClick={() => setSelectedId(2)}
                    className={`inline text-left cursor-pointer ${highlightClass(2)}`}
                  >
                    Unmatched rows from the right table appear as NULL.
                  </button>
                  <span className={badgeClass(2)}>2</span>{' '}
                  When no condition is given,{' '}
                  <button
                    type="button"
                    onClick={() => setSelectedId(3)}
                    className={`inline text-left cursor-pointer ${highlightClass(3)}`}
                  >
                    a CROSS JOIN pairs every row of one table with every row of the other.
                  </button>
                  <span className={badgeClass(3)}>3</span>
                </p>
              </div>
            </div>
          </div>

          {/* Right: Question Review Cards */}
          <div className="lg:col-span-6 space-y-4">
            {PROOF_ITEMS.map((item) => {
              const isApproved = approvedIds.includes(item.id);
              const isSelected = selectedId === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className={`cursor-pointer rounded-sm border-2 p-4 sm:p-5 transition ${
                    isSelected
                      ? 'border-[#2f45f6] ring-2 ring-[#2f45f6]/20'
                      : isApproved
                        ? 'border-[#16a34a]/80 dark:border-emerald-400/70'
                        : 'border-[#0f172a] dark:border-slate-300'
                  } ${
                    isApproved
                      ? 'bg-[#dcfce7]/75 dark:bg-emerald-950/40'
                      : 'bg-white dark:bg-[#10182b]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h3 className="text-[15px] font-bold text-[#0f172a] dark:text-white leading-snug">
                        {item.question}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#334155] dark:text-slate-300">
                        Answer:{' '}
                        <span className="font-bold text-[#0f172a] dark:text-white">
                          {item.answer}
                        </span>
                      </p>
                    </div>
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0f172a] text-xs font-bold text-white dark:bg-white dark:text-[#0f172a]">
                      {item.id}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803d] dark:text-emerald-400">
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" /> {item.pageLabel}
                    </span>

                    {isApproved && (
                      <span
                        style={HAND_FONT}
                        className="text-lg font-bold text-[#15803d] dark:text-emerald-400 -rotate-2"
                      >
                        approved
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleApprove(item.id);
                      }}
                      className="rounded-sm border-2 border-[#0f172a] bg-white px-3 py-1 text-xs font-bold text-[#0f172a] hover:bg-slate-100 transition dark:border-white dark:bg-[#10182b] dark:text-white dark:hover:bg-slate-800"
                    >
                      {isApproved ? 'Undo' : 'Approve'}
                    </button>
                  </div>
                </div>
              );
            })}

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <button
                type="button"
                disabled={!allApproved}
                onClick={() => setPublished(true)}
                className={`rounded-md border-2 px-5 py-2.5 text-sm font-bold transition ${
                  allApproved
                    ? 'border-[#0f172a] bg-[#2f45f6] text-white shadow-[3px_3px_0_#0f172a] hover:-translate-y-[1px] dark:border-white dark:bg-[#8da2ff] dark:text-[#0a0f1f] dark:shadow-[3px_3px_0_#ffffff]'
                    : 'cursor-not-allowed border-[#94a3b8] bg-[#8da2ff]/70 text-white dark:border-slate-600 dark:bg-indigo-500/40 dark:text-slate-300'
                }`}
              >
                {published ? 'Exam published!' : 'Publish exam'}
              </button>
              <span className="text-sm font-medium text-[#475569] dark:text-slate-300">
                {approvedCount} of {PROOF_ITEMS.length} approved
                {!allApproved && ' · approve remaining to publish'}
              </span>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="mt-16 scroll-mt-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <span
                style={HAND_FONT}
                className="text-2xl font-bold text-[#2f45f6] dark:text-[#8da2ff]"
              >
                Built for real classrooms
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0f172a] dark:text-white">
                Features
              </h2>
            </div>
            <p className="text-sm text-[#475569] dark:text-slate-300 max-w-md">
              Everything instructors and students need to turn course files into verified assessments.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-sm border-2 border-[#0f172a] bg-white p-5 shadow-[5px_5px_0_rgba(15,23,42,0.1)] transition hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#0f172a] dark:border-slate-200 dark:bg-[#10182b] dark:hover:shadow-[6px_6px_0_rgba(148,163,184,0.4)] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-md border-2 border-[#0f172a] bg-[#e0e7ff] text-[#2f45f6] dark:border-white dark:bg-[#1e293b] dark:text-[#8da2ff]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#64748b] dark:text-slate-400">
                      {feat.tag}
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-[#0f172a] dark:text-white">
                    {feat.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#475569] dark:text-slate-300">
                    {feat.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* How It Works Exam Sheet */}
        <section id="how-it-works" className="mt-16 scroll-mt-8 rounded-sm border-2 border-[#0f172a] bg-white shadow-[6px_6px_0_rgba(15,23,42,0.08)] dark:border-slate-200 dark:bg-[#10182b]">
          <div className="border-b-2 border-[#0f172a] px-6 sm:px-8 py-5 dark:border-slate-200">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0f172a] dark:text-white">
              How it works
            </h2>
          </div>
          <div className="divide-y divide-[#cbd5e1] dark:divide-slate-700">
            {STEPS.map((step) => (
              <div
                key={step.num}
                className="px-6 sm:px-8 py-5 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-5"
              >
                <span
                  style={HAND_FONT}
                  className="text-2xl font-bold text-[#2f45f6] dark:text-[#8da2ff] w-16 shrink-0"
                >
                  {step.num}
                </span>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-[#0f172a] dark:text-white">
                    {step.title}
                  </h3>
                  <p className="text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Minimal Footer */}
        <footer className="mt-12 pt-4 text-xs sm:text-sm text-[#475569] dark:text-slate-400">
          LearnForge · Built for instructors who need to trust their quizzes.
        </footer>
      </div>
    </div>
  );
}
