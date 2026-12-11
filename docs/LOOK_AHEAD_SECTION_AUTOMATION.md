# Look Ahead section automation (legacy vs CorpCal)

This document compares how the **Look Ahead (LA) section** on the activity form was chosen in **legacy Hub** (`Activity.aspx`, client-side `InferLASection()`) with **CorpCal** (shared rules, form hook, and API write path). Use it when validating migrations, explaining UX to editors, or changing rules.

## Where the behaviour lives in CorpCal

| Layer                                          | Location                                                                                                                                                                                                                                |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule precedence (single source of truth)       | [`packages/shared/src/look-ahead/look-ahead-section-rules.ts`](../packages/shared/src/look-ahead/look-ahead-section-rules.ts)                                                                                                           |
| Persisted merge (automatic vs manual override) | [`packages/shared/src/look-ahead/merge-look-ahead-section-persistence.ts`](../packages/shared/src/look-ahead/merge-look-ahead-section-persistence.ts)                                                                                   |
| Form-side automation + undo toast              | [`calendar-ui/src/hooks/useAutomaticLookAheadSection.ts`](../calendar-ui/src/hooks/useAutomaticLookAheadSection.ts)                                                                                                                     |
| API create/update                              | [`calendar-service/src/look-ahead/look-ahead-section-automation.ts`](../calendar-service/src/look-ahead/look-ahead-section-automation.ts), [`activities.service.ts`](../calendar-service/src/activities/services/activities.service.ts) |
| Category → default section (when confirmed)    | `categories.look_ahead_section` (seeded in [`packages/database/config-data/0001_lookup_status.sql`](../packages/database/config-data/0001_lookup_status.sql))                                                                           |
| Report bucketing (incl. long-term)             | [`calendar-service/src/reports/partition-activities-into-report-sections.ts`](../calendar-service/src/reports/partition-activities-into-report-sections.ts)                                                                             |
| Legacy `HqSection` import                      | [`packages/shared/src/look-ahead/map-legacy-hq-section.ts`](../packages/shared/src/look-ahead/map-legacy-hq-section.ts)                                                                                                                 |

Legacy reference: `gcpe-hub/Hub.Legacy/Gcpe.Hub.Legacy.Website/Calendar/Activity.aspx` (`InferLASection`, `SetLASection`).

## CorpCal rule model (when not manually overridden)

Automation runs when `lookAheadSectionIsManual` is `false`. Precedence:

1. **Confidential** — automation **pauses**: keep the current primary section unchanged (same intent as legacy “avoid unassigning” when Confidential is on).
2. **Issue** — primary section → **Issues**, unless the activity’s category maps to **Events** (`categories.look_ahead_section = 'events'`).
3. **Category** — if **date status** is **Confirmed**, set primary section from `categories.look_ahead_section`.
4. **Default** — **None** (`lookAheadSection` null).

Manual override: user picks a section that differs from the automatic value → `lookAheadSectionIsManual = true`. Picking the automatic value again clears the flag. The form offers **Use default section** and an **Undo** toast when automation changes the section after hydration.

**Server:** the same merge runs on create/update even when the client cannot see the Look Ahead fields (field-level scope), so category / Issue / Confidential / date status changes still update the stored section when not manual.

## Legacy rule model (summary)

Legacy used a single integer `HqSection` (primary section 1–4) plus a **sign bit** for “Long Term Outlook” (negative value). Automation in `InferLASection()` roughly did:

- Special **locked** paths for **Awareness** category and **CITENG** ministry → dedicated report labels (Awareness Dates / Consultations and Dialogues), hiding normal section radios.
- If not Confidential: **Issue** (with exceptions for event-type category names) → Issues; else **Issues note** comms material when date not confirmed → Issues; else if **date confirmed** OR **duration &lt; 2 days** → default **In the news**, overridden to **Events** for specific category names.
- If Confidential and a section was already selected, **do not** change section.
- **Long term:** checkbox; stored as negative `HqSection`. Report logic could also route by **start date &gt; ~60 days** from report from-date into Long Term Outlook (even without the flag in some paths).

Triggers in legacy included category, Issue, Confidential, date confirmed, comms materials, start/end date changes, and some org fields.

## Behavioural differences

