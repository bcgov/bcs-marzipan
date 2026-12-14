-- Seed script for database lookups and reference data.
-- Run after schema migrations (see packages/database/migrations/) and after 0000_roles_permissions.sql (roles FK on users).
--
-- Serial sequences for explicit-id inserts are reset at end of pipeline:
-- packages/database/seeds/9999_20260423_sync_serial_sequences_seed.sql (fixture seed directory)

-- ============================================================================
-- ACTIVITY STATUSES
-- Used for both activity entry status and field review statuses.
-- Canonical (id, name) mapping - code and activities seed depend on these ids:
--   1=new, 2=reviewed, 3=changed, 4=deleted, 5=delete_requested, 6=completed, 7=on_hold
-- ============================================================================

-- Upsert by id so we always enforce canonical (id, name) even when rows already exist (e.g. re-seed or prior migration).
INSERT INTO activity_statuses (id, name, display_name, sort_order, is_active, description, created_by, last_updated_by)
VALUES
  (1, 'new', 'New', 1, true, 'Newly created entry', 999, 999),
  (2, 'reviewed', 'Reviewed', 2, true, 'Entry has been reviewed', 999, 999),
  (3, 'changed', 'Changed', 3, true, 'Entry has been changed', 999, 999),
  (4, 'deleted', 'Deleted', 4, true, 'Entry is deleted', 999, 999),
  (5, 'delete_requested', 'Delete requested', 5, true, 'Delete has been requested by comms contact', 999, 999),
  (6, 'completed', 'Completed', 6, true, 'Activity has ended (set by scheduler)', 999, 999),
  (7, 'on_hold', 'On hold', 7, true, 'Activity is on hold (deferred)', 999, 999),
  (8, 'archived', 'Archived', 8, true, 'Activity is archived', 999, 999)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  display_name = EXCLUDED.display_name,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  description = EXCLUDED.description,
  last_updated_by = EXCLUDED.last_updated_by,
  last_updated_date_time = now();

-- Safeguard: fail if (id, name) pairs are out of sync with the canonical mapping above.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM (VALUES
      (1, 'new'), (2, 'reviewed'), (3, 'changed'), (4, 'deleted'),
      (5, 'delete_requested'), (6, 'completed'), (7, 'on_hold'), (8, 'archived')
    ) AS v(id, name)
    WHERE NOT EXISTS (
      SELECT 1 FROM activity_statuses a WHERE a.id = v.id AND a.name = v.name
    )
  ) THEN
    RAISE EXCEPTION 'activity_statuses seed alignment failed: expected (id,name) 1=new, 2=reviewed, 3=changed, 4=deleted, 5=delete_requested, 6=completed, 7=on_hold, 8=archived. Code and activities seed depend on these ids.';
  END IF;
END $$;

-- ============================================================================
-- DATE STATUSES
-- Canonical active values: tbd, tentative, confirmed
-- ============================================================================

INSERT INTO date_statuses (name, display_name, sort_order, is_active, description, created_by, last_updated_by)
SELECT * FROM (VALUES
  ('tbd', 'Date TBD', 1, true, 'Date is to be determined', 999, 999),
  ('tentative', 'Tentative', 2, true, 'Date is tentatively scheduled', 999, 999),
  ('confirmed', 'Confirmed', 3, true, 'Date is confirmed', 999, 999)
) AS v(name, display_name, sort_order, is_active, description, created_by, last_updated_by)
WHERE NOT EXISTS (SELECT 1 FROM date_statuses WHERE date_statuses.name = v.name);

UPDATE date_statuses SET
  display_name = 'Date TBD',
  sort_order = 1,
  is_active = true,
  last_updated_by = 999,
  last_updated_date_time = now()
WHERE name = 'tbd';

UPDATE date_statuses SET
  display_name = 'Tentative',
  sort_order = 2,
  is_active = true,
  description = 'Date is tentatively scheduled',
  last_updated_by = 999,
  last_updated_date_time = now()
WHERE name = 'tentative';

UPDATE date_statuses SET
  display_name = 'Confirmed',
  sort_order = 3,
  is_active = true,
  last_updated_by = 999,
  last_updated_date_time = now()
WHERE name = 'confirmed';

UPDATE date_statuses SET
  is_active = false,
  last_updated_by = 999,
  last_updated_date_time = now()
