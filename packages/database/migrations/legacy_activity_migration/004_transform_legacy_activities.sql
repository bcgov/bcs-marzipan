-- 004_transform_legacy_activities.sql
-- READ ONLY: preview and validate 2025+ legacy activities before conversion.
-- Does not insert or update public.activities or migration tables.
-- Prerequisites: migration.legacy_activities, activity_status_map,
-- ministry_team_map, user_map, and seeded public lookup tables.
-- This is a field-mapping preview, NOT a complete application insert specification.

WITH mapped AS (
    SELECT
        a.legacy_id,
        a.title,
        a.details AS summary,
        a.significance,
        a.schedule AS scheduling_notes,
        a.comments AS notes,
        a.hq_comments AS executive_summary,
        a.start_date_time::date AS start_date,
        a.start_date_time::time AS start_time,
        a.end_date_time::date AS end_date,
        a.end_date_time::time AS end_time,
        a.is_issue,
        a.is_all_day,
        a.is_confidential,
        a.is_cross_government,
        a.is_confirmed,
        a.status_id AS legacy_status_id,
        a.contact_ministry_name AS legacy_ministry,
        a.created_by AS legacy_created_by,
        a.last_updated_by AS legacy_last_updated_by,
        a.created_date_time AS legacy_created_date_time,
        a.last_updated_date_time AS legacy_last_updated_date_time,
        a.nr_date_time AS legacy_nr_date_time,
        sm.new_status_id AS activity_status_id,
        ast.name AS activity_status_name,
        mt.new_team_id AS lead_team_id,
        t.name AS lead_team_name,
        ds.id AS date_status_id,
        ds.name AS date_status_name,
        ts.id AS time_status_id,
        ts.name AS time_status_name,
        creator.new_user_id AS created_by,
        editor.new_user_id AS last_updated_by,
        -- Proposed only: public_last_updated_by might have different semantics.
        editor.new_user_id AS proposed_public_last_updated_by,
        -- Proposed only: confirm application meaning before using in an INSERT.
        CASE
    WHEN a.end_date_time AT TIME ZONE 'America/Vancouver'
     < CURRENT_TIMESTAMP THEN 'global'
    WHEN a.is_confidential = true THEN 'team'
    ELSE 'global'
END AS proposed_visibility,

        a.legacy_row_guid,
        EXISTS (
            SELECT 1 FROM migration.activity_id_map im
            WHERE im.legacy_activity_id = a.legacy_id
        ) AS already_converted
    FROM migration.legacy_activities a
    LEFT JOIN migration.activity_status_map sm
        ON sm.legacy_status_id = a.status_id
    LEFT JOIN public.activity_statuses ast
        ON ast.id = sm.new_status_id
    LEFT JOIN migration.ministry_team_map mt
        ON mt.legacy_ministry_name = a.contact_ministry_name
    LEFT JOIN public.teams t
        ON t.id = mt.new_team_id
    LEFT JOIN public.date_statuses ds
    ON ds.name = CASE
        WHEN a.is_confirmed IS TRUE THEN 'confirmed'
        ELSE 'tbd'
    END
    LEFT JOIN public.time_statuses ts
    ON ts.name = CASE
        WHEN a.is_confirmed IS TRUE THEN 'confirmed'
        ELSE 'tbd'
    END
    LEFT JOIN migration.user_map creator
        ON creator.legacy_user_id = a.created_by
    LEFT JOIN migration.user_map editor
        ON editor.legacy_user_id = a.last_updated_by
	WHERE a.start_date_time >= '2025-01-01'
        AND a.is_active IS TRUE
        AND a.legacy_id NOT IN (128246, 128251)
	-- Excluded legacy QA test activities:
-- 128246: It's QA time in Corp Cal
-- 128251: QA QA QA QA
--
),
validated AS (
    SELECT m.*,
        array_remove(ARRAY[
            CASE WHEN m.title IS NULL OR btrim(m.title) = ''
                THEN 'missing title' END,
            CASE WHEN length(m.title) > 255
                THEN 'title exceeds 255 characters' END,
            CASE WHEN m.summary IS NULL
                THEN 'missing summary' END,
            CASE WHEN m.activity_status_id IS NULL
                THEN 'unmapped activity status' END,
            CASE WHEN m.lead_team_id IS NULL
                THEN 'unmapped ministry/team' END,
            CASE WHEN m.date_status_id IS NULL
                THEN 'date status lookup missing' END,
            CASE WHEN m.time_status_id IS NULL
                THEN 'time status lookup missing' END,
            CASE WHEN m.created_by IS NULL
                THEN 'creator not mapped' END,
            CASE WHEN m.last_updated_by IS NULL
                THEN 'last editor not mapped' END,
            CASE WHEN m.already_converted
                THEN 'already has destination activity crosswalk' END
        ]::text[], NULL) AS validation_issues
    FROM mapped m
)
SELECT
    COALESCE(issue.issue, 'No validation issues') AS validation_issue,
    COUNT(*) AS activity_count
FROM validated v
LEFT JOIN LATERAL unnest(v.validation_issues) AS issue(issue)
    ON true
GROUP BY issue.issue
ORDER BY activity_count DESC;

-- After reviewing results, useful optional aggregate (run separately):
-- SELECT status, count(*) FROM (...) ... ;
-- The preview deliberately does NOT assign or insert:
-- display_id, release_time/timezone, reviewed_field_snapshot,
-- public audit fields, activity history, or related entity junction rows.
-- It also does not assert that proposed_visibility or
-- proposed_public_last_updated_by is approved application behavior.
