# Activity list keyword search and filtering strategy

This document describes the activity list keyword search, the server vs client filtering split, and long-term suggestions for scaling.

## Filtering strategy

The activity table uses a **unified paginated** `GET /activities` response (`{ items, totalItems, page, limit }`). Panel filters, tab scope, archive flags, **committed** keyword search, sort, and pagination are all sent on the request (see `activityFilterStateToQueryParams` + tab fields in `useActivityTableCore`).

- **Archive:** `includeCompleted` and `includeDeleted` (see `packages/shared/src/filters/activity-archive-include.ts`).
- **Tab context (array params, OR semantics):** `leadTeamIds`, `commsContactLeadUserIds`, `sharedWithTeamIds`, `flagAssigneeUserIds`.
- **Legacy (All tab):** `includeLegacy=true` when the scheduled date (or created/last-updated audit range) reaches the past and **no legacy-incompatible panel filter** is active (`filterStateExcludesLegacyRows` / `activityListQueryExcludesLegacyRows`). Legacy rows share the same search, sort, and pagination as current activities; negative `id` values mark legacy rows.

Reports are unchanged in this phase: they still load unpaginated `/reports/data` and apply keyword search **client-side** on the cached payload.

## Reports vs Activity List

**Planning, 30/60/90, and Custom reports** open from the activity list **Reports** menu on every tab where scope is valid. At open, the dialog snapshots the list `filterState` and `searchKeyword` from `activityTablePreferences` (URL + sessionStorage). Report fetch uses **effective scope** (`buildActivityListEffectiveScope` in `calendar-ui/src/lib/activity-list-effective-scope.ts`): panel criteria via `activityFilterStateToQueryParams` **plus** tab server scope (ministry lead team, my activities, shared with us, flagged). **My watchlist** adds `activityIds` on the server so preview and PDF/XLSX export match the tab (empty watchlist sends `activityIds` as an empty list). Overlapping tab and panel ID filters use **intersection** (empty intersection blocks reports; ministry lead conflict matches the table empty state). Reports are blocked when the watchlist has more than 500 activity IDs (query-string limit; enforce-on-add is follow-up work). The Reports menu shows a short reason when blocked and offers **Show full activity list** when filters conflict with the tab. Preview applies **keyword search client-side** over the cached report payload (search is excluded from the fetch query key). Export (PDF/XLSX) passes `search` and the same merged query params to the server. Dialog-only date changes are ephemeral (not persisted to the list). Open/close uses `?report=` on `/`. The report dialog closes when the list tab or ministry team changes.

**Look Ahead** reports live on the dedicated Look Ahead page.

**Activity List** uses server-owned filters plus **hybrid 3A** keyword UX (below) so typing stays instant without refetching on every keystroke.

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

### Hybrid 3A keyword search

- **`searchKeyword`** (preferences / input) updates on every keystroke. While it differs from **`committedSearch`** (400ms debounce), the table runs `filterActivityRowsByKeyword` on the **current page** `items` from TanStack Query (`keepPreviousData`) for instant feedback.
- After debounce, **`committedSearch`** is included in the list query key and sent as `search` on `GET /activities`. `totalItems` and pagination reflect the server result.
- The table summary **“Showing n activities”** uses **`totalItems`** from the paginated response (all pages), not the current page row count. While the first fetch is in flight, the label may show **—** until a total is known; refetches keep the previous total via `keepPreviousData`.
- Minimum **3** characters before debounced search runs, except **lookup intent** (`AG-123`, numeric id) via `shouldRunActivityListDebouncedSearch` in `activity-list-search-policy.ts`.
- Terminal footer **`activeMatchCount`** uses the same server **`totalItems`**. While **`searchPending`** (draft keyword ahead of committed search), auto-merge and “no matches” footer variants stay suppressed until totals catch up.

### Terminal search probe (completed / archived / legacy)

A **debounced** request (`GET /activities/terminal-search-probe`, 400ms) still finds **terminal** rows not in the default active list when the probe is **enabled**:

