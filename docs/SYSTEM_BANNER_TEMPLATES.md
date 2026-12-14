# System banner saved templates (spec)

Global, system-scoped library of up to **10** named banner configurations. Templates speed up reuse of message, styling, actions, and dismissal — without changing what is **live** until an admin saves the main banner. **Schedule** (start/end) stays on the live banner form only.

**Related:** System banner v2 ([`banner_settings`](../packages/database/src/schema/bannerSettings.ts), [`banner.schema.ts`](../packages/shared/src/schemas/banner.schema.ts), [`BannerSettingsAdmin`](../calendar-ui/src/components/admin/BannerSettingsAdmin.tsx)).

**Permission:** Same as live banner admin — `settings.manage.system_banner` (System Admin only today).

---

## Goals

| Goal   | Detail                                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------- |
| Reuse  | Admins store commonly used banner setups under a short name                                             |
| Cap    | At most **10** templates globally (not per user)                                                        |
| Safety | Loading a template only updates the **editor**; **Save banner** still required to change the live strip |
| Parity | Template payload validates with the same rules as live banner content (Zod shared with minor omissions) |

## Non-goals

- Per-user or per-team template libraries
- Version history or audit trail beyond `createdBy` / `lastUpdatedBy`
- Auto-publishing on load
- Storing `isActive` or schedule in templates (activation and start/end stay on live banner only)
- WebSocket/events when templates change (live banner unchanged until PATCH settings)

---

## Data model

### New table: `system_banner_templates`

Drizzle module: `packages/database/src/schema/systemBannerTemplates.ts`.

| Column                    | Type                 | Notes                                   |
| ------------------------- | -------------------- | --------------------------------------- |
| `id`                      | serial PK            |                                         |
| `name`                    | varchar(80) NOT NULL | Unique globally; trim; display in admin |
| `bodyRichText`            | text NOT NULL        | TipTap JSON                             |
| `appearancePreset`        | varchar(32) NOT NULL | Same enum as live banner                |
| `icon`                    | varchar(32) NOT NULL |                                         |
| `customBackgroundColor`   | varchar(20) NULL     | Only when preset = `custom`             |
| `primaryActionLabel`      | varchar(32) NULL     | Flattened like `banner_settings`        |
| `primaryActionHref`       | text NULL            |                                         |
| `primaryActionLinkKind`   | varchar(16) NULL     | `internal` \| `external`                |
| `secondaryActionLabel`    | varchar(32) NULL     |                                         |
| `secondaryActionHref`     | text NULL            |                                         |
| `secondaryActionLinkKind` | varchar(16) NULL     |                                         |
| `isDismissible`           | boolean NOT NULL     | Dismissal is persistent (browser)       |
| `createdDateTime`         | timestamptz NOT NULL |                                         |
| `createdBy`               | int FK → users       | Who created template                    |
| `lastUpdatedDateTime`     | timestamptz NOT NULL |                                         |
| `lastUpdatedBy`           | int FK → users       |                                         |

**Omitted from templates (by design):**

- `isActive` — only on live `banner_settings`
- Schedule (`scheduleKind`, dates, daily times) — live banner only; loading a template does not change schedule or `isActive` in the editor
- Resolved `backgroundColor` / `textColor` on read — compute via `resolveBannerAppearance()` like live banner (or store snapshot on write for list preview; recommend **compute on read** to avoid drift if presets change)

**Uniqueness:** `UNIQUE (name)` after normalization (case-insensitive uniqueness recommended at application layer: compare `trim().toLowerCase()`).

**Cap enforcement:** Before `INSERT`, `SELECT COUNT(*)` from `system_banner_templates`; reject with **409 Conflict** if count ≥ `SYSTEM_BANNER_TEMPLATE_MAX_COUNT` (10).

---

## Shared types (Zod)

Add to `packages/shared/src/schemas/banner.schema.ts` (or `banner-template.schema.ts` re-exported from schemas):

### `bannerTemplateContentSchema`

Same fields as `upsertBannerSettingsRequestSchema` **except** `isActive` and schedule:

- `bodyRichText`, `appearancePreset`, `icon`, `customBackgroundColor` (text colour is derived from background on read)
- `primaryAction`, `secondaryAction`
- `isDismissible`

Reuse existing `refineBannerAppearance` and `refineBannerAction` (no schedule `superRefine` on templates).

### `systemBannerTemplateSchema` (response)

- `id`, `name`
- All content fields (actions as nested objects like `BannerSettings`)
- `createdDateTime`, `lastUpdatedDateTime`
- Optional: `createdByDisplayName` for admin list (join users) — nice-to-have

### Requests

| Schema                                    | Purpose                                                                                                                     |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `createSystemBannerTemplateRequestSchema` | `{ name, ...bannerTemplateContent }`                                                                                        |
| `updateSystemBannerTemplateRequestSchema` | `{ name?, ...bannerTemplateContent }` partial or full replace — **recommend full replace** of content fields for simplicity |

