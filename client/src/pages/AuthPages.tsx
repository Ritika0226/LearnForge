import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, GraduationCap, PenTool } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { ApiError } from '../lib/api';
import { LearnForgeLogo } from '../components/LearnForgeLogo';

const DEMO_ACCOUNTS = [
  { label: 'Instructor (Prof. Aarav)', email: 'instructor@lms.demo', pass: 'Instructor123!' },
  { label: 'Student (Ritika)', email: 'ritika@lms.demo', pass: 'Student123!' },
  { label: 'Admin (Priya)', email: 'admin@lms.demo', pass: 'AdminPass123!' },
];

const warmInputClass =
  'block w-full rounded-xl border border-[#e6e0d4] bg-[#fdfbf7] px-4 py-3 text-sm text-[#1c2529] placeholder-[#a39e93] transition focus:border-[#0f5c59] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0f5c59]/15 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder-slate-400 dark:focus:border-teal-400 dark:focus:bg-slate-800';

const warmLabelClass =
  'block text-xs font-semibold text-[#2d373b] dark:text-slate-300 mb-1.5';

const warmPrimaryBtnClass =
  'w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e5653] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0b4543] disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#0e5653] focus:ring-offset-2 dark:bg-teal-600 dark:hover:bg-teal-500 dark:focus:ring-offset-slate-900';

