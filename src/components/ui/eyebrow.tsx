/** Small spaced-out capitals used above headings ("WELCOME TO KNIGHT FRANK"). */
export function Eyebrow({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`text-xs font-medium tracking-[0.18em] uppercase ${className}`}>{children}</p>;
}
