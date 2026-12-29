# Calendar Service API Documentation

Base URL: `http://localhost:3001`

## Activities Endpoints

### Create Activity

**POST** `/activities`

Creates a new calendar activity with related junction table records.

**Request Body:**

```json
{
  "title": "Ministry Event",
  "summary": "Important event description",
  "significance": "High profile event",
  "startDate": "2026-03-13",
  "startTime": "14:30",
  "endDate": "2026-03-13",
  "endTime": "16:00",
  "isAllDay": false,
  "dateStatusId": 1,
  "timeStatusId": 1,
  "venueStatusId": null,
  "activityStatusId": 1,
  "leadMinistryId": 1,
  "isIssue": false,
  "commsContacts": [
    { "userId": 8, "isLead": true },
    { "userId": 12, "isLead": false }
  ],
  "sharedWithTeamIds": [],
  "schedulingNotes": "Room booking required",
  "strategy": null,
  "notes": "General notes for admin change log",
  "translationsRequiredStatusId": null,
  "newsReleaseDistributionId": 1,
  "premierRequestedId": 2,
  "venueAddress": {
    "venueName": null,
    "addressLine1": "123 Main St",
    "addressLine2": null,
    "city": "Victoria",
    "provinceOrState": "BC",
    "country": "Canada"
  },
  "categoryIds": [2, 5],
  "tagIds": [1, 2]
}
```

**`venueStatusId`:** Optional. Id from the venue-status lookup (`/lookups/venue-statuses`), or `null` / omit when the activity has no venue or no venue status.

**`venueAddress`:** Optional object. Fields are nullable strings: `venueName`, `addressLine1`, `addressLine2` (floor, suite, unit, etc.), `city`, `provinceOrState`, `country`. Per-activity addresses persist `addressLine2` on `venue_addresses`; admin **venue presets** also store `addressLine2` (see lookups below).

**`releaseSchedulingMode`:** Optional nullable enum: `relative` | `on_signal`. When `on_signal`, offset and derived instant are cleared. When `relative`, optional `releaseTimeOffsetMinutes` applies. Cleared when no selected comms material has a public release type. Requires `activities.release_time.edit` to change (granted to Editor and Advanced Editor by default).

**`releaseTimeOffsetMinutes`:** Optional nullable integer (0–10,080). Minutes after the activity schedule anchor when mode is `relative` (or inferred when offset is sent without mode). Must be null when mode is `on_signal`.

**`releaseTime` (response only):** ISO datetime derived on the server from the schedule anchor plus offset when mode is `relative` and date/time are confirmed; `null` for `on_signal`, unset offset, or unconfirmable schedule. Clients should not send this on create/update.

**Response:** `201 Created`

```json
{
  "success": true,
  "data": {
    "id": 6,
    "displayId": "MIN-000006",
    "title": "Ministry Event",
    "summary": "Important event description",
    "startDate": "2026-03-13",
    "startTime": "14:30"
  }
}
```

---

### Get All Activities

**GET** `/activities`

Retrieves all activities with optional filtering.

**Query Parameters:**

Array filters accept comma-separated values in the query string (e.g. `tagIds=1,2`) or repeated keys. Multiple values use OR semantics (match any).

