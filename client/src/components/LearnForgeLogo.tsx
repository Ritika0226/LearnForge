export function LearnForgeLogo({
  size = 'md',
  inverted = false,
  showText = true,
}: {
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
  showText?: boolean;
}) {
  const iconClass =
    size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-9 w-9';
  const textClass =
    size === 'sm' ? 'text-[17px]' : size === 'lg' ? 'text-2xl' : 'text-[20px]';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconClass} shrink-0`}
        aria-hidden="true"
      >
        {/* Solid crisp brand tile */}
        <rect
          width="40"
          height="40"
          rx="10"
          fill={inverted ? '#ffffff' : '#0f172a'}
        />

        {/* Folded open-book / L monogram left leaf */}
        <path
          d="M11 11.5L19.5 16.2V28.5L11 23.8V11.5Z"
          fill={inverted ? '#0f172a' : '#ffffff'}
        />

        {/* Right folded page / proof check accent */}
        <path
          d="M21 16.2L29.5 11.5V23.8L21 28.5V16.2Z"
          fill="#4F46E5"
        />

        {/* Crisp top center proof spark diamond */}
        <path
          d="M20.25 7L22.2 10.6L20.25 14.2L18.3 10.6L20.25 7Z"
          fill={inverted ? '#0e5653' : '#38bdf8'}
        />
      </svg>

      {showText && (
        <span className={`${textClass} font-extrabold tracking-[-0.035em] leading-none`}>
          <span className={inverted ? 'text-white' : 'text-[#0f172a] dark:text-white'}>
            Learn
          </span>
          <span className={inverted ? 'text-indigo-300' : 'text-[#4F46E5] dark:text-indigo-400'}>
            Forge
          </span>
        </span>
      )}
    </span>
  );
}
