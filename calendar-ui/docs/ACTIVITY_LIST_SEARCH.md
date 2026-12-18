# Activity list keyword search and filtering strategy

This document describes the activity list keyword search, the server vs client filtering split, and long-term suggestions for scaling.

## Filtering strategy

The activity list uses **server-side** filtering only for:

- **Archive:** `includeCompleted` (implicit when the scheduled date filter overlaps the past, unless the status filter is non-terminal only) and `includeDeleted` (only when **Deleted** is selected in the status filter and the user has `activities.view.deleted`). See `packages/shared/src/filters/activity-archive-include.ts`.
- **Tab context (array params, OR semantics):** `leadTeamIds`, `commsContactLeadUserIds`, `sharedWithTeamIds`, `flagAssigneeUserIds` when viewing a ministry lead team, My activities, Shared with me, or Flagged tab. The ministry tab passes the selected lead team id; the shared tab passes the user's team ids.

All other filtering is **client-side** over the cached list: date range, status (dropdown), category, tags, leads, translations, and keyword search. At expected scale (~1–1.5k active rows, up to ~10k with archive), client-side filtering is performant and keeps a single pipeline for adding new filters without API changes.

## Reports vs Activity List

**Planning, 30/60/90, and Custom reports** open from the activity list **Reports** menu on every tab where scope is valid. At open, the dialog snapshots the list `filterState` and `searchKeyword` from `activityTablePreferences` (URL + sessionStorage). Report fetch uses **effective scope** (`buildActivityListEffectiveScope` in `calendar-ui/src/lib/activity-list-effective-scope.ts`): panel criteria via `activityFilterStateToQueryParams` **plus** tab server scope (ministry lead team, my activities, shared with us, flagged). **My watchlist** adds `activityIds` on the server so preview and PDF/XLSX export match the tab (empty watchlist sends `activityIds` as an empty list). Overlapping tab and panel ID filters use **intersection** (empty intersection blocks reports; ministry lead conflict matches the table empty state). Reports are blocked when the watchlist has more than 500 activity IDs (query-string limit; enforce-on-add is follow-up work). The Reports menu shows a short reason when blocked and offers **Show full activity list** when filters conflict with the tab. Preview applies **keyword search client-side** over the cached report payload (search is excluded from the fetch query key). Export (PDF/XLSX) passes `search` and the same merged query params to the server. Dialog-only date changes are ephemeral (not persisted to the list). Open/close uses `?report=` on `/`. The report dialog closes when the list tab or ministry team changes.

**Look Ahead** reports live on the dedicated Look Ahead page.

**Activity List** keeps the hybrid model above: tab/archive params on the API; filter-panel criteria client-side for table responsiveness.

**Saved filters** are shared globally (same API payload). Tab scope is shown in the report dialog filter summary (**View:** line) but is not stored inside saved filters.

Unified query shape: all ID-list filters use `…Ids` array params in HTTP (comma-separated). Single-select is represented as a one-element array.

### Shared filter spec (predicate parity)

Both surfaces interpret `ActivityFilterState` through one shared specification in `packages/shared/src/filters/`:

- `activityMatchesFilterState` (in `activity-filter-match.ts`) is the canonical predicate (AND across dimensions, OR within a multi-select). The Activity List client filter delegates to it; the server SQL builder (`calendar-service/.../activity-find-all-filters.ts`) is the API owner and is kept in sync with it.
- Scheduled date filters use **span overlap** (not containment): an activity is included when its start/end range overlaps the filter window. Reports place spanning activities under the **first in-range day** (print/preview) or **first overlapping month** (30/60/90).
- `activityMatchesSearchKeyword` / `getActivitySearchableTexts` (in `activity-searchable-text.ts`) define the single keyword field set used by both the list and Reports search.
- `hasActivityFilterCriteria` (in `activity-filter-active.ts`) detects applied criteria for "Clear filters" / summary affordances — purely value-based, so applied **Pitch** / **Look Ahead** criteria count even when their controls are hidden by field scope.

Parity means the **same predicate rules**, not identical row **counts**. Counts can legitimately differ: Reports use report date windows, omitted-activity settings, and section pins, while the list applies tab scoping (ministry, favourites) and archive overlays.

## Implemented approach

### Client-side filtering

Keyword search is implemented as **client-side filtering** over the cached activity list:

- The list is already fetched for the current filter set (tab, include completed, include deleted) via TanStack Query. The query key does **not** include the search term, date, status, or category.
- When the user types a search term, the client filters the in-memory `ActivityTableRow[]` before sorting and pagination. No new network request is made for search.
- **Legacy rows** (All tab, scheduled date reaches the past): fetched by **date bounds only** via `/legacy-activities`; keyword uses the same client `filterActivityRowsByKeyword` pass on the merged rows.
- When the cache is invalidated or refetched (e.g. refetch interval or after a mutation), the same search term is reapplied to the new data.