| Parameter                       | Type                    | Description                                                                                                                                                                                                        |
| ------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `title`                         | string                  | Exact title match                                                                                                                                                                                                  |
| `startDateFrom`                 | ISO date                | Lower bound of the scheduled-span overlap window (optional; may be used alone)                                                                                                                                     |
| `startDateTo`                   | ISO date                | Upper bound of the scheduled-span overlap window (optional; may be used alone)                                                                                                                                     |
| `endDateFrom`                   | ISO date                | Activity `endDate` on or after                                                                                                                                                                                     |
| `endDateTo`                     | ISO date                | Activity `endDate` on or before                                                                                                                                                                                    |
| `scheduledDateRangeOverlaps`    | boolean (`true`)        | Requires both activity dates and span overlap; UI/reports set this with date bounds (see below)                                                                                                                    |
| `activityStatusIds`             | int[]                   | Filter by status IDs (OR). When omitted, deleted activities are excluded; completed are excluded unless `includeCompleted=true`. The deleted status ID is ignored unless the caller has `activities.view.deleted`. |
| `leadTeamIds`                   | int[]                   | Lead team IDs (OR). Replaces removed `leadMinistryIds` / `leadOrgIds` filter params                                                                                                                                |
| `leadOrganizationIds`           | int[]                   | Lead organization catalog IDs (OR). Matches activities whose lead row in `activity_organizations` uses one of these org IDs.                                                                                       |
| `leadOrganizationIncludesOther` | boolean (`true`)        | Include activities with no active lead org row or with a freeform lead org (no catalog `organizationId`). OR with `leadOrganizationIds`.                                                                           |
| `createdDateFrom`               | ISO date (`YYYY-MM-DD`) | Created timestamp on or after the start of this Pacific calendar day (inclusive).                                                                                                                                  |
| `createdDateTo`                 | ISO date (`YYYY-MM-DD`) | Created timestamp before the start of the day after this Pacific calendar day (exclusive upper bound).                                                                                                             |
| `lastUpdatedDateFrom`           | ISO date (`YYYY-MM-DD`) | **Public** last-updated (`publicLastUpdatedDateTime`) on or after the start of this Pacific calendar day.                                                                                                          |
| `lastUpdatedDateTo`             | ISO date (`YYYY-MM-DD`) | **Public** last-updated before the start of the day after this Pacific calendar day.                                                                                                                               |
| `commsContactLeadUserIds`       | int[]                   | Lead comms contact user IDs (OR)                                                                                                                                                                                   |
| `flagAssigneeUserIds`           | int[]                   | Flag assignee user IDs (OR)                                                                                                                                                                                        |
| `sharedWithTeamIds`             | int[]                   | Shared-with team IDs (OR)                                                                                                                                                                                          |
| `eventPlannerLeadIds`           | int[]                   | Lead event planner IDs (OR)                                                                                                                                                                                        |
| `tagIds`                        | int[]                   | Tag IDs (OR)                                                                                                                                                                                                       |
| `categoryIds`                   | number[]                | Category lookup IDs (OR)                                                                                                                                                                                           |
| `translationRequiredStatusIds`  | int[]                   | Translations-required status IDs (OR)                                                                                                                                                                              |
| `translationLanguageIds`        | int[]                   | Required translation language IDs (OR)                                                                                                                                                                             |
| `lookAheadStatusValues`         | string[]                | Look Ahead status values (OR)                                                                                                                                                                                      |
| `lookAheadSectionValues`        | string[]                | Look Ahead section bucket keys (OR)                                                                                                                                                                                |
| `dateConfirmedFilter`           | `confirmed` \| `tbd`    | Date confirmation status                                                                                                                                                                                           |
| `timeConfirmedFilter`           | `confirmed` \| `tbd`    | Time confirmation status                                                                                                                                                                                           |
| `city`                          | string                  | Filter by venue city                                                                                                                                                                                               |
| `isIssue`                       | boolean                 | Filter by issue flag                                                                                                                                                                                               |
| `includeCompleted`              | boolean (`true`)        | Include completed-status activities. The list UI sets this when the scheduled date overlaps the past (unless status filter is non-terminal only) or when **Completed** is in `activityStatusIds`.                  |
| `includeDeleted`                | boolean (`true`)        | Include deleted-status activities when **Deleted** is in `activityStatusIds`. Requires `activities.view.deleted` on the caller.                                                                                    |
| `page`                          | integer                 | Page number (default `1`); **required** for the activity table list fetch                                                                                                                                          |
| `limit`                         | integer                 | Page size (default `20`, max `100`)                                                                                                                                                                                |
| `search`                        | string                  | Committed keyword search (list UI debounces ~400ms). Omitted or fewer than 3 characters applies no keyword constraint unless the term is a display-id / numeric id lookup intent.                                  |
| `sortKey`                       | string                  | Table sort column key (default `startDate`); matches activity list column ids.                                                                                                                                     |
| `sortDirection`                 | `asc` \| `desc`         | Sort direction (default `asc`).                                                                                                                                                                                    |
| `includeLegacy`                 | boolean (`true`)        | When `true` and panel filters are legacy-compatible, merge archived **legacy** rows (`legacy_activities`) into the paginated list for the same date window, search, sort, and filters.                             |

**Scheduled date window (`startDateFrom` / `startDateTo`):** bounds use **span overlap**, not containment. An activity matches when its scheduled range intersects the window: `activity.end >= startDateFrom` (when set) and `activity.start <= startDateTo` (when set). Either bound may be omitted for an open-ended window. `startDate` must be set; activities with no start date never match.

When `scheduledDateRangeOverlaps=true` (Activity List, Reports, and Look Ahead always send this with date bounds), `endDate` must also be set. Without the flag, a missing `endDate` is treated as a single-day span (`COALESCE(endDate, startDate)`).

**Example:** `GET /activities?startDateFrom=2026-01-01&activityStatusIds=1,3&tagIds=5`

Report data (`GET /reports/data/:type`) accepts the same filter fields except `page` and `limit`. Keyword `search` is **not** sent on report data fetch; the UI applies search client-side over the cached payload. Export endpoints (`GET /reports/export/:type/:format`) accept optional `search` and apply it server-side so PDF/CSV/XLSX match the filtered preview.

**Response:** `200 OK` — paginated envelope used by the activity table:

```json
{
  "success": true,
  "data": {
    "items": [/* activity list items */],
    "totalItems": 42,
    "page": 1,
    "limit": 20
  }
}
```

Each element in `items` is an **activity list item** (`_shape: "list"` when present). Negative `id` values indicate legacy/archived import rows. Audit timestamps on each item:

- **`publicLastUpdatedDateTime` / `publicLastUpdatedBy`:** user-visible last updated (table sort, reports, stale reminders).
- **`lastUpdatedDateTime` / `lastUpdatedBy`:** operational last updated (always present on list; use for integrators and for `ifUnmodifiedSince` when opening an activity to edit).
- **`createdDateTime`:** created instant.

