import { ActivityFlagChips } from '@corpcal/shared';
import { cn } from '@/lib/utils';

export interface ConfidentialIssueLabelsProps {
  isConfidential: boolean;
  isIssue: boolean;
  /** Stack labels vertically instead of inline. */
  orientation?: 'inline' | 'stacked';
  className?: string;
}

/**
 * Confidential / Issue pill chips (shared styles with Look Ahead report).
 */
export function ConfidentialIssueLabels({
  isConfidential,
  isIssue,
  orientation = 'inline',
  className,
}: ConfidentialIssueLabelsProps) {
  if (!isConfidential && !isIssue) return null;

  return (
    <div
      className={cn(
        'flex',
        orientation === 'stacked'
          ? 'flex-col gap-0.5'
          : 'flex-wrap items-center gap-x-1 gap-y-0.5',
        className
      )}
    >
      <ActivityFlagChips isConfidential={isConfidential} isIssue={isIssue} />
    </div>
  );
}
