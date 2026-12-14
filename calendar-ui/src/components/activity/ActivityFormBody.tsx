import { useFormContext, useWatch } from 'react-hook-form';
import { useCallback, useMemo, type ReactElement } from 'react';

import {
  canEditActivityFieldScope,
  canViewActivityFieldScope,
  type ActivityFieldScope,
} from '@corpcal/shared';
import type { CommsContactCandidate } from '@corpcal/shared/api/types';
import { PERMISSIONS } from '@corpcal/shared/auth';
import type { ActivityFormData } from '@corpcal/shared/schemas';
import { FormDisplayOptionsProvider } from '@/components/ui/form';
import { useAuth } from '@/hooks/useAuth';
import type { FormLookupData } from '@/hooks/useFormLookups';
import { cn } from '@/lib/utils';
import type { OptionItem } from '@/schemas/types';

import {
  ActivityEditProvider,
  type ActivityEditContextValue,
} from './activity-edit-context';
import { ActivityInfoIconSettingsProvider } from './activity-info-icon-settings-context';
import {
  defaultActivityLeadTeamFieldConfig,
  type ActivityLeadTeamFieldConfig,
} from './activity-lead-team-field-config';
import {
  ActivityCommsSection,
  ActivityEventSection,
  ActivityLookAheadSection,
  ActivityOverviewSection,
  ActivityScheduleSection,
  ActivitySharingSection,
} from './ActivityFormSections';

/** Strip default `shadow-xs` / outline-button shadow on form controls inside the activity form only. */
const ACTIVITY_FORM_FIELD_SHADOW_RESET = cn(
  '[&_[data-slot=input]]:shadow-none',
  '[&_[data-slot=textarea]]:shadow-none',
  '[&_[data-slot=combobox-chips]]:shadow-none',
  '[&_[data-slot=input-group]]:shadow-none',
  '[&_[data-slot=freeform-combobox-chips]]:shadow-none',
  '[&_button[data-variant=outline]]:shadow-none',
  '[&_[data-slot=switch]]:shadow-none'
);

type ActivityFormBodyProps = {
  lookups: FormLookupData;
  /** From parent `useCommsContactCandidates` -- avoids a duplicate query and stale option lists. */
  commsContactCandidates: CommsContactCandidate[] | undefined;
  /** Persisted activity ID (edit/view only). Enables the unshare-own-team action. */
  activityId?: number;
  readOnly?: boolean;
  /** Edit page only — gates side effects until {@link useActivityEditFormHydration} finishes. */
  activityFormHydrated?: boolean;
  activityFormHydrationGeneration?: number;
  /** When false, field change label highlights are hidden (e.g. on create form). */
  showFieldChangeHighlights?: boolean;
  /** Dotted field paths changed since last review (reviewer-only). */
  reviewerChangedPaths?: ReadonlySet<string>;
  leadTeamField?: ActivityLeadTeamFieldConfig;
};

/**
 * Shared two-column form body used by create, view, and edit activity pages.
 */
