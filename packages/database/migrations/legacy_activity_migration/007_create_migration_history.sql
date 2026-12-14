-- ============================================================
-- Legacy Calendar Migration
-- 007_create_migration_history.sql
--
-- Creates a clearly labelled migration history entry
-- for each imported activity.
--
-- Requires:
--   migration.activity_id_map
--   public.activities
--   public.activity_history
--   public.users
-- ============================================================

BEGIN;

INSERT INTO public.activity_history
(
    activity_id,
    user_id,
    action_type,
    changes,
    notes,
    timestamp,
    activity_title,
    activity_display_id,
    actor_display_name,
    actor_username
)
SELECT
    a.id,

    system_user.id,

    'created',

    jsonb_build_array(
        jsonb_build_object(
            'field', 'legacyActivityId',
            'oldValue', NULL,
            'newValue', la.legacy_id
        ),
        jsonb_build_object(
            'field', 'migrationSource',
            'oldValue', NULL,
            'newValue', 'Gcpe.Hub.calendar.Activity'
        )
    ),

    'Imported from legacy Calendar. Original creation and modification '
    || 'information preserved. Legacy change history is imported separately when available.',

    now(),

    a.title,
    a.display_id,

    system_user.ad_display_name,
    system_user.ad_username

FROM migration.activity_id_map map

INNER JOIN public.activities a
    ON a.id = map.new_activity_id

INNER JOIN migration.legacy_activities la
    ON la.legacy_id = map.legacy_activity_id

CROSS JOIN public.users system_user

WHERE system_user.ad_username = 'system'

  AND NOT EXISTS
  (
      SELECT 1
      FROM public.activity_history h
      WHERE h.activity_id = a.id
        AND h.action_type = 'created'
        AND h.notes LIKE 'Imported from legacy Calendar%'
  );

COMMIT;