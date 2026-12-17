# Legacy Calendar migration: SQL Server to PostgreSQL staging

Migration scope: Only active legacy Calendar activities with a StartDateTime of January 1, 2025 or later are converted into editable Marzipan activities, regardless of confirmation status. Earlier activities are migrated separately as read-only legacy entities by another developer. Inactive activities remain in staging but are excluded from editable conversion.

Order Script Purpose
1 001_create_migration_tables.sql Create staging and mapping tables
2 import_legacy_activities.ps1 Stage legacy activities, users, logs, and activity-category relationships
3 002_populate_mappings.sql Populate status, ministry, and category mappings
4 003_import_legacy_users.sql Create inactive Marzipan users
5 004_transform_legacy_activities.sql Validate transformations
6 005_insert_test_activity.sql Test activity conversion
7 006_import_legacy_history.sql Convert historical logs
8 007_create_migration_history.sql Create migration history entries
9 008_import_activity_categories.sql Attach categories to migrated activit

## Purpose and scope

This documents the working **direct PowerShell/ODBC transfer**, staging and mappings, inactive legacy user import, one committed test activity, and the verified targeted historical-log import for that activity. The scripts now support bulk history staging and conversion, but bulk history migration and the bulk activity and relationship migrations have **not** been run. Historical activities before 2025 are handled separately as a read-only archive.

- Source: SQL Server database `Gcpe.Hub`, table `[calendar].[Activity]`.
- Activity staging scope: activities with `StartDateTime >= 2025-01-01`, including inactive and unconfirmed records. History staging/conversion is limited to active activities, both confirmed and unconfirmed, excluding QA IDs 128246 and 128251.
- Destination: PostgreSQL `migration.legacy_activities`.
- Migration tables for a later import into editable activities: `migration.activity_id_map`, `migration.activity_status_map`, and `migration.ministry_team_map`.
- The confirmed staging import contains **8,717** activities (not a 50-per-year sample). The current planned conversion scope excludes two explicitly identified QA IDs, subject to further review.
- All connection details below are placeholders. Do not commit credentials or environment-specific server names.

## Files

- Repository SQL: [`0023_20261208_create_migration_tables.sql`](../migrations/0023_20261208_create_migration_tables.sql).
- Create `export_legacy_activities.sql` and `import_legacy_activities.ps1` together as described below.

## 1. Prerequisites

On the Windows machine running PowerShell:

1. Network access to both databases.
2. A SQL Server ODBC driver and a PostgreSQL Unicode ODBC driver with the same bitness as PowerShell.
3. Read access to SQL Server `Gcpe.Hub`; permission to create/write staging tables in the local PostgreSQL database.
4. PowerShell and a code editor such as VS Code.

Check drivers and process architecture:

```powershell
Get-OdbcDriver | Select-Object Name, Platform
[Environment]::Is64BitProcess
```

In the tested environment, the driver names were **`ODBC Driver 17 for SQL Server`** and **`PostgreSQL ODBC Driver(UNICODE)`**. Use the exact names reported on each machine; the sample script checks for them. SQL Server ODBC Driver 18 was not installed.

In pgAdmin, identify the actual database name using:

```sql
SELECT current_database();
```

The pgAdmin server label (for example, `PostgreSQL 17`) is **not** necessarily a database name. Use the server's actual host, port, database, and username in the PowerShell configuration.

## 2. Create PostgreSQL migration tables

Run [`0023_20261208_create_migration_tables.sql`](../migrations/0023_20261208_create_migration_tables.sql) in the target database using pgAdmin's Query Tool or your SQL migration runner. The application schema must already contain `public.activities`, `public.activity_statuses`, and `public.teams`, which the mapping tables reference.

The script creates `migration.legacy_activities` for staging and the `migration.activity_id_map`, `migration.activity_status_map`, and `migration.ministry_team_map` tables for a later import into active application records. It creates infrastructure only; it does not import activities or alter existing application records.

**For an already-created staging table**, `CREATE TABLE IF NOT EXISTS` does not add missing columns. We encountered missing `potential_dates` and added `contact_ministry_name` for the ministry display value. Run these safe amendments if necessary:

```sql
ALTER TABLE migration.legacy_activities
    ADD COLUMN IF NOT EXISTS potential_dates text;
ALTER TABLE migration.legacy_activities
    ADD COLUMN IF NOT EXISTS contact_ministry_name text;
```

Check the actual columns:

```sql
SELECT ordinal_position, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'migration'
  AND table_name = 'legacy_activities'
ORDER BY ordinal_position;
```

The mapping tables support a tested conversion: one activity has been inserted into `public.activities`, and its ID crosswalk and labelled migration history were created. A targeted end-to-end legacy history import for that activity is also verified; full activity and relationship conversion remains pending.

## 3. Save the SQL Server extraction query

Save as `export_legacy_activities.sql`. **Do not include `GO`**: that is an SSMS batch separator, not SQL understood by an ODBC command. The connection string already chooses the database, so omit `USE` as well.

This version exports **all** records from 2025 onward, which matches the successful large staging run. To test 50 per year instead, see the optional query change below.

