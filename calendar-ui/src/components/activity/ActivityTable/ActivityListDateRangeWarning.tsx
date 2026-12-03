import { TriangleAlert } from 'lucide-react';

import type { DateRangeValue } from '@corpcal/shared';
import { activityListDateRangeWarningMessages } from '@/lib/activity-date-range-warning';

export interface ActivityListDateRangeWarningProps {
  range: DateRangeValue;
}

export function ActivityListDateRangeWarning({
  range,
}: ActivityListDateRangeWarningProps) {
  const messages = activityListDateRangeWarningMessages(range);
  if (messages.length === 0) {
    return null;
  }

  return (
    <div className="space-y-1" role="status">
      {messages.map((message) => (
        <p
          key={message}
          className="text-bc-gold-dark flex items-center gap-1 text-xs"
        >
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{message}</span>
        </p>
      ))}
    </div>
  );
}