WHERE name = 'not_confirmed';

-- ============================================================================
-- TIME STATUSES
-- Canonical active values: tbd, tentative, confirmed
-- ============================================================================

INSERT INTO time_statuses (name, display_name, sort_order, is_active, description, created_by, last_updated_by)
SELECT * FROM (VALUES
  ('tbd', 'Time TBD', 1, true, 'Time is to be determined', 999, 999),
  ('tentative', 'Tentative', 2, true, 'Time is tentatively scheduled', 999, 999),
  ('confirmed', 'Confirmed', 3, true, 'Time is confirmed', 999, 999)
) AS v(name, display_name, sort_order, is_active, description, created_by, last_updated_by)
WHERE NOT EXISTS (SELECT 1 FROM time_statuses WHERE time_statuses.name = v.name);

UPDATE time_statuses SET
  display_name = 'Time TBD',
  sort_order = 1,
  is_active = true,
  last_updated_by = 999,
  last_updated_date_time = now()
WHERE name = 'tbd';

UPDATE time_statuses SET
  display_name = 'Tentative',
  sort_order = 2,
  is_active = true,
  description = 'Time is tentatively scheduled',
  last_updated_by = 999,
  last_updated_date_time = now()
WHERE name = 'tentative';

UPDATE time_statuses SET
  display_name = 'Confirmed',
  sort_order = 3,
  is_active = true,
  last_updated_by = 999,
  last_updated_date_time = now()
WHERE name = 'confirmed';

UPDATE time_statuses SET
  is_active = false,
  last_updated_by = 999,
  last_updated_date_time = now()
WHERE name = 'not_confirmed';

-- ============================================================================
-- VENUE STATUSES
-- Linked to activities.venue_status_id (TBC only).
-- ============================================================================

INSERT INTO venue_statuses (name, display_name, sort_order, is_active, description, created_by, last_updated_by)
SELECT * FROM (VALUES
  ('TBC', 'Venue TBC', 1, true, 'Venue to be confirmed', 999, 999)
) AS v(name, display_name, sort_order, is_active, description, created_by, last_updated_by)
WHERE NOT EXISTS (SELECT 1 FROM venue_statuses WHERE venue_statuses.name = v.name);

-- ============================================================================
-- TRANSLATION REQUIRED STATUSES (tbd, required, no_translations)
-- Canonical (id, name): 1=tbd, 2=required, 3=no_translations
-- "required" is set implicitly when translation languages are selected.
-- ============================================================================
INSERT INTO translation_required_statuses (id, name, display_name, sort_order, is_active, created_by, last_updated_by)
VALUES
  (1, 'tbd', 'Translations TBD', 1, true, 999, 999),
  (2, 'required', 'Required', 2, true, 999, 999),
  (3, 'no_translations', 'No translations', 3, true, 999, 999)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  display_name = EXCLUDED.display_name,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  last_updated_by = EXCLUDED.last_updated_by,
  last_updated_date_time = now();

-- ============================================================================
-- CATEGORIES
-- Classification categories for activities
-- Team-scoped categories (visibility = team) require team_categories (see teams seed).
-- ============================================================================

INSERT INTO categories (id, name, display_name, sort_order, visibility, is_active, description, created_by, last_updated_by)
VALUES
  (1, 'approved event', 'Approved event', 3, 'global', true, 'Approved event category', 999, 999),
  (2, 'approved release', 'Approved release', 4, 'global', true, 'Approved release category', 999, 999),
  (14, 'proposed event', 'Proposed event', 1, 'global', true, 'Proposed event category', 999, 999),
  (15, 'proposed release', 'Proposed release', 2, 'global', true, 'Proposed release category', 999, 999),
  (3, 'awareness', 'Awareness date', 5, 'global', true, 'Awareness category', 999, 999),
  (4, 'conference', 'Conference / AGM / Forum', 6, 'global', true, 'Conference / AGM / Forum category', 999, 999),
  (5, 'fyi', 'FYI', 7, 'global', true, 'FYI category (use for internal awareness)', 999, 999),
  (6, 'social media', 'Social media', 8, 'global', true, 'Social media category', 999, 999),
  (7, 'speech', 'Speech', 9, 'global', true, 'Speech category', 999, 999),
  (8, 'tv radio', 'TV/Radio', 10, 'global', true, 'TV/Radio category', 999, 999),
  (9, 'hq placeholder', 'HQ Placeholder', 11, 'team', true, 'HQ Placeholder category (CCHQ)', 999, 999),
  (10, 'igrs event', 'IGRS Event', 12, 'team', true, 'IGRS event category', 999, 999),
  (11, 'half-masting', 'Half-masting', 13, 'team', true, 'Half-masting category', 999, 999),
  (12, 'national day', 'National day', 14, 'team', true, 'National day category', 999, 999),
  (13, 'visit', 'Visit', 15, 'team', true, 'Visit category', 999, 999)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  display_name = EXCLUDED.display_name,
  sort_order = EXCLUDED.sort_order,
  visibility = EXCLUDED.visibility,
  is_active = EXCLUDED.is_active,
  description = EXCLUDED.description,
  last_updated_by = EXCLUDED.last_updated_by,
  last_updated_date_time = now();