```sql
SELECT
      a.[Id] AS legacy_id
    , a.[StartDateTime] AS start_date_time
    , a.[EndDateTime] AS end_date_time
    , a.[PotentialDates] AS potential_dates
    , a.[Title] AS title
    , a.[Details] AS details
    , a.[Schedule] AS schedule
    , a.[Significance] AS significance
    , a.[Strategy] AS strategy
    , a.[Comments] AS comments
    , a.[HqComments] AS hq_comments
    , a.[LeadOrganization] AS lead_organization
    , a.[Venue] AS venue
    , a.[Translations] AS translations
    , a.[StatusId] AS status_id
    , a.[HqStatusId] AS hq_status_id
    , a.[HqSection] AS hq_section
    , a.[NRDistributionId] AS nr_distribution_id
    , a.[PremierRequestedId] AS premier_requested_id
    , a.[ContactMinistryId] AS contact_ministry_id
    , m.[DisplayName] AS contact_ministry_name
    , a.[GovernmentRepresentativeId] AS government_representative_id
    , a.[CommunicationContactId] AS communication_contact_id
    , a.[EventPlannerId] AS event_planner_id
    , a.[VideographerId] AS videographer_id
    , a.[CityId] AS city_id
    , a.[OtherCity] AS other_city
    , a.[IsActive] AS is_active
    , a.[IsConfirmed] AS is_confirmed
    , a.[IsIssue] AS is_issue
    , a.[IsAllDay] AS is_all_day
    , a.[IsAtLegislature] AS is_at_legislature
    , a.[IsConfidential] AS is_confidential
    , a.[IsCrossGovernment] AS is_cross_government
    , a.[IsMilestone] AS is_milestone
    , a.[NRDateTime] AS nr_date_time
    , a.[CreatedDateTime] AS created_date_time
    , a.[CreatedBy] AS created_by
    , a.[LastUpdatedDateTime] AS last_updated_date_time
    , a.[LastUpdatedBy] AS last_updated_by
    , a.[RowGuid] AS legacy_row_guid
FROM [calendar].[Activity] a
LEFT JOIN [dbo].[Ministry] m
    ON m.[Id] = a.[ContactMinistryId]
WHERE a.[StartDateTime] >= '2025-01-01'
ORDER BY a.[StartDateTime], a.[Id];
```

The `LEFT JOIN` retains activities without a matching ministry. Both the original ministry GUID and its readable `DisplayName` are exported. **Do not replace database NULLs with the strings `NULL` or `\N`**; the direct ODBC transfer handles typed NULL values without CSV conversions.

### Optional: restrict the export to 50 records per year

To sample instead of importing all 2025+ records, replace the final `FROM`/`WHERE` portion of the query above with the following and add the CTE before the `SELECT`:

```sql
;WITH RankedActivities AS (
    SELECT a.Id,
           ROW_NUMBER() OVER (
               PARTITION BY YEAR(a.StartDateTime)
               ORDER BY a.StartDateTime, a.Id
           ) AS RowNum
    FROM [calendar].[Activity] a
    WHERE a.StartDateTime >= '2025-01-01'
)
```

Replace the original `FROM ... ORDER BY` tail with:

```sql
FROM [calendar].[Activity] a
JOIN RankedActivities ra ON ra.Id = a.Id
LEFT JOIN [dbo].[Ministry] m ON m.Id = a.ContactMinistryId
WHERE ra.RowNum <= 50
ORDER BY a.StartDateTime, a.Id;
```

The CTE goes immediately before `SELECT`; keep the entire existing select list unchanged. This picks the earliest 50 per year by date and ID, not a random sample.

## 4. Create the PowerShell transfer script

Save as `import_legacy_activities.ps1` alongside the SQL file. This version uses the same ODBC approach that succeeded, but corrects the **broken NULL-handling snippet** from the earlier draft. It uses parameterized inserts, preserves native values, and rolls back on failure.

It prompts for the PostgreSQL password; do not hardcode or log it. SQL Server authentication here assumes Windows integrated authentication. Set host, port, database, and username using environment variables before running.

