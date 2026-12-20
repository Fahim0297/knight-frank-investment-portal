import Link from "next/link";
import { DropdownItemContent, dropdownItemClasses } from "./dropdown-items";

/** A navigation choice inside a Dropdown. */
export function DropdownLink({ href, label, count, current }: { href: string; label: string; count?: number; current: boolean }) {
  return (
    <Link href={href} aria-current={current ? "true" : undefined} className={dropdownItemClasses(current, count === 0)}>
      <DropdownItemContent label={label} count={count} current={current} />
    </Link>
  );
}
