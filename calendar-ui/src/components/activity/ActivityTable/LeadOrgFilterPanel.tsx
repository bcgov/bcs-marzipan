import { useCallback, useMemo, useState } from 'react';

import {
  buildOrganizationComboboxSections,
  LEAD_ORG_FILTER_OTHER_ID,
  type OrganizationComboboxSourceOption,
} from '@corpcal/shared';

import { FilterSearchableList } from './FilterSearchableList';

export type LeadOrgFilterOption = OrganizationComboboxSourceOption;

const OTHER_FILTER_OPTION = {
  value: String(LEAD_ORG_FILTER_OTHER_ID),
  label: 'Other',
};

export interface LeadOrgFilterPanelProps {
  organizationOptions: LeadOrgFilterOption[];
  selectedIds: number[];
  onSelectedIdsChange: (ids: number[]) => void;
}

export function LeadOrgFilterPanel({
  organizationOptions,
  selectedIds,
  onSelectedIdsChange,
}: LeadOrgFilterPanelProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const sections = useMemo(() => {
    const catalogSections = buildOrganizationComboboxSections(
      organizationOptions
    ).map((section) => ({
      id: section.id,
      heading: section.heading,
      options: section.options,
    }));
    return [
      ...catalogSections,
      {
        id: 'lead-org-filter-freeform',
        heading: 'Other',
        options: [OTHER_FILTER_OPTION],
      },
    ];
  }, [organizationOptions]);

  const handleToggle = useCallback(
    (id: number) => {
      if (selectedIds.includes(id)) {
        onSelectedIdsChange(selectedIds.filter((x) => x !== id));
      } else {
        onSelectedIdsChange([...selectedIds, id]);
      }
    },
    [selectedIds, onSelectedIdsChange]
  );

  const handleClear = useCallback(() => {
    onSelectedIdsChange([]);
  }, [onSelectedIdsChange]);

  return (
    <FilterSearchableList
      sections={sections}
      selectedIds={selectedIds}
      onToggle={handleToggle}
      searchPlaceholder="Search organizations..."
      searchAriaLabel="Search lead organizations"
      emptyMessage="No results"
      showClearButton
      onClear={handleClear}
      searchValue={searchTerm}
      onSearchChange={setSearchTerm}
    />
  );
}