```powershell
$ErrorActionPreference = 'Stop'

# Configure via environment variables, not committed secrets.
$SqlServer = $env:LEGACY_SQL_SERVER
$SqlDatabase = 'Gcpe.Hub'
$PgHostName = $env:MIGRATION_PG_HOST
$PgPort = if ($env:MIGRATION_PG_PORT) { $env:MIGRATION_PG_PORT } else { '5432' }
$PgDatabase = $env:MIGRATION_PG_DATABASE
$PgUsername = $env:MIGRATION_PG_USER
$SqlQueryFile = Join-Path $PSScriptRoot 'export_legacy_activities.sql'

foreach ($setting in @('LEGACY_SQL_SERVER', 'MIGRATION_PG_HOST',
                      'MIGRATION_PG_DATABASE', 'MIGRATION_PG_USER')) {
    if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($setting))) {
        throw "Missing environment variable: $setting"
    }
}
if (-not (Test-Path -LiteralPath $SqlQueryFile)) {
    throw "Missing SQL file: $SqlQueryFile"
}

$SqlDriver = 'ODBC Driver 17 for SQL Server'
$PgDriver = 'PostgreSQL ODBC Driver(UNICODE)'
$installed = @(Get-OdbcDriver | Where-Object {
    $_.Platform -eq $(if ([Environment]::Is64BitProcess) { '64-bit' } else { '32-bit' })
} | Select-Object -ExpandProperty Name)
foreach ($driver in @($SqlDriver, $PgDriver)) {
    if ($driver -notin $installed) { throw "ODBC driver not found: $driver" }
}

$SqlConnectionString = "Driver={$SqlDriver};Server=$SqlServer;Database=$SqlDatabase;Trusted_Connection=Yes;Encrypt=Yes;TrustServerCertificate=Yes;"
# TrustServerCertificate=Yes is a development-only exception. Configure trusted TLS for production.
$securePassword = Read-Host 'PostgreSQL password' -AsSecureString
$credential = [System.Net.NetworkCredential]::new($PgUsername, $securePassword)
$PgConnectionString = "Driver={$PgDriver};Server=$PgHostName;Port=$PgPort;Database=$PgDatabase;Uid=$PgUsername;Pwd=$($credential.Password);"

$Columns = @(
    'legacy_id', 'start_date_time', 'end_date_time', 'potential_dates',
    'title', 'details', 'schedule', 'significance', 'strategy', 'comments',
    'hq_comments', 'lead_organization', 'venue', 'translations',
    'status_id', 'hq_status_id', 'hq_section', 'nr_distribution_id',
    'premier_requested_id', 'contact_ministry_id', 'contact_ministry_name',
    'government_representative_id', 'communication_contact_id',
    'event_planner_id', 'videographer_id', 'city_id', 'other_city',
    'is_active', 'is_confirmed', 'is_issue', 'is_all_day',
    'is_at_legislature', 'is_confidential', 'is_cross_government',
    'is_milestone', 'nr_date_time', 'created_date_time', 'created_by',
    'last_updated_date_time', 'last_updated_by', 'legacy_row_guid'
)
$IntegerColumns = @('legacy_id', 'status_id', 'hq_status_id', 'hq_section',
    'nr_distribution_id', 'premier_requested_id', 'government_representative_id',
    'communication_contact_id', 'event_planner_id', 'videographer_id',
    'city_id', 'created_by', 'last_updated_by')
$BooleanColumns = @('is_active', 'is_confirmed', 'is_issue', 'is_all_day',
    'is_at_legislature', 'is_confidential', 'is_cross_government', 'is_milestone')
$DateColumns = @('start_date_time', 'end_date_time', 'nr_date_time',
    'created_date_time', 'last_updated_date_time')
$GuidColumns = @('contact_ministry_id', 'legacy_row_guid')

$sqlConnection = [System.Data.Odbc.OdbcConnection]::new($SqlConnectionString)
$pgConnection = [System.Data.Odbc.OdbcConnection]::new($PgConnectionString)
$reader = $null
$transaction = $null
$sqlCommand = $null
$pgCommand = $null
try {
    Write-Host 'Connecting to SQL Server...'
    $sqlConnection.Open()
    Write-Host 'Connecting to PostgreSQL...'
    $pgConnection.Open()

    $sqlCommand = $sqlConnection.CreateCommand()
    $sqlCommand.CommandText = Get-Content -LiteralPath $SqlQueryFile -Raw
    $sqlCommand.CommandTimeout = 300
    $reader = $sqlCommand.ExecuteReader()
    foreach ($column in $Columns) { [void]$reader.GetOrdinal($column) }

    $columnList = ($Columns | ForEach-Object { '"' + $_ + '"' }) -join ', '
    $placeholders = ($Columns | ForEach-Object { '?' }) -join ', '
    $insertSql = "INSERT INTO migration.legacy_activities ($columnList) VALUES ($placeholders) ON CONFLICT (legacy_id) DO NOTHING;"

    $transaction = $pgConnection.BeginTransaction()
    $pgCommand = $pgConnection.CreateCommand()
    $pgCommand.Transaction = $transaction
    $pgCommand.CommandText = $insertSql
    $pgCommand.CommandTimeout = 300

    foreach ($column in $Columns) {
        $type = [System.Data.Odbc.OdbcType]::NVarChar
        if ($column -in $IntegerColumns) { $type = [System.Data.Odbc.OdbcType]::Int }
        elseif ($column -in $BooleanColumns) { $type = [System.Data.Odbc.OdbcType]::VarChar }
        elseif ($column -in $DateColumns) { $type = [System.Data.Odbc.OdbcType]::DateTime }
        elseif ($column -in $GuidColumns) { $type = [System.Data.Odbc.OdbcType]::VarChar }
        $parameter = $pgCommand.Parameters.Add("@$column", $type)
        if ($column -in $GuidColumns) { $parameter.Size = 36 }
        elseif ($type -eq [System.Data.Odbc.OdbcType]::NVarChar) { $parameter.Size = -1 }
    }

    $processed = 0
    $inserted = 0
    while ($reader.Read()) {
        for ($i = 0; $i -lt $Columns.Count; $i++) {
            $column = $Columns[$i]
            $value = $reader.GetValue($reader.GetOrdinal($column))
            if ([DBNull]::Value.Equals($value)) {
                $pgCommand.Parameters[$i].Value = [DBNull]::Value
            }
            elseif ($column -in $GuidColumns) {
                $pgCommand.Parameters[$i].Value = $value.ToString()
            }
            elseif ($column -in $BooleanColumns) {
                $pgCommand.Parameters[$i].Value = $(if ([Convert]::ToBoolean($value)) { 'true' } else { 'false' })
            }
            else {
                $pgCommand.Parameters[$i].Value = $value
            }
        }
        $inserted += $pgCommand.ExecuteNonQuery()
        $processed++
        if ($processed % 500 -eq 0) { Write-Host "Processed $processed rows..." }
    }

    $transaction.Commit()
    $transaction = $null
    Write-Host "Staging transfer complete. Processed: $processed; Inserted: $inserted; Existing skipped: $($processed - $inserted)"
}
catch {
    if ($null -ne $transaction) { $transaction.Rollback() }
    throw
}
finally {
    if ($null -ne $reader) { $reader.Dispose() }
    if ($null -ne $pgCommand) { $pgCommand.Dispose() }
    if ($null -ne $sqlCommand) { $sqlCommand.Dispose() }
    $sqlConnection.Dispose()
    $pgConnection.Dispose()
}
```

