import Link from "next/link";

export type Crumb = { label: string; href?: string };

/** The last crumb is the current page. */
export function Breadcrumbs({ trail }: { trail: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-2 text-sm text-kf-muted">
        {trail.map((crumb, i) => {
          const last = i === trail.length - 1;
          return (
            <li key={`${crumb.label}-${i}`} className="flex items-center gap-2">
              {last || !crumb.href ? (
                <span aria-current={last ? "page" : undefined} className={last ? "text-kf-charcoal" : ""}>
                  {crumb.label}
                </span>
              ) : (
                <Link href={crumb.href} className="hover:text-kf-charcoal hover:underline">
                  {crumb.label}
                </Link>
              )}
              {!last && <span aria-hidden>/</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