UPDATE categories SET look_ahead_section = 'events', last_updated_by = 999, last_updated_date_time = now()
WHERE name IN ('event', 'release', 'speech', 'hq placeholder');

UPDATE categories SET look_ahead_section = 'awareness', last_updated_by = 999, last_updated_date_time = now()
WHERE name = 'awareness';

UPDATE categories SET look_ahead_section = 'news', last_updated_by = 999, last_updated_date_time = now()
WHERE name IN (
  'fyi', 'conference', 'social media', 'tv radio', 'igrs event',
  'half-masting', 'national day', 'visit'
);

-- ============================================================================
-- RELEASE TYPES (sister-app publication kinds)
-- ============================================================================

INSERT INTO release_types (
  id, name, display_name, sort_order, report_abbreviation, report_sort_order,
  audience, allows_translation, is_active, description,
  created_by, last_updated_by
)
VALUES
  (1, 'factsheet', 'Factsheet', 1, 'FACT', 5, 'public', true, true, 'Sister-app factsheet', 999, 999),
  (2, 'information bulletin', 'Information bulletin', 2, 'IB', 4, 'public', true, true, 'Sister-app information bulletin', 999, 999),
  (3, 'media advisory', 'Media advisory', 3, 'MA', 3, 'media', true, true, 'Sister-app media advisory', 999, 999),
  (4, 'news release', 'News release', 4, 'NR', 1, 'public', true, true, 'Sister-app news release', 999, 999),
  (6, 'opinion editorial', 'Opinion editorial', 6, 'OP-ED', 6, 'public', true, true, 'Sister-app opinion editorial', 999, 999),
  (7, 'statement', 'Statement', 7, 'STMT', 2, 'public', true, true, 'Sister-app statement', 999, 999),
  (8, 'report', 'Report', 8, 'REPORT', 8, 'public', true, true, 'Sister-app report', 999, 999)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  display_name = EXCLUDED.display_name,
  sort_order = EXCLUDED.sort_order,
  report_abbreviation = EXCLUDED.report_abbreviation,
  report_sort_order = EXCLUDED.report_sort_order,
  audience = EXCLUDED.audience,
  allows_translation = EXCLUDED.allows_translation,
  is_active = EXCLUDED.is_active,
  description = EXCLUDED.description,
  last_updated_by = EXCLUDED.last_updated_by,
  last_updated_date_time = now();

UPDATE release_types SET
  is_active = false,
  last_updated_by = 999,
  last_updated_date_time = now()
WHERE name = 'nycu news you can use';

-- ============================================================================
-- COMMS MATERIALS
-- Communication materials types
-- Team-scoped materials (visibility = team) require team_comms_materials (see teams seed).
-- ============================================================================