| Topic                                              | Legacy                                                                                                                          | CorpCal                                                                                                                                                               |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Section storage**                                | One `HqSection` int; long-term = negative sign on same field                                                                    | Primary `lookAheadSection` string (`events`, `issues`, `news`, `awareness`, or null); **`isLongTermOutlook`** boolean separately                                      |
| **Long-term in reports**                           | Subreport + date/outlook rules; `IsForLongTermOutlook` on sign bit; date-only routing in `BelongsToAwarenessConsultationReport` | Section filter `longTermOutlook: true`; activity must have **flag** and `startDate > reportWindowStart + 60 days`; not by date alone                                  |
| **Long-term vs primary**                           | Coupled in one integer                                                                                                          | Orthogonal: e.g. Events + long-term flag; when in long-term window, activity appears in **Long-term** report section, not duplicated in Events (see partition helper) |
| **Awareness + long-term**                          | Awareness category wins before long-term date routing                                                                           | Awareness stays in **Awareness** report section even if long-term flag and far start date                                                                             |
| **Category → section**                             | Hardcoded category **display names** in JavaScript                                                                              | **`categories.look_ahead_section`** lookup data (admin-visible mapping)                                                                                               |
| **Category rule gate**                             | Confirmed **or** end within **2 days** of start (`CalculateMaxEndDate(2)`)                                                      | **Confirmed only** (no short-duration shortcut)                                                                                                                       |
| **Issue vs Events categories**                     | Issue ignored for named event/release/speech categories                                                                         | Issue ignored when category maps to **`events`** (same categories via seed)                                                                                           |
| **Issues note comms material**                     | Unconfirmed + material id 61 → Issues                                                                                           | **Not implemented**                                                                                                                                                   |
| **Consultations / CITENG**                         | Forced “Consultations and Dialogues” section                                                                                    | **No Consultations section** in CorpCal LA family                                                                                                                     |
| **Awareness category UX**                          | Section radios hidden; locked label                                                                                             | Normal section list; user can **override** (manual flag)                                                                                                              |
| **Confidential**                                   | Pauses changes if section already set                                                                                           | Same: **keeps current section** while Confidential                                                                                                                    |
| **Override tracking**                              | Inferred at load (gold column if stored ≠ inferred); not stored                                                                 | **`lookAheadSectionIsManual`** persisted; UI highlight + reset link                                                                                                   |
| **Automation triggers**                            | Includes start/end date, comms materials                                                                                        | **Confidential, Issue, category, date status** (not date range length / comms materials)                                                                              |
| **Executive summary when Confidential + override** | Validator required LA comments                                                                                                  | **Not enforced** in CorpCal (optional product follow-up)                                                                                                              |
| **Undo / feedback**                                | Gold column background                                                                                                          | Toast with **Undo** (sets manual override) when automatic change after hydration                                                                                      |
| **Allowlist**                                      | Fixed enum in UI                                                                                                                | Keys from **report config** `filter.lookAheadSection`; **`longTerm`** is not a valid stored primary key                                                               |

## Category mapping (CorpCal seed)

CorpCal aligns names with legacy groupings via `categories.look_ahead_section`:

| Mapped section | Category `name` values (seed)                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------ |
| `events`       | `event`, `release`, `speech`, `hq placeholder`                                                         |
| `awareness`    | `awareness`                                                                                            |
| `news`         | `fyi`, `conference`, `social media`, `tv radio`, `igrs event`, `half-masting`, `national day`, `visit` |

Legacy “In the news” default for confirmed non-event categories matches applying the category mapping when confirmed; legacy’s extra “unconfirmed but &lt; 2 days → In the news” path does **not** exist in CorpCal.

## Data migration notes

- Rows with `look_ahead_section = 'longTerm'` should move to `is_long_term_outlook = true` and a recomputed primary section.
- Legacy `HqSection`: `abs(n)` → primary key; `n < 0` → `is_long_term_outlook = true` (see `mapLegacyHqSection`).
- `look_ahead_section_is_manual` can be backfilled where stored section ≠ `resolveAutomaticLookAheadSection(...)` for existing activities.

## Related docs

- Report section config and inclusion: [`docs/REPORTS_IMPLEMENTATION.md`](REPORTS_IMPLEMENTATION.md), [`packages/database/src/schema/docs/SCHEMA_USAGE.md`](../packages/database/src/schema/docs/SCHEMA_USAGE.md)
- Schema mapping for `HqSection`: [`packages/database/src/schema/docs/SCHEMA_MAPPING.md`](../packages/database/src/schema/docs/SCHEMA_MAPPING.md)
- Form field updates pattern: [`calendar-ui/docs/ACTIVITY_FORM_FIELD_UPDATES.md`](../calendar-ui/docs/ACTIVITY_FORM_FIELD_UPDATES.md)
- Toast pattern for automatic LA changes: [`calendar-ui/docs/Toasts.md`](../calendar-ui/docs/Toasts.md)