**Important:** This is a documented, corrected version of the working approach, not a claim that the exact revised script has been executed in your environment. Confirm your local driver names and test against a small sample before using it in another environment. `ON CONFLICT DO NOTHING` skips previously staged IDs; it does not update changed source records.

## 5. Configure and run

In PowerShell, set non-secret connection details for the current terminal session:

```powershell
$env:LEGACY_SQL_SERVER = '<sql-server-host-or-instance>'
$env:MIGRATION_PG_HOST = '<postgres-host>'
$env:MIGRATION_PG_PORT = '<postgres-port>'
$env:MIGRATION_PG_DATABASE = '<actual-postgres-database>'
$env:MIGRATION_PG_USER = '<postgres-username>'

.\import_legacy_activities.ps1
```

The script prompts for the PostgreSQL password. It does not print the password or save it to a file. Run from any working directory as long as the `.ps1` and `.sql` files are together.

For a first run in a new environment, use the 50-per-year sample (or a smaller test) before running the full 2025+ export.

## 6. Verify in pgAdmin

```sql
-- Total and date range
SELECT COUNT(*) AS total_records,
       MIN(start_date_time) AS earliest_activity,
       MAX(start_date_time) AS latest_activity
FROM migration.legacy_activities;

-- Counts by year
SELECT EXTRACT(YEAR FROM start_date_time)::int AS activity_year,
       COUNT(*) AS record_count
FROM migration.legacy_activities
GROUP BY 1
ORDER BY 1;

-- Sample including human-readable ministry name
SELECT legacy_id, title, start_date_time,
       contact_ministry_id, contact_ministry_name,
       created_date_time, last_updated_date_time
FROM migration.legacy_activities
ORDER BY start_date_time, legacy_id
LIMIT 20;

-- Out-of-scope records (should return none)
SELECT legacy_id, start_date_time
FROM migration.legacy_activities
WHERE start_date_time < TIMESTAMP '2025-01-01';

-- Confirm no duplicate legacy IDs
SELECT legacy_id, COUNT(*)
FROM migration.legacy_activities
GROUP BY legacy_id
HAVING COUNT(*) > 1;
```

Compare counts against the SQL Server extraction. If the destination already contains records, the script's inserted count can be smaller than its processed count due to conflict-skipping.

## 7. Troubleshooting we encountered

| Error                                                | Cause                                                          | Fix                                                                     |
| ---------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------- |
| ODBC `[IM002]` on SQL Server open                    | Script requested driver 18, but only driver 17 was installed   | Use the exact installed SQL Server ODBC driver name                     |
| ODBC `[IM002]` on PostgreSQL open                    | Script requested a different PostgreSQL ODBC driver name       | Use `PostgreSQL ODBC Driver(UNICODE)` when that is the installed driver |
| Connection refused at `localhost:5432`               | Wrong host/port or server not listening there                  | Check pgAdmin server properties and test network reachability           |
| `database "PostgreSQL 17" does not exist`            | Used pgAdmin's server label as the database name               | Run `SELECT current_database();` in the correct database                |
| `export_legacy_activities.sql` not found             | SQL file absent or saved elsewhere                             | Put SQL file next to PowerShell script or adjust `$SqlQueryFile`        |
| SQL Server `Incorrect syntax near 'GO'`              | `GO` is an SSMS batch separator, not valid through ODBC        | Remove `GO` (and unnecessary `USE`) from query file                     |
| PostgreSQL `column "potential_dates" does not exist` | Actual staging schema did not match insert list                | Add missing staging columns and inspect `information_schema.columns`    |
| CSV delimiter, `NULL`, and timestamp failures        | Excel/CSV round-tripping altered or ambiguously encoded values | Avoid Excel and CSV entirely; use direct typed ODBC transfer            |

## 8. Important boundaries and next steps

- The bulk transfer stages source data. **One** activity has been inserted and edited successfully in the application; the rest remain staged.
- The PostgreSQL `public.activities` table has required status, team, user, and date/time fields that need explicit mappings.
- Preserve the legacy-to-new ID mapping in `migration.activity_id_map` when destination activities are eventually created.
- Later migration work must handle categories, initiatives, keywords, materials, shared-with ministries, news-release origins, themes, tags, and contacts through the appropriate destination relationships.
- Review application creation logic, defaults, history, and display IDs before inserting into `public.activities`.
- SQL Server `datetime` values do not encode a timezone. Agree on timezone rules before populating `timestamptz` fields in the destination.
- The script uses a development SQL Server TLS trust exception. Replace that with trusted certificate validation for production.
- The script currently uses one PostgreSQL transaction for the entire staging transfer. For larger runs, consider bounded batches and progress/error reporting.
- **Do not commit** passwords, connection strings with credentials, CSV exports, production records, or logs containing sensitive activity text to source control.

## 9. What was achieved

The direct SQL Server-to-PostgreSQL transfer succeeded with **8,717** activities staged. Boolean values were subsequently corrected and verified against the source. The first committed activity was legacy ID **117101**, now Marzipan ID **95** (`FIN-000095`), and was opened and edited successfully. All **8** historical logs for that activity were staged and converted into `public.activity_history`, then verified in the Marzipan activity history view. Broader activity, relationship, and historical-log migration remains incomplete.

---

## 10. Progress since the initial staging guide (December 2026)

### Verified state