INSERT INTO comms_materials (
  id, name, display_name, sort_order, visibility, release_type_id, is_active, description,
  created_by, last_updated_by
)
VALUES
  (1, 'backgrounder', 'Backgrounder', 1, 'global', NULL, true, 'Background information materials', 999, 999),
  (2, 'digital content', 'Digital content', 2, 'global', NULL, true, 'Digital content materials', 999, 999),
  (3, 'event or media plan', 'Event or media plan', 3, 'global', NULL, true, 'Event or media planning materials', 999, 999),
  (4, 'factsheet', 'Factsheet', 4, 'global', 1, true, 'Fact sheet materials', 999, 999),
  (5, 'information bulletin', 'Information bulletin', 5, 'global', 2, true, 'Information bulletin materials', 999, 999),
  (6, 'issues note', 'Issues note', 6, 'global', NULL, true, 'Issues note materials', 999, 999),
  (7, 'itinerary', 'Itinerary', 7, 'global', NULL, true, 'Itinerary materials', 999, 999),
  (8, 'key messages', 'Key messages', 8, 'global', NULL, true, 'Key messaging materials', 999, 999),
  (9, 'media advisory', 'Media advisory', 9, 'global', 3, true, 'Media advisory materials', 999, 999),
  (10, 'ministers message', 'Minister''s message', 10, 'global', NULL, true, 'Minister''s message materials', 999, 999),
  (11, 'news release', 'News release', 11, 'global', 4, true, 'News release materials', 999, 999),
  (13, 'opinion editorial', 'Opinion editorial', 13, 'global', 6, true, 'Opinion editorial materials', 999, 999),
  (14, 'press conference', 'Press conference', 14, 'global', NULL, true, 'Press conference materials', 999, 999),
  (15, 'q and a', 'Q&As', 15, 'global', NULL, true, 'Question and answer materials', 999, 999),
  (16, 'quote', 'Quote', 16, 'global', NULL, true, 'Quote materials', 999, 999),
  (17, 'report', 'Report', 17, 'global', 8, true, 'Report materials', 999, 999),
  (18, 'speaking notes', 'Speaking notes', 18, 'global', NULL, true, 'Speaking notes materials', 999, 999),
  (19, 'statement', 'Statement', 19, 'global', 7, true, 'Statement materials', 999, 999),
  (20, 'tech briefing', 'Tech briefing', 20, 'global', NULL, true, 'Technical briefing materials', 999, 999),
  (21, 'igrs biography', 'IGRS: Biography', 21, 'team', NULL, true, 'IGRS biography materials', 999, 999),
  (22, 'igrs briefing note', 'IGRS: Briefing note', 22, 'team', NULL, true, 'IGRS briefing note materials', 999, 999),
  (23, 'igrs gift', 'IGRS: Gift', 23, 'team', NULL, true, 'IGRS gift materials', 999, 999)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  display_name = EXCLUDED.display_name,
  sort_order = EXCLUDED.sort_order,
  visibility = EXCLUDED.visibility,
  release_type_id = EXCLUDED.release_type_id,
  is_active = EXCLUDED.is_active,
  description = EXCLUDED.description,
  last_updated_by = EXCLUDED.last_updated_by,
  last_updated_date_time = now();

UPDATE comms_materials SET
  is_active = false,
  release_type_id = NULL,
  last_updated_by = 999,
  last_updated_date_time = now()
WHERE name = 'nycu news you can use';

-- ============================================================================
-- TRANSLATED LANGUAGES
-- Languages for translations. shortcode values are BCP 47 language tags.
-- ============================================================================

