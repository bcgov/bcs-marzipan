BEGIN;

-- ============================================================
-- 1. CREATE INACTIVE LEGACY USERS
-- ============================================================

INSERT INTO public.users
(
    role_id,
    is_active,
    external_id,
    ad_username,
    ad_display_name,
    ad_email,
    display_name,
    password_hash,
    enable_email_notification,
    is_event_planner,
    notes
)
SELECT
    r.id,
    false,
    'legacy-calendar-user-' || lu.legacy_user_id,
    lu.username,
    lu.full_name,
    lu.email_address,
    COALESCE(lu.display_name, lu.full_name, lu.username),
    NULL,
    false,
    false,
    'Imported from legacy Calendar for historical attribution.'
FROM migration.legacy_users lu
CROSS JOIN public.roles r
WHERE r.name = 'Viewer'
  AND NOT EXISTS
  (
      SELECT 1
      FROM migration.user_map um
      WHERE um.legacy_user_id = lu.legacy_user_id
  )
  AND NOT EXISTS
  (
      SELECT 1
      FROM public.users u
      WHERE u.external_id =
          'legacy-calendar-user-' || lu.legacy_user_id
  );


-- ============================================================
-- 2. POPULATE USER CROSSWALK
-- ============================================================

INSERT INTO migration.user_map
(
    legacy_user_id,
    new_user_id,
    mapping_method
)
SELECT
    lu.legacy_user_id,
    u.id,
    'legacy_import'
FROM migration.legacy_users lu
INNER JOIN public.users u
    ON u.external_id =
       'legacy-calendar-user-' || lu.legacy_user_id

ON CONFLICT (legacy_user_id)
DO UPDATE SET
    new_user_id = EXCLUDED.new_user_id,
    mapping_method = EXCLUDED.mapping_method;


COMMIT;
