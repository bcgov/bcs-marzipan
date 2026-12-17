-- 006_import_legacy_history.sql
-- Convert staged eligible legacy logs for activities already migrated to Marzipan.
-- Run against the PostgreSQL Marzipan database in pgAdmin.
-- No source data or existing Marzipan history is modified or deleted.
-- Rerunnable: migration.activity_log_id_map prevents duplicate history entries.

BEGIN;

-- Serialize conversions so concurrent runs cannot insert duplicate history.
LOCK TABLE migration.activity_log_id_map IN SHARE ROW EXCLUSIVE MODE;

DO $migration$
DECLARE
    eligible_staged_count bigint;
    unmigrated_activity_count bigint;
    skipped_duplicate_count bigint;
    unresolved_actor_count bigint;
    pending_unresolved_actor_count bigint;
    invalid_operation_count bigint;
    missing_timestamp_count bigint;
    system_actor_id integer;
    inserted_count bigint;
    mapped_count bigint;
BEGIN
    SELECT COUNT(*)
    INTO eligible_staged_count
    FROM migration.legacy_activity_logs l
    JOIN migration.legacy_activities la
        ON la.legacy_id = l.legacy_activity_id
    WHERE la.start_date_time >= TIMESTAMP '2025-01-01'
      AND la.is_active IS TRUE
      AND la.legacy_id NOT IN (128246, 128251);

    SELECT COUNT(*)
    INTO unmigrated_activity_count
    FROM migration.legacy_activity_logs l
    JOIN migration.legacy_activities la
        ON la.legacy_id = l.legacy_activity_id
    LEFT JOIN migration.activity_id_map im
        ON im.legacy_activity_id = l.legacy_activity_id
    WHERE la.start_date_time >= TIMESTAMP '2025-01-01'
      AND la.is_active IS TRUE
      AND la.legacy_id NOT IN (128246, 128251)
      AND im.new_activity_id IS NULL;

    SELECT COUNT(*)
    INTO skipped_duplicate_count
    FROM migration.legacy_activity_logs l
    JOIN migration.legacy_activities la
        ON la.legacy_id = l.legacy_activity_id
    JOIN migration.activity_id_map im
        ON im.legacy_activity_id = l.legacy_activity_id
    JOIN migration.activity_log_id_map lm
        ON lm.legacy_log_id = l.legacy_log_id
    WHERE la.start_date_time >= TIMESTAMP '2025-01-01'
      AND la.is_active IS TRUE
      AND la.legacy_id NOT IN (128246, 128251);

    SELECT COUNT(*)
    INTO unresolved_actor_count
    FROM migration.legacy_activity_logs l
    JOIN migration.legacy_activities la
        ON la.legacy_id = l.legacy_activity_id
    JOIN migration.activity_id_map im
        ON im.legacy_activity_id = l.legacy_activity_id
    LEFT JOIN migration.user_map um
        ON um.legacy_user_id = l.created_by
    WHERE la.start_date_time >= TIMESTAMP '2025-01-01'
      AND la.is_active IS TRUE
      AND la.legacy_id NOT IN (128246, 128251)
      AND um.new_user_id IS NULL;

    CREATE TEMP TABLE _legacy_history_candidates ON COMMIT DROP AS
    SELECT
        l.legacy_log_id,
        im.new_activity_id AS activity_id,
        a.title AS activity_title,
        a.display_id AS activity_display_id,
        COALESCE(l.created_date_time, l.last_updated_date_time)
            AT TIME ZONE 'America/Vancouver' AS history_timestamp,
        l.operation,
        l.field_name,
        l.old_value,
        l.new_value,
        um.new_user_id AS mapped_actor_id,
        mapped_actor.display_name AS mapped_actor_display_name,
        mapped_actor.ad_display_name AS mapped_actor_ad_display_name,
        mapped_actor.ad_username AS mapped_actor_username,
        CASE
            WHEN l.operation = 'Update' THEN
                jsonb_build_array(jsonb_build_object(
                    'field', 'legacy.' || COALESCE(l.field_name, 'UnknownField'),
                    'oldValue', l.old_value,
                    'newValue', l.new_value
                ))
            ELSE NULL
        END AS changes_json,
        CASE
            WHEN l.operation = 'Update' THEN format(
                'Legacy Calendar Update (source log %s). Original field: %s. Old value: %s. New value: %s.',
                l.legacy_log_id, COALESCE(l.field_name, '[unknown]'),
                COALESCE(l.old_value, '[NULL]'), COALESCE(l.new_value, '[NULL]')
            )
            ELSE format(
                'Legacy Calendar Edit (source log %s). No field-level changes were recorded.',
                l.legacy_log_id
            )
        END AS note_text
    FROM migration.legacy_activity_logs l
    JOIN migration.legacy_activities la
        ON la.legacy_id = l.legacy_activity_id
    JOIN migration.activity_id_map im
        ON im.legacy_activity_id = l.legacy_activity_id
    JOIN public.activities a
        ON a.id = im.new_activity_id
    LEFT JOIN migration.activity_log_id_map existing
        ON existing.legacy_log_id = l.legacy_log_id
    LEFT JOIN migration.user_map um
        ON um.legacy_user_id = l.created_by
    LEFT JOIN public.users mapped_actor
        ON mapped_actor.id = um.new_user_id
    WHERE la.start_date_time >= TIMESTAMP '2025-01-01'
      AND la.is_active IS TRUE
      AND la.legacy_id NOT IN (128246, 128251)
      AND existing.legacy_log_id IS NULL;

    SELECT COUNT(*)
    INTO invalid_operation_count
    FROM _legacy_history_candidates
    WHERE operation NOT IN ('Edit', 'Update');

    IF invalid_operation_count > 0 THEN
        RAISE EXCEPTION
            'Found % eligible staged logs with an unsupported operation',
            invalid_operation_count;
    END IF;

    SELECT COUNT(*)
    INTO missing_timestamp_count
    FROM _legacy_history_candidates
    WHERE history_timestamp IS NULL;

    IF missing_timestamp_count > 0 THEN
        RAISE EXCEPTION
            'Found % eligible staged logs without a historical timestamp',
            missing_timestamp_count;
    END IF;

    SELECT COUNT(*)
    INTO pending_unresolved_actor_count
    FROM _legacy_history_candidates
    WHERE mapped_actor_id IS NULL;

    IF pending_unresolved_actor_count > 0 THEN
        SELECT id
        INTO STRICT system_actor_id
        FROM public.users
        WHERE ad_username = 'system';
    END IF;

    WITH inserted_history AS (
        INSERT INTO public.activity_history (
            activity_id,
            user_id,
            action_type,
            changes,
            notes,
            "timestamp",
            activity_title,
            activity_display_id,
            actor_display_name,
            actor_username
        )
        SELECT
            c.activity_id,
            COALESCE(c.mapped_actor_id, system_actor.id),
            'updated',
            c.changes_json,
            c.note_text,
            c.history_timestamp,
            c.activity_title,
            c.activity_display_id,
            CASE
                WHEN c.mapped_actor_id IS NULL THEN
                    COALESCE(system_actor.display_name,
                             system_actor.ad_display_name,
                             system_actor.ad_username)
                ELSE
                    COALESCE(c.mapped_actor_display_name,
                             c.mapped_actor_ad_display_name,
                             c.mapped_actor_username)
            END,
            CASE
                WHEN c.mapped_actor_id IS NULL THEN system_actor.ad_username
                ELSE c.mapped_actor_username
            END
        FROM _legacy_history_candidates c
        LEFT JOIN (
            SELECT u.id, u.display_name, u.ad_display_name, u.ad_username
            FROM public.users u
            WHERE u.ad_username = 'system'
        ) system_actor
            ON c.mapped_actor_id IS NULL
           AND system_actor.id = system_actor_id
        RETURNING id, notes
    ),
    mapped_history AS (
        -- The generated note includes the unique source log ID for correlation.
        INSERT INTO migration.activity_log_id_map (
            legacy_log_id,
            new_history_id
        )
        SELECT
            (regexp_match(i.notes, 'source log ([0-9]+)'))[1]::integer,
            i.id
        FROM inserted_history i
        ON CONFLICT (legacy_log_id) DO NOTHING
        RETURNING legacy_log_id
    )
    SELECT
        (SELECT COUNT(*) FROM inserted_history),
        (SELECT COUNT(*) FROM mapped_history)
    INTO inserted_count, mapped_count;

    IF inserted_count <> mapped_count THEN
        RAISE EXCEPTION
            'History insert/map counts differ: inserted %, mapped %; transaction rolled back',
            inserted_count, mapped_count;
    END IF;

    RAISE NOTICE
        'Legacy history conversion: % eligible staged, % inserted, % skipped as duplicates, % without a migrated activity, % unresolved original actors',
        eligible_staged_count, inserted_count, skipped_duplicate_count,
        unmigrated_activity_count, unresolved_actor_count;
