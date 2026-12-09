import { Link } from 'react-router-dom';

import type { BannerAction } from '@corpcal/shared/api/types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type BannerCtaLinkProps = {
  action: BannerAction;
  kind: 'primary' | 'secondary';
};

export function BannerCtaLink({ action }: BannerCtaLinkProps) {
  const className = cn(
    'h-7 shrink-0 border font-normal shadow-none',
    'border-[var(--banner-fg)] bg-transparent text-[var(--banner-fg)] hover:bg-[var(--banner-fg)]/10'
  );

  if (action.linkKind === 'internal') {
    return (
      <Button asChild size="sm" variant="ghost" className={className}>
        <Link to={action.href}>{action.label}</Link>
      </Button>
    );
  }

  return (
    <Button asChild size="sm" variant="ghost" className={className}>
      <a href={action.href} target="_blank" rel="noopener noreferrer">
        {action.label}
      </a>
    </Button>
  );
}