Detail (`GET /activities/:id`) always includes public fields; operational fields are included when the caller may edit the activity.

Internal/report callers still use unpaginated `ActivitiesService.findAll`. HTTP `GET /activities` always returns the paginated shape above.

**`GET /activities/ids`** — same query parameters as `GET /activities` (except pagination is ignored). Returns up to **500** current-activity ids in list sort order for bulk selection:

```json
{
  "success": true,
  "data": {
    "ids": [1, 2, 3],
    "totalItems": 42,
    "capped": false
  }
}
```

Legacy rows are excluded. `activityIds` and `flagAssigneeUserIds` query arrays are limited to 500 entries.

**Keyword search** matches persisted `summary_plain_text` / `executive_summary_plain_text` (maintained on activity write) for TipTap parity; callers without Look Ahead view permission do not search those fields.

Example list item:

```json
{
  "id": 1,
  "displayId": "MIN-000001",
  "title": "Activity Title",
  "summary": "Activity description",
  "category": ["Event"],
  "categoryIds": [1],
  "tags": [{ "id": "...", "text": "high-priority" }],
  "lastUpdatedDateTime": "2026-04-27T16:45:00.000Z",
  "lastUpdatedBy": 2,
  "publicLastUpdatedDateTime": "2026-04-20T09:00:00.000Z",
  "publicLastUpdatedBy": 2,
  "createdDateTime": "2026-04-01T12:00:00.000Z"
}
```

---

### Get Activity by ID

**GET** `/activities/:id`

Retrieves a single activity by its ID.

**Response:** `200 OK`

```json
{
  "success": true,
  "data": {
    "id": 1,
    "displayId": "MIN-000001",
    "title": "Activity Title"
  }
}
```

---

### Update Activity

**PATCH** `/activities/:id`

Updates an existing activity. Only provided fields are updated (partial update).

**Request Body:**

```json
{
  "title": "Updated Title",
  "summary": "Updated description",
  "categoryIds": [1, 3],
  "tagIds": ["00000000-0000-4000-8000-000000000106"],
  "ifUnmodifiedSince": "2026-04-26T17:05:00.000Z",
  "renewPublicLastUpdated": true
}
```

- **`ifUnmodifiedSince`:** optional optimistic concurrency token. Compared against the activity's **operational** `lastUpdatedDateTime` (not public). Mismatch returns `409 Conflict`.
- **`renewPublicLastUpdated`:** optional boolean. Only meaningful when the caller has `activities.publicLastUpdated.defer`. When `true`, public last-updated is bumped along with operational on this PATCH. When omitted or `false`, defer holders skip the public bump. Callers without defer who send `true` receive `403 Forbidden`.

**Response:** `200 OK`

```json
{
  "success": true,
  "data": {
    "id": 1,
    "title": "Updated Title"
  }
}
```

**Note:** Junction table records (categories, tags, etc.) are replaced entirely if provided.

---

### Soft Delete Activity

**DELETE** `/activities/:id/soft-delete`

Soft deletes an activity by setting `activityStatusId` to 'deleted'. Requires a reason for audit purposes. Deleted activities are excluded from default queries unless the caller has `activities.view.deleted` and uses `includeDeleted=true` or includes the deleted status ID in `activityStatusIds`.

**Authorization:** The caller may perform soft delete if they have the `activities.delete` permission (e.g. Admin, System Admin) **or** if they are the **comms lead** for this activity (the user listed in `activity_comms_contacts` for this activity with `isLead=true`). See **commsContacts** in the Notes section. When the caller lacks permission, the API returns 403 Forbidden and does not reveal whether the activity exists.

**Request Body:**

```json
{
  "reason": "Activity cancelled due to scheduling conflict"
}
```

**Validation:** `reason` must be between 10 and 1000 characters.

**Response:** `200 OK`

```json
{
  "success": true,
  "data": {
    "id": 1,
    "title": "Example Activity",
    "activityStatusId": 4,
    "activityStatus": "Deleted"
  }
}
```

**Note:** The reason is stored in `activityHistory` with action type `soft_deleted`.

---

### Delete Activity (Hard Delete)

**DELETE** `/activities/:id`

Permanently deletes an activity from the database.

**Authorization:** Same as soft delete: the caller may perform hard delete if they have the `activities.delete` permission **or** if they are the **comms lead** for this activity. When the caller lacks permission, the API returns 403 Forbidden and does not reveal whether the activity exists (to avoid information disclosure); when the caller has permission, a non-existent activity returns 404 from the service layer.

**Response:** `200 OK`

```json
{
  "message": "Activity #1 deleted successfully"
}
```

**Note:** Use soft delete if you want to preserve the record for audit purposes.

---

## Users Endpoints

### Get Activity Counts by User

**GET** `/users/activity-counts`

Returns per-user activity counts for one or more users where they are a comms lead or contact.
Deleted activities are excluded.