INSERT INTO translated_languages (id, name, display_name, shortcode, sort_order, is_active, description, created_by, last_updated_by)
VALUES
  (1, 'arabic', 'Arabic', 'ar', 1, true, 'Arabic', 999, 999),
  (2, 'chinese simplified', 'Chinese (Simplified)', 'zh-Hans', 2, true, 'Simplified Chinese', 999, 999),
  (3, 'chinese traditional', 'Chinese (Traditional)', 'zh-Hant', 3, true, 'Traditional Chinese', 999, 999),
  (4, 'dutch', 'Dutch', 'nl', 4, true, 'Dutch', 999, 999),
  (5, 'farsi', 'Farsi', 'fa', 5, true, 'Farsi', 999, 999),
  (6, 'finnish', 'Finnish', 'fi', 6, true, 'Finnish', 999, 999),
  (7, 'french', 'French', 'fr', 7, true, 'French', 999, 999),
  (8, 'gujarati', 'Gujarati', 'gu', 8, true, 'Gujarati', 999, 999),
  (9, 'hebrew', 'Hebrew', 'he', 9, true, 'Hebrew', 999, 999),
  (10, 'hindi', 'Hindi', 'hi', 10, true, 'Hindi', 999, 999),
  (11, 'indonesian', 'Indonesian', 'id', 11, true, 'Indonesian', 999, 999),
  (12, 'italian', 'Italian', 'it', 12, true, 'Italian', 999, 999),
  (13, 'japanese', 'Japanese', 'ja', 13, true, 'Japanese', 999, 999),
  (14, 'korean', 'Korean', 'ko', 14, true, 'Korean', 999, 999),
  (15, 'portuguese', 'Portuguese', 'pt', 15, true, 'Portuguese', 999, 999),
  (16, 'punjabi', 'Punjabi', 'pa', 16, true, 'Punjabi', 999, 999),
  (17, 'russian', 'Russian', 'ru', 17, true, 'Russian', 999, 999),
  (18, 'somali', 'Somali', 'so', 18, true, 'Somali', 999, 999),
  (19, 'spanish', 'Spanish', 'es', 19, true, 'Spanish', 999, 999),
  (20, 'swahili', 'Swahili', 'sw', 20, true, 'Swahili', 999, 999),
  (21, 'tagalog', 'Tagalog', 'tl', 21, true, 'Tagalog', 999, 999),
  (22, 'ukrainian', 'Ukrainian', 'uk', 22, true, 'Ukrainian', 999, 999),
  (23, 'urdu', 'Urdu', 'ur', 23, true, 'Urdu', 999, 999),
  (24, 'vietnamese', 'Vietnamese', 'vi', 24, true, 'Vietnamese', 999, 999)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  display_name = EXCLUDED.display_name,
  shortcode = EXCLUDED.shortcode,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  description = EXCLUDED.description,
  last_updated_by = EXCLUDED.last_updated_by,
  last_updated_date_time = now();

-- ============================================================================
-- CITIES
-- Cities for activities
-- ============================================================================

INSERT INTO cities (id, name, display_name, sort_order, is_active, province_or_state, country, created_by, last_updated_by) VALUES
  (1, 'Victoria', 'Victoria', 1, true, 'BC', 'Canada', 999, 999),
  (2, 'Vancouver', 'Vancouver', 2, true, 'BC', 'Canada', 999, 999),
  (3, 'Kelowna', 'Kelowna', 3, true, 'BC', 'Canada', 999, 999),
  (4, 'Nanaimo', 'Nanaimo', 4, true, 'BC', 'Canada', 999, 999),
  (5, 'Kamloops', 'Kamloops', 5, true, 'BC', 'Canada', 999, 999),
  (6, 'Prince George', 'Prince George', 6, true, 'BC', 'Canada', 999, 999),
  (7, 'Terrace', 'Terrace', 7, true, 'BC', 'Canada', 999, 999),
  (8, 'Vernon', 'Vernon', 8, true, 'BC', 'Canada', 999, 999),
  (9, 'Williams Lake', 'Williams Lake', 9, true, 'BC', 'Canada', 999, 999),
  (10, 'Prince Rupert', 'Prince Rupert', 10, true, 'BC', 'Canada', 999, 999),
  (11, 'Smithers', 'Smithers', 11, true, 'BC', 'Canada', 999, 999),
  (12, 'Surrey', 'Surrey', 12, true, 'BC', 'Canada', 999, 999),
  (13, 'Burnaby', 'Burnaby', 13, true, 'BC', 'Canada', 999, 999),
  (14, 'Richmond', 'Richmond', 14, true, 'BC', 'Canada', 999, 999),
  (15, 'Abbotsford', 'Abbotsford', 15, true, 'BC', 'Canada', 999, 999),
  (16, 'Coquitlam', 'Coquitlam', 16, true, 'BC', 'Canada', 999, 999),
  (17, 'Delta', 'Delta', 17, true, 'BC', 'Canada', 999, 999),
  (18, 'Toronto', 'Toronto', 18, true, 'ON', 'Canada', 999, 999),
  (19, 'Ottawa', 'Ottawa', 19, true, 'ON', 'Canada', 999, 999),
  (20, 'Montreal', 'Montreal', 20, true, 'QC', 'Canada', 999, 999),
  (21, 'Calgary', 'Calgary', 21, true, 'AB', 'Canada', 999, 999),
  (22, 'Edmonton', 'Edmonton', 22, true, 'AB', 'Canada', 999, 999),
  (23, 'Winnipeg', 'Winnipeg', 23, true, 'MB', 'Canada', 999, 999),
  (24, 'Halifax', 'Halifax', 24, true, 'NS', 'Canada', 999, 999),
  (25, 'Quebec City', 'Quebec City', 25, true, 'QC', 'Canada', 999, 999)
