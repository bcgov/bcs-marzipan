# Management tables UX

This document describes the UX patterns used in the **Users** and **Teams** management tables. The **Users** table is the exemplar; follow its structure (tabs, filters, sort, table summary, table, pagination) when adding or changing similar screens.

## Exemplar reference

- **Page:** `src/pages/UserManagement.tsx` – tabs (Users / Teams), team modals/drawers, user create modal.
- **User detail:** `src/pages/UserDetailPage.tsx` – edit, transfer, change log, account actions (replaces list-level user actions).
- **Tab content:** `src/components/users/UsersTabContent.tsx` – filters, summary bar, clickable table rows, pagination.
- **Filters:** `src/components/users/UserManagementFilters.tsx` – keyword, multi-select filters, sort dropdown.

## Key UX improvements

### 1. Sticky header

The table header stays visible while the body scrolls so column labels remain in view.

```tsx
<thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 shadow-[0_1px_0_0_rgba(0,0,0,0.05)]">
```

The scroll container is the **wrapper div** (see below), not the window, so `sticky top-0` is relative to that container.

### 2. Scroll container height (fixed vs viewport fill)

**Management pages** (activity list, Users/Teams, Global History) use **`TableScrollContainer` with `layout="fill"`** inside `ManagementTableViewport` + flex `ContentSection`, with route-scoped shell classes in `Layout.tsx` (`SidebarInset` `overflow-hidden`, `PageContainer` `flex-1 flex-col min-h-0`). The table area grows to consume remaining viewport height; only the inner scroll div scrolls.

```tsx
<ManagementTableViewport>
  <FilterSection>...</FilterSection>
  <ContentSection className="flex min-h-0 flex-1 flex-col">
    <TableContentSummary ... />
    <TableScrollContainer ref={tableScrollRef} layout="fill">
      <table ...>
    </TableScrollContainer>
    <TablePagination scrollContainerRef={tableScrollRef} ... />
  </ContentSection>
</ManagementTableViewport>
```

**Teams** follows the same viewport pattern as Users but does not paginate (full list in the scroll area).

**Other surfaces** (e.g. report preview) may still use default **`layout="fixed"`** and `TABLE_SCROLL_HEIGHT` / `REPORT_PRINT_PREVIEW_SCROLL_HEIGHT` from `tableConstants.ts`.

- Outer div: `tableContainer` + (`flex-1 min-h-0` when filling, or explicit `height` when fixed).
- Inner div: `tableScrollWrapper` + ref for scroll-to-top on pagination.

**New management table page:** use `ManagementTableViewport` + `layout="fill"` on the page, and add its exact route to `MANAGEMENT_TABLE_VIEWPORT_ROUTE_MATCHES` in `managementTableViewportRoutes.ts` so `Layout.tsx` applies the flex shell (`SidebarInset` `overflow-hidden`, `PageContainer` / outlet wrapper `flex-1 min-h-0 flex-col`). Without that registration, the page keeps window scroll and the table will not fill the viewport.

### 3. Scroll-to-top on explicit page/size changes

When the user changes page or page size, scroll the table body back to the top so they see the new page from the start. The preferred approach is to pass the scroll container ref to `TablePagination`; it will scroll that container to top after each page or page-size change.

```tsx
const tableScrollRef = useRef<HTMLDivElement>(null);

<TableScrollContainer ref={tableScrollRef}>
  ...
</TableScrollContainer>
<TablePagination
  onPageChange={(p) => setPagination((prev) => ({ ...prev, pageIndex: p - 1 }))}
  onPageSizeChange={(ps) => setPagination((prev) => ({ ...prev, pageSize: ps, pageIndex: 0 }))}
  scrollContainerRef={tableScrollRef}
  ...
/>
```

If you do not pass `scrollContainerRef`, you can still scroll in your `onPageChange` / `onPageSizeChange` callbacks (e.g. `tableScrollRef.current?.scrollTo({ top: 0 })`).

### 4. Skeleton rows while loading

Show a fixed number of skeleton rows in the tbody during the initial fetch so the table doesn’t pop from empty to full. Match column count and approximate cell widths for a stable layout.

```tsx
const SKELETON_ROW_COUNT = 8;

{isLoading ? (
  Array.from({ length: SKELETON_ROW_COUNT }, (_, i) => (
    <tr key={i} className="border-b border-slate-100" aria-hidden>
      <td className="px-4 py-3"><Skeleton className="h-5 w-28" /></td>
      ...
    </tr>
  ))
) : (
  // data rows or empty state
)}
```

Use `aria-hidden` on skeleton rows so they’re ignored by assistive tech.

### 5. Percentage column widths (no width jump)

Use `table-fixed` plus a `<colgroup>` with percentage widths so column widths don’t change when content or filters change.