This endpoint is intended for team/user-management views that only need counts, to avoid N+1 calls to `/users/:id/activities` and avoid downloading full activity lists.

**Query Parameters:**

| Parameter | Type                     | Description                                         |
| --------- | ------------------------ | --------------------------------------------------- |
| `userIds` | comma-separated integers | Required list of user IDs (e.g. `userIds=12,34,56`) |

**Example:** `GET /users/activity-counts?userIds=12,34,56`

**Response:** `200 OK`

```json
{
  "success": true,
  "data": [
    { "userId": 12, "activityCount": 8 },
    { "userId": 34, "activityCount": 0 },
    { "userId": 56, "activityCount": 3 }
  ]
}
```

---

### Get User Activities (comms scope)

**GET** `/users/:id/activities`

Returns activities where the user has an active comms contact row. Deleted activities are excluded.

**Query parameters**

| Parameter    | Type    | Description                                                                                                 |
| ------------ | ------- | ----------------------------------------------------------------------------------------------------------- |
| `fromTeamId` | integer | Optional. When set, only activities with `leadTeamId === fromTeamId` are returned (transfer/removal scope). |

**Example:** `GET /users/12/activities?fromTeamId=3`

**Response:** `200 OK` — `{ "success": true, "data": [{ "id", "label", "value", "isLead" }, ...] }`

---

### Transfer activities

**POST** `/users/:id/transfer-activities`

**Permission:** `users.transfer_activities`

Transfers comms assignments from the source user to `targetUserId` for activities led by `fromTeamId`. The source user must be an active member of `fromTeamId`.

**Body**

| Field            | Type      | Required | Description                                                                                                      |
| ---------------- | --------- | -------- | ---------------------------------------------------------------------------------------------------------------- |
| `targetUserId`   | integer   | yes      | User receiving comms                                                                                             |
| `fromTeamId`     | integer   | yes      | Lead team scope                                                                                                  |
| `toTeamId`       | integer   | no       | Destination lead team; defaults to `fromTeamId`                                                                  |
| `activityIds`    | integer[] | no       | Subset of scoped activities. **Omit** to include all scoped activities. An **explicit empty array is rejected**. |
| `includeNonLead` | boolean   | yes      | When false, non-lead comms stay unless a cross-team move makes them ineligible                                   |
| `notes`          | string    | no       | Optional audit note                                                                                              |

**Responses**

- `200 OK` — `{ "success": true, "transferredCount": number }` where `transferredCount` is the number of **activities affected** (comms change and/or cross-team lead update).
- `400` — No scoped comms, invalid `activityIds`, source not on team, target ineligible, or no comms would change for the given options.

---

### Remove user from team

**DELETE** `/users/:id/teams/:teamId`

**Permission:** `users.edit`. When transferring scoped comms as part of removal, the caller also needs `users.transfer_activities`.

Always clears the user's activity flags for that team. When the user has comms rows on activities led by this team, include a body with `targetUserId` (and optional `toTeamId`, `includeNonLead`, `notes`). When there are no scoped comms rows, the body may be omitted.

**Response:** `200 OK` — `{ "success": true, "transferredCount": number }`

---

## Lookups Endpoints

Reference data for dropdowns and filters. All responses follow the format: `{ "success": true, "data": [...] }`

### Get Categories

**GET** `/lookups/categories`

**Cache:** 1 hour

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "Event",
      "displayName": "Event",
      "label": "Event",
      "value": 1
    }
  ]
}
```

---

### Get Activity Statuses

**GET** `/lookups/activity-statuses`

**Cache:** 1 hour

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "Draft",
      "displayName": "Draft",
      "label": "Draft",
      "value": 1
    }
  ]
}
```

---

### Get Organizations

**GET** `/lookups/organizations`

**Query Parameters:** `userId` (integer), `role` (string), `organizationId` (integer)

**Cache:** 5 minutes

```json
{
  "success": true,
  "data": [
    {
      "id": "00000000-0000-4000-8000-000000000004",
      "name": "Ministry of Finance",
      "displayName": "Ministry of Finance",
      "label": "Ministry of Finance",
      "value": "00000000-0000-4000-8000-000000000004"
    }
  ]
}
```

---

### Get Users

**GET** `/lookups/users`

**Query Parameters:** `userId` (integer), `role` (string), `organizationId` (integer), `userIds` (comma-separated integers)

**Cache:** 5 minutes

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "John Doe",
      "label": "John Doe",
      "value": 1,
      "email": "john.doe@example.com",
      "username": "jdoe"
    }
  ]
}
```

---

### Get Tags

**GET** `/lookups/tags`

**Cache:** 1 hour

```json
{
  "success": true,
  "data": [
    {
      "id": "00000000-0000-4000-8000-000000000105",
      "key": "high-priority",
      "displayName": "High Priority",
      "label": "High Priority",
      "value": "00000000-0000-4000-8000-000000000105"
    }
  ]
}
```

---

### Get Event Planners

**GET** `/lookups/event-planners`

**Cache:** 1 hour

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "Event Planner Name",
      "displayName": "Event Planner Display Name",
      "label": "Event Planner Display Name",
      "value": 1
    }
  ]
}
```