| Component                       | Result                                                                                                                                       |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Source selection                | `StartDateTime >= '2025-01-01'`; includes inactive and unconfirmed activities                                                                |
| Staged activities               | **8,717** distinct legacy IDs                                                                                                                |
| Known QA exclusions             | **128246**, **128251** (not removed from staging)                                                                                            |
| Candidate conversion population | **8,715**, pending review of other test/duplicate-looking records                                                                            |
| Legacy users staged             | **224**, including 223 with an email address                                                                                                 |
| Imported legacy users           | Created as inactive Marzipan users with Viewer role, then crosswalked; verification reported success                                         |
| Ministry mappings               | 28 legacy names resolved to the reseeded teams; no unmapped ministries reported                                                              |
| Activity status mappings        | All staged status IDs resolved                                                                                                               |
| Test insertion                  | Legacy activity **117101** became `public.activities.id = 95`, `FIN-000095`; app view/edit test succeeded                                    |
| History                         | The migration-created event remains, and all **8** legacy logs for activity 117101 were converted into `public.activity_history`             |
| Legacy log staging and mapping  | All **8** source logs are in `migration.legacy_activity_logs`; `migration.activity_log_id_map` maps each legacy log ID to its new history ID |
| History rendering               | All 8 historical entries were verified in the Marzipan activity history view                                                                 |

Do not treat these as proof that all activities are valid or fully migrated. We have **not** completed relationship migration, review snapshots, full activity insertion, or history conversion for the broader activity population.

### Verified SQL Server BIT transfer fix

The original ODBC `Bit` parameter binding caused SQL Server `1` values to arrive as PostgreSQL `NULL`. Do **not** reuse the older `OdbcType.Bit` example. In the PowerShell parameter setup use:

```powershell
elseif ($Column -in $BooleanColumns) {
    $Type = [System.Data.Odbc.OdbcType]::VarChar
}
```

When binding a non-null boolean value use PostgreSQL-compatible text:

```powershell
elseif ($Column -in $BooleanColumns) {
    $PgCommand.Parameters[$i].Value = $(if ([Convert]::ToBoolean($Value)) { 'true' } else { 'false' })
}
```

Keep actual `DBNull` values as `[DBNull]::Value`. For the user-import stage, apply the same boolean handling to `is_active`.

**Verified result after clearing and reloading staging:**

| Field          |  True | False | NULL |
| -------------- | ----: | ----: | ---: |
| `is_active`    | 7,845 |   872 |    0 |
| `is_confirmed` | 7,583 | 1,134 |    0 |

```sql
SELECT COUNT(*) AS total,
       COUNT(*) FILTER (WHERE is_active IS TRUE) AS active_true,
       COUNT(*) FILTER (WHERE is_active IS FALSE) AS active_false,
       COUNT(*) FILTER (WHERE is_active IS NULL) AS active_null,
       COUNT(*) FILTER (WHERE is_confirmed IS TRUE) AS confirmed_true,
       COUNT(*) FILTER (WHERE is_confirmed IS FALSE) AS confirmed_false,
       COUNT(*) FILTER (WHERE is_confirmed IS NULL) AS confirmed_null
FROM migration.legacy_activities;
```

For a clean reload, first verify the crosswalk has no entries, then truncate **both** FK-linked tables together (never `CASCADE`):

```sql
SELECT COUNT(*) FROM migration.activity_id_map;
-- Only if the count is zero and there are no converted activities to preserve:
TRUNCATE TABLE migration.activity_id_map, migration.legacy_activities;
```

`ON CONFLICT (legacy_id) DO NOTHING` does not refresh existing staged values. Do not truncate after conversion without a recovery plan.

## 11. Mapping tables and rules

### Activity statuses

```sql
CREATE TABLE IF NOT EXISTS migration.activity_status_map (
    legacy_status_id integer PRIMARY KEY,
    new_status_id integer NOT NULL REFERENCES public.activity_statuses(id)
);

INSERT INTO migration.activity_status_map (legacy_status_id, new_status_id)
SELECT x.legacy_id, s.id
FROM (VALUES (1, 'changed'), (2, 'reviewed'), (7, 'new')) x(legacy_id, status_name)
JOIN public.activity_statuses s ON s.name = x.status_name
ON CONFLICT (legacy_status_id) DO UPDATE SET new_status_id = EXCLUDED.new_status_id;
```

### Ministry-to-team mappings

The team seed changed during development. **Resolve by current team `name`, not old numeric IDs.** The following 28 assignments were accepted for the current development seed; revalidate organizational changes before production use.

```sql
CREATE TABLE IF NOT EXISTS migration.ministry_team_map (
    legacy_ministry_name text PRIMARY KEY,
    new_team_id integer NOT NULL REFERENCES public.teams(id)
);

WITH mapping(legacy_name, team_name) AS (VALUES
    ('Health','HLTH Comms'),
    ('Attorney General','AG Comms'),
    ('Intergovernmental Relations Secretariat','IGRS Comms'),
    ('Finance','FIN Comms'),
    ('Education and Child Care','ECC Comms'),
    ('Indigenous Relations and Reconciliation','IRR Comms'),
    ('Public Safety and Solicitor General','PSSG Comms'),
    ('Office of the Premier','PREM'),
    ('Environment','ENV Comms'),
    ('Social Development','SDEV Comms'),
    ('Children and Family Development','CFD Comms'),
    ('Post-Secondary Education and Labour','PSEL Comms'),
    ('Citizens'' Services','CITZ Comms'),
    ('BC Coroners Service','BC Coroners'),
    ('Environmental Assessment Office','EAO'),
    ('GCPE HQ','CCHQ'),
    ('Tourism, Arts, Culture and Sport','ECON Comms'),
    ('Housing and Municipal Affairs','LOCL Comms'),
    ('Jobs and Economic Growth','ECON Comms'),
    ('Forests, Lands and Natural Resources','FOR Comms'),
    ('Energy and Climate Solutions','EMPR Comms'),
    ('Agriculture and Food [RENAME]','AGRI Comms'),
    ('Infrastructure','MOTI Comms'),
    ('Transportation and Infrastucture','MOTI Comms'),
    ('Water, Land and Resource Stewardship','WLRO Comms'),
    ('Emergency Management and Climate Readiness','ENV Comms'),
    ('Labour','PSEL Comms'),
    ('Mining and Critical Minerals','EMPR Comms')
)
INSERT INTO migration.ministry_team_map (legacy_ministry_name, new_team_id)
SELECT m.legacy_name, t.id FROM mapping m JOIN public.teams t ON t.name = m.team_name
ON CONFLICT (legacy_ministry_name) DO UPDATE SET new_team_id = EXCLUDED.new_team_id;
```

