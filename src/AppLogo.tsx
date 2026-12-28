/**
 * Das Programm-Logo: ein Kreis mit drei Feldern. Dieselben Werte wie in den Programmsymbolen.
 * Die Farben sind fest, damit das Logo in jedem Theme gleich aussieht.
 */
export function AppLogo({ className }: { readonly className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <circle cx="32" cy="32" r="32" fill="#1d4067" />
      <g transform="translate(32 32) scale(2.25) translate(-12 -12)">
        <path
          d="M11 2v20c-5.07-.5-9-4.79-9-10s3.93-9.5 9-10zm2.03 0v8.99H22c-.47-4.74-4.24-8.52-8.97-8.99zm0 11.01V22c4.74-.47 8.5-4.25 8.97-8.99h-8.97z"
          fill="#4cc9f0"
        />
      </g>
    </svg>
  );
}