---

### Get permissions for all roles (bulk)

**GET** `/lookups/roles/permissions`

Returns a map where keys are role IDs and values are arrays of permission rows. Only permissions with `show_in_user_management = true` are returned and rows are ordered by `permissions.sortOrder`.

**Response:** `200 OK`

```json
{
  "success": true,
  "data": {
    "2": [
      {
        "key": "activities.create",
        "displayName": "Create activities",
        "description": "Can create activities",
        "hasPermission": true
      },
      {
        "key": "activities.edit",
        "displayName": "Edit activities",
        "description": "Can edit activities",
        "hasPermission": false
      }
    ],
    "3": [/* role 3 permissions */]
  }
}
```

Only System Admin-visible permissions are included in the rows (those flagged `show_in_user_management`). This endpoint is used by the UI to avoid N+1 requests when rendering per-role permission lists.

---

### Update permission visibility (single)

**PATCH** `/lookups/permissions/:id/visibility`

Requires System Admin privileges (permission `system.manage_permissions`). Updates whether a permission is shown in the user-management form.

**Request body:**

```json
{ "showInUserManagement": true }
```

**Response:** `200 OK`

```json
{
  "success": true,
  "data": { "id": 12, "key": "activities.create", "showInUserManagement": true }
}
```

---

### Get News Release Distributions

**GET** `/lookups/news-release-distributions`

**Cache:** 1 hour

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "Distribution Name",
      "displayName": "Distribution Display Name",
      "label": "Distribution Display Name",
      "value": 1
    }
  ]
}
```

---

### Get Premier Requested Options

**GET** `/lookups/premier-requested`

**Cache:** 1 hour

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "Premier Requested Name",
      "displayName": "Premier Requested Display Name",
      "label": "Premier Requested Display Name",
      "value": 1
    }
  ]
}
```

---

### Get Comms Materials

**GET** `/lookups/comms-materials`

Returns active materials for the activity form. Pass `includeAll=true` (requires `lookups.manage.comms_materials`) to include inactive rows for Settings admin; that path sets `Cache-Control: no-store`.

**Cache:** 1 hour (default list)

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "News Release",
      "displayName": "News Release",
      "label": "News Release",
      "value": 1,
      "visibility": "global",
      "teamIds": [],
      "teamNames": [],
      "releaseType": {
        "id": 1,
        "name": "news_release",
        "displayName": "News release",
        "audience": "public",
        "allowsTranslation": true
      }
    }
  ]
}
```

`releaseType` is `null` when the material is not linked to a release type.

---

### Create Comms Material

**POST** `/lookups/comms-materials`

**Permission:** `lookups.manage.comms_materials`

**Body:** `name`, `displayName`, `sortOrder`, `isActive`, `description`, `visibility` (`global` | `team`), `teamIds` (when `visibility` is `team`), optional `releaseTypeId` (each release type may bind to at most one material).

---

### Update Comms Material

**PATCH** `/lookups/comms-materials/:id`

**Permission:** `lookups.manage.comms_materials`

**Body:** Same fields as create (partial update). Set `releaseTypeId` to `null` to unlink.

---

### Get Release Types

**GET** `/lookups/release-types`

Authenticated read for form and admin lists. Active rows only unless `includeAll=true` with `lookups.manage.release_types`.

**Cache:** 1 hour (default list)

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "news_release",
      "displayName": "News release",
      "label": "News release",
      "value": 1,
      "audience": "public",
      "allowsTranslation": true
    }
  ]
}
```

---

### Create Release Type

**POST** `/lookups/release-types`

**Permission:** `lookups.manage.release_types`

**Body:** `name`, `displayName`, `sortOrder`, `isActive`, `description`, `audience` (`media` | `public`), `allowsTranslation`.

---

### Update Release Type

**PATCH** `/lookups/release-types/:id`

**Permission:** `lookups.manage.release_types`

**Body:** Same as create (partial update). Setting `isActive` to `false` unlinks all comms materials that referenced this release type.

---

### Get Translation Languages

**GET** `/lookups/translation-languages`

Returns active languages by default. Admins with `lookups.manage` can pass `includeAll=true` to also retrieve inactive languages (used by the Settings admin); this path sets `Cache-Control: no-store`.

**Cache:** 1 hour

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "French",
      "displayName": "French",
      "shortcode": "fr",
      "label": "French",
      "value": 1
    }
  ]
}
```

---

### Create Translation Language

**POST** `/lookups/translation-languages`

**Permission:** `lookups.manage`

**Body:** `name` (required), `displayName` (required), `shortcode` (required BCP 47 tag, e.g. `fr`, `zh-Hans`), `sortOrder` (required), `isActive` (default true), `description`.

---

### Update Translation Language

**PATCH** `/lookups/translation-languages/:id`

**Permission:** `lookups.manage`

**Body:** Same as create (all optional for partial update). Deactivate a language (soft delete) by setting `isActive` to `false` rather than deleting it, since languages may already be referenced by activities.

---

### Get Government Representatives

**GET** `/lookups/government-representatives`

**Cache:** 1 hour

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "John Smith",
      "displayName": "John Smith",
      "label": "John Smith",
      "value": 1,
      "title": "Minister",
      "ministryId": "00000000-0000-4000-8000-000000000001"
    }
  ]
}
```

