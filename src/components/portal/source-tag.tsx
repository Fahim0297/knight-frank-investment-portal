/** Marks whether figures come from the Knight Frank tracker or are fictional sample data. */
export function SourceTag({ sample, className = "" }: { sample: boolean; className?: string }) {
  return (
    <span
      className={`inline-block shrink-0 px-2 py-0.5 text-[10px] font-medium tracking-[0.12em] whitespace-nowrap uppercase ${
        sample ? "bg-kf-stone text-kf-muted" : "bg-kf-red/10 text-kf-red"
      } ${className}`}
    >
      {sample ? "Sample data" : "Knight Frank Private Office"}
    </span>
  );
}
