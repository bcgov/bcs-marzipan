# Legacy Calendar migration: SQL Server to PostgreSQL staging

## Purpose and scope

This documents the working **direct PowerShell/ODBC transfer** from the legacy SQL Server Calendar database to a PostgreSQL staging table. It does **not** insert into `public.activities` or migrate related entities. Historical activities before 2025 are handled separately as a read-only archive.

- Source: SQL Server database `Gcpe.Hub`, table `[calendar].[Activity]`.
- Scope: activities with `StartDateTime >= 2025-01-01`, including inactive and unconfirmed records.
- Destination: PostgreSQL `migration.legacy_activities`.
- Crosswalk reserved for later: `migration.activity_id_map`.
- The successful test transferred approximately 8,700 source records, because the SQL query used was not limited to 50 per year.
- All connection details below are placeholders. Do not commit credentials or environment-specific server names.

## Files

```text
legacy-calendar-migration/
  001_create_migration_tables.sql
  export_legacy_activities.sql
  import_legacy_activities.ps1
  LEGACY_CALENDAR_MIGRATION.md
```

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

Run this in the target database using pgAdmin's Query Tool or your SQL migration runner. It creates a staging table only; it does not alter `public.activities`.

Save as `001_create_migration_tables.sql`:

```sql
BEGIN;

CREATE SCHEMA IF NOT EXISTS migration;

CREATE TABLE IF NOT EXISTS migration.legacy_activities (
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
        CHECK (start_date_time IS NULL OR start_date_time >= DATE '2025-01-01')
);

CREATE TABLE IF NOT EXISTS migration.activity_id_map (
    legacy_activity_id integer PRIMARY KEY
        REFERENCES migration.legacy_activities(legacy_id),
    new_activity_id integer NOT NULL UNIQUE
        REFERENCES public.activities(id),
    migrated_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;
```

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

The `migration.activity_id_map` table is for **future** editable-activity migration. It will stay empty during this staging-only transfer. Do not generate destination activity IDs yet.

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
        elseif ($column -in $BooleanColumns) { $type = [System.Data.Odbc.OdbcType]::Bit }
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
                $pgCommand.Parameters[$i].Value = [Convert]::ToBoolean($value)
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

- The transfer **only stages source data**. It does not yet create fully editable application activities.
- The PostgreSQL `public.activities` table has required status, team, user, and date/time fields that need explicit mappings.
- Preserve the legacy-to-new ID mapping in `migration.activity_id_map` when destination activities are eventually created.
- Later migration work must handle categories, initiatives, keywords, materials, shared-with ministries, news-release origins, themes, tags, and contacts through the appropriate destination relationships.
- Review application creation logic, defaults, history, and display IDs before inserting into `public.activities`.
- SQL Server `datetime` values do not encode a timezone. Agree on timezone rules before populating `timestamptz` fields in the destination.
- The script uses a development SQL Server TLS trust exception. Replace that with trusted certificate validation for production.
- The script currently uses one PostgreSQL transaction for the entire staging transfer. For larger runs, consider bounded batches and progress/error reporting.
- **Do not commit** passwords, connection strings with credentials, CSV exports, production records, or logs containing sensitive activity text to source control.

## 9. What was achieved

The direct SQL Server-to-PostgreSQL PowerShell/ODBC staging transfer succeeded in local development, with approximately **8,700 records** staged. This validated the basic connection and transfer path. The next milestone is mapping staged 2025+ records into fully editable `public.activities` records, not another CSV import.