ON CONFLICT (id) DO NOTHING;


-- ============================================================================
-- NEWS RELEASE DISTRIBUTIONS
-- News release distribution types
-- Updated with new values
-- ============================================================================

INSERT INTO news_release_distributions (id, name, display_name, sort_order, is_active, description, created_by, last_updated_by) VALUES
  (1, 'tbd', 'TBD', 1, true, 'Distribution to be determined', 999, 999),
  (2, 'provincewide', 'Provincewide', 2, true, 'Provincewide distribution', 999, 999),
  (3, 'regional', 'Regional', 3, true, 'Regional distribution', 999, 999),
  (4, 'web post only', 'Web post only', 4, true, 'Web post only distribution', 999, 999),
  (5, 'direct send only', 'Direct send only', 5, true, 'Direct send only distribution', 999, 999),
  (6, 'national', 'National', 6, true, 'National distribution', 999, 999),
  (7, 'other', 'Other', 7, true, 'Other distribution type', 999, 999)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- PREMIER REQUESTED
-- Premier request types
-- Updated with new values
-- ============================================================================

INSERT INTO premier_requested (id, name, display_name, sort_order, is_active, description, created_by, last_updated_by) VALUES
  (1, 'yes', 'Yes', 1, true, 'Premier requested', 999, 999),
  (2, 'no', 'No', 2, true, 'Premier not requested', 999, 999),
  (3, 'tbc', 'TBC', 3, true, 'Premier request to be confirmed', 999, 999),
  (4, 'confirmed', 'Confirmed', 4, true, 'Premier request confirmed', 999, 999),
  (5, 'not available', 'Not available', 5, true, 'Premier not available', 999, 999)
ON CONFLICT (id) DO NOTHING;


-- ============================================================================
-- REPORTS
-- Report types and their configuration
-- ============================================================================

