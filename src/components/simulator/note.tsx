import type { ReactNode } from 'react';
import { Banner } from '@/components/banner';

/** A notice beside the thing it explains. With a [title], it's the fight's rules under the page title. */
export function Note({ title, icon, children }: { title?: string; icon?: ReactNode; children: ReactNode }) {
  const text = <span className="text-notice-text">{children}</span>;
  return title ? (
    <Banner icon={icon} title={title} description={text} className="m-0 p-3 first:mt-0" />
  ) : (
    <Banner compact title={text} />
  );
}