### Terminal search probe (completed / archived / legacy)

When the keyword is non-empty, a **debounced** request (`GET /activities/terminal-search-probe`, 400ms) searches **terminal** activities (completed, archived, optional deleted, and legacy on the All tab) within the same tab and panel scope. The main list fetch is unchanged (active rows only).

- **Active matches remain visible** while typing; terminal hits are merged only when the user clicks **Show** in the table footer bar or when there are **zero** active matches after client filters (auto-show).
- **Deleted** rows are never auto-merged; users with `activities.view.deleted` may use **Show deleted** in the bar.
- Policy and copy tokens live in `packages/shared/src/filters/activity-list-search-terminal.ts`. UI: `ActivityTableSearchTerminalBar` overlays the bottom of the table block inside `ActivityTableLayout`.

### Persistence (URL and sessionStorage, debounced for search)

Search is synced to the URL so links are shareable, but the URL is updated only **after** the user stops typing (debounced, 400ms). That keeps the search input from losing focus.

- **Filtering**: The table filters on **every keystroke** (no debounce). The user sees results update immediately; only the **URL write** is debounced.
- **sessionStorage**: Written on every preference change (including each keystroke) so the current search is never lost.
- **URL (`search` param)**: When only the search keyword changes, the hook schedules a debounced sync. After 400ms with no further search changes, it calls `setSearchParams`. When sort/filter/pageSize change, the URL syncs immediately.
- **Read**: On load, if the URL has any known params (including `search`), preferences are parsed from the URL; otherwise from sessionStorage.
- **Breadcrumb**: The "Activities list" link includes the current search (from sessionStorage) once it has been synced.

### Fields searched

The keyword field set is defined once in `packages/shared/src/filters/activity-searchable-text.ts` (`getActivitySearchableTexts`) and used by both the list and Reports. The filter matches the trimmed keyword (case-insensitive) against:

- `title`, `displayId`, `summary` (plain text), `executiveSummary` (plain text)
- `activityCategories` (joined), `tags[].text` (joined)
- `lookAheadStatus`, `lookAheadSection`
- `venue`, `leadOrg`, `leadMinistry`, `leadMinistryAbbreviation`
- `commsLeadName`, `eventPlanners` (joined)
- `activityStatus`
- `activityRepresentatives` (joined)
- `commsMaterials` (joined), `translationsRequired` / translation language names (joined)

The list filter is implemented in [calendar-ui/src/lib/activity-query-utils.ts](src/lib/activity-query-utils.ts) as `filterActivityRowsByKeyword`, which maps each row to the shared searchable input and delegates to `activityMatchesSearchKeyword`. Reports preview uses [calendar-ui/src/lib/report-search-filter.ts](src/lib/report-search-filter.ts) over the cached `/reports/data` payload (same shared matcher). Export still passes `search` to the server (`calendar-service/.../report-activity-search.ts`) so PDF/CSV/XLSX match the preview. `executiveSummary` is searched on the list as well (it requires the field on `ActivityTableRow`).

### Legacy rows: fetch, merge, and keyword coverage

Legacy activities are **historical flat-table rows** (`legacy_activities`), merged into the All-tab table when the scheduled date filter reaches the past. They use the **same client keyword pipeline** as current activities (`filterActivityRowsByKeyword`). The list does **not** pass a keyword to the legacy HTTP API.

#### When legacy rows are loaded

| Gate                        | Location                                                                                                             |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **All** tab only            | `ActivityListPage` sets `includeLegacy={activeTab === 'all'}`.                                                       |
| Scheduled date reaches past | `dateRangeReachesPast(filterState.dateRange)` in `useActivityTableCore` (`calendar-ui/src/lib/legacy-date-gate.ts`). |
| Fetch enabled               | `legacyActive = includeLegacy && dateRangeReachesPast(...)`.                                                         |

Archive completion/deleted visibility for legacy rows is applied **after fetch** in the client (same status IDs as current rows), not via legacy API params.

#### How the legacy fetch works

