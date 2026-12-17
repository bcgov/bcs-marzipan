-- ============================================================
-- Legacy Calendar Migration
-- 002_populate_mappings.sql
--
-- Populates:
--   migration.activity_status_map
--   migration.ministry_team_map
--
-- Safe to rerun.
-- Resolves destination IDs using names rather than hardcoded IDs.
-- ============================================================

BEGIN;

-- ============================================================
-- 1. ACTIVITY STATUS MAPPINGS
-- ============================================================

INSERT INTO migration.activity_status_map
(
    legacy_status_id,
    new_status_id
)
SELECT
    mapping.legacy_id,
    s.id
FROM (
    VALUES
        (1, 'changed'),
        (2, 'reviewed'),
        (7, 'new')
) AS mapping(legacy_id, status_name)

INNER JOIN public.activity_statuses s
    ON s.name = mapping.status_name

ON CONFLICT (legacy_status_id)
DO UPDATE SET
    new_status_id = EXCLUDED.new_status_id;


-- ============================================================
-- 2. MINISTRY-TO-TEAM MAPPINGS
-- ============================================================

CREATE TEMP TABLE expected_ministry_mappings
(
    legacy_name text PRIMARY KEY,
    team_name text NOT NULL
) ON COMMIT DROP;

INSERT INTO expected_ministry_mappings
(
    legacy_name,
    team_name
)
VALUES
    -- Direct matches
    ('Health', 'HLTH Comms'),
    ('Attorney General', 'AG Comms'),
    ('Intergovernmental Relations Secretariat', 'IGRS Comms'),
    ('Finance', 'FIN Comms'),
    ('Education and Child Care', 'ECC Comms'),
    ('Indigenous Relations and Reconciliation', 'IRR Comms'),
    ('Public Safety and Solicitor General', 'PSSG Comms'),
    ('Office of the Premier', 'PREM'),
    ('Environment', 'ENV Comms'),
    ('Social Development', 'SDEV Comms'),
    ('Children and Family Development', 'CFD Comms'),
    ('Post-Secondary Education and Labour', 'PSEL Comms'),
    ('Citizens'' Services', 'CITZ Comms'),
    ('BC Coroners Service', 'BC Coroners'),
    ('Environmental Assessment Office', 'EAO'),
    ('GCPE HQ', 'CCHQ'),

    -- Renamed/reorganized ministries
    ('Tourism, Arts, Culture and Sport', 'ECON Comms'),
    ('Housing and Municipal Affairs', 'LOCL Comms'),
    ('Jobs and Economic Growth', 'ECON Comms'),
    ('Forests, Lands and Natural Resources', 'FOR Comms'),
    ('Energy and Climate Solutions', 'EMPR Comms'),
    ('Agriculture and Food [RENAME]', 'AGRI Comms'),
    ('Infrastructure', 'MOTI Comms'),
    ('Transportation and Infrastucture', 'MOTI Comms'),
    ('Water, Land and Resource Stewardship', 'WLRO Comms'),
    ('Emergency Management and Climate Readiness', 'ENV Comms'),
    ('Labour', 'PSEL Comms'),
    ('Mining and Critical Minerals', 'EMPR Comms');


-- ============================================================
-- 3. VALIDATE DESTINATION LOOKUPS
-- ============================================================

-- Fail instead of silently skipping missing or ambiguous names.

DO $$
DECLARE
    invalid_ministries text;
    invalid_statuses text;
BEGIN
    SELECT string_agg(m.legacy_name, ', ')
    INTO invalid_ministries
    FROM expected_ministry_mappings m
    WHERE (
        SELECT COUNT(*)
        FROM public.teams t
        WHERE t.name = m.team_name
    ) <> 1;

    IF invalid_ministries IS NOT NULL THEN
        RAISE EXCEPTION
            'Missing or ambiguous team mappings: %',
            invalid_ministries;
    END IF;

    SELECT string_agg(v.status_name, ', ')
    INTO invalid_statuses
    FROM (
        VALUES ('changed'), ('reviewed'), ('new')
    ) AS v(status_name)
    WHERE (
        SELECT COUNT(*)
        FROM public.activity_statuses s
        WHERE s.name = v.status_name
    ) <> 1;

    IF invalid_statuses IS NOT NULL THEN
        RAISE EXCEPTION
            'Missing or ambiguous activity statuses: %',
            invalid_statuses;
    END IF;
END $$;


-- ============================================================
-- 4. INSERT MINISTRY MAPPINGS
-- ============================================================

INSERT INTO migration.ministry_team_map
(
    legacy_ministry_name,
    new_team_id
)
SELECT
    m.legacy_name,
    t.id
FROM expected_ministry_mappings m

INNER JOIN public.teams t
    ON t.name = m.team_name

ON CONFLICT (legacy_ministry_name)
DO UPDATE SET
    new_team_id = EXCLUDED.new_team_id;

-- ============================================================
-- 3. LEGACY CATEGORY MAPPINGS
-- ============================================================

INSERT INTO migration.category_map
(
    legacy_category_id,
    new_category_id
)
SELECT
    mapping.legacy_id,
    c.id
FROM (
    VALUES
        (59, 'approved event'),
        (58, 'approved release'),
        (55, 'proposed event'),
        (12, 'proposed release'),
        (9, 'fyi')
) AS mapping(legacy_id, category_name)

INNER JOIN public.categories c
    ON c.name = mapping.category_name

ON CONFLICT (legacy_category_id)
DO UPDATE SET
    new_category_id = EXCLUDED.new_category_id;
    
COMMIT;