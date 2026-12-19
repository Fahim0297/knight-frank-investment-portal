/** Errors use role="alert" so screen readers announce them immediately. */
export function Alert({ tone = "error", children }: { tone?: "error" | "success" | "info"; children: React.ReactNode }) {
  const styles = {
    error: "border-kf-red bg-kf-red/5 text-kf-red-dark",
    success: "border-kf-success bg-kf-success/5 text-kf-success",
    info: "border-kf-line bg-kf-stone text-kf-charcoal",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`border-l-2 px-4 py-3 text-sm ${styles}`}>
      {children}
    </div>
  );
}