1. **`useLegacyActivities`** (`src/hooks/useLegacyActivities.ts`) — TanStack Query with `queryKey: ['legacy-activities', query]`. The query object includes **only** optional `startDate` and `endDate` (from the **debounced** scheduled date range, aligned with archive fetch). It does **not** include `search`.
2. **`fetchAllLegacyActivities`** (`src/api/legacyActivitiesApi.ts`) — Pages `GET /legacy-activities` using keyset pagination (`beforeId`, `limit: 500`) until a short page is returned, forwarding TanStack Query's `AbortSignal`, so the client holds the full in-range legacy set for merging without hitting an offset cap.
3. **`LegacyActivitiesService.list`** (`calendar-service/src/legacy-activities/legacy-activities.service.ts`) — Always applies **date predicates** when `startDate` / `endDate` are present. Optional `search` still exists on the API but the activity list **does not send it**. List order is **`id DESC`** (required for `beforeId` keyset paging). When `beforeId` is present, `offset` is ignored; invalid `beforeId` values return **400**.
4. **Merge** — `useActivityTableCore` maps current activities with `mapActivityToTableRow` and legacy with `mapLegacyActivityToTableRow`, then concatenates when `legacyActive`.
5. **Keyword** — The merged `ActivityTableRow[]` runs through `filterActivityRowsByKeyword` with the table `searchKeyword` (every keystroke; no extra network call). Changing only the keyword does not change the legacy query key; changing debounced dates refetches legacy and uses `placeholderData: (prev) => prev` to reduce flicker.

```
User keyword ──► filterActivityRowsByKeyword(merged rows)
                        ▲
Current activities ◄───┤
                       │
Legacy API ◄── startDate/endDate only ── fetchAllLegacyActivities ── mapLegacyActivityToTableRow
```

#### Data the list no longer queries for legacy keyword search

Previously, when the UI passed `search` to `/legacy-activities`, the server filtered with:

- `lower(legacy_activities.searchable_text) LIKE %term%`
- `lower(legacy_activities.display_id) LIKE %term%`

That **`searchable_text`** column is a denormalized import blob (see `packages/database/seeds/0007_20261113_legacy_activities_seed.sql`). It aggregates tokens from the flat columns and from `raw_record` so legacy-specific server search could match text that never appears on the list payload.

**Today:**

| Source                                      | Used for legacy list keyword?                                       |
| ------------------------------------------- | ------------------------------------------------------------------- |
| `searchable_text` (DB)                      | **No** — not sent to the client; SQL `search` not used by the list. |
| `GET /legacy-activities?search=`            | **No** — list omits the param.                                      |
| Shared client matcher on `ActivityTableRow` | **Yes** — same as current activities.                               |

`displayId` is still searchable via the client matcher (`row.displayId`); only the redundant server `display_id LIKE` path is unused.

#### Legacy list payload vs client searchable fields

