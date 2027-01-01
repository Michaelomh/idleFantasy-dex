import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';

/**
 * A tappable list row that can hold its own buttons (badge popovers) without nesting them in the
 * row's button. The name is the real button; its overlay (`after:inset-0`) stretches the tap area
 * over the whole row, and [children] sit above it so they stay separately clickable.
 */
export function ListRow({
  name,
  level,
  onSelect,
  children,
}: {
  name: string;
  level: number;
  onSelect: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-13 items-center gap-2 px-4 py-2.5 active:bg-accent/40">
      <button
        type="button"
        onClick={onSelect}
        className="min-w-0 flex-1 truncate text-left text-base after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
      >
        {name}
      </button>
      {/* Click-through except for its own buttons, so empty space still opens the row. */}
      <span className="pointer-events-none relative z-10 flex items-center gap-2 [&_button]:pointer-events-auto">
        {children}
        <span className="data text-sm whitespace-nowrap">Lv {level}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-text-secondary" aria-hidden />
    </div>
  );
}

/** The card around a list's rows, or [emptyText] when nothing matches. */
export function ListCard({ emptyText, children }: { emptyText?: string; children: ReactNode[] }) {
  if (children.length === 0) return emptyText ? <p className="body">{emptyText}</p> : null;
  return <div className="flex flex-col overflow-hidden rounded-card border border-border bg-card">{children}</div>;
}