```tsx
<table
  className="w-full min-w-[640px] table-fixed border-collapse"
  role="grid"
  aria-colcount={TABLE_COLUMN_COUNT}
>
  <colgroup>
    <col style={{ width: '16%' }} />
    <col style={{ width: '20%' }} />
    ...
  </colgroup>
  <thead>...</thead>
  <tbody>...</tbody>
</table>
```

Set `TABLE_COLUMN_COUNT` to the number of columns and use it for empty-state `colSpan`.

### 6. Structure order (filter + content sections)

Use the shared layout primitives for every filterable table or list:

1. **`FilterSection`** – filter inputs, optional date quick picks, then **`TableFilterSummary`** (“Filtering by…” + info popover + Reset all). The summary row always reserves `min-h-9` so content below does not shift when filters become active.
2. **`ContentSection`** – **`TableContentSummary`** (“Showing N items”, boolean toggles, view actions), then the scroll container / table.
3. **`TablePagination`** – only when there is at least one item; wire `onPageChange` / `onPageSizeChange` and pass `scrollContainerRef={tableScrollRef}` for scroll-to-top on page/size change.

Exemplar (Users tab):

```tsx
<FilterSection>
  <UserManagementFilters ... />
  <TableFilterSummary appliedFilterTypeLabels={...} onClearFilters={...} />
</FilterSection>
<ContentSection>
  <TableContentSummary count={...} filters={[showInactiveToggle]} />
  <TableScrollContainer ref={tableScrollRef} layout="fill">...</TableScrollContainer>
  <TablePagination ... />
</ContentSection>
```

Activity list pagination sits inside `ContentSection` as well (same as Users).

`TableSummaryBar` remains available as a composition of filter + count rows when both belong in one block.

### 7. Sort

- Use `SortIndicator` in sortable `<th>` cells; pass `sortKey`, `sortDirection`, and column id.
- Drive sort state from the parent (e.g. `UsersTabContent`) and pass a single `onSortChange(key, direction)` to the filters component, which can use `SortDropdown` or equivalent.

### 8. Clickable rows (Users table, Activity table)

Whole data rows navigate to a detail view on click or Enter/Space. Use the shared helpers in `tableRowNavigation.ts` so behavior stays consistent:

- Ignore clicks on links, buttons, and anything marked `data-no-row-nav`.
- Do not navigate when the user has selected text in the row (copy/paste).

```tsx
import {
  handleTableRowClick,
  handleTableRowKeyDown,
} from '@/components/table/tableRowNavigation';

<tr
  role="button"
  aria-label={`View user ${displayName(user)}`}
  tabIndex={0}
  className={`${tableBodyRow} group cursor-pointer focus-visible:bg-accent/30 focus-visible:outline-none`}
  onClick={(e) => {
    handleTableRowClick(e, () => {
      void navigate(`/users/${user.id}`);
    });
  }}
  onKeyDown={(e) => {
    handleTableRowKeyDown(e, () => {
      void navigate(`/users/${user.id}`);
    });
  }}
>
```

Nested links (e.g. team chips in the Users table) should include **`data-no-row-nav`** even when they are `<a>` elements, so row navigation stays explicit and matches the Activity table convention.

### 9. Accessibility

- `role="grid"` and `aria-colcount` on the table.
- Clickable rows: `role="button"`, `tabIndex={0}`, and a descriptive `aria-label` on the `<tr>`.
- Pagination: `aria-label` (e.g. “Users table pagination”), `aria-current="page"` on the current page button.
- Skeleton rows: `aria-hidden`.
- Empty state: one cell with `colSpan={TABLE_COLUMN_COUNT}` and clear message.

## Related components

| Component                       | Purpose                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------- |
| `tableRowNavigation`            | Shared click/keyboard handlers for navigable table rows                       |
| `TablePagination`               | Page nav, page-size selector, optional `scrollContainerRef` for scroll-to-top |
| `FilterSection`                 | Wrapper for filter inputs, quick picks, and `TableFilterSummary`              |
| `ContentSection`                | Wrapper for count row and scrollable table content                            |
| `ManagementTableViewport`       | Flex column root (`flex-1 min-h-0`) for filter + content on management pages  |
| `managementTableViewportRoutes` | `MANAGEMENT_TABLE_VIEWPORT_ROUTE_MATCHES` + layout hook for `Layout.tsx`      |
| `TableScrollContainer`          | Bordered scroll shell; `layout="fixed"` (default) or `layout="fill"`          |
| `TableFilterSummary`            | “Filtering by…” row + info popover + Reset all (12px text)                    |
| `TableContentSummary`           | “Showing N items” + optional boolean filters and actions                      |
| `TableSummaryBar`               | Composition of `TableFilterSummary` + `TableContentSummary`                   |
| `SortIndicator`                 | Arrow in header for active sort column                                        |
| `SortDropdown`                  | Used inside filter bars for sort selection                                    |