List rows come from flat columns plus selected `raw_record` JSON paths (`commsMaterials`, `translations`, `commsContactName`, `category` / `categories`, `tags`). `mapLegacyActivityToTableRow` (`src/components/activity/ActivityTable/activityTableRow.ts`) projects them into `ActivityTableRow`; **`activityTableRowToSearchableInput`** maps the shared `ActivitySearchableInput` shape — the same fields documented under [Fields searched](#fields-searched).

The activity list does **not** use `searchable_text` for keyword search. That column remains on `legacy_activities` for import and optional `GET /legacy-activities?search=` (unused by the list UI).

For legacy rows, **keyword** coverage vs active activities:

| Present on legacy list row / import                                                                                           | Included in client keyword search?                                                        |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| title, summary, displayId, activityStatus, lookAheadStatus, leadOrg, leadMinistry, venue (`locationName`), comms contact name | Yes (via mapped fields).                                                                  |
| `commsMaterials`, `translations`                                                                                              | Yes (via `commsMaterialTexts` / `translationLanguageTexts` on `ActivitySearchableInput`). |
| **Categories, tags** (from `raw_record` on list API)                                                                          | **Yes** — same matcher as current activities.                                             |
| Executive summary, event planners, representatives (detail / unmapped JSON only)                                              | No — not in shared keyword field set for current activities either.                       |
| Significance, notes, news-release fields, venue city, premier status, arbitrary `legacy_fields`, etc.                         | No — out of scope unless added to the shared contract for all activities.                 |

**Category and tag panel filters (not keyword):** Legacy import names appear on the row for **keyword search** only. Panel filters use live lookup **IDs** (`categoryIds`, `tagIds`); legacy rows keep empty `categoryIds` and synthetic tag IDs, so they are **excluded whenever those ID filters are active**, even if keyword would match legacy category/tag text. That is intentional — legacy taxonomy values were not carried into the current lookup tables.

Users may still see **fewer** legacy matches than old server `searchable_text` when the term exists only in that import blob or in detail-only fields.

#### Legacy-related key files

| File                                                                                                      | Purpose                                                                                       |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [useActivityTableCore.ts](src/hooks/useActivityTableCore.ts)                                              | `legacyActive`, debounced date query, merge, `filterActivityRowsByKeyword`.                   |
| [useLegacyActivities.ts](src/hooks/useLegacyActivities.ts)                                                | TanStack Query wrapper for paged legacy fetch.                                                |
| [legacyActivitiesApi.ts](src/api/legacyActivitiesApi.ts)                                                  | `fetchAllLegacyActivities`, `LegacyActivityListQuery` (`search` optional but unused by list). |
| [legacy-activities.service.ts](../../calendar-service/src/legacy-activities/legacy-activities.service.ts) | Server list: date filters; optional `search` on `searchable_text` + `display_id`.             |
| [activityTableRow.ts](src/components/activity/ActivityTable/activityTableRow.ts)                          | `mapLegacyActivityToTableRow`.                                                                |
| [legacyActivities.ts](../../packages/database/src/schema/legacyActivities.ts)                             | `searchable_text` column + trigram index (for API search, not list client search).            |

#### Further legacy keyword coverage (if needed later)

- Enrich the list projection for any field already in the **shared** keyword contract (e.g. executive summary) the same way as categories/tags — JSON paths on list + `mapLegacyActivityToTableRow`.
- Do not rely on `searchable_text` for list keyword unless product explicitly wants import-blob parity outside the shared field set.

### Scheduled date range (draft + auto-commit)

On the activity list **Date** filter:

- The **calendar range** is edited as a **draft** while the filter popover is open; archive/legacy fetch and client date filtering use the **committed** range only (still debounced 400ms after commit).
- When the draft becomes **applicable** (valid start + end or **No end date**, **Clear dates**, or legacy open-start shapes), it **commits immediately** and the popover stays open so date/time status checkboxes remain usable.
- A committed range requires a **start date** and either an **end date** or **No end date** (toggle in the end-date calendar header). The panel does **not** offer “No start date”; legacy `noStartDate` is still honored when loaded from a **saved filter** or URL (`noStart=true` + `dateTo`).
- Picking an **end date** before a start date opens the **start** picker automatically (unless the range is already legacy open-start).
- Closing the popover with an **incomplete** draft discards changes and shows a toast; no prefs update.
- **Wide ranges** (open end, legacy open start, or more than ~2 years): an inline gold warning appears under the date triggers (no confirmation dialog).

Date/time **status** checkboxes in the same panel still apply **immediately**.

### Behavior details

- **Page index**: When the user changes the search term, the table resets to the first page.
- **Empty search**: If the term is empty or only whitespace, all rows are shown (no filtering).
- **No matches**: When there are activities from the server but none match the keyword, the table shows the message "No activities match your search" with the same toolbar (search input and sort/filters) so the user can adjust or clear the search.

### Key files

| File                                                                                     | Purpose                                                                                                                                                    |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [useActivityTablePreferences.tsx](src/hooks/useActivityTablePreferences.tsx)             | Adds `searchKeyword` to preferences; debounces URL sync (400ms) when only search changes so the field keeps focus; sessionStorage written on every change. |
| [activity-query-utils.ts](src/lib/activity-query-utils.ts)                               | `filterActivityRowsByKeyword(rows, keyword)` used to filter table rows.                                                                                    |
| [ActivityTable.tsx](src/components/activity/ActivityTable/ActivityTable.tsx)             | Applies filter to `data` -> `filteredData`, then sort -> `sortedData`; passes search props to layout; empty-search state.                                  |
| [ActivityTableLayout.tsx](src/components/activity/ActivityTable/ActivityTableLayout.tsx) | Optional search input in toolbar when `searchKeyword` and `onSearchKeywordChange` are provided.                                                            |

---

## Long-term suggestions

### Server-side pagination

When "include completed" and/or "include deleted" is on, the list can grow to 10k+ activities. Loading the full list in one response may become slow and memory-heavy. Consider:

- Adding `page` and `limit` (or cursor) query params to the activities API.
- Using them in the TanStack Query key so each page is cached separately.
- Optionally disabling or lengthening the 15s refetch interval when the full list is large.

### Server-side search

If the list is paginated, client-side search is no longer possible (the client only has the current page). Then:

- Add a `search` (or `keyword`) query param to the activities API and filter on the server.
- Include the search term in the query key (e.g. debounced) so results are cached per term.
- For large tables, consider PostgreSQL trigram indexes (`pg_trgm`) so `ILIKE '%term%'` can use an index.

### Summary

| Scenario                                                   | Current behavior                                                           | Possible evolution                                                                          |
| ---------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Default list (include completed/deleted off, ~1–1.5k rows) | Full list fetched (archive + context only); all other filters client-side. | No change needed.                                                                           |
| Include completed/deleted on (~10k rows max)               | Full list fetched once; client-side date, status, category, search.        | Add server-side pagination (and then server-side search) only if needed for responsiveness. |
