import { useMemo } from 'react';

import {
  formatLanguageTagForDisplay,
  type ActivityStatusArchiveIds,
} from '@corpcal/shared';
import type { LeadOrgFilterOption } from '@/components/activity/ActivityTable/LeadOrgFilterPanel';
import type { LeadTeamFilterOption } from '@/components/activity/ActivityTable/LeadTeamFilterPanel';
import {
  useActivityStatuses,
  useCategories,
  useEventPlanners,
  useOrganizations,
  useTags,
  useTeams,
  useTranslationLanguages,
  useTranslationRequiredStatuses,
  useUsers,
} from '@/hooks/useLookups';
import type { ActivityFilterSummaryContext } from '@/lib/activity-filter-summary';
import { formatLeadTeamSelectLabel } from '@/lib/lead-team-display-label';

/**
 * Shared lookup labels for activity table filters and summary bar chips.
 * Category options are included for saved-filter sanitization and summary chips.
 */
export function useActivityTableFilterLookups(canViewDeleted: boolean): {
  statusArchiveIds: ActivityStatusArchiveIds;
  statusOptions: { value: string; label: string }[];
  tagOptions: { value: string; label: string }[];
  leadTeamOptions: LeadTeamFilterOption[];
  leadOrganizationOptions: LeadOrgFilterOption[];
  commsContactOptions: { value: string; label: string }[];
  eventPlannerOptions: { value: string; label: string }[];
  translationOptions: { value: string; label: string }[];
  translationStatusOptions: { value: string; label: string }[];
  categoryOptions: { value: string; label: string }[];
  filterSummaryContext: ActivityFilterSummaryContext;
  hasActivityStatuses: boolean;
} {
  const { data: activityStatusesForFilter = [] } = useActivityStatuses();
  const { data: categoriesForFilter = [] } = useCategories();
  const { data: tagsForFilter = [] } = useTags();
  const { data: usersForFilter = [] } = useUsers();
  const { data: eventPlannersForFilter = [] } = useEventPlanners();
  const { data: teamsForFilter = [] } = useTeams();
  const { data: organizationsForFilter = [] } = useOrganizations();
  const { data: translationLanguagesForFilter = [] } =
    useTranslationLanguages();
  const { data: translationRequiredStatusesForFilter = [] } =
    useTranslationRequiredStatuses();

  const statusArchiveIds = useMemo((): ActivityStatusArchiveIds => {
    const completed = activityStatusesForFilter.find(
      (s) => s.name === 'completed'
    );
    const archived = activityStatusesForFilter.find(
      (s) => s.name === 'archived'
    );
    const deleted = activityStatusesForFilter.find((s) => s.name === 'deleted');
    return {
      completedStatusId: completed?.id,
      archivedStatusId: archived?.id,
      deletedStatusId: deleted?.id,
    };
  }, [activityStatusesForFilter]);

  const statusOptions = useMemo(
    () =>
      activityStatusesForFilter
        .filter((s) => canViewDeleted || s.name !== 'deleted')
        .map((s) => ({
          value: String(s.id),
          label: s.displayName,
        })),
    [activityStatusesForFilter, canViewDeleted]
  );

  const tagOptions = useMemo(
    () =>
      tagsForFilter.map((t) => ({
        value: String(t.id),
        label: t.displayName ?? t.label ?? String(t.id),
      })),
    [tagsForFilter]
  );

  const categoryOptions = useMemo(
    () =>
      categoriesForFilter
        .filter((c) => c.isActive)
        .map((c) => ({
          value: String(c.id),
          label: c.displayName ?? c.name,
        })),
    [categoriesForFilter]
  );

  const leadOrganizationOptions = useMemo((): LeadOrgFilterOption[] => {
    return organizationsForFilter.map((item) => ({
      value: item.value,
      label: item.label,
      organizationTypeId: item.organizationTypeId,
      organizationTypeDisplayName: item.organizationTypeDisplayName,
      organizationTypeSortOrder: item.organizationTypeSortOrder,
    }));
  }, [organizationsForFilter]);

  const leadOrganizationSummaryOptions = useMemo(
    () =>
      leadOrganizationOptions.map((o) => ({
        value: String(o.value),
        label: o.label,
      })),
    [leadOrganizationOptions]
  );

  const leadTeamOptions = useMemo((): LeadTeamFilterOption[] => {
    return teamsForFilter.map((t) => ({
      value: String(t.id),
      label:
        t.primaryOrganizationId != null
          ? formatLeadTeamSelectLabel(t)
          : (t.displayName ?? t.name ?? String(t.id)),
      primaryOrganizationId: t.primaryOrganizationId ?? null,
    }));
  }, [teamsForFilter]);

  const commsContactOptions = useMemo(
    () =>
      usersForFilter.map((u) => ({
        value: String(u.id),
        label: u.name ?? u.email ?? String(u.id),
      })),
    [usersForFilter]
  );

  const eventPlannerOptions = useMemo(
    () =>
      eventPlannersForFilter.map((ep) => ({
        value: String(ep.id),
        label: ep.label ?? String(ep.id),
      })),
    [eventPlannersForFilter]
  );

  const translationOptions = useMemo(
    () =>
      translationLanguagesForFilter.map((l) => {
        const displayLabel = l.shortcode
          ? `${l.displayName} (${formatLanguageTagForDisplay(l.shortcode)})`
          : (l.displayName ?? String(l.id));
        return { value: String(l.id), label: displayLabel };
      }),
    [translationLanguagesForFilter]
  );

  const translationStatusOptions = useMemo(
    () =>
      translationRequiredStatusesForFilter
        .filter((s) => s.name !== 'required')
        .map((s) => ({
          value: String(s.id),
          label: s.displayName ?? s.name ?? String(s.id),
        })),
    [translationRequiredStatusesForFilter]
  );

  const filterSummaryContext = useMemo(
    (): ActivityFilterSummaryContext => ({
      statusOptions,
      categoryOptions,
      tagOptions,
      leadTeamOptions,
      leadOrganizationOptions: leadOrganizationSummaryOptions,
      commsContactOptions,
      eventPlannerOptions,
      translationStatusOptions,
      translationOptions,
    }),
    [
      statusOptions,
      categoryOptions,
      tagOptions,
      leadTeamOptions,
      leadOrganizationSummaryOptions,
      commsContactOptions,
      eventPlannerOptions,
      translationStatusOptions,
      translationOptions,
    ]
  );

  return {
    statusArchiveIds,
    statusOptions,
    tagOptions,
    categoryOptions,
    leadTeamOptions,
    leadOrganizationOptions,
    commsContactOptions,
    eventPlannerOptions,
    translationOptions,
    translationStatusOptions,
    filterSummaryContext,
    hasActivityStatuses: activityStatusesForFilter.length > 0,
  };
}
