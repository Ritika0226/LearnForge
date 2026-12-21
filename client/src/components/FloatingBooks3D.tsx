import React from 'react';

interface BookSpec {
  id: string;
  title: string;
  subtitle: string;
  spineLabel: string;
  width: number;
  height: number;
  thickness: number;
  coverGradient: string;
  spineGradient: string;
  backColor: string;
  accentColor: string;
  foilColor: string;
  textColor: string;
  mutedTextColor: string;
  wrapStyle: React.CSSProperties;
  tiltTransform: string;
  floatClass: string;
  bookmarkColor?: string;
}

const BOOKS: BookSpec[] = [
  // Back-left tall royal-blue textbook
  {
    id: 'royal',
    title: 'Database',
    subtitle: 'SYSTEMS & SQL',
    spineLabel: 'DB · VOL I',
    width: 152,
    height: 204,
    thickness: 34,
    coverGradient: 'linear-gradient(145deg, #2563eb 0%, #1d4ed8 46%, #1e3a8a 100%)',
    spineGradient: 'linear-gradient(90deg, #172554 0%, #1e40af 45%, #3b82f6 82%, #1d4ed8 100%)',
    backColor: '#172554',
    accentColor: '#93c5fd',
    foilColor: '#fde047',
    textColor: '#ffffff',
    mutedTextColor: 'rgba(219,234,254,0.85)',
    wrapStyle: { top: 28, left: 26, zIndex: 10 },
    tiltTransform: 'rotateX(16deg) rotateY(-28deg) rotateZ(-9deg) translateZ(-28px)',
    floatClass: 'lf-anim-float-d',
    bookmarkColor: '#fde047',
  },
  // Front-center flagship deep-indigo book
  {
    id: 'indigo',
    title: 'Verified AI',
    subtitle: 'QUIZ ENGINE',
    spineLabel: 'LEARNFORGE',
    width: 164,
    height: 218,
    thickness: 38,
    coverGradient: 'linear-gradient(140deg, #4f46e5 0%, #4338ca 48%, #312e81 100%)',
    spineGradient: 'linear-gradient(90deg, #1e1b4b 0%, #3730a3 44%, #6366f1 84%, #4338ca 100%)',
    backColor: '#1e1b4b',
    accentColor: '#c7d2fe',
    foilColor: '#fde047',
    textColor: '#ffffff',
    mutedTextColor: 'rgba(224,231,255,0.88)',
    wrapStyle: { top: 52, left: 118, zIndex: 30 },
    tiltTransform: 'rotateX(14deg) rotateY(-22deg) rotateZ(4deg) translateZ(26px)',
    floatClass: 'lf-anim-float-a',
    bookmarkColor: '#f43f5e',
  },
  // Right-side lavender reference book
  {
    id: 'lavender',
    title: 'Assessment',
    subtitle: 'DESIGN LAB',
    spineLabel: 'EDITION 26',
    width: 138,
    height: 186,
    thickness: 28,
    coverGradient: 'linear-gradient(145deg, #c4b5fd 0%, #a78bfa 52%, #7c3aed 100%)',
    spineGradient: 'linear-gradient(90deg, #5b21b6 0%, #7c3aed 48%, #ddd6fe 86%, #8b5cf6 100%)',
    backColor: '#5b21b6',
    accentColor: '#ffffff',
    foilColor: '#ffffff',
    textColor: '#1e1b4b',
    mutedTextColor: 'rgba(30,27,75,0.78)',
    wrapStyle: { top: 10, left: 214, zIndex: 20 },
    tiltTransform: 'rotateX(18deg) rotateY(-30deg) rotateZ(12deg) translateZ(-6px)',
    floatClass: 'lf-anim-float-b',
  },
  // Lower overlapping soft cream / white study guide
  {
    id: 'cream',
    title: 'Study Guide',
    subtitle: 'CITATIONS · NOTES',
    spineLabel: 'GUIDE II',
    width: 146,
    height: 112,
    thickness: 24,
    coverGradient: 'linear-gradient(145deg, #ffffff 0%, #faf6ed 55%, #ede6d6 100%)',
    spineGradient: 'linear-gradient(90deg, #cbd5e1 0%, #f1ede4 50%, #e2e8f0 100%)',
    backColor: '#d6d0c4',
    accentColor: '#4f46e5',
    foilColor: '#4f46e5',
    textColor: '#0f172a',
    mutedTextColor: 'rgba(51,65,85,0.78)',
    wrapStyle: { top: 196, left: 46, zIndex: 40 },
    tiltTransform: 'rotateX(48deg) rotateY(-14deg) rotateZ(-14deg) translateZ(52px)',
    floatClass: 'lf-anim-float-c',
    bookmarkColor: '#4f46e5',
  },
];