INSERT INTO reports (id, name, display_name, sort_order, is_active, visibility, config, description, created_by, last_updated_by) VALUES
  (
    1,
    'look-ahead',
    'Look Ahead',
    1,
    true,
    'team',
    '{"fields": ["startDate", "endDate", "startTime", "displayId", "isConfidential", "executiveSummary", "event_lead", "category", "isIssue", "newsReleaseOrigin", "lookAheadStatus", "lookAheadSection"], "printTemplate": "lookAheadV2", "sections": [{"id": "events", "name": "Events", "uiDisplayName": "Events", "reportDisplayName": "Events, speeches and releases (inside government)", "legendColor": "#A3C4E1", "order": 1, "filter": {"lookAheadSection": "events"}, "printPerDayColumnHeaderRepeat": true}, {"id": "issues", "name": "Issues", "uiDisplayName": "Issues", "reportDisplayName": "Issues and reports", "legendColor": "#dcd3e6", "order": 2, "filter": {"lookAheadSection": "issues"}}, {"id": "news", "name": "News", "uiDisplayName": "In the news", "reportDisplayName": "In the news (outside government)", "legendColor": "#e8f3a9", "order": 3, "filter": {"lookAheadSection": "news"}}, {"id": "awareness", "name": "Awareness", "uiDisplayName": "Awareness", "reportDisplayName": "Awareness dates", "legendColor": "#eaf1dd", "order": 4, "filter": {"lookAheadSection": "awareness"}, "printOmitReleaseColumn": true}, {"id": "longTerm", "name": "Long-term", "uiDisplayName": "Long-term", "reportDisplayName": "Long-term outlook", "legendColor": "#edf2f8", "order": 5, "filter": {"longTermOutlook": true}, "printOmitReleaseColumn": true}]}'::jsonb,
    'Look Ahead report showing upcoming events and issues',
    999,
    999
  ),
  (
    2,
    'thirty-sixty-ninety',
    '30/60/90',
    3,
    true,
    'team',
    '{"fields": ["startDate", "endDate", "startTime", "displayId", "title", "isConfidential", "summary", "significance", "category", "isIssue", "commsMaterials", "translationsRequired", "commsContact", "publicLastUpdatedDateTime"], "printTemplate": "thirtySixtyNinetyV2", "sections": []}'::jsonb,
    '30/60/90 day report showing activities grouped by calendar month',
    999,
    999
  ),
  (
    3,
    'exec',
    'Exec Look Ahead',
    2,
    true,
    'team',
    '{"fields": ["startDate", "endDate", "startTime", "displayId", "title", "isConfidential", "summary", "significance", "category", "isIssue", "newsReleaseOrigin", "lookAheadStatus", "lookAheadSection", "publicLastUpdatedDateTime"], "printTemplate": "lookAheadV2", "sections": [{"id": "events", "name": "Events", "uiDisplayName": "Events", "reportDisplayName": "Events, speeches and releases (inside government)", "legendColor": "#A3C4E1", "order": 1, "filter": {"lookAheadSection": "events"}, "printPerDayColumnHeaderRepeat": true}, {"id": "issues", "name": "Issues", "uiDisplayName": "Issues", "reportDisplayName": "Issues and reports", "legendColor": "#dcd3e6", "order": 2, "filter": {"lookAheadSection": "issues"}}, {"id": "news", "name": "News", "uiDisplayName": "In the news", "reportDisplayName": "In the news (outside government)", "legendColor": "#e8f3a9", "order": 3, "filter": {"lookAheadSection": "news"}}, {"id": "awareness", "name": "Awareness", "uiDisplayName": "Awareness", "reportDisplayName": "Awareness dates", "legendColor": "#eaf1dd", "order": 4, "filter": {"lookAheadSection": "awareness"}, "printOmitReleaseColumn": true}, {"id": "longTerm", "name": "Long-term", "uiDisplayName": "Long-term", "reportDisplayName": "Long-term outlook", "legendColor": "#edf2f8", "order": 5, "filter": {"longTermOutlook": true}, "printOmitReleaseColumn": true}]}'::jsonb,
    'Executive Look Ahead report with the same section layout as Look Ahead',
    999,
    999
  ),
  (
    4,
    'planning',
    'Planning Report',
    4,
    true,
    'team',
    '{"fields": ["startDate", "endDate", "startTime", "displayId", "title", "isConfidential", "summary", "significance", "category", "isIssue", "schedulingNotes", "premierRequested", "lookAheadStatus", "publicLastUpdatedDateTime"], "printTemplate": "planningV2", "sections": [{"id": "schedule", "name": "GCPE Corporate Calendar: Activities Schedule", "reportDisplayName": "GCPE Corporate Calendar: Activities Schedule", "order": 1}]}'::jsonb,
    'Planning report for activities with strategy and scheduling context',
    999,
    999
  ),
  (
    5,
    'custom',
    'Excel',
    5,
    true,
    'team',
    '{"fields": ["startDate", "endDate", "startTime", "displayId", "title", "isConfidential", "executiveSummary", "summary", "category", "isIssue", "newsReleaseOrigin"], "printTemplate": "customV1", "sections": [{"id": "results", "name": "Results", "order": 1}]}'::jsonb,
    'Custom report: filter activities as needed',
    999,
    999
  )
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- VENUE PRESETS
-- Admin-defined named venues for the activity form.
-- Pinned presets appear as quick-select badges beneath the Venue Name input.
-- First run only: WHERE NOT EXISTS skips inserting if any row exists (re-seed will not refresh presets).
-- ============================================================================

INSERT INTO venue_presets (venue_name, address_line1, city, province_or_state, country, sort_order, is_active, is_pinned, pinned_sort_order, created_by, last_updated_by)
SELECT * FROM (VALUES
  ('BC Legislature', '501 Belleville St', 'Victoria', 'British Columbia', 'Canada', 1, true, true, 1, 999, 999),
  ('Vancouver Convention Centre', '1055 Canada Pl', 'Vancouver', 'British Columbia', 'Canada', 2, true, true, 2, 999, 999),
  ('Government House', '1401 Rockland Ave', 'Victoria', 'British Columbia', 'Canada', 3, true, true, 3, 999, 999)
) AS v(venue_name, address_line1, city, province_or_state, country, sort_order, is_active, is_pinned, pinned_sort_order, created_by, last_updated_by)
WHERE NOT EXISTS (SELECT 1 FROM venue_presets LIMIT 1);
