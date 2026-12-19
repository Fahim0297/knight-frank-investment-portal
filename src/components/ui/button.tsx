import type { ButtonHTMLAttributes } from "react";

const variants = {
  primary: "bg-kf-red text-white hover:bg-kf-red-dark",
  outline: "border border-kf-red text-kf-red hover:bg-kf-red hover:text-white",
  dark: "bg-kf-charcoal text-white hover:bg-kf-charcoal-soft",
  light: "bg-white text-kf-charcoal hover:bg-kf-stone",
  ghost: "text-kf-charcoal hover:bg-kf-stone",
} as const;

const sizes = { sm: "h-9 px-4 text-sm", md: "h-11 px-6 text-[15px]", lg: "h-13 px-8 text-base" } as const;

export type ButtonVariant = keyof typeof variants;

export function buttonClasses(variant: ButtonVariant = "primary", size: keyof typeof sizes = "md", extra = "") {
  return `inline-flex items-center justify-center gap-2 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]} ${sizes[size]} ${extra}`;
}

/** Square-cornered buttons, as on knightfrank.ae. */
export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: keyof typeof sizes }) {
  return <button className={buttonClasses(variant, size, className)} {...props} />;
}
