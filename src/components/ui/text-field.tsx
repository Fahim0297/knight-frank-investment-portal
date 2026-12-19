import type { InputHTMLAttributes } from "react";

/** Labelled input with an optional hint and error, linked for screen readers. */
export function TextField({
  label,
  hint,
  error,
  id,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string; id: string }) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`h-11 border bg-white px-3 text-[15px] outline-none transition-colors focus:border-kf-charcoal ${
          error ? "border-kf-red" : "border-kf-line"
        }`}
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-kf-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs text-kf-red">
          {error}
        </p>
      )}
    </div>
  );
}
