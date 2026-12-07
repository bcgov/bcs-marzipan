-- ============================================================================
-- ACTIVITY HISTORY (dev fixture aligned with cabinet seed activities)
-- ============================================================================

INSERT INTO activity_history (
  activity_id,
  user_id,
  action_type,
  changes,
  notes,
  timestamp
)
SELECT
  v.activity_id,
  v.user_id,
  v.action_type,
  v.changes,
  v.notes,
  v.timestamp
FROM (
  VALUES
    (
      5,
      5,
      'created',
      '[{"field":"activityStatusId","oldValue":null,"newValue":1},{"field":"title","oldValue":null,"newValue":"Minister Bruce Banman announced a digital service refresh for Service BC locations in Skeena (Ter..."}]'::jsonb,
      'Initial entry created from regional planning intake.',
      TIMESTAMPTZ '2026-11-24 09:12:00.000-08'
    ),
    (
      5,
      13,
      'updated',
      '[{"field":"summary","oldValue":"STAKEHOLDER CALL: Minister Bruce Banman announced a digital service refresh for Service BC locations in Skeena (Terrace, Kitimat), expanding identity verification, permitting portals and connectivity with the BCDevExchange community.","newValue":"STAKEHOLDER CALL: Minister Bruce Banman announced a digital service refresh for Service BC locations in Skeena (Terrace, Kitimat), expanding identity verification, permitting portals and connectivity with the BCDevExchange community. Expanded online verification pilot noted."}]'::jsonb,
      'Expanded summary after CITZ review.',
      TIMESTAMPTZ '2026-11-28 13:45:00.000-08'
    ),
    (
      5,
      18,
      'reviewed',
      '[{"field":"activityStatusId","oldValue":3,"newValue":2}]'::jsonb,
      'Reviewed for morning briefing package.',
      TIMESTAMPTZ '2026-12-02 08:20:00.000-08'
    ),
    (
      11,
      9,
      'created',
      '[{"field":"activityStatusId","oldValue":null,"newValue":1},{"field":"title","oldValue":null,"newValue":"Minister Kiel Giddens discussed wildfire readiness and fibre supply certainty in North Shore, incl..."}]'::jsonb,
      'Created from forests forward calendar list.',
      TIMESTAMPTZ '2026-11-27 10:05:00.000-08'
    ),
    (
      11,
      14,
      'updated',
      '[{"field":"startDate","oldValue":"2026-12-09","newValue":"2026-12-11"},{"field":"startTime","oldValue":"13:00:00","newValue":"10:30:00"}]'::jsonb,
      'Timing adjusted to align with local availability.',
      TIMESTAMPTZ '2026-12-01 15:10:00.000-08'
    ),
    (
      16,
      12,
      'created',
      '[{"field":"activityStatusId","oldValue":null,"newValue":1},{"field":"isIssue","oldValue":null,"newValue":true}]'::jsonb,
      'Added from PSSG regional submissions.',
      TIMESTAMPTZ '2026-11-18 09:50:00.000-08'
    ),
    (
      16,
      18,
      'reviewed',
      '[{"field":"activityStatusId","oldValue":1,"newValue":2}]'::jsonb,
      'Reviewed for publication planning.',
      TIMESTAMPTZ '2026-12-05 15:35:00.000-08'
    ),
    (
      9,
      8,
      'updated',
      '[{"field":"isConfidential","oldValue":false,"newValue":true},{"field":"notes","oldValue":null,"newValue":"Hold details until stakeholder outreach is complete."}]'::jsonb,
      'Confidential flag added pending partner confirmation.',
      TIMESTAMPTZ '2026-11-22 11:05:00.000-08'
    ),
    (
      9,
      19,
      'changes_cancelled',
      '[{"field":"isConfidential","oldValue":true,"newValue":false}]'::jsonb,
      'Reverted draft-only edits after review discussion.',
      TIMESTAMPTZ '2026-11-25 16:10:00.000-08'
    ),
    (
      91,
      2,
      'created',
      '[{"field":"activityStatusId","oldValue":null,"newValue":1},{"field":"title","oldValue":null,"newValue":"First Ministers'' table prep briefing — Western Canada energy and trade coordination"}]'::jsonb,
      'Created for IGRS intergovernmental prep cycle.',
      TIMESTAMPTZ '2026-11-30 09:00:00.000-08'
    )
) AS v(activity_id, user_id, action_type, changes, notes, timestamp)
WHERE NOT EXISTS (
  SELECT 1
  FROM activity_history ah
  WHERE ah.activity_id = v.activity_id
    AND ah.user_id = v.user_id
    AND ah.action_type = v.action_type
    AND ah.timestamp = v.timestamp
);