function AuthModeTabs({ active }: { active: 'login' | 'register' }) {
  return (
    <div className="grid grid-cols-2 rounded-xl bg-[#efeae0] p-1 dark:bg-slate-800">
      <Link
        to="/login"
        className={`rounded-lg py-2 text-center text-xs font-semibold transition ${
          active === 'login'
            ? 'bg-white text-[#1c2529] shadow-sm dark:bg-slate-900 dark:text-white'
            : 'text-[#6e6a61] hover:text-[#1c2529] dark:text-slate-400 dark:hover:text-white'
        }`}
      >
        Sign In
      </Link>
      <Link
        to="/register"
        className={`rounded-lg py-2 text-center text-xs font-semibold transition ${
          active === 'register'
            ? 'bg-white text-[#1c2529] shadow-sm dark:bg-slate-900 dark:text-white'
            : 'text-[#6e6a61] hover:text-[#1c2529] dark:text-slate-400 dark:hover:text-white'
        }`}
      >
        Create Account
      </Link>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await login(email, password);
      toast(`Welcome back, ${user.name}!`, 'success');
      navigate(user.role === 'ADMIN' ? '/admin' : user.role === 'INSTRUCTOR' ? '/instructor' : '/student');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Login failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (acc: (typeof DEMO_ACCOUNTS)[number]) => {
    setEmail(acc.email);
    setPassword(acc.pass);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10 bg-[#f8f6f1] dark:bg-slate-950">
      <div className="mb-7">
        <Link to="/" className="inline-flex">
          <LearnForgeLogo size="md" />
        </Link>
      </div>

      <div className="w-full max-w-[400px] rounded-2xl border border-[#ece6da] bg-[#fffdfa] p-7 sm:p-8 shadow-[0_8px_28px_rgba(28,37,41,0.05)] dark:border-slate-800 dark:bg-slate-900 space-y-6">
          <div className="text-center">
            <h1 className="font-serif text-[28px] font-bold tracking-tight text-[#1a2226] dark:text-white">
              Welcome back
            </h1>
            <p className="mt-1 text-sm text-[#767268] dark:text-slate-400">
              Sign in as an instructor or continue as a student.
            </p>
          </div>

          <AuthModeTabs active="login" />

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className={warmLabelClass} htmlFor="login-email">Email Address</label>
              <input
                id="login-email"
                type="email"
                required
                className={warmInputClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
              />
            </div>

            <div>
              <label className={warmLabelClass} htmlFor="login-password">Password</label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  className={`${warmInputClass} pr-10`}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#9b9589] hover:text-[#2d373b] dark:hover:text-slate-200"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={submitting} className={warmPrimaryBtnClass}>
              <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <div className="space-y-3 pt-1">
            <div className="border-t border-[#efeae0] dark:border-slate-800 pt-4 text-center">
              <p className="text-[11px] font-medium text-[#7c786e] dark:text-slate-400">
                Try a demo account
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => fillDemo(DEMO_ACCOUNTS[0])}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#e6e0d4] bg-[#f4efe5] px-3 py-2.5 text-xs font-semibold text-[#2d373b] transition hover:bg-[#ebe4d7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <PenTool className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" /> Instructor
              </button>
              <button
                type="button"
                onClick={() => fillDemo(DEMO_ACCOUNTS[1])}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#e6e0d4] bg-[#f4efe5] px-3 py-2.5 text-xs font-semibold text-[#2d373b] transition hover:bg-[#ebe4d7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <GraduationCap className="h-4 w-4 text-[#0e5653] dark:text-teal-400" /> Student
              </button>
            </div>
            <div className="text-center">
              <button
                type="button"
                onClick={() => fillDemo(DEMO_ACCOUNTS[2])}
                className="text-[11px] font-medium text-[#7c786e] hover:text-[#0e5653] hover:underline dark:text-slate-400 dark:hover:text-teal-400"
              >
                Or fill Admin demo account
              </button>
            </div>
          </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<'STUDENT' | 'INSTRUCTOR'>('STUDENT');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await register(name, email, password, role);
      toast('Account created successfully!', 'success');
      navigate(user.role === 'INSTRUCTOR' ? '/instructor' : '/student');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Registration failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10 bg-[#f8f6f1] dark:bg-slate-950">
      <div className="mb-7">
        <Link to="/" className="inline-flex">
          <LearnForgeLogo size="md" />
        </Link>
      </div>

      <div className="w-full max-w-[400px] rounded-2xl border border-[#ece6da] bg-[#fffdfa] p-7 sm:p-8 shadow-[0_8px_28px_rgba(28,37,41,0.05)] dark:border-slate-800 dark:bg-slate-900 space-y-6">
          <div className="text-center">
            <h1 className="font-serif text-[28px] font-bold tracking-tight text-[#1a2226] dark:text-white">
              Create your account
            </h1>
            <p className="mt-1 text-sm text-[#767268] dark:text-slate-400">
              Get started as an instructor or join as a student.
            </p>
          </div>

          <AuthModeTabs active="register" />

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className={warmLabelClass} htmlFor="reg-name">Full Name</label>
              <input
                id="reg-name"
                required
                minLength={2}
                className={warmInputClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
              />
            </div>

            <div>
              <span className={warmLabelClass}>I am a</span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRole('STUDENT')}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                    role === 'STUDENT'
                      ? 'border-[#5a9690] bg-[#e7f1f0] text-[#0e5653] dark:border-teal-500 dark:bg-teal-950/50 dark:text-teal-300'
                      : 'border-[#e6e0d4] bg-[#fdfbf7] text-[#645f56] hover:border-[#cfc7b8] dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                  }`}
                >
                  <GraduationCap className="h-4 w-4" /> Student
                </button>
                <button
                  type="button"
                  onClick={() => setRole('INSTRUCTOR')}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                    role === 'INSTRUCTOR'
                      ? 'border-[#5a9690] bg-[#e7f1f0] text-[#0e5653] dark:border-teal-500 dark:bg-teal-950/50 dark:text-teal-300'
                      : 'border-[#e6e0d4] bg-[#fdfbf7] text-[#645f56] hover:border-[#cfc7b8] dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                  }`}
                >
                  <PenTool className="h-4 w-4" /> Instructor
                </button>
              </div>
            </div>

            <div>
              <label className={warmLabelClass} htmlFor="reg-email">Email Address</label>
              <input
                id="reg-email"
                type="email"
                required
                className={warmInputClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
              />
            </div>

            <div>
              <label className={warmLabelClass} htmlFor="reg-password">Password</label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  className={`${warmInputClass} pr-10`}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#9b9589] hover:text-[#2d373b] dark:hover:text-slate-200"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={submitting} className={warmPrimaryBtnClass}>
              <span>{submitting ? 'Creating account...' : 'Create Account'}</span>
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <div className="space-y-3 pt-1">
            <div className="border-t border-[#efeae0] dark:border-slate-800 pt-4 text-center">
              <p className="text-[11px] font-medium text-[#7c786e] dark:text-slate-400">
                Try a demo account
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#e6e0d4] bg-[#f4efe5] px-3 py-2.5 text-xs font-semibold text-[#2d373b] transition hover:bg-[#ebe4d7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <PenTool className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" /> Instructor
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#e6e0d4] bg-[#f4efe5] px-3 py-2.5 text-xs font-semibold text-[#2d373b] transition hover:bg-[#ebe4d7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <GraduationCap className="h-4 w-4 text-[#0e5653] dark:text-teal-400" /> Student
              </Link>
            </div>
          </div>
      </div>
    </div>
  );
}
