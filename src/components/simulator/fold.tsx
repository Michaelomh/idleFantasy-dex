import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from 'cn';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

/** A row that opens in place. [flush] drops the side padding, for rows inside an already padded card. */
export function Fold({
  title,
  flush = false,
  onOpenChange,
  children,
}: {
  title: string;
  flush?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Collapsible onOpenChange={onOpenChange}>
      <CollapsibleTrigger
        className={cn(
          'group/fold flex w-full items-center justify-between gap-3 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset',
          flush ? 'min-h-11' : 'min-h-13 px-4',
        )}
      >
        <span className="body font-semibold text-foreground">{title}</span>
        <ChevronDown className="size-4 shrink-0 text-text-secondary transition-transform group-data-panel-open/fold:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className={flush ? 'pb-3' : 'px-4 pt-1 pb-4'}>{children}</CollapsibleContent>
    </Collapsible>
  );
}
