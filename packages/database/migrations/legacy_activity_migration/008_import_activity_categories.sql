-- ============================================================
-- Legacy Calendar Migration
-- 008_import_activity_categories.sql
--
-- Imports mapped legacy categories into Marzipan.
-- Initially restricted to legacy activity 117101.
-- Safe to rerun.
-- ============================================================

BEGIN;

INSERT INTO public.activity_categories
(
    activity_id,
    category_id,
    is_active
)
SELECT
    am.new_activity_id,
    cm.new_category_id,
    true

FROM migration.legacy_activity_categories lac

INNER JOIN migration.activity_id_map am
    ON am.legacy_activity_id = lac.legacy_activity_id

INNER JOIN migration.category_map cm
    ON cm.legacy_category_id = lac.legacy_category_id

WHERE lac.legacy_activity_id = 117101

  AND NOT EXISTS
  (
      SELECT 1
      FROM public.activity_categories ac
      WHERE ac.activity_id = am.new_activity_id
        AND ac.category_id = cm.new_category_id
  );

COMMIT;