### Constants

```ts
export const SYSTEM_BANNER_TEMPLATE_MAX_COUNT = 10;
export const SYSTEM_BANNER_TEMPLATE_NAME_MAX_LENGTH = 80;
```

---

## API (`calendar-service`)

Namespace under existing banner controller or `BannerTemplatesController` with prefix `/banner/templates`.

All endpoints: `@RequirePermission(PERMISSIONS.SETTINGS.MANAGE_SYSTEM_BANNER)`.

| Method   | Path                    | Description                                          |
| -------- | ----------------------- | ---------------------------------------------------- |
| `GET`    | `/banner/templates`     | List all templates (0–10), ordered by `name` asc     |
| `GET`    | `/banner/templates/:id` | Single template (404 if missing)                     |
| `POST`   | `/banner/templates`     | Create; **409** if at cap; **409** if name duplicate |
| `PATCH`  | `/banner/templates/:id` | Update name and/or content                           |
| `DELETE` | `/banner/templates/:id` | Hard delete                                          |

**Create body from current editor:** Client sends explicit payload (same shape as template content + `name`), not “copy from live row” server-side — keeps API dumb and testable.

**Optional convenience (phase 2):** `POST /banner/templates/from-live` with `{ name }` reads latest `banner_settings` and saves — defer unless requested.

No changes to `GET /banner` or `PATCH /banner/settings` for templates.

Document in [`calendar-service/API.md`](../calendar-service/API.md).

---

## Service layer

`BannerTemplateService` (or methods on `BannerService`):

- `listTemplates()`, `getTemplate(id)`, `createTemplate(body, userId)`, `updateTemplate(id, body, userId)`, `deleteTemplate(id)`
- Map flat DB columns ↔ nested `primaryAction` / `secondaryAction`
- On create: count check + unique name check
- On update: unique name if `name` changes

---

## UI (`BannerSettingsAdmin`)

Placement: section **Saved templates** above or below the main form (collapsed by default if empty).

### List (0–10)

- Table or card list: **name**, optional one-line plain-text preview from `bodyRichText`, preset label
- Actions per row: **Load**, **Edit**, **Delete** (delete confirm dialog)
- Footer: **Save as template…** (disabled when count = 10)

### Save current as template

1. Dialog: **Name** (required, max 80)
2. On submit: `POST /banner/templates` with `name` + current **form state** for template fields only (message, appearance, CTAs, dismissal — **exclude** `isActive` and schedule fields; not necessarily same as last saved live banner)
3. Toast success; refresh list

### Load

1. User clicks **Load** on a template
2. If form has unsaved changes: confirm discard
3. Map template → `BannerFormData` for stored fields only; **leave** schedule fields and `isActive` unchanged in the form
4. **Do not** call `PATCH /banner/settings` or toggle `isActive`
5. Toast: “Template loaded. Save banner to apply.”

### Edit template

- Dialog or inline drawer reusing same fields as main form (subset): message, appearance, icons, CTAs, dismissal — **no Active toggle, no schedule**
- `PATCH /banner/templates/:id`

### Active banner

- **Banner active** checkbox remains only on the main form / live settings path

---

## Admin UX details

| Topic                                         | Decision                                                   |
| --------------------------------------------- | ---------------------------------------------------------- |
| Template includes dismissal                   | **Yes**                                                    |
| Template includes schedule                    | **No** — live banner only                                  |
| Load behavior                                 | **Form only**; Save banner publishes                       |
| `isActive` in template                        | **No**                                                     |
| Max templates                                 | **10** global                                              |
| Searchable internal routes in template editor | Same catalog as live banner                                |
| Custom preset in template                     | Allowed when saver is system admin; stored in template row |

---

## Migration

**Migration name:** `YYYYMMDD_system_banner_templates`

**User steps:** `db:generate`, review SQL, `db:migrate`. No seed templates required.

---

## Testing

| Layer | Cases                                                              |
| ----- | ------------------------------------------------------------------ |
| Zod   | Valid template; rejects invalid body/actions                       |
| API   | Cap at 10; duplicate name; CRUD permissions 403 without permission |
| UI    | Load does not save; cap disables create; edit updates list         |

---

## Implementation order

1. Drizzle table + shared Zod schemas + constants
2. Service + controller + API.md
3. `bannerApi.ts` client helpers
4. `BannerSettingsAdmin` templates section + dialogs
5. Tests

---

## Open items (defaults if not changed)

| Item                                      | Default                                                  |
| ----------------------------------------- | -------------------------------------------------------- |
| Case-insensitive template names           | **Yes** — “Maintenance” and “maintenance” conflict       |
| Delete template while form loaded from it | Allowed; form unchanged until user edits                 |
| List sort                                 | Name A–Z                                                 |
| `createdBy` in list UI                    | Show “Last updated …” only in v1; optional creator in v2 |

No further product decisions required to start implementation unless you want **from-live** shortcut API or **duplicate template** action (clone with “(copy)” name).