---

### Get Activities for Lookup

**GET** `/lookups/activities`

Simplified activity list for "Related Activities" dropdowns.

**Query Parameters:** `userId` (integer), `role` (string)

**Cache:** 5 minutes

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "title": "Ministry Event",
      "label": "Ministry Event",
      "value": 1
    }
  ]
}
```

---

### Get Venue Presets

**GET** `/lookups/venue-presets`

Returns active admin-defined venue presets for the activity form, ordered by `sortOrder`. All active presets appear in the Venue Name combobox whether pinned or not; up to 4 active pinned presets are also shown as quick-select badges beneath the Venue input. Each item includes venue address fields plus `sortOrder`, `isActive`, `isPinned`, and `pinnedSortOrder`.

**Query Parameters:** `includeAll` (`"true"`) — admins with `lookups.manage` get all presets including inactive (used by the Settings admin). Ignored for other callers.

**Cache:** Revalidated on every request (`private, no-cache` in production, `no-store` otherwise). `includeAll=true` responses use `no-store`.

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "venueName": "BC Legislature",
      "addressLine1": "501 Belleville St",
      "addressLine2": null,
      "city": "Victoria",
      "provinceOrState": "British Columbia",
      "country": "Canada",
      "sortOrder": 0,
      "isActive": true,
      "isPinned": true,
      "pinnedSortOrder": 1
    }
  ]
}
```

---

### Create Venue Preset

**POST** `/lookups/venue-presets`

**Permission:** `lookups.manage`

**Body:** `venueName` (required), `addressLine1`, `addressLine2`, `city`, `provinceOrState`, `country`, `sortOrder` (default 0), `isActive` (default true), `isPinned` (default false), `pinnedSortOrder` (default 0). Duplicate addresses (same `addressLine1` + `addressLine2`) are rejected.

---

### Update Venue Preset

**PATCH** `/lookups/venue-presets/:id`

**Permission:** `lookups.manage`

**Body:** Same as create (all optional for partial update). Duplicate address check applies when address fields change.

---

### Delete Venue Preset

**DELETE** `/lookups/venue-presets/:id`

**Permission:** `lookups.manage`

---

## Banner Endpoints

Recurring edit lockout uses Pacific time. Lockout start is inclusive; end is exclusive (e.g. `09:00`–`10:00` blocks through `09:59`).

### Get Active System Banner

**GET** `/banner`

Returns the currently active scheduled system banner, or `null`.

**Response:** `200 OK`

```json
{
  "success": true,
  "data": {
    "id": 1,
    "isActive": true,
    "bodyRichText": "{\"type\":\"doc\",\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"Maintenance tonight.\"}]}]}",
    "appearancePreset": "brand",
    "icon": "info",
    "customBackgroundColor": null,
    "backgroundColor": "#003366",
    "textColor": "#ffffff",
    "primaryAction": {
      "label": "Learn more",
      "href": "/settings",
      "linkKind": "internal"
    },
    "secondaryAction": null,
    "isDismissible": true,
    "scheduleKind": "none",
    "scheduleStartDate": null,
    "scheduleEndDate": null,
    "dailyStartTimeOfDay": null,
    "dailyEndTimeOfDay": null,
    "createdDateTime": "2026-08-04T12:00:00.000Z",
    "lastUpdatedDateTime": "2026-08-04T12:00:00.000Z"
  }
}
```

When nothing is active or scheduled for display, `data` is `null`.

---

### Get System Banner Settings

**GET** `/banner/settings`

**Permission:** `settings.manage.system_banner`

Returns the latest system banner configuration for administration, or `null` if never configured.

---

### Create or Update System Banner Settings

**PATCH** `/banner/settings`

**Permission:** `settings.manage.system_banner`

**Request body:**

```json
{
  "isActive": true,
  "bodyRichText": "{\"type\":\"doc\",\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"Maintenance tonight.\"}]}]}",
  "appearancePreset": "brand",
  "icon": "info",
  "customBackgroundColor": null,
  "primaryAction": {
    "label": "Learn more",
    "href": "/settings",
    "linkKind": "internal"
  },
  "secondaryAction": null,
  "isDismissible": true,
  "scheduleKind": "none",
  "scheduleStartDate": null,
  "scheduleEndDate": null,
  "dailyStartTimeOfDay": null,
  "dailyEndTimeOfDay": null
}
```

`appearancePreset` is one of: `brand` (Info), `attention`, `warning`, `success`, `critical`, `custom` (system administrators only). Legacy `info` is normalized to `brand` on read. When `appearancePreset` is `custom`, only `customBackgroundColor` may be set (default white); `textColor` is derived automatically. `bodyRichText` is TipTap JSON; plain-text length is limited.