export function ActivityFormBody({
  lookups,
  commsContactCandidates,
  activityId: _activityId,
  readOnly = false,
  activityFormHydrated,
  activityFormHydrationGeneration,
  showFieldChangeHighlights = true,
  reviewerChangedPaths,
  leadTeamField: leadTeamFieldProp,
}: ActivityFormBodyProps): ReactElement {
  const form = useFormContext<ActivityFormData>();
  const leadTeamField = {
    ...defaultActivityLeadTeamFieldConfig,
    ...leadTeamFieldProp,
  };

  const commsContacts = useWatch({
    control: form.control,
    name: 'commsContacts',
  });

  const commsLeadOptions = useMemo<OptionItem[]>(() => {
    const candidateOptions: OptionItem[] = (commsContactCandidates ?? []).map(
      (c) => ({
        value: String(c.id),
        label: c.label,
      })
    );
    const candidateIds = new Set(candidateOptions.map((o) => o.value));
    const currentContacts: Array<{ userId: number }> = commsContacts ?? [];
    const fallbacks = currentContacts
      .filter((c) => !candidateIds.has(String(c.userId)))
      .map((c) => {
        const userOption = lookups.users.find(
          (opt) => opt.value === String(c.userId)
        );
        return {
          value: String(c.userId),
          label: userOption?.label ?? `User ${c.userId}`,
        };
      });
    return [...candidateOptions, ...fallbacks];
  }, [commsContactCandidates, commsContacts, lookups.users]);

  const { user, hasPermission } = useAuth();
  const hasCreateAny = hasPermission(PERMISSIONS.ACTIVITIES.CREATE_ANY);

  const canViewScope = useCallback(
    (scope: ActivityFieldScope) =>
      user
        ? canViewActivityFieldScope(
            { permissions: user.permissions, roleName: user.roleName },
            scope
          )
        : false,
    [user]
  );

  const canEditScope = useCallback(
    (scope: ActivityFieldScope) =>
      user
        ? canEditActivityFieldScope(
            { permissions: user.permissions, roleName: user.roleName },
            scope
          )
        : false,
    [user]
  );

  const editContextValue = useMemo<ActivityEditContextValue>(
    () => ({
      readOnly,
      canViewFieldScope: canViewScope,
      canEditFieldScope: canEditScope,
      activityFormHydrated,
      activityFormHydrationGeneration,
    }),
    [
      readOnly,
      canViewScope,
      canEditScope,
      activityFormHydrated,
      activityFormHydrationGeneration,
    ]
  );

  const teamMinistryRefs = useMemo(() => {
    const byId = new Map<
      number,
      { id: number; primaryOrganizationId: number | null }
    >();
    for (const team of lookups.sharedWithTeams) {
      byId.set(team.id, {
        id: team.id,
        primaryOrganizationId: team.primaryOrganizationId,
      });
    }
    for (const team of leadTeamField.options) {
      byId.set(team.id, {
        id: team.id,
        primaryOrganizationId: team.primaryOrganizationId,
      });
    }
    return [...byId.values()];
  }, [leadTeamField.options, lookups.sharedWithTeams]);

  return (
    <ActivityEditProvider value={editContextValue}>
      <ActivityInfoIconSettingsProvider>
        <FormDisplayOptionsProvider
          showFieldChangeHighlights={showFieldChangeHighlights}
          reviewerChangedPaths={reviewerChangedPaths}
        >
          <div
            className={cn(
              'grid grid-cols-1 gap-12 lg:grid-cols-2',
              ACTIVITY_FORM_FIELD_SHADOW_RESET
            )}
          >
            <div className="space-y-12">
              <ActivityOverviewSection
                categories={lookups.categories}
                organizations={lookups.organizations}
                tags={lookups.tags}
                userTeamIds={user?.teamIds ?? []}
                hasCreateAny={hasCreateAny}
              />
            </div>

            <div className="space-y-12">
              <ActivityLookAheadSection />

              <ActivityScheduleSection
                dateStatuses={lookups.dateStatuses}
                timeStatuses={lookups.timeStatuses}
              />

              <ActivityCommsSection
                commsMaterialOptions={lookups.commsMaterials}
                dateStatuses={lookups.dateStatuses}
                timeStatuses={lookups.timeStatuses}
                newsReleaseDistributionOptions={
                  lookups.newsReleaseDistributions
                }
                newsReleaseOriginOptions={lookups.newsReleaseOrigins}
                newsReleaseOriginLookups={lookups.newsReleaseOriginLookups}
                organizationCatalog={lookups.organizations.map((o) => ({
                  id: o.value,
                  name: o.name ?? o.label,
                  displayName: o.displayName ?? o.label,
                  abbreviation: o.abbreviation ?? null,
                  jurisdiction: o.jurisdiction ?? null,
                  organizationTypeId: o.organizationTypeId ?? null,
                }))}
                translationRequiredStatuses={
                  lookups.translationRequiredStatuses
                }
                translationLanguageOptions={lookups.translationLanguages}
                userTeamIds={user?.teamIds ?? []}
                hasCreateAny={hasCreateAny}
              />

              <ActivityEventSection
                venueStatuses={lookups.venueStatuses}
                representativeOptions={lookups.governmentRepresentatives}
                premierRequestedOptions={lookups.premierRequested}
                eventPlannerOptions={lookups.eventPlanners}
                teamMinistryRefs={teamMinistryRefs}
              />

              <ActivitySharingSection
                sharedWithTeams={lookups.sharedWithTeams}
                quickShareGroups={lookups.quickShareGroups}
                commsLeadOptions={commsLeadOptions}
                leadTeamField={leadTeamField}
              />
            </div>
          </div>
        </FormDisplayOptionsProvider>
      </ActivityInfoIconSettingsProvider>
    </ActivityEditProvider>
  );
}
