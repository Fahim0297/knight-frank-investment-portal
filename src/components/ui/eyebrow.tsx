/** Small tracked capitals above headings. */
export function Eyebrow({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`text-xs font-medium tracking-[0.18em] uppercase ${className}`}>{children}</p>;
}
