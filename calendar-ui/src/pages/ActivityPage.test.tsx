/**
 * ActivityPage form readiness, restore button visibility,
 * and optimistic inline-edit lock behavior.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PERMISSIONS } from '@corpcal/shared/auth';
import {
  createMockActivityResponse,
  createMockTeamListItem,
} from '@corpcal/shared/test-utils';
import { tipTapDocJsonFromPlainText } from '@corpcal/shared/utils';

import type { FormLookupData } from '../hooks/useFormLookups';
import {
  ACTIVITY_EDIT_ACQUIRE_FAILURE_NETWORK,
  ACTIVITY_EDIT_CONNECTION_RESTORED_ALERT,
} from '../lib/activity-edit-session-messages';
import { TOAST_DURATION_MS } from '../lib/toast-durations';
import { ActivityPage, type ActivityPageProps } from './ActivityPage';

const { mockFetchActivity, mockUpdateActivityMutateAsync } = vi.hoisted(() => ({
  mockFetchActivity: vi.fn(),
  mockUpdateActivityMutateAsync: vi.fn(),
}));
vi.mock('../api/activitiesApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/activitiesApi')>();
  return {
    ...actual,
    fetchActivity: mockFetchActivity,
  };
});

/** Matches production Editor field access so `canViewActivityFieldScope` / `canEditActivityFieldScope` do not see undefined `permissions`. */
const mockEditorFieldPermissions: string[] = [
  PERMISSIONS.ACTIVITIES.NOTES_VIEW,
  PERMISSIONS.ACTIVITIES.NOTES_EDIT,
  PERMISSIONS.ACTIVITIES.LOOK_AHEAD_VIEW,
  PERMISSIONS.ACTIVITIES.LOOK_AHEAD_EDIT,
  PERMISSIONS.ACTIVITIES.TRANSLATIONS_EDIT,
];

vi.mock('@/components/ui/rich-text-field', () =>
  import('@/test-utils/rich-text-field-mock').then((m) => ({
    RichTextField: m.RichTextFieldMock,
  }))
);

vi.mock('sonner', async (importOriginal) => {
  const actual = await importOriginal<typeof import('sonner')>();
  return {
    ...actual,
    toast: {
      ...actual.toast,
      error: vi.fn(),
      success: vi.fn(),
      warning: vi.fn(),
    },
  };
});

const mockActivityWithLeadTeam: ActivityPageProps['activity'] =
  createMockActivityResponse({
    id: 1,
    displayId: 'ACT-1',
    title: 'Test Activity',
    leadTeamId: 5,
    activityStatus: 'Draft',
    canEdit: true,
    category: ['Test Category'],
    commsContacts: [{ userId: 1, name: 'Lead Contact', isLead: true }],
    summary: tipTapDocJsonFromPlainText('Test summary'),
  });

const mockLookupsReady: FormLookupData = {
  isLoading: false,
  hasError: false,
  categories: [
    {
      id: 1,
      name: 'test_category',
      displayName: 'Test Category',
      visibility: 'global',
    },
  ],
  organizations: [],
  ministries: [],
  users: [],
  eventPlanners: [],
  tags: [],
  activityStatuses: [],
  commsMaterials: [],
  translationLanguages: [],
  translationRequiredStatuses: [],
  governmentRepresentatives: [],
  newsReleaseDistributions: [],
  premierRequested: [],
  newsReleaseOrigins: [],
  newsReleaseOriginLookups: [],
  sharedWithTeams: [],
  quickShareGroups: [],
  dateStatuses: [],
  timeStatuses: [],
  venueStatuses: [],
};

const mockAcquire = vi.fn().mockResolvedValue({ ok: true as const });
const mockRelease = vi.fn().mockResolvedValue(undefined);
const mockSetLockedByOther = vi.fn();
const mockClearLockedByOther = vi.fn();
const mockRefreshLockFromServer = vi.fn().mockResolvedValue('idle');
const mockEnsureLockForSubmit = vi.fn().mockResolvedValue('ready');
const mockRefreshActivity = vi.fn().mockResolvedValue(undefined);

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const mockUseAuth = vi.fn();
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../hooks/useCalendar', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../hooks/useCalendar')>();
  return {
    ...actual,
    useRestoreActivity: () => ({ mutateAsync: vi.fn() }),
    useDeleteActivity: () => ({ mutateAsync: vi.fn() }),
    useSoftDeleteActivity: () => ({ mutateAsync: vi.fn() }),
    useUpdateActivity: () => ({
      mutateAsync: mockUpdateActivityMutateAsync,
      isPending: false,
    }),
    useRequestDeleteActivity: () => ({ mutateAsync: vi.fn() }),
  };
});

let mockLockState = 'idle';
let mockAcquireFailureReason:
  | 'locked-by-other'
  | 'time-lockout'
  | 'network'
  | 'unauthorized'
  | 'request-failed'
  | null = null;
