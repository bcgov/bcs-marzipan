-- 006_import_legacy_history.sql
-- LOCAL TEST: Import the eight legacy logs for activity 117101 (FIN-000095).
-- Run against the PostgreSQL Marzipan database in pgAdmin.
-- No legacy source data is modified. Keep the whole script together.
-- Rerunnable: each legacy log ID is linked to exactly one new history ID.

BEGIN;

DO $migration$
DECLARE
    r record;
    target_activity_id integer;
    system_actor_id integer;
    target_history_id integer;
    actor_id integer;
    note_text text;
    changes_json jsonb;
    inserted_count integer := 0;
    skipped_count integer := 0;
BEGIN
    SELECT id INTO STRICT system_actor_id
    FROM public.users
    WHERE ad_username = 'system';

    SELECT new_activity_id INTO STRICT target_activity_id
    FROM migration.activity_id_map
    WHERE legacy_activity_id = 117101;

    -- Prevent silently importing an incomplete source set for this test.
    IF (SELECT COUNT(*) FROM migration.legacy_activity_logs
        WHERE legacy_activity_id = 117101) <> 8 THEN
        RAISE EXCEPTION 'Expected exactly eight staged legacy logs for activity 117101';
    END IF;

    FOR r IN
        SELECT l.*, a.title AS activity_title, a.display_id AS activity_display_id,
               um.new_user_id AS mapped_actor_id
        FROM migration.legacy_activity_logs l
        JOIN public.activities a ON a.id = target_activity_id
        LEFT JOIN migration.user_map um ON um.legacy_user_id = l.created_by
        WHERE l.legacy_activity_id = 117101
        ORDER BY l.created_date_time NULLS LAST, l.legacy_log_id
    LOOP
        IF EXISTS (SELECT 1 FROM migration.activity_log_id_map
                   WHERE legacy_log_id = r.legacy_log_id) THEN
            skipped_count := skipped_count + 1;
            CONTINUE;
        END IF;

        IF r.operation NOT IN ('Edit', 'Update') THEN
            RAISE EXCEPTION 'Unexpected legacy operation % for log %',
                r.operation, r.legacy_log_id;
        END IF;

        actor_id := COALESCE(r.mapped_actor_id, system_actor_id);

        IF r.operation = 'Update' THEN
            -- Keep source field names and values verbatim; they are not necessarily
            -- equivalent to current Marzipan field names or lookup identifiers.
            changes_json := jsonb_build_array(jsonb_build_object(
                'field', 'legacy.' || COALESCE(r.field_name, 'UnknownField'),
                'oldValue', r.old_value,
                'newValue', r.new_value
            ));
            note_text := format(
                'Legacy Calendar Update (source log %s). Original field: %s. Old value: %s. New value: %s.',
                r.legacy_log_id, COALESCE(r.field_name, '[unknown]'),
                COALESCE(r.old_value, '[NULL]'), COALESCE(r.new_value, '[NULL]')
            );
        ELSE
            changes_json := NULL;
            note_text := format(
                'Legacy Calendar Edit (source log %s). No field-level changes were recorded.',
                r.legacy_log_id
            );
        END IF;

        -- These are SQL Server local timestamps, interpreted as BC Pacific time.
        -- If CreatedDateTime is missing, use LastUpdatedDateTime as the fallback.
        -- Never silently use the current import time for a historical log.
        IF COALESCE(r.created_date_time, r.last_updated_date_time) IS NULL THEN
            RAISE EXCEPTION 'Missing historical timestamp for legacy log %', r.legacy_log_id;
        END IF;

        INSERT INTO public.activity_history (
            activity_id, user_id, action_type, changes, notes, "timestamp",
            activity_title, activity_display_id, actor_display_name,
            actor_username
        )
        SELECT
            target_activity_id, u.id, 'updated', changes_json, note_text,
            COALESCE(r.created_date_time, r.last_updated_date_time)
                AT TIME ZONE 'America/Vancouver',
            r.activity_title, r.activity_display_id,
            COALESCE(u.display_name, u.ad_display_name, u.ad_username),
            u.ad_username
        FROM public.users u WHERE u.id = actor_id
        RETURNING id INTO target_history_id;

        IF target_history_id IS NULL THEN
            RAISE EXCEPTION 'History insertion failed for legacy log %', r.legacy_log_id;
        END IF;

        INSERT INTO migration.activity_log_id_map (legacy_log_id, new_history_id)
        VALUES (r.legacy_log_id, target_history_id);
        inserted_count := inserted_count + 1;
    END LOOP;

    RAISE NOTICE 'Legacy history import: % inserted, % already mapped',
        inserted_count, skipped_count;
END
$migration$;

COMMIT;

-- Run these separately after a successful COMMIT:
-- SELECT m.legacy_log_id, m.new_history_id, h.activity_id,
--        h.action_type, h."timestamp", h.notes
-- FROM migration.activity_log_id_map m
-- JOIN public.activity_history h ON h.id = m.new_history_id
-- JOIN migration.legacy_activity_logs l ON l.legacy_log_id = m.legacy_log_id
-- WHERE l.legacy_activity_id = 117101
-- ORDER BY l.created_date_time, l.legacy_log_id;
--
-- SELECT COUNT(*) AS mapped_legacy_logs
-- FROM migration.activity_log_id_map m
-- JOIN migration.legacy_activity_logs l ON l.legacy_log_id = m.legacy_log_id
-- WHERE l.legacy_activity_id = 117101;
