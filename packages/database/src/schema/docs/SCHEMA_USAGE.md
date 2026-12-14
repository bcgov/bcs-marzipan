# Schema Usage Guide

This document provides detailed usage information, examples, and behavioral patterns for the new database schema. For field mappings and structural information, see [SCHEMA_MAPPING.md](./SCHEMA_MAPPING.md). For how a ministry’s designated minister is stored (ministry row → government representative, no `ministry_id` on the rep), see [Ministries and government representatives](./SCHEMA_MAPPING.md#ministries-and-government-representatives).

## Table of Contents

1. [Activity Visibility and Sharing](#activity-visibility-and-sharing)
2. [Categories Access Control](#categories-access-control)
3. [Pods Access Control](#pods-access-control)
4. [Reports Configuration](#reports-configuration)
5. [Report activity inclusion](#report-activity-inclusion)
6. [Venue Presets and Last-Used Addresses](#venue-presets-and-last-used-addresses)
7. [Communications materials and release types](#communications-materials-and-release-types)

---

## Activity Visibility and Sharing

Activities use a two-layer visibility and sharing model:

### Visibility: Controls Base Access

1. **`visibility = 'global'`**: Activity is visible to all teams (default)
2. **`visibility = 'team'`**: Activity is visible only to:
   - The creator's team (via `leadMinistryId` → team mapping)
   - Special teams (Admin, Approver, Issues) - these teams always see all activities regardless of visibility

### Sharing: Overrides Visibility and Marks as Important

- Activities can be shared with specific Editor-type teams via the `activitySharedWithTeams` junction table
- When `visibility = 'team'` and an activity is shared with a team: sharing grants access (overrides visibility restriction) AND marks the activity as important/highlighted for that team
- When `visibility = 'global'` and an activity is shared with a team: all teams can see it, but the shared team sees it as important/highlighted

### Legacy Mapping

- `IsCrossGovernment = true` → `visibility = 'global'` (no sharing entries needed)
- `IsCrossGovernment = false` + `ActivitySharedWith` entries → `visibility = 'team'`, migrate to `activitySharedWithTeams` (map ministries to their corresponding teams)
- `IsCrossGovernment = false` + no `ActivitySharedWith` → `visibility = 'team'`, no sharing entries

### Related Tables

- `activitySharedWithTeams`: Many-to-many relationship between Activities and Teams - defines which teams an activity is shared with (Editor-type teams). Sharing grants access when `visibility='team'` and marks activities as important/highlighted.

---

## Categories Access Control

Categories use an explicit visibility model aligned with the pods visibility pattern:

- **`visibility = 'global'`**: Category is viewable by all teams (default)
- **`visibility = 'team'`**: Category is viewable only by teams listed in the `teamCategories` junction table

This replaces the previous implicit model where categories with no entries in `teamCategories` were considered global. The explicit field enables:

- More efficient queries (indexed field vs. checking junction table emptiness)
- Consistent patterns with pods visibility
- Clearer intent in the schema

### Alignment with Pods

The categories visibility model aligns with the pods visibility pattern:

- Both use an explicit `visibility` field with 'global' and 'team' values
- Both use junction tables (`teamCategories` for categories, `podSharedWithTeams` for pods) to define team access
- Both follow the same query pattern: check visibility field first, then consult junction table if needed

### Related Tables

- **Junction Tables**:
  - `teamCategories`: Many-to-many relationship between Categories and Teams for team-scoped access control (used when `visibility = 'team'`)

---

## Pods Access Control

Pods use an explicit visibility model with three levels:

- **`visibility = 'global'`**: Pod is viewable by all users
- **`visibility = 'team'`**: Pod is viewable only by teams listed in the `podSharedWithTeams` junction table
- **`visibility = 'private'`**: Pod is viewable only by the creator (`createdBy`)

The visibility field enables:

- Efficient queries (indexed field vs. checking junction table or creator)
- Clear access control intent in the schema
- Consistent patterns with categories visibility

### Alignment with Categories

The pods visibility model aligns with the categories visibility pattern:

- Both use an explicit `visibility` field
- Both use junction tables (`podSharedWithTeams` for pods, `teamCategories` for categories) to define team access
- Both follow the same query pattern: check visibility field first, then consult junction table if needed
- Categories support 'global' and 'team' visibility; pods additionally support 'private' visibility for creator-only access

### Related Tables

- **Junction Tables**:
  - `podMinistries`: Many-to-many relationship between Pods and Ministries - defines which ministries are included in a pod
  - `podSharedWithTeams`: Many-to-many relationship between Pods and Teams - defines team access when `visibility = 'team'`

### PodMinistries Junction Table

| Field Name   | Type                       | Description                                        |
| ------------ | -------------------------- | -------------------------------------------------- |
| `podId`      | `integer`                  | FK to Pods - primary key component                 |
| `ministryId` | `uuid`                     | FK to Ministries - primary key component           |
| `isPrimary`  | `boolean`                  | Flag indicating if this is the primary ministry    |
| `sortOrder`  | `integer`                  | Order for displaying ministries within the pod     |
| `isActive`   | `boolean`                  | Whether the relationship is active (default: true) |
| `timestamp`  | `timestamp with time zone` | Timestamp for the relationship (default: now)      |

### PodSharedWithTeams Junction Table

| Field Name  | Type                       | Description                                        |
| ----------- | -------------------------- | -------------------------------------------------- |
| `podId`     | `integer`                  | FK to Pods - primary key component                 |
| `teamId`    | `integer`                  | FK to Teams - primary key component                |
| `isActive`  | `boolean`                  | Whether the relationship is active (default: true) |
| `timestamp` | `timestamp with time zone` | Timestamp for the relationship (default: now)      |

---

## Reports Configuration

The `config` field in the `reports` table stores a JSONB object that defines how activities are included and rendered in different report types.

### Configuration Structure

```typescript
{
  fields: string[]; // Activity field names to display
  globalFilter?: FilterConfig; // Optional global filter applied to all activities in the report
  sections: Array<{
    id: string;
    name: string;
    order: number;
    filter?: FilterConfig; // Optional section filter that augments/updates the global filter
  }>;
}
```

### Filter Merging Behavior

- The `globalFilter` applies to all activities in the report
- Each section's `filter` augments or updates the `globalFilter` for that specific section
- Properties in the section filter take precedence over the global filter
- Use the `mergeReportFilters()` utility function from `@corpcal/shared/schemas` to merge filters

### Example: Look Ahead Config

```json
{
  "fields": [
    "title",
    "summary",
    "executiveSummary",
    "lookAheadStatus",
    "lookAheadSection"
  ],
  "sections": [
    {
      "id": "events",
      "name": "Events",
      "order": 1,
      "filter": { "lookAheadSection": "events" }
    },
    {
      "id": "issues",
      "name": "Issues",
      "order": 2,
      "filter": { "lookAheadSection": "issues" }
    }
  ]
}
```

### Example: Config with Global Filter

```json
{
  "fields": ["title", "summary", "startDate", "endDate"],
  "globalFilter": {
    "dateRange": {
      "start": "2024-01-01",
      "end": "2024-01-07"
    }
  },
  "sections": [
    {
      "id": "monday",
      "name": "Monday",
      "order": 1,
      "filter": {
        "dateRange": {
          "start": "2024-01-01",
          "end": "2024-01-01"
        }
      }
    },
    {
      "id": "tuesday",
      "name": "Tuesday",
      "order": 2,
      "filter": {
        "dateRange": {
          "start": "2024-01-02",
          "end": "2024-01-02"
        }
      }
    }
  ]
}
```

In this example, the global filter restricts activities to the week of January 1-7, and each section further filters to a specific day within that week.

### Report Visibility

- **`visibility = 'global'`**: Report is visible to all teams (e.g., Look Ahead)
- **`visibility = 'team'`**: Report is visible only to the creator's team (e.g., 30/60/90)

---

## Report activity inclusion

Report datasets use the same activity visibility and list filters as the calendar UI (team access, query filters, scheduled date windows). `isConfidential` does **not** remove an activity from report data; it drives sensitivity badges and editorial copy in print.

**Look Ahead and Executive Look Ahead** only include activities with a assigned `lookAheadSection` (not None / null). Section tabs further filter by the configured section key. Long-term outlook uses the `isLongTermOutlook` flag and report-window logic, not `lookAheadSection = 'longTerm'`. Form automation and legacy differences are documented in [`docs/LOOK_AHEAD_SECTION_AUTOMATION.md`](../../../../../docs/LOOK_AHEAD_SECTION_AUTOMATION.md).

---

## Tags Access Control

Tags use an explicit visibility model similar to categories:

- **`visibility = 'global'`**: Tag is viewable by all teams (current default - all tags are global)
- **`visibility = 'team'`**: Tag is viewable only by specific teams (future feature - not yet implemented)

**NOTE:** All tags are currently global. Team visibility is a future feature flag. When team visibility is implemented, tags with `visibility = 'team'` will be restricted to specific teams via a junction table (similar to `teamCategories` for categories).

### Current Implementation

- All tags have `visibility = 'global'` by default
- All tags are viewable by all teams
- No team-based access control is currently enforced

### Future Implementation

When team visibility is enabled:

- Tags with `visibility = 'team'` will be restricted via a junction table (e.g., `teamTags`)
- Query pattern will follow the same approach as categories: check visibility field first, then consult junction table if needed

---

## Venue Presets and Last-Used Addresses

The activity form (Create/Edit) shows venue presets in the Venue Name combobox and as quick-select badges so users can one-click fill the venue.

### Data sources

- **Venue presets**: Stored in `venue_presets` with the same address columns as `venue_addresses` (including optional `address_line2`). Admins configure these in Administration (Venue Presets). All active rows (`is_active = true`) appear in the combobox dropdown. Rows with `is_pinned = true` are additionally displayed as badge tags beneath the input, ordered by `pinned_sort_order`. Duplicate addresses (`address_line1` + `address_line2`) are rejected on create/update.
- **Last-used (up to 2)**: Derived from `venue_addresses` joined to `activities` where `activities.last_updated_by = current user`, ordered by `activities.last_updated_date_time` desc, deduplicated by address and limited to 2. No separate table.

### Behaviour

- The form shows pinned preset badges plus last-used badges (total badge slots capped at 4: if 3 pinned presets are configured, only 1 last-used is shown).
- Clicking a badge sets the form’s `venueAddress` (venueName, addressLine1, addressLine2, city, provinceOrState, country) and updates the address input via the controlled `value` prop on the address autocomplete.

---

## Communications materials and release types

Communications materials use the same team visibility pattern as categories. **Release types** hold sister-app metadata (audience, translation flags) and optionally bind to a single comms material row.

### Release types (`release_types`)

- Standard lookup columns (`name`, `displayName`, `sortOrder`, `isActive`, etc.).
- **`audience`**: `'media' | 'public'` (required on every row).
- **`allows_translation`**: When true, the activity form may show translation status and languages for activities that select a linked comms material. Sister-app types in config-data default this to true.
- **`report_abbreviation`**: Short label (max 6 characters) for Look Ahead / Exec release column type lines.
- **`report_sort_order`**: Ordering on Look Ahead reports (news release first via seed/config).
- **Activity form**: Origin and distribution show when any selected comms material is linked to a release type; translation fields follow `allows_translation`.
- Deactivating a release type clears `comms_materials.release_type_id` for any material that referenced it.

### Communications materials (`comms_materials`)

- **`visibility`**: `'global'` (default) or `'team'`, same semantics as categories.
- **`release_type_id`**: Optional FK to `release_types`. At most one material may reference a given release type (partial unique index on non-null `release_type_id`).
- Materials without a release type are internal-only in CorpCal (no sister-app audience badge).

### Related tables

- **`team_comms_materials`**: Junction for team-scoped materials when `visibility = 'team'`.
- Activity selections still use **`activity_comms_materials`** (unchanged); form pickers and save validation respect material visibility like categories.

### Activity release time (`activities`)

### Organizations jurisdiction

`organizations.jurisdiction` includes `bcgov`, `federal`, `provincial`, `local_government`, and `other`. Jurisdiction supports inferring the activity **news release origin** on the client when orgs change.

When a selected comms material has a **public** release type, the form may capture **`release_scheduling_mode`** (`relative` | `on_signal`, nullable), optional **`release_time_offset_minutes`** (0–10,080 minutes after the schedule anchor when mode is `relative`), and **`release_time`**. For **`relative`**, `release_time` is derived on save from the schedule anchor plus offset when date/time statuses are confirmed; otherwise offset is stored and instant is null. For **`on_signal`**, offset and `release_time` are always null.