Verify mapping coverage:

```sql
SELECT a.contact_ministry_name, COUNT(*) AS activity_count
FROM migration.legacy_activities a
LEFT JOIN migration.ministry_team_map m
  ON m.legacy_ministry_name = a.contact_ministry_name
WHERE m.new_team_id IS NULL
GROUP BY a.contact_ministry_name
ORDER BY activity_count DESC;
```

### Date and time status mapping after reseeding

The **current** seeded `date_statuses` and `time_statuses` are `tbd`, `tentative`, and `confirmed`, not the previous `not_confirmed` value. The adopted migration mapping is:

- `is_confirmed = true` -> `confirmed`
- `is_confirmed = false` -> `tbd`

Resolve by lookup name:

```sql
LEFT JOIN public.date_statuses ds
  ON ds.name = CASE WHEN a.is_confirmed IS TRUE THEN 'confirmed' ELSE 'tbd' END
LEFT JOIN public.time_statuses ts
  ON ts.name = CASE WHEN a.is_confirmed IS TRUE THEN 'confirmed' ELSE 'tbd' END
```

### User staging, import, and crosswalk

The working PowerShell importer was extended to stage users referenced by 2025+ activities. Keep the user query in the same script, after the activity reader has been closed. The source query is:

```sql
WITH ReferencedUsers AS (
    SELECT CreatedBy AS UserId FROM [calendar].[Activity]
    WHERE StartDateTime >= '2025-01-01'
    UNION
    SELECT LastUpdatedBy AS UserId FROM [calendar].[Activity]
    WHERE StartDateTime >= '2025-01-01'
)
SELECT su.Id AS legacy_user_id, su.Username AS username,
       su.FullName AS full_name, su.DisplayName AS display_name,
       su.EmailAddress AS email_address, su.IsActive AS is_active
FROM [calendar].[SystemUser] su
JOIN ReferencedUsers ru ON ru.UserId = su.Id
ORDER BY su.Id;
```

PostgreSQL infrastructure:

```sql
CREATE TABLE IF NOT EXISTS migration.legacy_users (
    legacy_user_id integer PRIMARY KEY,
    username text, full_name text, display_name text,
    email_address text, is_active boolean
);
CREATE TABLE IF NOT EXISTS migration.user_map (
    legacy_user_id integer PRIMARY KEY REFERENCES migration.legacy_users(legacy_user_id),
    new_user_id integer NOT NULL REFERENCES public.users(id),
    mapping_method text NOT NULL DEFAULT 'manual', notes text
);
```

The destination uses `public.users.ad_email` and `ad_username`, not `email`/`username`. Exact email matching initially found **zero** matches against the 21 seeded users. The tech lead confirmed that unmatched legacy users should be created as **inactive** Marzipan users for audit attribution, not all replaced with the system account.

The accepted development policy:

- Resolve `Viewer` role by `public.roles.name`.
- `is_active = false`; `password_hash = NULL`; notifications disabled.
- Preserve legacy username, full name, display name and email.
- `external_id = 'legacy-calendar-user-' || legacy_user_id`.
- Preserve the crosswalk in `migration.user_map` with `mapping_method = 'legacy_import'`.
- `status` was left at its DB default `active` while `is_active = false`; **verify application authentication/deactivation semantics before non-development deployment**.

A repeatable insertion and crosswalk pattern (run after user staging; review existing identifiers and uniqueness first):

```sql
BEGIN;
WITH viewer_role AS (
  SELECT id FROM public.roles WHERE name = 'Viewer'
)
INSERT INTO public.users
  (role_id, is_active, external_id, ad_username, ad_display_name,
   ad_email, display_name, password_hash, enable_email_notification,
   is_event_planner, notes)
SELECT r.id, false, 'legacy-calendar-user-' || lu.legacy_user_id,
       lu.username, lu.full_name, lu.email_address,
       COALESCE(lu.display_name, lu.full_name, lu.username),
       NULL, false, false,
       'Imported from legacy Calendar for historical attribution.'
FROM migration.legacy_users lu CROSS JOIN viewer_role r
WHERE NOT EXISTS (SELECT 1 FROM migration.user_map m
                  WHERE m.legacy_user_id = lu.legacy_user_id)
  AND NOT EXISTS (SELECT 1 FROM public.users u
                  WHERE u.external_id = 'legacy-calendar-user-' || lu.legacy_user_id);

INSERT INTO migration.user_map (legacy_user_id, new_user_id, mapping_method)
SELECT lu.legacy_user_id, u.id, 'legacy_import'
FROM migration.legacy_users lu
JOIN public.users u ON u.external_id = 'legacy-calendar-user-' || lu.legacy_user_id
ON CONFLICT (legacy_user_id) DO UPDATE
SET new_user_id = EXCLUDED.new_user_id, mapping_method = EXCLUDED.mapping_method;
COMMIT;
```

