-- 005_insert_test_activity.sql
-- LOCAL DEVELOPMENT ONLY. Creates ONE editable activity, its ID crosswalk,
-- display ID and labelled migration history in one transaction.
-- Prerequisites: 001-004 and confirmed lookup/user mappings.
-- Related entities and reviewed snapshots are NOT yet migrated.
-- Run the whole file in pgAdmin. Change COMMIT to ROLLBACK for a dry transaction.

BEGIN;

DO $migration$
DECLARE
    src record;
    new_id integer;
    new_display_id text;
    team_prefix text;
    migration_actor_id integer;
BEGIN
    -- Use the service account only for the migration history actor.
    SELECT id INTO STRICT migration_actor_id
    FROM public.users
    WHERE ad_username = 'system';

    -- Select a low-risk sample: active, confirmed, non-confidential,
    -- with valid required mappings and no previous crosswalk.
    SELECT a.*, sm.new_status_id, mt.new_team_id,
           creator.new_user_id AS mapped_creator,
           editor.new_user_id AS mapped_editor,
           ds.id AS mapped_date_status,
           ts.id AS mapped_time_status,
           t.abbreviation AS team_abbreviation
    INTO STRICT src
    FROM migration.legacy_activities a
    JOIN migration.activity_status_map sm ON sm.legacy_status_id = a.status_id
    JOIN migration.ministry_team_map mt ON mt.legacy_ministry_name = a.contact_ministry_name
    JOIN migration.user_map creator ON creator.legacy_user_id = a.created_by
    JOIN migration.user_map editor ON editor.legacy_user_id = a.last_updated_by
    JOIN public.date_statuses ds ON ds.name = 'confirmed'
    JOIN public.time_statuses ts ON ts.name = 'confirmed'
    JOIN public.teams t ON t.id = mt.new_team_id
    WHERE a.start_date_time >= TIMESTAMP '2025-01-01'
      AND a.is_active IS TRUE
      AND a.is_confirmed IS TRUE
      AND a.is_confidential IS FALSE
      AND a.legacy_id NOT IN (128246, 128251)
      AND a.title IS NOT NULL AND btrim(a.title) <> ''
      AND length(a.title) <= 255
      AND a.details IS NOT NULL
      AND t.abbreviation IS NOT NULL AND btrim(t.abbreviation) <> ''
      AND NOT EXISTS (
          SELECT 1 FROM migration.activity_id_map im
          WHERE im.legacy_activity_id = a.legacy_id
      )
    ORDER BY a.start_date_time, a.legacy_id
    LIMIT 1;

    -- We are deliberately testing a non-confidential record with global visibility.
    -- Do not apply this statement to all records without the approved visibility rule.
    INSERT INTO public.activities (
        title, summary, significance, is_issue, is_all_day,
        start_date, end_date, date_status_id, start_time, end_time,
        time_status_id, scheduling_notes, executive_summary,
        is_confidential, notes, visibility, lead_team_id,
        activity_status_id, created_by, last_updated_by,
        public_last_updated_by, created_date_time,
        last_updated_date_time, public_last_updated_date_time
    ) VALUES (
        src.title, src.details, src.significance, src.is_issue, src.is_all_day,
        src.start_date_time::date, src.end_date_time::date,
        src.mapped_date_status, src.start_date_time::time,
        src.end_date_time::time, src.mapped_time_status,
        src.schedule, src.hq_comments, src.is_confidential,
        src.comments, 'global', src.new_team_id,
        src.new_status_id, src.mapped_creator, src.mapped_editor,
        src.mapped_editor,
        COALESCE(src.created_date_time, now() AT TIME ZONE 'America/Vancouver')
            AT TIME ZONE 'America/Vancouver',
        COALESCE(src.last_updated_date_time, src.created_date_time,
                 now() AT TIME ZONE 'America/Vancouver')
            AT TIME ZONE 'America/Vancouver',
        COALESCE(src.last_updated_date_time, src.created_date_time,
                 now() AT TIME ZONE 'America/Vancouver')
            AT TIME ZONE 'America/Vancouver'
    ) RETURNING id INTO new_id;

    new_display_id := src.team_abbreviation || '-' || lpad(new_id::text, 6, '0');
    UPDATE public.activities SET display_id = new_display_id WHERE id = new_id;

    INSERT INTO migration.activity_id_map (legacy_activity_id, new_activity_id)
    VALUES (src.legacy_id, new_id);

    INSERT INTO public.activity_history (
        activity_id, user_id, action_type, changes, notes,
        activity_title, activity_display_id, actor_display_name,
        actor_username
    )
    SELECT new_id, u.id, 'created',
        jsonb_build_array(
            jsonb_build_object('field','legacyActivityId','oldValue',NULL,'newValue',src.legacy_id),
            jsonb_build_object('field','migrationSource','oldValue',NULL,'newValue','Gcpe.Hub.calendar.Activity')
        ),
        'Imported from legacy Calendar; this is a migration event, not a complete legacy change history.',
        src.title, new_display_id, COALESCE(u.display_name,u.ad_display_name), u.ad_username
    FROM public.users u WHERE u.id = migration_actor_id;

    RAISE NOTICE 'Inserted test legacy activity % as new activity % (%)',
        src.legacy_id, new_id, new_display_id;
EXCEPTION
    WHEN NO_DATA_FOUND THEN
        RAISE EXCEPTION 'No eligible activity or unique system actor found. Check mapping coverage and selection.';
    WHEN TOO_MANY_ROWS THEN
        RAISE EXCEPTION 'System actor lookup returned multiple users.';
END
$migration$;

COMMIT;

-- Verify afterwards:
-- SELECT im.legacy_activity_id, a.id, a.display_id, a.title,
--        a.visibility, a.created_by, a.last_updated_by
-- FROM migration.activity_id_map im
-- JOIN public.activities a ON a.id = im.new_activity_id
-- ORDER BY im.legacy_activity_id DESC LIMIT 10;
--
-- SELECT h.activity_id, h.action_type, h.notes, h.timestamp
-- FROM public.activity_history h
-- WHERE h.notes LIKE 'Imported from legacy Calendar%'
-- ORDER BY h.id DESC LIMIT 10;