const mockApplyExternalLockReleased = vi.fn();
const mockWasLockIdleExpired = vi.fn(() => false);
vi.mock('../hooks/useActivityLock', () => ({
  useActivityLock: () => ({
    lock: null,
    lockState: mockLockState,
    lockedByUsername: mockLockState === 'locked-by-other' ? 'Other User' : null,
    acquire: mockAcquire,
    release: mockRelease,
    releaseWithRetry: mockRelease,
    refreshLockFromServer: mockRefreshLockFromServer,
    ensureLockForSubmit: mockEnsureLockForSubmit,
    sendHeartbeat: vi.fn().mockResolvedValue('ok'),
    wasLockIdleExpired: mockWasLockIdleExpired,
    applyExternalLockReleased: mockApplyExternalLockReleased,
    setLockedByOther: mockSetLockedByOther,
    clearLockedByOther: mockClearLockedByOther,
    acquireFailureReason: mockAcquireFailureReason,
  }),
}));

vi.mock('../hooks/useLockoutEditCountdownToast', () => ({
  useLockoutEditCountdownToast: vi.fn(),
}));

let mockIsBlockedByRecurringLockout = false;
const mockRecurringLockoutSchedule = {
  isActive: true,
  startTimeOfDay: '09:00',
  endTimeOfDay: '10:00',
};
vi.mock('../hooks/useRecurringLockoutBanner', () => ({
  useRecurringEditLockout: () => ({
    isBlocked: mockIsBlockedByRecurringLockout,
    schedule: mockIsBlockedByRecurringLockout
      ? mockRecurringLockoutSchedule
      : null,
    banner: null,
  }),
  useRecurringLockoutBanner: () => null,
  RECURRING_LOCKOUT_BANNER_QUERY_KEY: ['banner', 'recurring-lockout', 'active'],
}));

let mockActivityWebSocketOptions: {
  onActivitySocketReconnect?: () => void;
  onLockReleased?: () => void;
  onDataUpdated?: () => void;
} = {};
let mockActivitySocketConnection:
  'connected' | 'reconnecting' | 'browser-offline' | 'disconnected' =
  'connected';
vi.mock('../hooks/useActivityWebSocket', () => ({
  useActivityWebSocket: (
    _activityId: number,
    options: typeof mockActivityWebSocketOptions
  ) => {
    mockActivityWebSocketOptions = options;
    return mockActivitySocketConnection;
  },
}));

vi.mock('../hooks/useLookups', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../hooks/useLookups')>();
  return {
    ...actual,
    useDateStatuses: () => ({ data: [] }),
  };
});

const mockUseFormLookups = vi.fn<() => FormLookupData>();
const mockUseLeadTeamOptions = vi.fn();

vi.mock('../hooks/useFormLookups', () => ({
  useFormLookups: () => mockUseFormLookups(),
}));

vi.mock('../hooks/useLeadTeamOptions', () => ({
  useLeadTeamOptions: () => mockUseLeadTeamOptions(),
}));

vi.mock('../hooks/useCommsContactCandidates', () => ({
  useCommsContactCandidates: () => ({ data: undefined }),
}));

vi.mock('../hooks/useCommsContactSync', () => ({
  useCommsContactSync: () => {},
}));

function buildActivityPageTree(
  activity: ActivityPageProps['activity'],
  refreshActivity: () => Promise<void>,
  queryClient: QueryClient,
  initialRoute: string
) {
  return (
    <MemoryRouter initialEntries={[initialRoute]}>
      <QueryClientProvider client={queryClient}>
        <Routes>
          <Route
            path="activity/:id"
            element={
              <ActivityPage
                activity={activity}
                refreshActivity={refreshActivity}
              />
            }
          />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

function renderActivityPage(overrides?: {
  activity?: ActivityPageProps['activity'];
  refreshActivity?: () => Promise<void>;
  initialRoute?: string;
}) {
  const activity = overrides?.activity ?? mockActivityWithLeadTeam;
  const refreshActivity = overrides?.refreshActivity ?? mockRefreshActivity;
  const initialRoute = overrides?.initialRoute ?? '/activity/1';
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const tree = buildActivityPageTree(
    activity,
    refreshActivity,
    queryClient,
    initialRoute
  );
  const result = render(tree);
  return {
    ...result,
    rerender: () =>
      result.rerender(
        buildActivityPageTree(
          activity,
          refreshActivity,
          queryClient,
          initialRoute
        )
      ),
  };
}

describe('ActivityPage form readiness', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockRelease.mockClear();
    mockAcquire.mockClear();
    mockLockState = 'idle';
    mockUseAuth.mockReturnValue({
      hasPermission: () => true,
      user: {
        id: 1,
        roleName: 'Editor',
        teamIds: [5],
        permissions: mockEditorFieldPermissions,
      },
    });
    mockUseFormLookups.mockReturnValue(mockLookupsReady);
  });

  it('renders form body with Lead team when lead team options have been fetched', async () => {
    mockUseLeadTeamOptions.mockReturnValue({
      data: [
        createMockTeamListItem({
          id: 5,
          name: 'Test Team',
          displayName: 'Test Team',
          primaryOrganizationId: 1,
          primaryOrganizationName: 'Ministry One',
          memberCount: 2,
        }),
      ],
      isFetched: true,
    });

    renderActivityPage();

    await expect(screen.findByText(/Lead team/)).resolves.toBeInTheDocument();
  });

  it('renders form body when activity has no leadTeamId even if lead options not fetched', async () => {
    mockUseLeadTeamOptions.mockReturnValue({
      data: [],
      isFetched: false,
    });

    renderActivityPage({
      activity: {
        ...mockActivityWithLeadTeam,
        leadTeamId: undefined as unknown as number,
      },
    });

    await expect(screen.findByText(/Lead team/)).resolves.toBeInTheDocument();
  });
});