- Disabled when **`includeCompleted`** is already true (main list already includes completed/archive).
- Disabled until debounced search passes the min-char / lookup gate (same policy as list `search`).
- **Deleted** count in the footer shows **many** when the server caps the count (`deletedMatchCountCapped`).
- When legacy would apply but panel filters exclude legacy rows, the footer shows **“Archived activities cannot be shown.”** (`legacyExcludedByFilters` in `activity-list-search-terminal.ts`).

Policy and copy tokens live in `packages/shared/src/filters/activity-list-search-terminal.ts`. UI: `ActivityTableSearchTerminalBar` overlays the bottom of the table block inside `ActivityTableLayout`.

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

### Legacy rows in the unified list

Legacy activities (`legacy_activities`) are included only when `includeLegacy=true` on `GET /activities` and the query is **legacy-compatible** (scheduled date and status filters OK; no category/tag/lead/LA/audit filters that legacy rows cannot satisfy).

- **Browse without keyword:** users page through legacy in range on the **All** tab like any other row (`totalItems` includes legacy count). Legacy and current rows are paged with a single **`UNION ALL`** query (sort + `LIMIT`/`OFFSET`), not client-side merge.
- **Incompatible filters:** legacy is omitted from `items` / counts; when the date gate would still show legacy, the terminal footer explains **“Archived activities cannot be shown.”**
- **Keyword:** server SQL matches the shared searchable field set (same as Reports in-memory search); draft keystrokes still filter the visible page client-side during hybrid 3A.
- **Detail:** `GET /legacy-activities` and `useLegacyActivities` remain for the legacy detail page only; the table no longer calls `fetchAllLegacyActivities`.

| File                                                                                                                      | Purpose                                                          |
| ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| [activity-list-page.service.ts](../../calendar-service/src/activities/services/activity-list-page.service.ts)             | Paginated list hydration                                         |
| [activity-list-unified-page-query.ts](../../calendar-service/src/activities/services/activity-list-unified-page-query.ts) | SQL union paging for activities + legacy                         |
| [activity-list-legacy-compat.ts](../../packages/shared/src/filters/activity-list-legacy-compat.ts)                        | Which filters exclude legacy                                     |
| [useActivityTableCore.ts](src/hooks/useActivityTableCore.ts)                                                              | `includeLegacy`, `committedSearch`, hybrid keyword on page items |
| [activityTableRow.ts](src/components/activity/ActivityTable/activityTableRow.ts)                                          | `mapLegacyActivityToTableRow` / negative ids                     |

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
| [activity-query-utils.ts](src/lib/activity-query-utils.ts)                               | `normalizeListParams`, `filterActivityRowsByKeyword` (draft search on current page).                                                                       |
| [useCalendar.tsx](src/hooks/useCalendar.tsx)                                             | `useActivityList` with paginated response and `keepPreviousData`.                                                                                          |
| [ActivityTable.tsx](src/components/activity/ActivityTable/ActivityTable.tsx)             | Renders server-ordered page rows; hybrid keyword applied in `useActivityTableCore`.                                                                        |
| [ActivityTableLayout.tsx](src/components/activity/ActivityTable/ActivityTableLayout.tsx) | Optional search input in toolbar when `searchKeyword` and `onSearchKeywordChange` are provided.                                                            |

---

## Bulk selection and scope caps

- **This page** selects rows on the current server page; **All matching (N)** calls `GET /activities/ids` with the same filters as the list (max **500** ids, same cap as watchlist `activityIds` and `flagAssigneeUserIds` on the query string).
- Cross-page selection is retained when navigating pagination until the user clears selection or completes a bulk action.
- Favourites tab blocks the table when the watchlist exceeds 500 activities (reports menu shows the same limit).

## Rich-text keyword parity

List keyword SQL searches `summary_plain_text` and `executive_summary_plain_text`, populated when activities are saved. Rows not edited since the column was added may fall back to raw `summary` until touched.

## Follow-ups

- **Deep pages + merge sort:** v1 merge-pagination may be costly far into combined activity+legacy totals; monitor and add indexes or cursor strategies if needed.
- **Reports:** move to the same paginated/search contract only if report previews must scale beyond full fetch.