`scheduleKind`: `none` (always eligible while active), `date_range` (corp Pacific calendar dates, inclusive end day), or `daily` (time-of-day window with optional date bounds; end time exclusive). Action `linkKind` is derived from `href` on save: paths starting with `/` are `internal`; `https:` and `mailto:` are `external`. Dismissal is always persistent in `localStorage`.

Saving settings broadcasts `systemBannerSettingsUpdated` over the activities WebSocket.

---

### List System Banner Templates

**GET** `/banner/templates`

**Permission:** `settings.manage.system_banner`

Returns up to 10 saved banner templates (name A–Z). Templates store message, appearance, actions, and dismissal only — not schedule or active status.

---

### Get System Banner Template

**GET** `/banner/templates/:id`

**Permission:** `settings.manage.system_banner`

Returns a single template or `404` when missing.

---

### Create System Banner Template

**POST** `/banner/templates`

**Permission:** `settings.manage.system_banner`

**Request body:** `name` plus template content fields (message, appearance, actions, `isDismissible`) — excluding `isActive` and all schedule fields.

Returns `409 Conflict` when the global cap (10) is reached or when a template name already exists (case-insensitive).

---

### Update System Banner Template

**PATCH** `/banner/templates/:id`

**Permission:** `settings.manage.system_banner`

Full replace of `name` and template content fields.

---

### Delete System Banner Template

**DELETE** `/banner/templates/:id`

**Permission:** `settings.manage.system_banner`

Hard-deletes the template. Does not change live banner settings.

---

### Get Active Recurring Lockout Banner

**GET** `/banner/recurring-lockout`

Returns the recurring lockout warning banner when settings are active and the current Pacific time is within the banner visibility window (`startTimeOfDay - bannerLeadMinutes` through `endTimeOfDay`, end exclusive). Also returns schedule metadata so clients can refresh at window boundaries without polling.

**Response:** `200 OK`

```json
{
  "success": true,
  "data": {
    "banner": {
      "id": 1,
      "isActive": true,
      "leadContent": "Updates to activities will be locked <lockStartTime> - <lockEndTime> PCT. Please make updates before lockout begins.",
      "activeContent": "Updates to activities are locked out until <lockEndTime> PCT. Contact <report_look_ahead_cover_contact_email> to make emerging or urgent updates.",
      "content": "Updates to activities will be locked 3:00 pm - 11:59 pm PCT. Please make updates before lockout begins.",
      "phase": "lead-up",
      "backgroundColor": "#E6A635",
      "textColor": "#000000",
      "variant": "warning",
      "startTimeOfDay": "15:00",
      "endTimeOfDay": "23:59",
      "bannerLeadMinutes": 30,
      "editCountdownLeadMinutes": 3,
      "createdDateTime": "2026-08-04T12:00:00.000Z",
      "lastUpdatedDateTime": "2026-08-04T12:00:00.000Z"
    },
    "schedule": {
      "isActive": true,
      "startTimeOfDay": "15:00",
      "endTimeOfDay": "23:59",
      "bannerLeadMinutes": 30,
      "editCountdownLeadMinutes": 3
    }
  }
}
```

When the banner is outside its visibility window, `banner` is `null` but `schedule` is still returned when settings exist.

---

### Get Recurring Lockout Banner Settings

**GET** `/banner/recurring-lockout/settings`

**Permission:** `settings.manage.recurring_lockout`

Returns the latest recurring lockout configuration, or `null` if never configured.

---

### Create or Update Recurring Lockout Banner Settings

**PUT** `/banner/recurring-lockout/settings`

**Permission:** `settings.manage.recurring_lockout`

**Request Body:**

```json
{
  "isActive": true,
  "leadContent": "Updates to activities will be locked <lockStartTime> - <lockEndTime> PCT.",
  "activeContent": "Updates to activities are locked out until <lockEndTime> PCT.",
  "backgroundColor": "#E6A635",
  "textColor": "#000000",
  "variant": "warning",
  "startTimeOfDay": "15:00",
  "endTimeOfDay": "23:59",
  "bannerLeadMinutes": 30,
  "editCountdownLeadMinutes": 3
}
```

`editCountdownLeadMinutes` controls how many minutes before lockout starts that editors see a live countdown toast while editing. Defaults to `3` when omitted.

Saving settings broadcasts `recurringLockoutBannerSettingsUpdated` over the activities WebSocket.

---

## Locks Endpoints

### Acquire Edit Lock

**POST** `/locks`

**Request Body:**

```json
{
  "entityType": "activity",
  "entityId": 42,
  "lockSessionId": "optional-client-session-id"
}
```

**Response:** `200 OK` — lock acquired

**Error responses:**

- `423 Locked` — another user holds the lock (`reason: "locked_by_other"`, includes `lockedBy`)
- `403 Forbidden` — recurring daily edit lockout is active and the user lacks `activities.bypass_recurring_lockout` (`reason: "time_lockout"`)

