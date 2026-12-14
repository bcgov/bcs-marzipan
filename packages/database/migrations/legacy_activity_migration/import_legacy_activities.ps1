# ============================================================
# Legacy Calendar Migration
# SQL Server -> PostgreSQL staging
#
# Imports:
#   1. Legacy activities
#   2. Referenced legacy users
#   3. Email-based user mappings
#   4. Eligible legacy activity logs
#   5. Eligible legacy activity-category relationships
#
# Does not insert into public.activities.
# ============================================================

$ErrorActionPreference = "Stop"

# ============================================================
# CONFIGURATION
# ============================================================

$SqlServer = "142.34.245.28"
$SqlDatabase = "Gcpe.Hub"

$PgHost = "localhost"
$PgPort = 5433
$PgDatabase = "CorpCal"
$PgUsername = "postgres"

$SqlQueryFile = Join-Path $PSScriptRoot "export_legacy_activities.sql"

# ============================================================
# CONNECTION STRINGS
# ============================================================

$SqlConnectionString = @"
Driver={ODBC Driver 17 for SQL Server};
Server=$SqlServer;
Database=$SqlDatabase;
Trusted_Connection=Yes;
Encrypt=Yes;
TrustServerCertificate=Yes;
"@ -replace "\r?\n", ""

$PgPassword = Read-Host "PostgreSQL password" -AsSecureString

$PgCredential = [System.Net.NetworkCredential]::new(
    $PgUsername,
    $PgPassword
)

$PgConnectionString = @"
Driver={PostgreSQL ODBC Driver(UNICODE)};
Server=$PgHost;
Port=$PgPort;
Database=$PgDatabase;
Uid=$PgUsername;
Pwd=$($PgCredential.Password);
"@ -replace "\r?\n", ""

$SqlConnection = [System.Data.Odbc.OdbcConnection]::new(
    $SqlConnectionString
)

$PgConnection = [System.Data.Odbc.OdbcConnection]::new(
    $PgConnectionString
)

# ============================================================
# LEGACY LOG IMPORT CONFIGURATION
# ============================================================

# Set to a legacy Activity ID to test one activity.
# Set to $null to stage logs for all eligible activities.

$TestLegacyActivityId = 117101

# Set independently from the history test ID; $null stages all eligible categories.
$TestLegacyCategoryActivityId = 117101

# ============================================================
# HELPER FUNCTION: DATABASE NULL HANDLING
# ============================================================


function Convert-DatabaseValue {
    param(
        $Value,
        [string]$Column,
        [string[]]$BooleanColumns,
        [string[]]$GuidColumns
    )

    if ([DBNull]::Value.Equals($Value)) {
        return [DBNull]::Value
    }

    if ($Column -in $GuidColumns) {
        return $Value.ToString()
    }

    if ($Column -in $BooleanColumns) {
        if ([System.Convert]::ToBoolean($Value)) {
            return "true"
        }
        else {
            return "false"
        }
    }

    return $Value
}

# ============================================================
# MAIN MIGRATION
# ============================================================

$Reader = $null
$UserReader = $null
$Transaction = $null