describe('ActivityPage restore button visibility', () => {
  beforeEach(() => {
    mockLockState = 'idle';
    mockUseFormLookups.mockReturnValue(mockLookupsReady);
    mockUseLeadTeamOptions.mockReturnValue({
      data: [
        createMockTeamListItem({
          id: 5,
          name: 'T',
          displayName: 'Test',
          primaryOrganizationId: 1,
          primaryOrganizationName: 'M',
          memberCount: 1,
        }),
      ],
      isFetched: true,
    });
  });

  it('shows Restore when status is deleted and user has DELETE_ANY', async () => {
    mockUseAuth.mockReturnValue({
      hasPermission: (key: string) => key === PERMISSIONS.ACTIVITIES.DELETE_ANY,
      user: {
        id: 1,
        roleName: 'Admin',
        teamIds: [],
        permissions: mockEditorFieldPermissions,
      },
    });

    renderActivityPage({
      activity: {
        ...mockActivityWithLeadTeam,
        activityStatus: 'Deleted',
      },
    });

    await expect(
      screen.findByRole('button', { name: /Restore/i })
    ).resolves.toBeInTheDocument();
  });

  it('does not show Restore when status is deleted and user lacks DELETE_ANY', async () => {
    mockUseAuth.mockReturnValue({
      hasPermission: (key: string) => key !== PERMISSIONS.ACTIVITIES.DELETE_ANY,
      user: {
        id: 1,
        roleName: 'Editor',
        teamIds: [5],
        permissions: mockEditorFieldPermissions,
      },
    });

    renderActivityPage({
      activity: {
        ...mockActivityWithLeadTeam,
        activityStatus: 'Deleted',
      },
    });

    await screen.findByText(/Lead team/);
    expect(
      screen.queryByRole('button', { name: /Restore/i })
    ).not.toBeInTheDocument();
  });

  it('shows Restore when status is delete_requested and user has REQUEST_DELETE and is lead-team member', async () => {
    mockUseAuth.mockReturnValue({
      hasPermission: (key: string) =>
        key === PERMISSIONS.ACTIVITIES.REQUEST_DELETE,
      user: {
        id: 1,
        roleName: 'Editor',
        teamIds: [5],
        permissions: mockEditorFieldPermissions,
      },
    });

    renderActivityPage({
      activity: {
        ...mockActivityWithLeadTeam,
        activityStatus: 'Delete requested',
      },
    });

    await expect(
      screen.findByRole('button', { name: /Restore/i })
    ).resolves.toBeInTheDocument();
  });

  it('does not show Delete when status is deleted', async () => {
    mockUseAuth.mockReturnValue({
      hasPermission: (key: string) =>
        key === PERMISSIONS.ACTIVITIES.DELETE ||
        key === PERMISSIONS.ACTIVITIES.DELETE_ANY,
      user: {
        id: 1,
        roleName: 'Admin',
        teamIds: [5],
        permissions: mockEditorFieldPermissions,
      },
    });

    renderActivityPage({
      activity: {
        ...mockActivityWithLeadTeam,
        activityStatus: 'Deleted',
      },
    });

    await screen.findByText(/Lead team/);
    expect(
      screen.queryByRole('button', { name: /^Delete$/i })
    ).not.toBeInTheDocument();
  });

  it('shows Delete when status is active and user can delete', async () => {
    mockUseAuth.mockReturnValue({
      hasPermission: (key: string) => key === PERMISSIONS.ACTIVITIES.DELETE,
      user: {
        id: 1,
        roleName: 'Editor',
        teamIds: [5],
        permissions: mockEditorFieldPermissions,
      },
    });

    renderActivityPage({
      activity: {
        ...mockActivityWithLeadTeam,
        activityStatus: 'Draft',
      },
    });

    await expect(
      screen.findByRole('button', { name: /^Delete$/i })
    ).resolves.toBeInTheDocument();
  });
});