```json
{
  "type": "https://api.example.com/errors/forbidden",
  "title": "Forbidden",
  "status": 403,
  "detail": "Editing activities is locked for the current lockout window.",
  "instance": "/locks",
  "correlationId": "abc-123",
  "reason": "time_lockout"
}
```

Activity mutations (`PATCH /activities/:id`, etc.) return the same `403` / `reason: "time_lockout"` during the lockout window for users without bypass permission.

Users with `activities.bypass_recurring_lockout` (granted to Admin and System Admin by default) may acquire locks and edit during the window.

---

### Get Activity Lock Status

**GET** `/locks/activity/:activityId`

**Response:** `200 OK`

```json
{
  "locked": true,
  "isOwnLock": false,
  "lockId": 12,
  "lockedBy": {
    "userId": 3,
    "username": "Jane Editor",
    "acquiredAt": "2026-08-04T20:00:00.000Z",
    "expiresAt": "2026-08-04T20:05:00.000Z",
    "idleExpiresAt": "2026-08-04T20:30:00.000Z"
  }
}
```

---

## Error Responses

### 400 Bad Request

Validation failed or invalid request data.

```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "errors": [
    {
      "field": "title",
      "message": "Title is required"
    }
  ]
}
```

### 404 Not Found

Resource not found.

```json
{
  "statusCode": 404,
  "message": "Activity with id 999 not found"
}
```

### 500 Internal Server Error

Server error occurred.

```json
{
  "statusCode": 500,
  "message": "Internal server error"
}
```

---

## Notes

- **Authentication:** Endpoints that create, update, or delete resources require a valid JWT (cookie or `Authorization: Bearer`). The **authenticated user** is used for audit fields and activity history.
- **Rate Limiting:** A single global rate-limit interceptor is active:
  - **General endpoints**: 100 requests/minute per IP by default (`RATE_LIMIT_MAX`).
  - **Sensitive auth endpoints** (`/auth/login`, `/auth/check-email`, `/auth/set-password`, `/auth/verify-reset-code`, `/auth/change-password`): 5 requests/minute per IP by default (`RATE_LIMIT_AUTH_MAX`).
  - **Azure OIDC endpoints** (`/auth/azure`, `/auth/azure/callback`): 20 requests per 15 minutes per IP by default (`RATE_LIMIT_AZURE_MAX`, `RATE_LIMIT_AZURE_WINDOW_MS`).
  - **Storage backend**: Configurable via `RATE_LIMIT_STORE` (default: `memory`, set to `redis` for multi-replica consistency).
  - **429 Response**: When rate limit is exceeded:
    ```json
    {
      "statusCode": 429,
      "message": "Rate limit exceeded. Please try again later.",
      "retryAfter": <seconds_until_reset>
    }
    ```
- **CORS:** Enabled for development. Configure allowed origins for production.
- **Audit Fields:** Activities store two last-updated pairs. **Operational** (`lastUpdatedBy`, `lastUpdatedDateTime`) always updates on in-scope writes and drives optimistic concurrency. **Public** (`publicLastUpdatedBy`, `publicLastUpdatedDateTime`) is the user-visible “last updated” for table sort, reports, and stale reminders; it is bumped on most writes unless the caller has `activities.publicLastUpdated.defer` and does not set `renewPublicLastUpdated: true` on PATCH. **List** and report bulk payloads include both pairs. **Detail** responses always include public fields; operational fields are also included when the caller may edit the activity. Soft delete, restore, delete-requested, and create force both. Bulk updates, history notes, shared-with removal, user transfer, display-id cascade, and scheduled auto-complete jobs bump operational only. Junction updates (categories, tags, themes, shared-with PUT) bump both for non-defer callers and operational only for defer holders. Manual complete/review via PATCH uses the same defer/renew rules as other saves; the background completion job does not bump public. Activity history records the user ID for each change.
  - **Timestamp write contexts (server-internal):** Defer-aware — activity PATCH and junction PUT. Lifecycle — create, soft delete, restore, delete-requested (always bump public). Operational only — bulk PATCH, history notes, shared-with DELETE, comms transfer (lead team change), display-id cascade, system jobs. All paths resolve through `resolveBumpPublicLastUpdated` in `@corpcal/shared`.
- **Display ID:** Auto-generated as `<MINISTRY_ABBREV>-<6_DIGIT_ID>` (e.g., `MIN-000006`).
- **Reports:** Report datasets include activities the user can view that match the report date window and filters. Look Ahead reports require an assigned Look Ahead section (`lookAheadSection` not null).
- **isConfidential:** Activity-level boolean property. When true, drives sensitivity badges and editorial placeholder copy in Corporate Look Ahead print; it does not remove the activity from report data.
- **commsContacts:** Array of comms contacts for the activity. Each contact has:
  - `userId`: The ID of the user
  - `isLead`: Boolean indicating if this is the lead contact (exactly one must be true)
  - In responses, also includes `name`: The display name of the user
