import { type ReactNode, type RefObject } from 'react';

import { TableScrollContainer } from '@/components/table/TableScrollContainer';
import { useIsMobile } from '@/hooks/use-mobile';

import { HISTORY_LIST_CONTENT_CLASSNAME } from './history-list-layout';
import type {
  HistoryEntryViewModel,
  HistoryListVariant,
} from './history-types';
import { HistoryList } from './HistoryList';
import { HistoryListToolbar } from './HistoryListToolbar';
import { HistoryTable } from './HistoryTable';

type HistoryResponsiveEntriesProps = {
  entries: HistoryEntryViewModel[];
  listVariant?: HistoryListVariant;
  tableScrollRef: RefObject<HTMLDivElement | null>;
  renderCountSummary: (countTrailing?: ReactNode) => ReactNode;
};

export function HistoryResponsiveEntries({
  entries,
  listVariant = 'compact',
  tableScrollRef,
  renderCountSummary,
}: HistoryResponsiveEntriesProps) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <HistoryList
        entries={entries}
        variant={listVariant}
        className={HISTORY_LIST_CONTENT_CLASSNAME}
      >
        {({ expandAll, groups }) => (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <HistoryListToolbar summary={renderCountSummary(expandAll)} />
            <TableScrollContainer ref={tableScrollRef} layout="fill">
              {groups}
            </TableScrollContainer>
          </div>
        )}
      </HistoryList>
    );
  }

  return (
    <HistoryTable entries={entries}>
      {({ expandAll, table }) => (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <HistoryListToolbar summary={renderCountSummary(expandAll)} />
          <TableScrollContainer ref={tableScrollRef} layout="fill">
            {table}
          </TableScrollContainer>
        </div>
      )}
    </HistoryTable>
  );
}
