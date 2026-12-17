-- ============================================================
-- Legacy Calendar Migration
-- 001_create_migration_tables.sql
--
-- Source: SQL Server [Gcpe.Hub].[calendar].[Activity]
-- Destination: PostgreSQL public.activities
--
-- Scope: Activities from January 1, 2025 onward
--
-- Creates migration infrastructure only.
-- Does not modify existing application records.
-- ============================================================

BEGIN;

-- ============================================================
-- 1. MIGRATION SCHEMA
-- ============================================================

CREATE SCHEMA IF NOT EXISTS migration;


-- ============================================================
-- 2. LEGACY ACTIVITY STAGING TABLE
-- ============================================================

CREATE TABLE IF NOT EXISTS migration.legacy_activities
(
    legacy_id integer PRIMARY KEY,

    start_date_time timestamp,
    end_date_time timestamp,
    potential_dates text,

    title text,
    details text,
    schedule text,
    significance text,
    strategy text,
    comments text,
    hq_comments text,

    lead_organization text,
    venue text,
    translations text,

    status_id integer,
    hq_status_id integer,
    hq_section integer,

    nr_distribution_id integer,
    premier_requested_id integer,

    contact_ministry_id uuid,
    contact_ministry_name text,

    government_representative_id integer,
    communication_contact_id integer,
    event_planner_id integer,
    videographer_id integer,
    city_id integer,
    other_city text,

    is_active boolean,
    is_confirmed boolean,
    is_issue boolean,
    is_all_day boolean,
    is_at_legislature boolean,
    is_confidential boolean,
    is_cross_government boolean,
    is_milestone boolean,

    nr_date_time timestamp,

    created_date_time timestamp,
    created_by integer,
    last_updated_date_time timestamp,
    last_updated_by integer,

    legacy_row_guid uuid,

    imported_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT legacy_activities_start_date_check
        CHECK (
            start_date_time IS NULL
            OR start_date_time >= DATE '2025-01-01'
        )
);


-- ============================================================
-- 3. ACTIVITY ID CROSSWALK
-- ============================================================

CREATE TABLE IF NOT EXISTS migration.activity_id_map
(
    legacy_activity_id integer PRIMARY KEY,

    new_activity_id integer NOT NULL UNIQUE,

    migrated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT activity_id_map_legacy_fk
        FOREIGN KEY (legacy_activity_id)
        REFERENCES migration.legacy_activities(legacy_id),

    CONSTRAINT activity_id_map_new_fk
        FOREIGN KEY (new_activity_id)
        REFERENCES public.activities(id)
);


-- ============================================================
-- 4. ACTIVITY STATUS MAPPING
-- ============================================================

CREATE TABLE IF NOT EXISTS migration.activity_status_map
(
    legacy_status_id integer PRIMARY KEY,

    new_status_id integer NOT NULL,

    CONSTRAINT activity_status_map_new_fk
        FOREIGN KEY (new_status_id)
        REFERENCES public.activity_statuses(id)
);


-- ============================================================
-- 5. MINISTRY-TO-TEAM MAPPING
-- ============================================================

CREATE TABLE IF NOT EXISTS migration.ministry_team_map
(
    legacy_ministry_name text PRIMARY KEY,

    new_team_id integer NOT NULL,

    CONSTRAINT ministry_team_map_new_fk
        FOREIGN KEY (new_team_id)
        REFERENCES public.teams(id)
);


COMMIT;