function Book3D({ book }: { book: BookSpec }) {
  const halfT = book.thickness / 2;
  const pageInset = 5;
  const pageHeight = book.height - pageInset * 2;
  const pageDepth = Math.max(book.thickness - 5, 12);

  return (
    <div className="lf-book-wrap" style={book.wrapStyle}>
      <div className={book.floatClass}>
        <div
          className="lf-book-3d"
          style={{
            width: book.width,
            height: book.height,
            transform: book.tiltTransform,
          }}
        >
          {/* Back cover */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '4px 10px 10px 4px',
              background: book.backColor,
              transform: `translateZ(${-halfT}px)`,
              boxShadow: '0 22px 34px rgba(15, 23, 42, 0.24)',
            }}
          />

          {/* Right page block (cream ridged pages) */}
          <div
            aria-hidden="true"
            className="lf-page-edges"
            style={{
              position: 'absolute',
              top: pageInset,
              right: 0,
              width: pageDepth,
              height: pageHeight,
              transformOrigin: 'right center',
              transform: `rotateY(90deg) translateX(${halfT - 2}px)`,
              borderRadius: '0 2px 2px 0',
              boxShadow: 'inset 0 0 8px rgba(120, 98, 70, 0.18)',
            }}
          />

          {/* Top page block */}
          <div
            aria-hidden="true"
            className="lf-page-edges-h"
            style={{
              position: 'absolute',
              top: pageInset,
              left: 3,
              width: book.width - 7,
              height: pageDepth,
              transformOrigin: 'top center',
              transform: `rotateX(90deg) translateZ(${halfT - 2}px)`,
              boxShadow: 'inset 0 0 6px rgba(120, 98, 70, 0.16)',
            }}
          />

          {/* Bottom page block */}
          <div
            aria-hidden="true"
            className="lf-page-edges-h"
            style={{
              position: 'absolute',
              bottom: pageInset,
              left: 3,
              width: book.width - 7,
              height: pageDepth,
              transformOrigin: 'bottom center',
              transform: `rotateX(-90deg) translateZ(${halfT - 2}px)`,
              boxShadow: 'inset 0 0 8px rgba(15, 23, 42, 0.22)',
            }}
          />

          {/* Curved hardcover spine */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: book.thickness,
              height: book.height,
              transformOrigin: 'left center',
              transform: `rotateY(-90deg) translateX(${-halfT}px)`,
              background: book.spineGradient,
              borderRadius: '6px 0 0 6px',
              boxShadow: 'inset -2px 0 5px rgba(255,255,255,0.2), inset 2px 0 6px rgba(0,0,0,0.28)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 0',
            }}
          >
            <span
              style={{
                width: '65%',
                height: 2,
                background: book.foilColor,
                opacity: 0.72,
                borderRadius: 99,
              }}
            />
            <span
              style={{
                writingMode: 'vertical-rl',
                transform: 'rotate(180deg)',
                fontSize: 8,
                fontWeight: 800,
                letterSpacing: '0.2em',
                color: book.id === 'cream' ? '#334155' : 'rgba(255,255,255,0.88)',
                textTransform: 'uppercase',
              }}
            >
              {book.spineLabel}
            </span>
            <span
              style={{
                width: '65%',
                height: 2,
                background: book.foilColor,
                opacity: 0.72,
                borderRadius: 99,
              }}
            />
          </div>

          {/* Optional ribbon bookmark peeking from bottom */}
          {book.bookmarkColor && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                bottom: -16,
                left: 26,
                width: 11,
                height: 22,
                background: book.bookmarkColor,
                clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%)',
                transform: `translateZ(${halfT - 6}px)`,
                boxShadow: '0 4px 8px rgba(15,23,42,0.2)',
              }}
            />
          )}

          {/* Front hardcover */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '4px 10px 10px 4px',
              background: book.coverGradient,
              transform: `translateZ(${halfT}px)`,
              border:
                book.id === 'cream'
                  ? '1.5px solid #cbd5e1'
                  : '1px solid rgba(255,255,255,0.24)',
              boxShadow:
                'inset 10px 0 16px -8px rgba(15,23,42,0.38), inset 0 1px 0 rgba(255,255,255,0.35), 0 14px 28px rgba(15,23,42,0.18)',
              overflow: 'hidden',
              padding: book.height < 130 ? '14px 16px' : '20px 18px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            {/* Hinge crease near spine */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: 11,
                width: 2,
                background:
                  book.id === 'cream'
                    ? 'linear-gradient(to right, rgba(15,23,42,0.12), rgba(255,255,255,0.6))'
                    : 'linear-gradient(to right, rgba(0,0,0,0.32), rgba(255,255,255,0.14))',
              }}
            />

            {/* Diagonal glossy highlight sheen */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(125deg, rgba(255,255,255,0.24) 0%, rgba(255,255,255,0.04) 36%, transparent 60%, rgba(15,23,42,0.12) 100%)',
                pointerEvents: 'none',
              }}
            />

            {/* Top emblem / foil dot */}
            <div className="relative pl-2 flex items-center justify-between">
              <span
                className="inline-block h-1.5 w-7 rounded-full"
                style={{ background: book.foilColor, opacity: 0.9 }}
              />
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M12 2L14.3 9.2L21.5 11.5L14.3 13.8L12 21L9.7 13.8L2.5 11.5L9.7 9.2L12 2Z"
                  fill={book.foilColor}
                />
              </svg>
            </div>

            {/* Cover title block */}
            <div className="relative pl-2 space-y-1">
              <p
                style={{
                  color: book.mutedTextColor,
                  fontSize: 8.5,
                  fontWeight: 700,
                  letterSpacing: '0.16em',
                }}
              >
                {book.subtitle}
              </p>
              <p
                style={{
                  color: book.textColor,
                  fontSize: book.height < 130 ? 15 : 18,
                  fontWeight: 800,
                  lineHeight: 1.08,
                  letterSpacing: '-0.02em',
                }}
              >
                {book.title}
              </p>
              <div
                style={{
                  marginTop: 8,
                  height: 2,
                  width: 34,
                  borderRadius: 99,
                  background: book.accentColor,
                  opacity: 0.85,
                }}
              />
            </div>

            {/* Decorative bottom foil line on taller books */}
            {book.height >= 150 && (
              <div className="relative pl-2 flex items-center gap-1.5">
                <span
                  className="h-1 flex-1 rounded-full"
                  style={{ background: book.accentColor, opacity: 0.28 }}
                />
                <span
                  className="h-1 w-4 rounded-full"
                  style={{ background: book.foilColor, opacity: 0.8 }}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function FloatingBooks3D() {
  return (
    <div
      className="relative mx-auto flex items-center justify-center w-full max-w-[390px] sm:max-w-[430px] h-[290px] sm:h-[330px] lg:h-[350px] overflow-visible select-none"
      aria-hidden="true"
    >
      {/* Soft radial glow behind the books (transparent outer edge) */}
      <div
        className="pointer-events-none absolute inset-4 rounded-full blur-3xl opacity-55 dark:opacity-35"
        style={{
          background:
            'radial-gradient(circle at 48% 48%, rgba(99,102,241,0.34), rgba(167,139,250,0.22) 45%, transparent 72%)',
        }}
      />

      {/* Grounded contact shadow */}
      <div
        className="lf-anim-shadow pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 h-9 w-[280px] sm:w-[320px] rounded-full blur-xl"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(30,27,75,0.42) 0%, rgba(49,46,129,0.16) 55%, transparent 78%)',
        }}
      />

      {/* Decorative sparkle stars & educational symbols */}
      <svg
        className="lf-anim-twinkle pointer-events-none absolute top-4 left-6 sm:left-8 h-6 w-6 text-amber-400 drop-shadow-sm"
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M12 2L14.4 9.2L21.6 11.6L14.4 14L12 21.2L9.6 14L2.4 11.6L9.6 9.2L12 2Z" />
      </svg>

      <svg
        className="lf-anim-twinkle-delay pointer-events-none absolute bottom-14 right-4 sm:right-6 h-5 w-5 text-indigo-500 dark:text-indigo-300"
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M12 3L13.9 8.9L19.8 10.8L13.9 12.7L12 18.6L10.1 12.7L4.2 10.8L10.1 8.9L12 3Z" />
      </svg>

      {/* Glowing floating particles */}
      <span className="lf-anim-twinkle pointer-events-none absolute top-14 right-10 h-2.5 w-2.5 rounded-full bg-violet-400 shadow-[0_0_12px_rgba(139,92,246,0.9)]" />
      <span className="lf-anim-twinkle-delay pointer-events-none absolute bottom-20 left-3 h-2 w-2 rounded-full bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.85)]" />
      <span className="lf-anim-twinkle pointer-events-none absolute top-1/2 right-1 h-1.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.95)]" />

      {/* Subtle floating educational badges */}
      <div className="lf-anim-float-c pointer-events-none absolute top-2 right-12 rounded-md border border-indigo-200/90 bg-white/90 px-2 py-0.5 text-xs font-extrabold text-indigo-600 shadow-sm backdrop-blur-sm dark:border-indigo-700/70 dark:bg-slate-900/85 dark:text-indigo-300">
        Σ
      </div>
      <div className="lf-anim-float-b pointer-events-none absolute bottom-10 left-1 rounded-md border border-violet-200/90 bg-white/90 px-2 py-0.5 text-xs font-extrabold text-violet-600 shadow-sm backdrop-blur-sm dark:border-violet-700/70 dark:bg-slate-900/85 dark:text-violet-300">
        π
      </div>
      <div className="lf-anim-float-d pointer-events-none absolute top-[44%] -left-1 sm:left-0 rounded-full border border-emerald-200/90 bg-white/95 px-2 py-0.5 text-[10px] font-bold text-emerald-700 shadow-sm dark:border-emerald-700/70 dark:bg-slate-900/85 dark:text-emerald-300">
        ✓ Proof
      </div>

      {/* 3D Perspective Stage (responsive scale without horizontal overflow) */}
      <div className="lf-books-scene relative w-[380px] h-[340px] scale-[0.76] sm:scale-[0.88] lg:scale-100 origin-center shrink-0">
        <div className="lf-books-stage relative w-full h-full">
          {BOOKS.map((book) => (
            <Book3D key={book.id} book={book} />
          ))}
        </div>
      </div>
    </div>
  );
}
