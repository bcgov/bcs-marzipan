export const ACTIVITY_LIST_REPORT_DIALOG_UI_KEY = 'activityListReportDialogUi';

export type ActivityListReportDialogUi = {
  filtersExpanded: boolean;
};

export function buildDefaultActivityListReportDialogUi(): ActivityListReportDialogUi {
  return { filtersExpanded: false };
}

export function loadActivityListReportDialogUi(): ActivityListReportDialogUi {
  if (typeof sessionStorage === 'undefined') {
    return buildDefaultActivityListReportDialogUi();
  }
  try {
    const raw = sessionStorage.getItem(ACTIVITY_LIST_REPORT_DIALOG_UI_KEY);
    if (!raw) return buildDefaultActivityListReportDialogUi();
    const parsed = JSON.parse(raw) as Partial<ActivityListReportDialogUi>;
    return {
      ...buildDefaultActivityListReportDialogUi(),
      ...parsed,
    };
  } catch {
    return buildDefaultActivityListReportDialogUi();
  }
}

export function saveActivityListReportDialogUi(
  ui: ActivityListReportDialogUi
): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(
      ACTIVITY_LIST_REPORT_DIALOG_UI_KEY,
      JSON.stringify(ui)
    );
  } catch {
    /* private mode */
  }
}