try {

    # ========================================================
    # CONNECT TO DATABASES
    # ========================================================

    Write-Host "Connecting to SQL Server..."
    $SqlConnection.Open()

    Write-Host "Connecting to PostgreSQL..."
    $PgConnection.Open()

    # ========================================================
    # 1. IMPORT LEGACY ACTIVITIES
    # ========================================================

    Write-Host ""
    Write-Host "Importing legacy activities..."

    $Query = Get-Content $SqlQueryFile -Raw

    $SqlCommand = $SqlConnection.CreateCommand()
    $SqlCommand.CommandText = $Query
    $SqlCommand.CommandTimeout = 300

    $Reader = $SqlCommand.ExecuteReader()

    $Columns = @(
        "legacy_id",
        "start_date_time",
        "end_date_time",
        "potential_dates",
        "title",
        "details",
        "schedule",
        "significance",
        "strategy",
        "comments",
        "hq_comments",
        "lead_organization",
        "venue",
        "translations",
        "status_id",
        "hq_status_id",
        "hq_section",
        "nr_distribution_id",
        "premier_requested_id",
        "contact_ministry_id",
        "contact_ministry_name",
        "government_representative_id",
        "communication_contact_id",
        "event_planner_id",
        "videographer_id",
        "city_id",
        "other_city",
        "is_active",
        "is_confirmed",
        "is_issue",
        "is_all_day",
        "is_at_legislature",
        "is_confidential",
        "is_cross_government",
        "is_milestone",
        "nr_date_time",
        "created_date_time",
        "created_by",
        "last_updated_date_time",
        "last_updated_by",
        "legacy_row_guid"
    )

    $IntegerColumns = @(
        "legacy_id",
        "status_id",
        "hq_status_id",
        "hq_section",
        "nr_distribution_id",
        "premier_requested_id",
        "government_representative_id",
        "communication_contact_id",
        "event_planner_id",
        "videographer_id",
        "city_id",
        "created_by",
        "last_updated_by"
    )

    $BooleanColumns = @(
        "is_active",
        "is_confirmed",
        "is_issue",
        "is_all_day",
        "is_at_legislature",
        "is_confidential",
        "is_cross_government",
        "is_milestone"
    )

    $DateColumns = @(
        "start_date_time",
        "end_date_time",
        "nr_date_time",
        "created_date_time",
        "last_updated_date_time"
    )

    $GuidColumns = @(
        "contact_ministry_id",
        "legacy_row_guid"
    )

    # Validate source columns.

    foreach ($Column in $Columns) {
        [void]$Reader.GetOrdinal($Column)
    }

    # Prepare INSERT statement.

    $ColumnNames = (
        $Columns | ForEach-Object { '"' + $_ + '"' }
    ) -join ", "

    $Placeholders = (
        $Columns | ForEach-Object { "?" }
    ) -join ", "

    $InsertSql = @"
INSERT INTO migration.legacy_activities
(
    $ColumnNames
)
VALUES
(
    $Placeholders
)
ON CONFLICT (legacy_id) DO NOTHING;
"@

    $Transaction = $PgConnection.BeginTransaction()

    $PgCommand = $PgConnection.CreateCommand()
    $PgCommand.Transaction = $Transaction
    $PgCommand.CommandText = $InsertSql
    $PgCommand.CommandTimeout = 300

    # Define parameters.

    foreach ($Column in $Columns) {

    $Type = [System.Data.Odbc.OdbcType]::NVarChar

    if ($Column -in $IntegerColumns) {
        $Type = [System.Data.Odbc.OdbcType]::Int
    }
    elseif ($Column -in $BooleanColumns) {
    $Type = [System.Data.Odbc.OdbcType]::VarChar
}
    elseif ($Column -in $DateColumns) {
        $Type = [System.Data.Odbc.OdbcType]::DateTime
    }
    elseif ($Column -in $GuidColumns) {
        $Type = [System.Data.Odbc.OdbcType]::VarChar
    }

    $Parameter = $PgCommand.Parameters.Add(
        "@$Column",
        $Type
    )

    if ($Column -in $GuidColumns) {
        $Parameter.Size = 36
    }
    elseif ($Type -eq [System.Data.Odbc.OdbcType]::NVarChar) {
        $Parameter.Size = -1
    }
}

    # Transfer activities.

    $Processed = 0
    $Inserted = 0

    while ($Reader.Read()) {

        for ($i = 0; $i -lt $Columns.Count; $i++) {

            $Column = $Columns[$i]

            $Value = $Reader.GetValue(
                $Reader.GetOrdinal($Column)
            )

            $PgCommand.Parameters[$i].Value =
                Convert-DatabaseValue `
                    -Value $Value `
                    -Column $Column `
                    -BooleanColumns $BooleanColumns `
                    -GuidColumns $GuidColumns
        }

        $Inserted += $PgCommand.ExecuteNonQuery()
        $Processed++

        if ($Processed % 500 -eq 0) {
            Write-Host "Processed $Processed activities..."
        }
    }

    $Transaction.Commit()
    $Transaction = $null

    $Reader.Close()
    $Reader.Dispose()
    $Reader = $null

    $PgCommand.Dispose()
    $SqlCommand.Dispose()

    Write-Host ""
    Write-Host "Activity staging import complete."
    Write-Host "Processed: $Processed"
    Write-Host "Inserted: $Inserted"
    Write-Host "Skipped existing: $($Processed - $Inserted)"

    # ========================================================
    # 2. IMPORT REFERENCED LEGACY USERS
    # ========================================================

    Write-Host ""
    Write-Host "Importing referenced legacy users..."

    $UserQuery = @"
WITH ReferencedUsers AS
(
    SELECT CreatedBy AS UserId
    FROM [calendar].[Activity]
    WHERE StartDateTime >= '2025-01-01'

    UNION

    SELECT LastUpdatedBy AS UserId
    FROM [calendar].[Activity]
    WHERE StartDateTime >= '2025-01-01'
)
SELECT
    su.Id AS legacy_user_id,
    su.Username AS username,
    su.FullName AS full_name,
    su.DisplayName AS display_name,
    su.EmailAddress AS email_address,
    su.IsActive AS is_active
FROM [calendar].[SystemUser] su
INNER JOIN ReferencedUsers ru
    ON ru.UserId = su.Id
ORDER BY su.Id;
"@

    $UserCommand = $SqlConnection.CreateCommand()
    $UserCommand.CommandText = $UserQuery
    $UserCommand.CommandTimeout = 300

    $UserReader = $UserCommand.ExecuteReader()

    $UserColumns = @(
        "legacy_user_id",
        "username",
        "full_name",
        "display_name",
        "email_address",
        "is_active"
    )

    $UserInsertSql = @"
INSERT INTO migration.legacy_users
(
    legacy_user_id,
    username,
    full_name,
    display_name,
    email_address,
    is_active
)
VALUES (?, ?, ?, ?, ?, ?)
ON CONFLICT (legacy_user_id)
DO UPDATE SET
    username = EXCLUDED.username,
    full_name = EXCLUDED.full_name,
    display_name = EXCLUDED.display_name,
    email_address = EXCLUDED.email_address,
    is_active = EXCLUDED.is_active;
"@

    $Transaction = $PgConnection.BeginTransaction()

    $UserInsertCommand = $PgConnection.CreateCommand()
    $UserInsertCommand.Transaction = $Transaction
    $UserInsertCommand.CommandText = $UserInsertSql
    $UserInsertCommand.CommandTimeout = 300

    # Define user parameters.

    foreach ($Column in $UserColumns) {

        $Type = [System.Data.Odbc.OdbcType]::NVarChar

        if ($Column -eq "legacy_user_id") {
            $Type = [System.Data.Odbc.OdbcType]::Int
        }
        elseif ($Column -eq "is_active") {
            $Type = [System.Data.Odbc.OdbcType]::VarChar
        }

        $Parameter = $UserInsertCommand.Parameters.Add(
            "@$Column",
            $Type
        )

        if ($Type -eq [System.Data.Odbc.OdbcType]::NVarChar) {
            $Parameter.Size = -1
        }
        elseif ($Column -eq "is_active") {
            $Parameter.Size = 5
        }
    }

    # Transfer users.

    $UserCount = 0

    while ($UserReader.Read()) {

        for ($i = 0; $i -lt $UserColumns.Count; $i++) {

            $Column = $UserColumns[$i]

            $Value = $UserReader.GetValue(
                $UserReader.GetOrdinal($Column)
            )

            $UserInsertCommand.Parameters[$i].Value =
                Convert-DatabaseValue `
                    -Value $Value `
                    -Column $Column `
                    -BooleanColumns @("is_active") `
                    -GuidColumns @()
        }

        [void]$UserInsertCommand.ExecuteNonQuery()
        $UserCount++
    }

    $Transaction.Commit()
    $Transaction = $null

    $UserReader.Close()
    $UserReader.Dispose()
    $UserReader = $null

    $UserInsertCommand.Dispose()
    $UserCommand.Dispose()

    Write-Host "Legacy users processed: $UserCount"

    # ========================================================
    # 3. MATCH LEGACY USERS TO POSTGRESQL USERS
    # ========================================================

    Write-Host ""
    Write-Host "Matching legacy users to PostgreSQL users..."

    # Match only emails that are unique in both databases.
    # Ambiguous email addresses remain unmapped.

    $UserMappingSql = @"
WITH LegacyEmails AS
(
    SELECT
        legacy_user_id,
        LOWER(TRIM(email_address)) AS normalized_email
    FROM migration.legacy_users
    WHERE email_address IS NOT NULL
      AND TRIM(email_address) <> ''
),
UniqueLegacyEmails AS
(
    SELECT normalized_email
    FROM LegacyEmails
    GROUP BY normalized_email
    HAVING COUNT(*) = 1
),
PostgresEmails AS
(
    SELECT
        id,
        LOWER(TRIM(ad_email)) AS normalized_email
    FROM public.users
    WHERE ad_email IS NOT NULL
      AND TRIM(ad_email) <> ''
),
UniquePostgresEmails AS
(
    SELECT normalized_email
    FROM PostgresEmails
    GROUP BY normalized_email
    HAVING COUNT(*) = 1
)
INSERT INTO migration.user_map
(
    legacy_user_id,
    new_user_id,
    mapping_method
)
SELECT
    lu.legacy_user_id,
    pu.id,
    'email'
FROM LegacyEmails lu
JOIN UniqueLegacyEmails ul
    ON ul.normalized_email = lu.normalized_email
JOIN PostgresEmails pu
    ON pu.normalized_email = lu.normalized_email
JOIN UniquePostgresEmails upg
    ON upg.normalized_email = pu.normalized_email
ON CONFLICT (legacy_user_id)
DO UPDATE SET
    new_user_id = EXCLUDED.new_user_id,
    mapping_method = EXCLUDED.mapping_method;
"@

    $MappingCommand = $PgConnection.CreateCommand()
    $MappingCommand.CommandText = $UserMappingSql
    $MappingCommand.CommandTimeout = 300

    [void]$MappingCommand.ExecuteNonQuery()

    $MappingCommand.Dispose()

    Write-Host "User email matching complete."

    # ========================================================
    # 4. USER MAPPING SUMMARY
    # ========================================================

    $SummarySql = @"
SELECT
    (
        SELECT COUNT(*)
        FROM migration.legacy_users
    ) AS legacy_users,

    (
        SELECT COUNT(*)
        FROM migration.user_map
    ) AS mapped_users,

    (
        SELECT COUNT(*)
        FROM migration.legacy_users lu
        LEFT JOIN migration.user_map um
            ON um.legacy_user_id = lu.legacy_user_id
        WHERE um.new_user_id IS NULL
    ) AS unmatched_users;
"@

    $SummaryCommand = $PgConnection.CreateCommand()
    $SummaryCommand.CommandText = $SummarySql

    $SummaryReader = $SummaryCommand.ExecuteReader()

    if ($SummaryReader.Read()) {

        Write-Host ""
        Write-Host "================================="
        Write-Host "USER MIGRATION SUMMARY"
        Write-Host "================================="

        Write-Host "Legacy users: $($SummaryReader.GetValue(0))"
        Write-Host "Mapped users: $($SummaryReader.GetValue(1))"
        Write-Host "Unmatched users: $($SummaryReader.GetValue(2))"
    }

    $SummaryReader.Close()
    $SummaryReader.Dispose()
    $SummaryCommand.Dispose()

    Write-Host ""
    # ============================================================
# 5. IMPORT ELIGIBLE LEGACY ACTIVITY LOGS
# ============================================================

Write-Host ""
Write-Host "================================="
Write-Host "IMPORTING LEGACY ACTIVITY LOGS"
Write-Host "================================="

# ------------------------------------------------------------
# Build the shared source filter and parameter list for both the
# count query and the log extraction query.
# ------------------------------------------------------------

$LogEligibilityFilter = @"
FROM [calendar].[Log] l
INNER JOIN [calendar].[Activity] a
    ON a.Id = l.ActivityId
WHERE a.StartDateTime >= ?
  AND a.IsActive = 1
  AND a.Id NOT IN (?, ?)
"@

$LogQueryParameterSpecs = @(
    @{
        OdbcType = [System.Data.Odbc.OdbcType]::DateTime
        Value = [datetime]::new(2025, 1, 1)
    },
    @{
        OdbcType = [System.Data.Odbc.OdbcType]::Int
        Value = 128246
    },
    @{
        OdbcType = [System.Data.Odbc.OdbcType]::Int
        Value = 128251
    }
)

if ($null -ne $TestLegacyActivityId) {
    $LogEligibilityFilter += "`r`n  AND a.Id = ?"
    $LogQueryParameterSpecs += @{
        OdbcType = [System.Data.Odbc.OdbcType]::Int
        Value = $TestLegacyActivityId
    }

    Write-Host "Mode: test activity $TestLegacyActivityId"
}
else {
    Write-Host "Mode: all eligible activities"
}

# ------------------------------------------------------------
# Count eligible source logs, then extract that same source set.
# Log timestamps are deliberately not filtered: pre-2025 changes
# to eligible activities are part of their history.
# ------------------------------------------------------------

$LogCountCommand = $SqlConnection.CreateCommand()
$LogCountCommand.CommandText = "SELECT COUNT_BIG(*) $LogEligibilityFilter;"
$LogCountCommand.CommandTimeout = 600

$LogQuery = @"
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
$LogEligibilityFilter
"@

$LogCommand = $SqlConnection.CreateCommand()
$LogCommand.CommandText = $LogQuery
$LogCommand.CommandTimeout = 600

foreach ($CommandToConfigure in @($LogCountCommand, $LogCommand)) {
    $ParameterIndex = 0

    foreach ($ParameterSpec in $LogQueryParameterSpecs) {
        $Parameter = $CommandToConfigure.Parameters.Add(
            "@LogFilter$ParameterIndex",
            $ParameterSpec.OdbcType
        )
        $Parameter.Value = $ParameterSpec.Value
        $ParameterIndex++
    }
}

$EligibleLogCount = [int64]$LogCountCommand.ExecuteScalar()
$LogCountCommand.Dispose()
Write-Host "Eligible source logs: $EligibleLogCount"

$LogReader = $null
$LogInsertCommand = $null
$LogTransaction = $null

try {

    $LogReader = $LogCommand.ExecuteReader()

    # --------------------------------------------------------
    # PostgreSQL columns
    # --------------------------------------------------------

    $LogColumns = @(
        "legacy_log_id",
        "legacy_activity_id",
        "log_type",
        "table_name",
        "field_name",
        "old_value",
        "new_value",
        "operation",
        "is_active",
        "created_date_time",
        "created_by",
        "last_updated_date_time",
        "last_updated_by",
        "legacy_row_guid"
    )

    # Validate SQL Server result columns.

    $LogOrdinals = @{}

    foreach ($Column in $LogColumns) {
        $LogOrdinals[$Column] = $LogReader.GetOrdinal($Column)
    }

    # --------------------------------------------------------
    # PostgreSQL INSERT
    # --------------------------------------------------------

    $LogColumnNames = (
        $LogColumns | ForEach-Object { '"' + $_ + '"' }
    ) -join ", "

    $LogPlaceholders = (
        $LogColumns | ForEach-Object { "?" }
    ) -join ", "

    $LogInsertSql = @"
INSERT INTO migration.legacy_activity_logs
(
    $LogColumnNames
)
VALUES
(
    $LogPlaceholders
)
ON CONFLICT (legacy_log_id) DO NOTHING;
"@

    $LogTransaction = $PgConnection.BeginTransaction()

    $LogInsertCommand = $PgConnection.CreateCommand()
    $LogInsertCommand.Transaction = $LogTransaction
    $LogInsertCommand.CommandText = $LogInsertSql
    $LogInsertCommand.CommandTimeout = 600

    # --------------------------------------------------------
    # Parameter types
    # --------------------------------------------------------

    $LogIntegerColumns = @(
        "legacy_log_id",
        "legacy_activity_id",
        "log_type",
        "created_by",
        "last_updated_by"
    )

    $LogDateColumns = @(
        "created_date_time",
        "last_updated_date_time"
    )

    $LogBooleanColumns = @(
        "is_active"
    )

    $LogGuidColumns = @(
        "legacy_row_guid"
    )

    foreach ($Column in $LogColumns) {

        $Type = [System.Data.Odbc.OdbcType]::NVarChar

        if ($Column -in $LogIntegerColumns) {
            $Type = [System.Data.Odbc.OdbcType]::Int
        }
        elseif ($Column -in $LogDateColumns) {
            $Type = [System.Data.Odbc.OdbcType]::DateTime
        }
        elseif ($Column -in $LogBooleanColumns) {

            # PostgreSQL ODBC boolean workaround:
            # Use strings instead of OdbcType.Bit.

            $Type = [System.Data.Odbc.OdbcType]::VarChar
        }
        elseif ($Column -in $LogGuidColumns) {
            $Type = [System.Data.Odbc.OdbcType]::VarChar
        }

        $Parameter = $LogInsertCommand.Parameters.Add(
            "@$Column",
            $Type
        )

        if ($Column -in $LogGuidColumns) {
            $Parameter.Size = 36
        }
        elseif ($Column -in $LogBooleanColumns) {
            $Parameter.Size = 5
        }
        elseif ($Type -eq [System.Data.Odbc.OdbcType]::NVarChar) {
            $Parameter.Size = 4000
        }
    }

    # --------------------------------------------------------
    # Transfer log records
    # --------------------------------------------------------

    $LogsProcessed = 0
    $LogsInserted = 0
    $LogsSkippedExisting = 0
    $LogBatchSize = 5000

    while ($LogReader.Read()) {

        for ($i = 0; $i -lt $LogColumns.Count; $i++) {

            $Column = $LogColumns[$i]

            $Value = $LogReader.GetValue($LogOrdinals[$Column])

            if ([DBNull]::Value.Equals($Value)) {

                $LogInsertCommand.Parameters[$i].Value =
                    [DBNull]::Value
            }
            elseif ($Column -in $LogBooleanColumns) {

                if ([System.Convert]::ToBoolean($Value)) {
                    $LogInsertCommand.Parameters[$i].Value = "true"
                }
                else {
                    $LogInsertCommand.Parameters[$i].Value = "false"
                }
            }
            elseif ($Column -in $LogGuidColumns) {

                $LogInsertCommand.Parameters[$i].Value =
                    $Value.ToString()
            }
            else {

                $LogInsertCommand.Parameters[$i].Value = $Value
            }
        }

        $RowsInserted = $LogInsertCommand.ExecuteNonQuery()
        if ($RowsInserted -eq 1) {
            $LogsInserted++
        }
        elseif ($RowsInserted -eq 0) {
            $LogsSkippedExisting++
        }
        else {
            throw "Unexpected PostgreSQL insert row count $RowsInserted for legacy log $($LogReader.GetValue($LogReader.GetOrdinal('legacy_log_id')))."
        }
        $LogsProcessed++

        if (($LogsProcessed % $LogBatchSize -eq 0) -and
            ($LogsProcessed -lt $EligibleLogCount)) {
            $LogTransaction.Commit()
            $LogTransaction.Dispose()
            $LogTransaction = $null
            $LogTransaction = $PgConnection.BeginTransaction()
            $LogInsertCommand.Transaction = $LogTransaction

            Write-Host "Processed $LogsProcessed of $EligibleLogCount logs; committed batch."
        }
    }

    # --------------------------------------------------------
    # Commit
    # --------------------------------------------------------

    $LogTransaction.Commit()
    $LogTransaction.Dispose()
    $LogTransaction = $null

    Write-Host ""
    Write-Host "Legacy log staging import complete."
    Write-Host "Eligible source logs: $EligibleLogCount"
    Write-Host "Processed: $LogsProcessed"
    Write-Host "Inserted: $LogsInserted"
    Write-Host "Skipped existing: $LogsSkippedExisting"
    Write-Host "Rerunning safely skips existing legacy log IDs."
}
catch {

    if ($null -ne $LogTransaction) {
        $LogTransaction.Rollback()
        $LogTransaction.Dispose()
        $LogTransaction = $null
    }

    throw
}
finally {

    if ($null -ne $LogReader) {
        $LogReader.Dispose()
    }

    if ($null -ne $LogInsertCommand) {
        $LogInsertCommand.Dispose()
    }

    $LogCommand.Dispose()
    $LogCountCommand.Dispose()
}

    # ========================================================
    # 6. IMPORT LEGACY ACTIVITY-CATEGORY RELATIONSHIPS
    # ========================================================

    Write-Host ""
    Write-Host "Importing legacy activity-category relationships..."

    $CategoryQuery = @"
SELECT
    ac.ActivityId AS legacy_activity_id,
    ac.CategoryId AS legacy_category_id,
    c.Name AS category_name
FROM [calendar].[ActivityCategories] ac
INNER JOIN [calendar].[Category] c ON c.Id = ac.CategoryId
INNER JOIN [calendar].[Activity] a ON a.Id = ac.ActivityId
WHERE a.StartDateTime >= ?
  AND a.IsActive = 1
  AND a.Id NOT IN (?, ?)
  AND ac.IsActive = 1
"@

    if ($null -ne $TestLegacyCategoryActivityId) {
        $CategoryQuery += "`r`n  AND a.Id = ?"
        Write-Host "Mode: test activity $TestLegacyCategoryActivityId"
    }
    else {
        Write-Host "Mode: all eligible activities"
    }

    $CategoryCommand = $SqlConnection.CreateCommand()
    $CategoryReader = $null
    $CategoryInsertCommand = $null
    $CategoryTransaction = $null

    try {
        $CategoryCommand.CommandText = $CategoryQuery
        $CategoryCommand.CommandTimeout = 600

        $CategoryParameterSpecs = @(
            @{ Type = [System.Data.Odbc.OdbcType]::DateTime; Value = [datetime]::new(2025, 1, 1) },
            @{ Type = [System.Data.Odbc.OdbcType]::Int; Value = 128246 },
            @{ Type = [System.Data.Odbc.OdbcType]::Int; Value = 128251 }
        )
        if ($null -ne $TestLegacyCategoryActivityId) {
            $CategoryParameterSpecs += @{
                Type = [System.Data.Odbc.OdbcType]::Int
                Value = $TestLegacyCategoryActivityId
            }
        }

        $ParameterIndex = 0
        foreach ($ParameterSpec in $CategoryParameterSpecs) {
            $Parameter = $CategoryCommand.Parameters.Add(
                "@CategoryFilter$ParameterIndex",
                $ParameterSpec.Type
            )
            $Parameter.Value = $ParameterSpec.Value
            $ParameterIndex++
        }

        $CategoryReader = $CategoryCommand.ExecuteReader()
        $CategoryColumns = @("legacy_activity_id", "legacy_category_id", "category_name")
        $CategoryOrdinals = @{}
        foreach ($Column in $CategoryColumns) {
            $CategoryOrdinals[$Column] = $CategoryReader.GetOrdinal($Column)
        }

        $CategoryTransaction = $PgConnection.BeginTransaction()
        $CategoryInsertCommand = $PgConnection.CreateCommand()
        $CategoryInsertCommand.Transaction = $CategoryTransaction
        $CategoryInsertCommand.CommandTimeout = 600
        $CategoryInsertCommand.CommandText = @"
INSERT INTO migration.legacy_activity_categories
    (legacy_activity_id, legacy_category_id, category_name)
VALUES (?, ?, ?)
ON CONFLICT (legacy_activity_id, legacy_category_id) DO NOTHING;
"@

        [void]$CategoryInsertCommand.Parameters.Add("@legacy_activity_id", [System.Data.Odbc.OdbcType]::Int)
        [void]$CategoryInsertCommand.Parameters.Add("@legacy_category_id", [System.Data.Odbc.OdbcType]::Int)
        $CategoryNameParameter = $CategoryInsertCommand.Parameters.Add(
            "@category_name",
            [System.Data.Odbc.OdbcType]::NVarChar
        )
        $CategoryNameParameter.Size = 4000

        $CategoriesProcessed = 0
        $CategoriesInserted = 0
        $CategoriesSkipped = 0

        while ($CategoryReader.Read()) {
            for ($i = 0; $i -lt $CategoryColumns.Count; $i++) {
                $Column = $CategoryColumns[$i]
                $Value = $CategoryReader.GetValue($CategoryOrdinals[$Column])
                $CategoryInsertCommand.Parameters[$i].Value =
                    Convert-DatabaseValue -Value $Value -Column $Column -BooleanColumns @() -GuidColumns @()
            }

            $RowsInserted = $CategoryInsertCommand.ExecuteNonQuery()
            if ($RowsInserted -eq 1) {
                $CategoriesInserted++
            }
            elseif ($RowsInserted -eq 0) {
                $CategoriesSkipped++
            }
            else {
                throw "Unexpected PostgreSQL insert row count $RowsInserted for legacy activity-category relationship."
            }
            $CategoriesProcessed++

            if ($CategoriesProcessed % 5000 -eq 0) {
                Write-Host "Processed $CategoriesProcessed legacy activity-category relationships..."
            }
        }

        $CategoryTransaction.Commit()
        $CategoryTransaction.Dispose()
        $CategoryTransaction = $null

        Write-Host "Legacy activity-category staging import complete."
        Write-Host "Processed: $CategoriesProcessed"
        Write-Host "Inserted: $CategoriesInserted"
        Write-Host "Skipped existing: $CategoriesSkipped"
    }
    catch {
        if ($null -ne $CategoryTransaction) {
            $CategoryTransaction.Rollback()
            $CategoryTransaction.Dispose()
            $CategoryTransaction = $null
        }
        throw
    }
    finally {
        if ($null -ne $CategoryReader) {
            $CategoryReader.Dispose()
        }
        if ($null -ne $CategoryInsertCommand) {
            $CategoryInsertCommand.Dispose()
        }
        $CategoryCommand.Dispose()
    }

    Write-Host "Migration staging process completed."

}
catch {

    if ($null -ne $Transaction) {
        $Transaction.Rollback()
        $Transaction = $null
    }

    Write-Error "Migration failed: $($_.Exception.Message)"
}
finally {
    if ($null -ne $Reader) {
        $Reader.Dispose()
    }

    if ($null -ne $UserReader) {
        $UserReader.Dispose()
    }

    $SqlConnection.Dispose()
    $PgConnection.Dispose()
}