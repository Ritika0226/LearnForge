import React from 'react';

type BannerTheme = 'security' | 'database' | 'ai' | 'os' | 'code' | 'general';

function detectTheme(title: string, category: string): BannerTheme {
  const text = `${title} ${category}`.toLowerCase();
  if (/cyber|secur|auth|crypt|hack|jwt|privacy|owasp/.test(text)) return 'security';
  if (/database|mysql|sql|postgres|mongo|data|schema|query/.test(text)) return 'database';
  if (/\bai\b|machine learning|ml\b|neural|llm|deep learning|python|nlp|intel/.test(text)) return 'ai';
  if (/operating system|\bos\b|kernel|linux|cpu|processor|hardware|architecture|computer org|\bcoa\b/.test(text)) return 'os';
  if (/web|react|front|back|node|express|javascript|typescript|api|html|css|full.?stack|software|program|cod/.test(text)) return 'code';
  return 'general';
}

const IMAGE_MAP: Record<BannerTheme, string> = {
  security: '/images/courses/security.jpg',
  database: '/images/courses/database.jpg',
  ai: '/images/courses/ai.jpg',
  os: '/images/courses/os.jpg',
  code: '/images/courses/code.jpg',
  general: '/images/courses/general.jpg',
};

export function CourseCoverBanner({
  title,
  category,
  coverColor = '#0d9488',
  badge,
}: {
  title: string;
  category: string;
  coverColor?: string;
  badge?: React.ReactNode;
}) {
  const theme = detectTheme(title, category);
  const src = IMAGE_MAP[theme];

  return (
    <div
      className="group relative h-40 w-full overflow-hidden select-none"
      style={{ backgroundColor: coverColor }}
    >
      <img
        src={src}
        alt={`${title} course cover`}
        loading="lazy"
        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
      />

      {/* Subtle dark vignette for crisp badge readability & clean card transition */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-slate-950/20"
      />

      {/* Optional floating badge (Draft / Published / Enrolled) */}
      {badge && <div className="absolute top-3 right-3">{badge}</div>}
    </div>
  );
}