describe('ActivityPage optimistic inline edit', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockRelease.mockClear();
    mockApplyExternalLockReleased.mockClear();
    mockWasLockIdleExpired.mockClear().mockReturnValue(false);
    mockAcquire.mockClear().mockResolvedValue({ ok: true as const });
    mockRefreshLockFromServer.mockClear().mockResolvedValue('idle');
    mockEnsureLockForSubmit.mockClear().mockResolvedValue('ready');
    mockFetchActivity.mockClear().mockResolvedValue(mockActivityWithLeadTeam);
    mockUpdateActivityMutateAsync.mockClear();
    mockActivityWebSocketOptions = {};
    mockActivitySocketConnection = 'connected';
    mockLockState = 'idle';
    mockAcquireFailureReason = null;
    mockIsBlockedByRecurringLockout = false;
    mockUseFormLookups.mockReturnValue(mockLookupsReady);
    mockUseLeadTeamOptions.mockReturnValue({
      data: [
        createMockTeamListItem({
          id: 5,
          name: 'Test',
          displayName: 'Test',
          primaryOrganizationId: 1,
          primaryOrganizationName: 'M',
          memberCount: 1,
        }),
      ],
      isFetched: true,
    });
    mockUseAuth.mockReturnValue({
      hasPermission: () => true,
      user: {
        id: 1,
        roleName: 'Editor',
        teamIds: [5],
        permissions: mockEditorFieldPermissions,
      },
    });
  });

  it('does not show Edit button (removed in optimistic model)', async () => {
    renderActivityPage();

    await screen.findByText(/Lead team/);
    expect(
      screen.queryByRole('button', { name: /^Edit$/i })
    ).not.toBeInTheDocument();
  });

  it('keeps Save disabled until edit lock and dirty', async () => {
    renderActivityPage();

    await screen.findByText(/Lead team/);
    const save = screen.getByRole('button', { name: /^Save$/i });
    expect(save).toBeDisabled();
  });

  it('does not render placeholder text in the activity form', async () => {
    renderActivityPage();

    const titleField = await screen.findByRole('textbox', { name: /Title/i });
    expect(titleField).not.toHaveAttribute('placeholder');
    expect(
      screen.queryByPlaceholderText(
        /Enter activity title|Select categories|Select lead team|Select news release origin/i
      )
    ).not.toBeInTheDocument();
  });

  it('shows Discard changes and enables Save after edits when lock is owned', async () => {
    mockLockState = 'owned';
    const user = userEvent.setup();
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    await user.click(titleTextarea);
    await user.type(titleTextarea, 'X');

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /^Discard changes$/i })
      ).toBeInTheDocument()
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Save$/i })).not.toBeDisabled()
    );

    await user.click(screen.getByRole('checkbox', { name: /Issue/i }));

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /^Discard changes$/i })
      ).toBeInTheDocument()
    );
  });

  it('preserves dirty values and reacquires after a socket reconnect', async () => {
    mockLockState = 'owned';
    const user = userEvent.setup();
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    await user.type(titleTextarea, ' unsaved');
    await waitFor(() => expect(mockAcquire).toHaveBeenCalled());

    act(() => {
      mockActivityWebSocketOptions.onActivitySocketReconnect?.();
    });

    await waitFor(() =>
      expect(mockEnsureLockForSubmit).toHaveBeenCalledTimes(1)
    );
    expect(titleTextarea).toHaveValue('Test Activity unsaved');
    expect(
      screen.queryByText(/unsaved changes were discarded/i)
    ).not.toBeInTheDocument();
  });

  it('does not reacquire after idle expiry until the user resumes', async () => {
    mockLockState = 'owned';
    const user = userEvent.setup();
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    await user.type(titleTextarea, ' unsaved');
    await waitFor(() => expect(mockAcquire).toHaveBeenCalled());

    mockWasLockIdleExpired.mockReturnValue(true);
    act(() => {
      mockActivityWebSocketOptions.onLockReleased?.();
    });

    await screen.findByText(/ended due to inactivity/i);
    expect(mockApplyExternalLockReleased).toHaveBeenCalled();
    expect(titleTextarea).toHaveValue('Test Activity unsaved');

    act(() => {
      mockActivityWebSocketOptions.onActivitySocketReconnect?.();
    });
    await waitFor(() => expect(mockRefreshLockFromServer).toHaveBeenCalled());
    expect(mockEnsureLockForSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/ended due to inactivity/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Resume editing/i }));

    await waitFor(() =>
      expect(mockEnsureLockForSubmit).toHaveBeenCalledTimes(1)
    );
    await waitFor(() =>
      expect(
        screen.queryByText(/ended due to inactivity/i)
      ).not.toBeInTheDocument()
    );
    expect(titleTextarea).toHaveValue('Test Activity unsaved');
  });

  it.each([false, true])(
    'keeps an idle-expired owned session blocked until resume (server changed: %s)',
    async (serverChanged) => {
      mockLockState = 'owned';
      const user = userEvent.setup();
      renderActivityPage();

      const titleTextarea = await screen.findByRole('textbox', {
        name: /Title/i,
      });
      await user.type(titleTextarea, ' unsaved');
      await waitFor(() => expect(mockAcquire).toHaveBeenCalled());

      mockWasLockIdleExpired.mockReturnValue(true);
      act(() => {
        mockActivityWebSocketOptions.onLockReleased?.();
      });
      await screen.findByText(/ended due to inactivity/i);

      mockRefreshLockFromServer.mockResolvedValue('owned');
      if (serverChanged) {
        mockFetchActivity.mockResolvedValue(
          createMockActivityResponse({
            ...mockActivityWithLeadTeam,
            title: 'Other tab title',
            lastUpdatedDateTime: '2030-01-01T00:00:00.000Z',
          })
        );
      }
      await act(async () => {
        mockActivityWebSocketOptions.onActivitySocketReconnect?.();
        await Promise.resolve();
      });

      expect(mockRefreshLockFromServer).toHaveBeenCalled();
      expect(screen.getByText(/ended due to inactivity/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Save$/i })).toBeDisabled();
      expect(mockFetchActivity).not.toHaveBeenCalled();
      expect(mockEnsureLockForSubmit).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: /Resume editing/i }));

      await waitFor(() => expect(mockFetchActivity).toHaveBeenCalledTimes(1));
      if (serverChanged) {
        await screen.findByText(/updated elsewhere/i);
        expect(screen.getByRole('button', { name: /^Save$/i })).toBeDisabled();
      } else {
        await waitFor(() =>
          expect(screen.getByRole('button', { name: /^Save$/i })).toBeEnabled()
        );
      }
      expect(mockEnsureLockForSubmit).not.toHaveBeenCalled();
      expect(titleTextarea).toHaveValue('Test Activity unsaved');
    }
  );

  it.each(['onActivitySocketReconnect', 'onDataUpdated'] as const)(
    'preserves an in-flight explicit resume across %s',
    async (event) => {
      mockLockState = 'owned';
      const user = userEvent.setup();
      renderActivityPage();

      const titleTextarea = await screen.findByRole('textbox', {
        name: /Title/i,
      });
      await user.type(titleTextarea, ' unsaved');
      await waitFor(() => expect(mockAcquire).toHaveBeenCalled());

      mockWasLockIdleExpired.mockReturnValue(true);
      act(() => {
        mockActivityWebSocketOptions.onLockReleased?.();
      });
      await screen.findByText(/ended due to inactivity/i);

      let resolveFetch!: (activity: typeof mockActivityWithLeadTeam) => void;
      const pendingFetch = new Promise<typeof mockActivityWithLeadTeam>(
        (resolve) => {
          resolveFetch = resolve;
        }
      );
      mockFetchActivity.mockReturnValueOnce(pendingFetch);
      await user.click(screen.getByRole('button', { name: /Resume editing/i }));
      await waitFor(() => expect(mockFetchActivity).toHaveBeenCalledTimes(1));

      act(() => {
        mockActivityWebSocketOptions[event]?.();
      });
      await act(async () => {
        resolveFetch(mockActivityWithLeadTeam);
        await pendingFetch;
      });

      await waitFor(() =>
        expect(mockEnsureLockForSubmit).toHaveBeenCalledTimes(1)
      );
      expect(mockFetchActivity).toHaveBeenCalledTimes(1);
      expect(
        screen.queryByText(/ended due to inactivity/i)
      ).not.toBeInTheDocument();
      expect(titleTextarea).toHaveValue('Test Activity unsaved');

      mockWasLockIdleExpired.mockReturnValue(false);
      act(() => {
        mockActivityWebSocketOptions[event]?.();
      });
      await waitFor(() =>
        expect(mockEnsureLockForSubmit).toHaveBeenCalledTimes(2)
      );
      expect(mockFetchActivity).toHaveBeenCalledTimes(2);
    }
  );

  it('resumes an idle-expired session after a custom control edit', async () => {
    mockLockState = 'owned';
    const user = userEvent.setup();
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    await user.type(titleTextarea, ' unsaved');
    await waitFor(() => expect(mockAcquire).toHaveBeenCalled());

    mockWasLockIdleExpired.mockReturnValue(true);
    act(() => {
      mockActivityWebSocketOptions.onLockReleased?.();
    });
    await screen.findByText(/ended due to inactivity/i);

    await user.click(screen.getByRole('checkbox', { name: /Issue/i }));

    await waitFor(() =>
      expect(mockEnsureLockForSubmit).toHaveBeenCalledTimes(1)
    );
    await waitFor(() =>
      expect(
        screen.queryByText(/ended due to inactivity/i)
      ).not.toBeInTheDocument()
    );
    expect(titleTextarea).toHaveValue('Test Activity unsaved');
  });

  it('auto-recovers when the lock is released for a non-idle reason', async () => {
    mockLockState = 'owned';
    const user = userEvent.setup();
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    await user.type(titleTextarea, ' unsaved');
    await waitFor(() => expect(mockAcquire).toHaveBeenCalled());

    act(() => {
      mockActivityWebSocketOptions.onLockReleased?.();
    });

    await waitFor(() =>
      expect(mockEnsureLockForSubmit).toHaveBeenCalledTimes(1)
    );
    expect(
      screen.queryByText(/ended due to inactivity/i)
    ).not.toBeInTheDocument();
  });

  it('preserves dirty values and blocks confirm when the server version changed', async () => {
    mockLockState = 'owned';
    mockFetchActivity.mockResolvedValue(
      createMockActivityResponse({
        ...mockActivityWithLeadTeam,
        title: 'Other user title',
        lastUpdatedDateTime: '2030-01-01T00:00:00.000Z',
      })
    );
    const user = userEvent.setup();
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    await user.type(titleTextarea, ' unsaved');
    await waitFor(() => expect(mockAcquire).toHaveBeenCalled());

    act(() => {
      mockActivityWebSocketOptions.onDataUpdated?.();
    });

    await screen.findByText(/updated elsewhere/i);
    expect(titleTextarea).toHaveValue('Test Activity unsaved');
    expect(mockEnsureLockForSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /^Save$/i })).toBeDisabled();
  });

  it('discards custom-control edits via DiscardActivityChangesDialog when lock is owned', async () => {
    mockLockState = 'owned';
    mockRelease.mockClear();
    const user = userEvent.setup();
    renderActivityPage({
      activity: createMockActivityResponse({
        ...mockActivityWithLeadTeam,
        isIssue: false,
      }),
    });

    const issueCheckbox = await screen.findByRole('checkbox', {
      name: /Issue/i,
    });
    expect(issueCheckbox).not.toBeChecked();

    await user.click(issueCheckbox);

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /^Discard changes$/i })
      ).toBeInTheDocument()
    );
    expect(issueCheckbox).toBeChecked();

    await user.click(
      screen.getByRole('button', { name: /^Discard changes$/i })
    );

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('heading', { name: /Discard 2 changes\?/i })
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Issue:/i)).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Look Ahead section:/i)
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: /^Discard$/i })
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(mockRelease).toHaveBeenCalled();
      expect(
        screen.getByRole('checkbox', { name: /Issue/i })
      ).not.toBeChecked();
    });
  });

  it('shows Review when user has activities.review', async () => {
    mockUseAuth.mockReturnValue({
      hasPermission: (key: string) =>
        key === PERMISSIONS.ACTIVITIES.EDIT ||
        key === PERMISSIONS.ACTIVITIES.CREATE ||
        key === PERMISSIONS.ACTIVITIES.REVIEW,
      user: {
        id: 1,
        roleName: 'Editor',
        teamIds: [5],
        permissions: mockEditorFieldPermissions,
      },
    });

    renderActivityPage();

    await screen.findByText(/Lead team/);
    expect(
      screen.getByRole('button', { name: /^(Save and )?Review$/i })
    ).toBeInTheDocument();
  });

  it('does not show Review without activities.review', async () => {
    mockUseAuth.mockReturnValue({
      hasPermission: (key: string) => key !== PERMISSIONS.ACTIVITIES.REVIEW,
      user: {
        id: 1,
        roleName: 'Editor',
        teamIds: [5],
        permissions: mockEditorFieldPermissions,
      },
    });

    renderActivityPage();

    await screen.findByText(/Lead team/);
    expect(
      screen.queryByRole('button', { name: /^(Save and )?Review$/i })
    ).not.toBeInTheDocument();
  });

  it('submits scheduling snapshot on clean complete-only for all-day activities', async () => {
    const allDayReviewedActivity = createMockActivityResponse({
      isAllDay: true,
      startDate: '2025-01-15',
      endDate: '2025-01-15',
      startTime: null,
      endTime: null,
      dateStatusId: 2,
      timeStatusId: 2,
      activityStatus: 'Reviewed',
      activityStatusId: 2,
      canEdit: true,
      markCompleteEligible: true,
    });
    mockUpdateActivityMutateAsync.mockResolvedValue(allDayReviewedActivity);

    mockUseAuth.mockReturnValue({
      hasPermission: (key: string) =>
        key !== PERMISSIONS.ACTIVITIES.REVIEW &&
        (key === PERMISSIONS.ACTIVITIES.COMPLETE ||
          key === PERMISSIONS.ACTIVITIES.EDIT ||
          mockEditorFieldPermissions.includes(key)),
      user: {
        id: 1,
        roleName: 'Editor',
        teamIds: [5],
        permissions: [
          ...mockEditorFieldPermissions,
          PERMISSIONS.ACTIVITIES.COMPLETE,
        ],
      },
    });

    const user = userEvent.setup();
    renderActivityPage({ activity: allDayReviewedActivity });

    await screen.findByText(/Lead team/);
    await user.click(screen.getByRole('button', { name: /^Complete$/i }));

    const dialog = await screen.findByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /^Confirm$/i })
    );

    await waitFor(() =>
      expect(mockUpdateActivityMutateAsync).toHaveBeenCalled()
    );

    const { data } = mockUpdateActivityMutateAsync.mock.calls[0][0] as {
      data: Record<string, unknown>;
    };
    expect(data).toMatchObject({
      markAsCompleted: true,
      isAllDay: true,
      dateStatusId: 2,
      timeStatusId: 2,
      startDate: '2025-01-15',
      endDate: '2025-01-15',
      startTime: null,
      endTime: null,
    });
  });

  it('typing in a text field triggers lock acquisition', async () => {
    const user = userEvent.setup();
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    await user.click(titleTextarea);
    await user.type(titleTextarea, 'X');

    await waitFor(() => expect(mockAcquire).toHaveBeenCalledTimes(1));
  });

  it('does not acquire edit lock while initial lock status is still checking', async () => {
    mockLockState = 'checking';
    const user = userEvent.setup();
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    await user.click(titleTextarea);
    await user.type(titleTextarea, 'X');

    await act(() => Promise.resolve());
    expect(mockAcquire).not.toHaveBeenCalled();
  });

  it('does not acquire edit lock from intent while lock state is acquiring', async () => {
    mockLockState = 'acquiring';
    const user = userEvent.setup();
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    await user.click(titleTextarea);
    await user.type(titleTextarea, 'X');

    await act(() => Promise.resolve());
    expect(mockAcquire).not.toHaveBeenCalled();
  });

  it('shows connection alert and read-only fields when offline before editing', async () => {
    mockActivitySocketConnection = 'browser-offline';
    const user = userEvent.setup();
    renderActivityPage();

    expect(
      await screen.findByText(/You are offline\. Reconnect to make changes\./i)
    ).toBeInTheDocument();

    const titleTextarea = screen.getByRole('textbox', { name: /Title/i });
    expect(titleTextarea).toHaveAttribute('readonly');

    await user.click(titleTextarea);
    await user.type(titleTextarea, 'X');

    await act(() => Promise.resolve());
    expect(mockAcquire).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('shows connection restored alert after reconnect when user saw offline alert', async () => {
    mockActivitySocketConnection = 'browser-offline';
    const { rerender } = renderActivityPage();

    expect(
      await screen.findByText(/You are offline\. Reconnect to make changes\./i)
    ).toBeInTheDocument();

    mockActivitySocketConnection = 'connected';
    rerender();

    expect(
      await screen.findByText(ACTIVITY_EDIT_CONNECTION_RESTORED_ALERT)
    ).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('keeps fields editable when offline during an active edit session', async () => {
    mockLockState = 'owned';
    mockActivitySocketConnection = 'browser-offline';
    const user = userEvent.setup();
    renderActivityPage();

    expect(
      await screen.findByText(/You are offline\. Reconnect to make changes\./i)
    ).toBeInTheDocument();

    const titleTextarea = screen.getByRole('textbox', { name: /Title/i });
    expect(titleTextarea).not.toHaveAttribute('readonly');

    await user.type(titleTextarea, ' offline edit');
    await waitFor(() =>
      expect(titleTextarea).toHaveValue('Test Activity offline edit')
    );
    expect(mockAcquire).not.toHaveBeenCalled();
  });

  it('does not toast network acquire failures while connection is blocked', async () => {
    mockActivitySocketConnection = 'reconnecting';
    mockAcquire.mockResolvedValue({
      ok: false,
      reason: 'network',
      lockedByUsername: null,
    });
    const user = userEvent.setup();
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    await user.click(titleTextarea);
    await user.type(titleTextarea, 'X');

    await act(() => Promise.resolve());
    expect(mockAcquire).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('shows network toast when acquire fails while connected', async () => {
    mockAcquire.mockResolvedValue({
      ok: false,
      reason: 'network',
      lockedByUsername: null,
    });
    const user = userEvent.setup();
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    await user.click(titleTextarea);
    await user.type(titleTextarea, 'X');

    await waitFor(() => expect(mockAcquire).toHaveBeenCalled());
    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(
        ACTIVITY_EDIT_ACQUIRE_FAILURE_NETWORK,
        { duration: TOAST_DURATION_MS.error }
      )
    );
  });

  it('resets form and shows error toast when lock acquisition fails', async () => {
    mockAcquire.mockResolvedValue({
      ok: false,
      reason: 'locked-by-other',
      lockedByUsername: 'Other User',
    });
    const user = userEvent.setup();
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    await user.click(titleTextarea);
    await user.type(titleTextarea, 'X');

    await waitFor(() => expect(mockAcquire).toHaveBeenCalled());
    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(
        'Cannot edit. Other User has started editing this activity.',
        { duration: TOAST_DURATION_MS.error }
      )
    );
  });

  it('form controls are enabled for optimistic edit when user may edit', async () => {
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    expect(titleTextarea).not.toBeDisabled();
  });

  it('disables form fields when API canEdit is false', async () => {
    renderActivityPage({
      activity: {
        ...mockActivityWithLeadTeam,
        canEdit: false,
      },
    });

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    expect(titleTextarea).toHaveAttribute('readonly');
  });

  it('form is read-only when locked by another user', async () => {
    mockLockState = 'locked-by-other';
    renderActivityPage();

    await screen.findByText(/Lead team/);
    const lockBanner = screen.getByRole('alert');
    expect(lockBanner).toHaveTextContent(/Other User/);
    const titleTextarea = screen.getByRole('textbox', { name: /Title/i });
    expect(titleTextarea).toHaveAttribute('readonly');
  });

  it('form is read-only during recurring edit lockout', async () => {
    mockIsBlockedByRecurringLockout = true;
    renderActivityPage();

    await screen.findByText(/Lead team/);
    const lockoutBanner = screen.getByRole('alert');
    expect(lockoutBanner).toHaveTextContent(/locked until/i);
    expect(lockoutBanner).toHaveTextContent(/read-only/i);
    const titleTextarea = screen.getByRole('textbox', { name: /Title/i });
    expect(titleTextarea).toHaveAttribute('readonly');
  });

  it('clears lockout banner and read-only when recurring lockout ends', async () => {
    mockIsBlockedByRecurringLockout = true;
    const view = renderActivityPage();

    await screen.findByText(/Lead team/);
    expect(screen.getByRole('alert')).toHaveTextContent(/read-only/i);

    mockIsBlockedByRecurringLockout = false;
    view.rerender();

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
    const titleTextarea = screen.getByRole('textbox', { name: /Title/i });
    expect(titleTextarea).not.toHaveAttribute('readonly');
  });

  it('does not show Review during recurring edit lockout', async () => {
    mockIsBlockedByRecurringLockout = true;
    mockUseAuth.mockReturnValue({
      hasPermission: (key: string) =>
        key === PERMISSIONS.ACTIVITIES.EDIT ||
        key === PERMISSIONS.ACTIVITIES.CREATE ||
        key === PERMISSIONS.ACTIVITIES.REVIEW,
      user: {
        id: 1,
        roleName: 'Editor',
        teamIds: [5],
        permissions: [
          ...mockEditorFieldPermissions,
          PERMISSIONS.ACTIVITIES.REVIEW,
        ],
      },
    });

    renderActivityPage();

    await screen.findByText(/Lead team/);
    expect(
      screen.queryByRole('button', { name: /^(Save and )?Review$/i })
    ).not.toBeInTheDocument();
  });

  it('does not acquire edit lock while recurring lockout is active', async () => {
    mockIsBlockedByRecurringLockout = true;
    const user = userEvent.setup();
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    await user.click(titleTextarea);
    await user.type(titleTextarea, 'X');

    await act(() => Promise.resolve());
    expect(mockAcquire).not.toHaveBeenCalled();
  });
});

describe('ActivityPage clone button', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockAcquire.mockClear().mockResolvedValue({ ok: true as const });
    mockActivitySocketConnection = 'connected';
    mockLockState = 'idle';
    mockIsBlockedByRecurringLockout = false;
    mockUseFormLookups.mockReturnValue(mockLookupsReady);
    mockUseLeadTeamOptions.mockReturnValue({
      data: [
        createMockTeamListItem({
          id: 5,
          name: 'Test',
          displayName: 'Test',
          primaryOrganizationId: 1,
          primaryOrganizationName: 'M',
          memberCount: 1,
        }),
      ],
      isFetched: true,
    });
  });

  const cloneEligibleEditorAuth = {
    hasPermission: (key: string) =>
      key === PERMISSIONS.ACTIVITIES.CREATE ||
      key === PERMISSIONS.ACTIVITIES.EDIT,
    user: {
      id: 1,
      roleName: 'Editor',
      teamIds: [5],
      permissions: [
        ...mockEditorFieldPermissions,
        PERMISSIONS.ACTIVITIES.CREATE,
        PERMISSIONS.ACTIVITIES.EDIT,
      ],
    },
  };

  it('renders Clone button for an editor with create permission and edit eligibility', async () => {
    mockUseAuth.mockReturnValue(cloneEligibleEditorAuth);
    renderActivityPage();

    await expect(
      screen.findByRole('button', { name: /^Clone$/i })
    ).resolves.toBeInTheDocument();
  });

  it('hides Clone button for view-only users (lacking edit eligibility)', async () => {
    mockUseAuth.mockReturnValue({
      hasPermission: (key: string) => key === PERMISSIONS.ACTIVITIES.CREATE,
      user: {
        id: 1,
        roleName: 'Editor',
        teamIds: [5],
        permissions: [
          ...mockEditorFieldPermissions,
          PERMISSIONS.ACTIVITIES.CREATE,
        ],
      },
    });

    renderActivityPage({
      activity: { ...mockActivityWithLeadTeam, canEdit: false },
    });

    await screen.findByText(/Lead team/);
    expect(
      screen.queryByRole('button', { name: /^Clone$/i })
    ).not.toBeInTheDocument();
  });

  it('hides Clone button when user lacks create permission', async () => {
    mockUseAuth.mockReturnValue({
      hasPermission: (key: string) => key === PERMISSIONS.ACTIVITIES.EDIT,
      user: {
        id: 1,
        roleName: 'Editor',
        teamIds: [5],
        permissions: [
          ...mockEditorFieldPermissions,
          PERMISSIONS.ACTIVITIES.EDIT,
        ],
      },
    });

    renderActivityPage();

    await screen.findByText(/Lead team/);
    expect(
      screen.queryByRole('button', { name: /^Clone$/i })
    ).not.toBeInTheDocument();
  });

  it('hides Clone button on a blocked activity when user lacks delete.any', async () => {
    mockUseAuth.mockReturnValue(cloneEligibleEditorAuth);

    renderActivityPage({
      activity: { ...mockActivityWithLeadTeam, activityStatus: 'Deleted' },
    });

    await screen.findByText(/Lead team/);
    expect(
      screen.queryByRole('button', { name: /^Clone$/i })
    ).not.toBeInTheDocument();
  });

  it('disables Clone button when the activity is locked by another user', async () => {
    mockUseAuth.mockReturnValue(cloneEligibleEditorAuth);
    mockLockState = 'locked-by-other';
    renderActivityPage();

    const cloneBtn = await screen.findByRole('button', { name: /^Clone$/i });
    expect(cloneBtn).toBeDisabled();
  });

  it('disables Clone button when offline', async () => {
    mockUseAuth.mockReturnValue(cloneEligibleEditorAuth);
    mockActivitySocketConnection = 'disconnected';
    renderActivityPage();

    const cloneBtn = await screen.findByRole('button', { name: /^Clone$/i });
    expect(cloneBtn).toBeDisabled();
  });

  it('disables Clone button when the form has unsaved changes', async () => {
    mockUseAuth.mockReturnValue(cloneEligibleEditorAuth);
    mockLockState = 'owned';
    mockAcquire.mockResolvedValue({ ok: true as const });
    const user = userEvent.setup();
    renderActivityPage();

    const titleTextarea = await screen.findByRole('textbox', {
      name: /Title/i,
    });
    await user.click(titleTextarea);
    await user.type(titleTextarea, 'X');

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /^Discard changes$/i })
      ).toBeInTheDocument()
    );
    const cloneBtn = screen.getByRole('button', { name: /^Clone$/i });
    expect(cloneBtn).toBeDisabled();
  });
});