**Caution:** The table definition shown has no unique constraint on `external_id`. `NOT EXISTS` is sufficient for ordinary sequential reruns but not concurrent imports. Add a safe uniqueness strategy before production. Do not overwrite genuine existing user mappings.

## 12. Read-only transformation and validation

The SQL file `004_transform_legacy_activities.sql` maps fields, joins status/team/user crosswalks, splits timestamps into date/time, and reports `validation_issues`. It must remain read-only until conversion policy is finalized.

Key field transformations:

```sql
COALESCE(a.details, '') AS summary,
a.start_date_time::date AS start_date,
a.start_date_time::time AS start_time,
a.end_date_time::date AS end_date,
a.end_date_time::time AS end_time
```

The two missing source summaries were identified as QA records **128246** and **128251**, which were explicitly excluded from conversion. The most recent preview returned **8,715** rows with no field-mapping issues and two missing-summary rows before the exclusion was applied. Other QA/DEV/EXAMPLE records were flagged for future review, but **no broad automatic exclusion rule was approved**. Do not use `%test%` as an exclusion rule; it also matches words like `protest`.

### Visibility policy agreed for the import

For a legacy activity with an end time before the migration time, use `global`. For an activity that has not ended, use `team` if confidential, otherwise `global`. Null end times follow the confidentiality rule. Legacy local timestamps are assumed to be in `America/Vancouver` (confirm source semantics in production).

```sql
CASE
  WHEN a.end_date_time AT TIME ZONE 'America/Vancouver' < CURRENT_TIMESTAMP
    THEN 'global'
  WHEN a.is_confidential IS TRUE THEN 'team'
  ELSE 'global'
END AS proposed_visibility
```

This is calculated **once at import**. Visibility does not automatically change when the end time later passes; a separate application process would be needed for that. The legacy `is_active = false` activities remain in migration scope, but the destination has no equivalent `is_active` column, so inactive/deleted semantics still need an explicit application decision.

## 13. One-activity insertion and application verification

The `005_insert_test_activity.sql` test selected one active, confirmed, nonconfidential, fully mapped activity. It inserted a new `public.activities` row, set its `display_id`, populated `migration.activity_id_map`, and created a labelled migration history event in a transaction.

Marzipan display IDs are generated using:

```sql
t.abbreviation || '-' || lpad(a.id::text, 6, '0')
```

This uses the **new** PostgreSQL ID, not the legacy ID. Prefixes can change when the lead team changes.

**Verified result:** legacy ID **117101** -> new activity ID **95**, `FIN-000095`. The activity was opened and edited in Marzipan successfully. The execution output reported `COMMIT`, so this was a persistent insertion, not a rollback-only test.

Verification SQL:

```sql
SELECT im.legacy_activity_id, a.id, a.display_id, a.title,
       a.visibility, a.created_by, a.last_updated_by
FROM migration.activity_id_map im
JOIN public.activities a ON a.id = im.new_activity_id
WHERE im.legacy_activity_id = 117101;

SELECT activity_id, user_id, action_type, notes, timestamp
FROM public.activity_history
WHERE activity_id = 95
ORDER BY timestamp, id;
```

The migration history event uses a **current migration timestamp** and explains that it is not complete legacy history. Original created/updated audit timestamps were mapped to the activity, and `public_last_updated_by`/date were provisionally mapped to the original last editor and edit time. These do not reconstruct historical public-update deferrals.

### Review snapshots and remaining relationships

- Reviewed activities normally need a canonical `reviewed_field_snapshot` containing current form and related data. Null snapshots for Reviewed/Changed can make fields appear changed.
- A reviewed-only backfill exists for **local/dev only**:

```bash
npm run backfill:review-snapshots --workspace=calendar-service -- --reviewed-only
```

- It affects **all** Reviewed activities with null snapshots, not only imports, and does not reconstruct Changed history. **Do not run it against production.** Prefer an import-specific snapshot operation after related entities are migrated.
- Categories, initiatives, keywords, materials, shared-with ministries, NR origins, themes, tags, and contacts still require separate relationship mapping/import.

## 14. Legacy activity history investigation and verified test

The legacy SQL Server history source is `[calendar].[Log]` with columns:

`Id`, `ActivityId`, `LogType`, `TableName`, `FieldName`, `OldValue`, `NewValue`, `Operation`, `IsActive`, `CreatedDateTime`, `CreatedBy`, `LastUpdatedDateTime`, `LastUpdatedBy`, `TimeStamp`, `RowGuid`.

The full log table contains **590,822** rows. Restricting by the **activity's** `StartDateTime >= '2025-01-01'` and excluding QA IDs 128246/128251 produced **101,811** logs for **7,899** activities, dated from August 2019 through December 2026. Do **not** filter the logs by their own creation date: pre-2025 changes to post-2025 activities are relevant.

Operation analysis:

| Operation |  Count | Field and value availability                         |
| --------- | -----: | ---------------------------------------------------- |
| `Update`  | 68,651 | Every record had a field name and old/new value data |
| `Edit`    | 33,160 | No field name or old/new values                      |

`Update` can become `action_type = 'updated'` with `changes` JSON. `Edit` can become an `updated` event with `changes = NULL` and an explanatory note. Preserve original operation and log ID for traceability; do not invent missing field-level changes. The SQL Server `OldValue`/`NewValue` columns are limited to 1,000 characters.

