

SELECT
      a.[Id] AS legacy_id
    , a.[StartDateTime] AS start_date_time
    , a.[EndDateTime] AS end_date_time
    , a.[PotentialDates] AS potential_dates
    , a.[Title] AS title
    , a.[Details] AS details
    , a.[Schedule] AS schedule
    , a.[Significance] AS significance
    , a.[Strategy] AS strategy
    , a.[Comments] AS comments
    , a.[HqComments] AS hq_comments
    , a.[LeadOrganization] AS lead_organization
    , a.[Venue] AS venue
    , a.[Translations] AS translations
    , a.[StatusId] AS status_id
    , a.[HqStatusId] AS hq_status_id
    , a.[HqSection] AS hq_section
    , a.[NRDistributionId] AS nr_distribution_id
    , a.[PremierRequestedId] AS premier_requested_id
    , a.[ContactMinistryId] AS contact_ministry_id
    , m.[DisplayName] AS contact_ministry_name
    , a.[GovernmentRepresentativeId] AS government_representative_id
    , a.[CommunicationContactId] AS communication_contact_id
    , a.[EventPlannerId] AS event_planner_id
    , a.[VideographerId] AS videographer_id
    , a.[CityId] AS city_id
    , a.[OtherCity] AS other_city
    , a.[IsActive] AS is_active
    , a.[IsConfirmed] AS is_confirmed
    , a.[IsIssue] AS is_issue
    , a.[IsAllDay] AS is_all_day
    , a.[IsAtLegislature] AS is_at_legislature
    , a.[IsConfidential] AS is_confidential
    , a.[IsCrossGovernment] AS is_cross_government
    , a.[IsMilestone] AS is_milestone
    , a.[NRDateTime] AS nr_date_time
    , a.[CreatedDateTime] AS created_date_time
    , a.[CreatedBy] AS created_by
    , a.[LastUpdatedDateTime] AS last_updated_date_time
    , a.[LastUpdatedBy] AS last_updated_by
    , a.[RowGuid] AS legacy_row_guid

FROM [calendar].[Activity] a

LEFT JOIN [dbo].[Ministry] m
    ON m.[Id] = a.[ContactMinistryId]

WHERE a.[StartDateTime] >= '2025-01-01'

ORDER BY
    a.[StartDateTime],
    a.[Id];