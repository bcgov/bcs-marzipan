# Protected legacy CSV import

This tool converts the legacy CSV export into SQL for the separate
`legacy_activities` table. It does not import normal active activities, change
the database schema or run the SQL. Input must be CSV encoded as UTF-8 or
Windows-1252. The current mapping is for the sample export; review it before
using another export.

## Data handling

The CSV, generated SQL, database contents, backups and any data-bearing logs are
Protected C. Keep them in approved locations outside the repository and never
commit them, upload them to GitHub or include records in chat. The generator
rejects input and output paths inside the repository and refuses to overwrite an
existing output file. Use an access-controlled local directory; Windows file
permissions are determined by that directory's ACLs. Delete generated files
according to the applicable data-handling policy after use.

Before importing, confirm the destination and legacy-activity permissions are
approved for the records. The legacy table is not a separate database or access
boundary. Confidentiality and cross-government flags do not restrict access to
legacy records. Confirm PostgreSQL, proxy and audit logging will not disclose
the generated SQL or records. Use an approved backup and recovery process
before running imports against shared environments.

## Mapping

- `Id` becomes `LEGACY-<Id>` and the original ID is the external reference.
- All rows, including `IsActive = 0`, receive the **Archived** status. Original
  status and activity flags are retained in the source payload.
- Start and end dates may be month/day/year or ISO-style `YYYY-MM-DD` dates with
  optional timezone-free times; time portions remain in the source payload and
  do not change the calendar date. Timestamps with an explicit timezone are
  rejected.
- Title, details, ministry, lead organization and city populate the legacy list.
  Categories, confidentiality, issue, notes, executive summary, communications
  and event fields populate the existing legacy details. Multi-value CSV cells
  are displayed as a single string; they are not split on commas.
- If an export includes `ContactMinistryId` but neither `LeadMinistry` nor
  `ContactMinistry`, the ministry ID is preserved in the source payload; the
  ministry name remains blank because the ID cannot be resolved from the export
  alone.
- For human-readable exports, `ContactMinistry` supplies the ministry name and
  `Look Ahead Section` supplies the section. `HqStatusId` is displayed as its
  original value, not translated into a status label.
- Date status is Confirmed if `IsConfirmed` or `IsAllDay` is 1, Not confirmed
  if both are 0, and otherwise unknown. `IsCrossGovernment = 1` adds the
  display text "Share with All" without changing access permissions.
- `Created at` and `Last Updated at` are interpreted as fixed UTC-7 timestamps.
  The original values remain in the source payload; the latter is stored in
  `raw_record`, not as a separate database column.
- Every source cell, including unnamed columns and empty values, is stored in
  order in `raw_record.sourceColumns`. The separate canonical fields in that
  JSON support the existing legacy display.
- Rerunning updates imported fields for matching IDs from this importer. It
  preserves database IDs, import timestamps and review metadata, does not remove
  missing records, and stops if a matching ID belongs to another source.
- Duplicate IDs, malformed dates, overlong projected fields and malformed CSV
  stop generation. Errors identify the row and field without printing the data.

## Generate locally

From the repository root in PowerShell, with Node and dependencies installed:

```powershell
npm.cmd run legacy:generate-sql --workspace=calendar-service -- "C:\secure\legacy.csv" --dry-run --encoding windows-1252
npm.cmd run legacy:generate-sql --workspace=calendar-service -- "C:\secure\legacy.csv" "C:\secure\legacy-import.sql" --encoding windows-1252
```

Replace the example paths with approved local paths. The dry run validates and
prints only a row count. Specify the actual encoding explicitly: use `utf-8` for
a UTF-8 export or `windows-1252` for the supplied sample. The output directory
must already exist. The generator does not overwrite an existing SQL file;
choose a new name or dispose of the old file according to policy.

## Apply to a local database

Apply existing schema migrations and lookup configuration separately, following
the database runbook. Confirm the connection and database name before running.
In PowerShell, use `cmd.exe` input redirection to stream the UTF-8 bytes without
PowerShell text re-encoding:

```powershell
cmd.exe /d /c 'psql -X --set=ON_ERROR_STOP=1 --set=VERBOSITY=terse -U postgres -d calendar < "C:\secure\legacy-import.sql"'
```

Adjust the connection options and file path for the approved local database.
The SQL is a single transaction and requires the `archived` lookup. The `-X`
and `ON_ERROR_STOP` options are required: an error stops `psql`, and its
connection closes without committing the transaction. Check the exit code and
verify aggregate counts and the legacy screen. A successful rerun should not
increase the number of matching legacy IDs.

## Later: approved OpenShift databases

After confirming namespace, pod, credentials, database, schema, permissions,
logging and backup readiness, the user can stream the same local file to `psql`
without copying it into the pod. For example, adapt the placeholders:

```powershell
cmd.exe /d /c 'oc exec -i -n <namespace> <postgres-pod> -- psql -X --set=ON_ERROR_STOP=1 --set=VERBOSITY=terse -U <db-user> -d <db-name> < "C:\secure\legacy-import.sql"'
```

Verify the exit code and aggregate counts. Do not put protected SQL into a
workflow, image, Kubernetes object, GitHub artifact or command-line argument.
This OpenShift example must be verified against the actual environment and its
approved operational process before use.
