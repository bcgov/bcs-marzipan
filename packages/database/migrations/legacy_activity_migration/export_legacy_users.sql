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