END
$migration$;

COMMIT;

-- Validation queries. Run separately after staging/conversion.
--
-- SQL Server: actual eligible source-log count for full mode.
-- Do not filter by the log's CreatedDateTime; older changes for eligible
-- activities must remain in scope. This includes confirmed and unconfirmed
-- activities and excludes inactive activities and known QA IDs.
--
-- SELECT COUNT_BIG(*) AS eligible_legacy_logs
-- FROM [calendar].[Log] l
-- JOIN [calendar].[Activity] a ON a.Id = l.ActivityId
-- WHERE a.StartDateTime >= '2025-01-01'
--   AND a.IsActive = 1
--   AND a.Id NOT IN (128246, 128251);
--
-- PostgreSQL: counts use the same activity eligibility criteria.
--
-- SELECT COUNT(*) AS eligible_staged_logs
-- FROM migration.legacy_activity_logs l
-- JOIN migration.legacy_activities a ON a.legacy_id = l.legacy_activity_id
-- WHERE a.start_date_time >= TIMESTAMP '2025-01-01'
--   AND a.is_active IS TRUE
--   AND a.legacy_id NOT IN (128246, 128251);
--
-- SELECT COUNT(*) AS converted_logs
-- FROM migration.activity_log_id_map m
-- JOIN migration.legacy_activity_logs l ON l.legacy_log_id = m.legacy_log_id
-- JOIN migration.legacy_activities a ON a.legacy_id = l.legacy_activity_id
-- WHERE a.start_date_time >= TIMESTAMP '2025-01-01'
--   AND a.is_active IS TRUE
--   AND a.legacy_id NOT IN (128246, 128251);
--
-- On each conversion run, the NOTICE reports the exact number skipped because
-- their legacy IDs were already mapped. This query shows the total already
-- mapped eligible logs (including entries imported by earlier runs):
-- SELECT COUNT(*) AS already_mapped_eligible_logs
-- FROM migration.activity_log_id_map m
-- JOIN migration.legacy_activity_logs l ON l.legacy_log_id = m.legacy_log_id
-- JOIN migration.legacy_activities a ON a.legacy_id = l.legacy_activity_id
-- WHERE a.start_date_time >= TIMESTAMP '2025-01-01'
--   AND a.is_active IS TRUE
--   AND a.legacy_id NOT IN (128246, 128251);
--
-- SELECT COUNT(*) AS logs_without_migrated_activity
-- FROM migration.legacy_activity_logs l
-- JOIN migration.legacy_activities a ON a.legacy_id = l.legacy_activity_id
-- LEFT JOIN migration.activity_id_map im
--     ON im.legacy_activity_id = l.legacy_activity_id
-- WHERE a.start_date_time >= TIMESTAMP '2025-01-01'
--   AND a.is_active IS TRUE
--   AND a.legacy_id NOT IN (128246, 128251)
--   AND im.new_activity_id IS NULL;
--
-- SELECT COUNT(*) AS logs_with_unresolved_original_actor
-- FROM migration.legacy_activity_logs l
-- JOIN migration.legacy_activities a ON a.legacy_id = l.legacy_activity_id
-- JOIN migration.activity_id_map im
--     ON im.legacy_activity_id = l.legacy_activity_id
-- LEFT JOIN migration.user_map um ON um.legacy_user_id = l.created_by
-- WHERE a.start_date_time >= TIMESTAMP '2025-01-01'
--   AND a.is_active IS TRUE
--   AND a.legacy_id NOT IN (128246, 128251)
--   AND um.new_user_id IS NULL;