### Targeted first history test: legacy activity 117101

This is the activity already imported as `FIN-000095` (new ID 95). SQL Server has **8** logs for it: **3 `Edit`** and **5 `Update`**, all from 2024. The updates include `IsConfirmed`, `ContactMinistryId`, and `CommunicationContactId`, including changes later reversed. Preserve the reversals and the original GUID/ID values rather than inventing new destination lookup IDs in historical entries.

Use this read-only source query for the first extraction:

```sql
SELECT
    l.Id AS legacy_log_id,
    l.ActivityId AS legacy_activity_id,
    l.LogType AS log_type,
    l.TableName AS table_name,
    l.FieldName AS field_name,
    l.OldValue AS old_value,
    l.NewValue AS new_value,
    l.Operation AS operation,
    l.IsActive AS is_active,
    l.CreatedDateTime AS created_date_time,
    l.CreatedBy AS created_by,
    l.LastUpdatedDateTime AS last_updated_date_time,
    l.LastUpdatedBy AS last_updated_by,
    l.RowGuid AS legacy_row_guid
FROM [calendar].[Log] l
WHERE l.ActivityId = 117101
ORDER BY l.CreatedDateTime, l.Id;
```

### Log staging table

The following table definition was used to create the staging table in pgAdmin:

```sql
CREATE TABLE IF NOT EXISTS migration.legacy_activity_logs (
    legacy_log_id integer PRIMARY KEY,
    legacy_activity_id integer NOT NULL
        REFERENCES migration.legacy_activities(legacy_id),
    log_type integer NOT NULL,
    table_name text,
    field_name text,
    old_value text,
    new_value text,
    operation text NOT NULL,
    is_active boolean NOT NULL,
    created_date_time timestamp,
    created_by integer,
    last_updated_date_time timestamp,
    last_updated_by integer,
    legacy_row_guid uuid,
    imported_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_legacy_activity_logs_activity
    ON migration.legacy_activity_logs(legacy_activity_id);
```

### End-to-end test result: legacy activity 117101

All **8** source log records for legacy activity `117101` were imported from SQL Server `[calendar].[Log]` into `migration.legacy_activity_logs` and converted by [`006_import_legacy_history.sql`](./006_import_legacy_history.sql) into `public.activity_history` for activity **95** (`FIN-000095`).

The test contained **5 `Update`** records with field-level changes and **3 `Edit`** records without field-level changes. Verification in Marzipan confirmed all 8 historical entries appear correctly in the activity history view. The conversion preserved:

- The original 2024 historical timestamps.
- Original user attribution through `migration.user_map`.
- Legacy field names and original old/new values for the `Update` records.
- The pre-existing migration-created history entry.
- Source log IDs through `migration.activity_log_id_map`, preventing duplicate imports on rerun.

This verifies the targeted activity only. It does not mean history has been imported for the broader migration population.

### Bulk history support and validation

`import_legacy_activities.ps1` keeps `$TestLegacyActivityId = 117101` as the default single-activity test. Setting it to `$null` enables full-mode extraction. Both modes use the same eligibility filter: source activity `StartDateTime >= 2025-01-01`, `IsActive = 1`, and activity ID not 128246 or 128251. Confirmed and unconfirmed activities are included, and logs are not filtered by their own timestamps, so older changes remain in scope. The script prints the actual SQL Server eligible-log count and stages logs in rerunnable batches of 5,000.

`006_import_legacy_history.sql` converts staged logs only when the legacy activity is eligible and has an `activity_id_map` entry. It leaves logs for not-yet-migrated activities staged, reports conversion/duplicate/unmapped/actor counts, and uses one set-based history insert with a transaction-protected ID crosswalk. Validation queries for source-eligible, staged, converted, already-mapped, not-yet-migrated, and unresolved-actor counts are included at the end of that SQL file. The bulk mode has **not** been executed.

### Activity-category staging

The PowerShell script stages active category relationships after the log stage, without modifying `public.activity_categories`. `$TestLegacyCategoryActivityId = 117101` independently selects the initial test activity; set it to `$null` to stage relationships for all active activities starting in 2025 or later, excluding QA IDs 128246 and 128251. Confirmed and unconfirmed activities are included. The test activity's expected relationship is legacy category **9**, `FYI Only`.

The destination `migration.legacy_activity_categories` table must already exist, and its activity foreign key requires the activities to be staged first. The category stage uses one transaction and reports processed, inserted, and existing relationship counts. Existing pairs are not overwritten on rerun; a source category with a null name fails the transaction because the staging column is non-nullable. This category stage has not yet been executed or verified.

### Next actions, in order

1. Review the source count and validation queries before running full mode; do not assume the bulk total is 101,811.
2. Keep the test configuration at `117101` for a test run. Set it to `$null` only when intentionally staging all eligible source logs.
3. Before conversion, confirm which eligible activity IDs are already in `migration.activity_id_map`. Logs for activities without a crosswalk are not inserted into `public.activity_history`.
4. Review actual staged, inserted, skipped, unmapped-activity, and unresolved-actor counts after each run. Reruns are safe through `ON CONFLICT` staging and `migration.activity_log_id_map`.
5. Do not indiscriminately import all 590,822 source logs. Review additional test/duplicate activity candidates separately; do not automatically exclude inactive/cancelled records from activity staging.

### Important repeatability note

The attached original guide described an earlier **activity-only** PowerShell script. The current local `.ps1` also imports and matches users and now includes the bulk-capable log staging stage; keep it as the authoritative executable. Do not overwrite it with the older example in this document. No secrets or environment-specific connection details are included here.
