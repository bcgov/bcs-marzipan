import type { ReactElement } from 'react';

export interface ActivityFlagChipsProps {
  isConfidential?: boolean;
  isIssue?: boolean;
  isFyi?: boolean;
  /** Optional wrapper for block layout (e.g. print flag row above narrative). */
  wrapperClassName?: string;
}

const CHIP_LABEL = {
  confidential: 'Confidential',
  issue: 'Issue',
  fyi: 'FYI',
} as const;

function ActivityFlagChip({
  kind,
}: {
  kind: keyof typeof CHIP_LABEL;
}): ReactElement {
  return (
    <span
      className={`corpcal-activity-flag-chip corpcal-activity-flag-chip-${kind}`}
    >
      {CHIP_LABEL[kind]}
    </span>
  );
}

/**
 * Pill chips for Confidential / Issue / FYI — shared by Look Ahead print rows
 * and calendar activity list title cells (`corpcal-activity-flag-chip` CSS).
 */
export function ActivityFlagChips({
  isConfidential = false,
  isIssue = false,
  isFyi = false,
  wrapperClassName,
}: ActivityFlagChipsProps): ReactElement | null {
  if (!isConfidential && !isIssue && !isFyi) {
    return null;
  }

  const chips = (
    <>
      {isConfidential ? <ActivityFlagChip kind="confidential" /> : null}
      {isIssue ? <ActivityFlagChip kind="issue" /> : null}
      {isFyi ? <ActivityFlagChip kind="fyi" /> : null}
    </>
  );

  if (wrapperClassName) {
    return <div className={wrapperClassName}>{chips}</div>;
  }

  return chips;
}
