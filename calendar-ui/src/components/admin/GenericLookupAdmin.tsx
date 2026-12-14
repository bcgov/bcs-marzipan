import { arrayMove } from '@dnd-kit/sortable';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ColumnDef } from '@tanstack/react-table';
import { Edit, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import api from '@/api/axios';
import {
  fetchLookupSortSettings,
  updateLookupSortMode,
  type LookupSortMode,
} from '@/api/lookupsApi';
import {
  AdminModal,
  AdminSection,
  FormField,
  LookupForm,
} from '@/components/admin';
import { LookupReorderMenu } from '@/components/admin/LookupReorderMenu';
import { ActiveInactiveBadge } from '@/components/shared/ActiveInactiveBadge';
import { GenericDataTable } from '@/components/table/GenericDataTable';
import {
  tableContainer,
  tableScrollWrapper,
} from '@/components/table/tableConstants';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { SettingsSectionId } from '@/contexts/SettingsSectionContext';
import { useLookupReorderInteraction } from '@/hooks/useLookupReorderInteraction';
import { useReorderRowHighlight } from '@/hooks/useReorderRowHighlight';
import {
  ClientValidationError,
  showErrorToast,
  showSuccessToast,
} from '@/lib/error-toast';
import { lookupQueryKeys } from '@/lib/lookupQueryKeys';
import { cn } from '@/lib/utils';

const EMPTY_INITIAL: Record<string, unknown> = {};

interface BaseLookupItem {
  id: number;
  name?: string;
  displayName?: string | null;
  sortOrder?: number;
  isActive?: boolean;
  [key: string]: unknown; // Allow additional properties (e.g. abbreviation, ministerDisplayName)
}

export interface RenderModalContentProps {
  initialData: Record<string, unknown>;
  onChange: (data: Record<string, unknown>) => void;
  isSubmitting: boolean;
  resetKey: string;
  /** Portal target for combobox/select popups rendered inside AdminModal */
  dialogContentRef: React.RefObject<HTMLDivElement | null>;
  /** Notify parent when a nested overlay (e.g. combobox) opens or closes */
  onNestedOverlayOpenChange?: (open: boolean) => void;
}

interface GenericLookupAdminProps<T extends BaseLookupItem> {
  title: string;
  description: string;
  /** Optional note above the table (inside the expanded section). */
  bodyLead?: ReactNode;
  sectionId: SettingsSectionId;
  entityType: string;
  apiEndpoint: string;
  /**
   * React Query key for the list query. Prefer a key from `lookupQueryKeys`
   * so admin and consumer caches stay aligned and type-safe.
   */
  queryKey: readonly unknown[];
  queryFn: () => Promise<T[]>;
  formFields: FormField[];
  additionalColumns?: ColumnDef<T>[];
  getItemName?: (item: T) => string;
  /** Transform an item into its initial form data (e.g. to derive computed fields). */
  getInitialData?: (item: T) => Record<string, unknown>;
  /** Transform form data before submitting (e.g. convert sentinel values to null). */
  transformSubmitData?: (data: Record<string, any>) => Record<string, any>;
  /** When provided, renders custom modal body instead of LookupForm (e.g. for address search). */
  renderModalContent?: (props: RenderModalContentProps) => ReactNode;
  /** Additional query keys to invalidate on create/update (e.g. to bust related caches). */
  additionalInvalidateKeys?: readonly (readonly unknown[])[];
  /** When true, "delete" sets isActive=false via PATCH instead of issuing a DELETE request.
   * Use for entities that may be referenced by other records (e.g. tags on activities). */
  softDelete?: boolean;
  /** When false, hides active/inactive filter (entities without isActive). Default true. */
  showStatusFilter?: boolean;
  /**
   * When false, hides the read-only sort order column (default: shown when manual sort is off).
   */
  showSortOrderColumn?: boolean;
  /** When true, form omits default `sortOrder` and submit strips it (server assigns on create). */
  omitDefaultSortOrder?: boolean;
  /**
   * Enables published sort mode (A–Z vs Custom) and reorder controls.
   * Requires `reorderEntityKey` and `PUT {apiEndpoint}/order`.
   */
  enableManualSort?: boolean;
  /** Kebab-case lookup key (e.g. `cities`) for sort mode API. */
  reorderEntityKey?: string;
  /**
   * When set, runs instead of the default POST/PATCH mutations (e.g. multi-step saves).
   * Caller should invalidate relevant queries; this component only closes the modal on success.
   */
  submitOverride?: (args: {
    formData: Record<string, any>;
    editingItem: T | null;
  }) => Promise<void>;
}

/**
 * GenericLookupAdmin - Template component for admin lookup sections
 *
 * Provides a complete admin interface for CRUD operations on lookup data.
 * Can be used for Categories, Cities, Tags, Ministries, etc.
 */
export function GenericLookupAdmin<T extends BaseLookupItem>({
  title,
  description,
  bodyLead,
  sectionId,
  entityType,
  apiEndpoint,
  queryKey,
  queryFn,
  formFields,
  additionalColumns = [],
  getItemName = (item) => {
    const v = item.name ?? item.displayName ?? item.label ?? item.id;
    return typeof v === 'string' ? v : String(item.id);
  },
  getInitialData,
  transformSubmitData,
  renderModalContent,
  additionalInvalidateKeys,
  softDelete,
  showStatusFilter = true,
  showSortOrderColumn,
  omitDefaultSortOrder: omitDefaultSortOrderProp,
  enableManualSort = false,
  reorderEntityKey,
  submitOverride,
}: GenericLookupAdminProps<T>) {
  const shouldShowSortOrderColumn = showSortOrderColumn ?? !enableManualSort;
  const omitDefaultSortOrder = omitDefaultSortOrderProp ?? enableManualSort;
  const queryClient = useQueryClient();
  const [reorderInteraction, setReorderInteraction] =
    useLookupReorderInteraction();
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [search, setSearch] = useState('');
  const [submitOverridePending, setSubmitOverridePending] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<T | null>(null);
  /** Bumps on each "Add" open so `resetKey` changes every create session. */
  const [createFormSession, setCreateFormSession] = useState(0);
  const dialogContentRef = useRef<HTMLDivElement>(null);
  const [isNestedOverlayOpen, setIsNestedOverlayOpen] = useState(false);
  const [formData, setFormData] = useState<Record<string, any>>({});

  // Memoized only on editingItem to avoid re-creating the object every render,
  // which would cause an infinite loop via LookupForm's initialData useEffect.

  const resolvedInitialData = useMemo(() => {
    if (!editingItem) return EMPTY_INITIAL;
    return getInitialData ? getInitialData(editingItem) : editingItem;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingItem]);

  useEffect(() => {
    if (!showModal) {
      setIsNestedOverlayOpen(false);
    }
  }, [showModal]);

  const { data, isLoading, error, isFetchedAfterMount } = useQuery({
    queryKey,
    queryFn: queryFn,
    // Always refetch when an admin section mounts so Settings reflects any
    // mutation or seed/schema change from another tab or the backend.
    refetchOnMount: 'always',
  });

  const { data: sortSettings } = useQuery({
    queryKey: lookupQueryKeys.sortSettings(),
    queryFn: fetchLookupSortSettings,
    enabled: enableManualSort && Boolean(reorderEntityKey),
  });

  const invalidateListCaches = () => {
    void queryClient.invalidateQueries({ queryKey: lookupQueryKeys.root });
    void queryClient.invalidateQueries({ queryKey });
    for (const key of additionalInvalidateKeys ?? []) {
      void queryClient.invalidateQueries({ queryKey: key });
    }
  };

  /** Reorder already optimistically updates `queryKey`; avoid invalidating all lookups. */
  const invalidateReorderCaches = () => {
    void queryClient.invalidateQueries({ queryKey });
    for (const key of additionalInvalidateKeys ?? []) {
      void queryClient.invalidateQueries({ queryKey: key });
    }
  };

  const sortMode: LookupSortMode =
    (reorderEntityKey && sortSettings?.[reorderEntityKey]) || 'manual';
  const isCustomSort = sortMode === 'manual';

  const sortModeMutation = useMutation({
    mutationFn: (mode: LookupSortMode) => {
      if (!reorderEntityKey) {
        return Promise.reject(new Error('Missing reorder entity key'));
      }
      return updateLookupSortMode(reorderEntityKey, mode);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: lookupQueryKeys.sortSettings(),
      });
      invalidateListCaches();
    },
    onError: (err: unknown) => {
      showErrorToast(err);
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: Partial<T>) => {
      const response = await api.post(apiEndpoint, data);
      return response.data;
    },
    onSuccess: () => {
      invalidateListCaches();
      setShowModal(false);
      setEditingItem(null);
      setFormData({});
      showSuccessToast(`${entityType} created`);
    },
    onError: (error: unknown) => {
      showErrorToast(error);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: T) => {
      const { id, ...updateData } = data as any;
      const response = await api.patch(`${apiEndpoint}/${id}`, updateData);
      return response.data;
    },
    onSuccess: () => {
      invalidateListCaches();
      setShowModal(false);
      setEditingItem(null);
      setFormData({});
      showSuccessToast(`${entityType} updated`);
    },
    onError: (error: unknown) => {
      showErrorToast(error);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number | string) => {
      if (softDelete) {
        await api.patch(`${apiEndpoint}/${id}`, { isActive: false });
      } else {
        await api.delete(`${apiEndpoint}/${id}`);
      }
      return id;
    },
    onSuccess: () => {
      invalidateListCaches();
      showSuccessToast(`${entityType} deleted`);
    },
    onError: (error: unknown) => {
      showErrorToast(error);
    },
  });

  const filteredData = useMemo(() => {
    if (!data) return [];
    const normalizedSearch = search.trim().toLowerCase();
    const matched = data.filter((item) => {
      const matchesStatus =
        !showStatusFilter ||
        filter === 'all' ||
        (filter === 'active' && item.isActive) ||
        (filter === 'inactive' && !item.isActive);
      const searchableText = `${getItemName(item)} ${item.displayName ?? ''}`;
      return (
        matchesStatus &&
        (normalizedSearch === '' ||
          searchableText.toLowerCase().includes(normalizedSearch))
      );
    });
    return matched;
  }, [data, filter, getItemName, search, showStatusFilter]);

  const {
    highlightedRowIds,
    highlightTicks,
    flashReorderedRows,
    clearHighlight,
  } = useReorderRowHighlight();

  const reorderMutation = useMutation({
    mutationFn: async (ids: number[]) => {
      await api.put(`${apiEndpoint}/order`, { ids });
    },
    onSuccess: () => {
      invalidateReorderCaches();
    },
    onError: (error: unknown) => {
      clearHighlight();
      invalidateReorderCaches();
      showErrorToast(error);
    },
  });

  const saveOrder = (orderedIds: number[]) => {
    const beforeIds = filteredData.map((item) => item.id);
    flashReorderedRows(beforeIds, orderedIds);
    const position = new Map(orderedIds.map((id, index) => [id, index + 1]));
    queryClient.setQueryData<T[]>(queryKey, (old) =>
      old?.map((item) => ({
        ...item,
        sortOrder: position.get(item.id) ?? item.sortOrder,
      }))
    );
    reorderMutation.mutate(orderedIds);
  };

  // Ordering controls wait for the mount refetch so they never act on a cached list.
  const orderControlsReady =
    isFetchedAfterMount &&
    !reorderMutation.isPending &&
    !sortModeMutation.isPending &&
    Boolean(sortSettings);

  const canReorder =
    enableManualSort &&
    isCustomSort &&
    search.trim() === '' &&
    (!showStatusFilter || filter === 'all');

  const handleReorder = (activeId: string, overId: string) => {
    if (!orderControlsReady || !canReorder) return;
    const from = filteredData.findIndex((i) => String(i.id) === activeId);
    const to = filteredData.findIndex((i) => String(i.id) === overId);
    if (from < 0 || to < 0) return;
    saveOrder(arrayMove(filteredData, from, to).map((i) => i.id));
  };

  const handleMoveRow = (rowId: string, direction: 'up' | 'down') => {
    if (!orderControlsReady || !canReorder) return;
    const index = filteredData.findIndex((i) => String(i.id) === rowId);
    if (index < 0) return;
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= filteredData.length) return;
    saveOrder(arrayMove(filteredData, index, target).map((i) => i.id));
  };

  const baseColumns: ColumnDef<T>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: 'Name',
        cell: ({ row }) => (
          <span className="font-medium">{getItemName(row.original)}</span>
        ),
      },
      {
        accessorKey: 'displayName',
        header: 'Display name',
        cell: ({ row }) => (
          <span className="text-slate-600">
            {row.original.displayName || '—'}
          </span>
        ),
      },
      ...additionalColumns,
      ...(shouldShowSortOrderColumn
        ? [
            {
              accessorKey: 'sortOrder',
              header: 'Sort order',
              cell: ({ row }) => (
                <span className="text-slate-600">{row.original.sortOrder}</span>
              ),
            } as ColumnDef<T>,
          ]
        : []),
      {
        accessorKey: 'isActive',
        header: 'Status',
        cell: ({ row }) => (
          <ActiveInactiveBadge isActive={Boolean(row.original.isActive)} />
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setEditingItem(row.original);
                setShowModal(true);
              }}
              className="gap-1.5"
            >
              <Edit className="h-4 w-4" />
              <span>Edit</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (
                  confirm(`Are you sure you want to delete this ${entityType}?`)
                ) {
                  deleteMutation.mutate(row.original.id);
                }
              }}
              className="gap-1.5 text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 className="h-4 w-4" />
              <span>Delete</span>
            </Button>
          </div>
        ),
      },
    ],
    [
      additionalColumns,
      deleteMutation,
      entityType,
      getItemName,
      shouldShowSortOrderColumn,
    ]
  );

  const handleSubmit = async () => {
    let processedData = { ...formData };

    if (typeof processedData.name === 'string') {
      processedData.name = processedData.name.trim();
    }
    if (typeof processedData.displayName === 'string') {
      processedData.displayName = processedData.displayName.trim();
    }
    if (typeof processedData.shortcode === 'string') {
      processedData.shortcode = processedData.shortcode.trim();
    }

    // Default display name from name when left empty (API schemas require both)
    const nameStr =
      typeof processedData.name === 'string' ? processedData.name : '';
    const isDisplayEmpty =
      processedData.displayName == null || processedData.displayName === '';
    if (isDisplayEmpty && nameStr !== '') {
      processedData.displayName = nameStr;
    }

    // Convert numeric fields (including 0 and empty -> 0 for sort order, etc.)
    formFields.forEach((field) => {
      if (field.type === 'number') {
        const raw = processedData[field.name];
        processedData[field.name] = raw === '' || raw == null ? 0 : Number(raw);
      }
      if (field.type === 'select' && field.name === 'ministryGroupId') {
        const v = processedData[field.name];
        processedData[field.name] =
          v === '__none__' || v === '' || v == null ? null : Number(v);
      }
      if (field.type === 'select' && field.name === 'organizationTypeId') {
        const v = processedData[field.name];
        processedData[field.name] =
          v === '' || v == null ? undefined : Number(v);
      }
    });

    if (submitOverride) {
      try {
        setSubmitOverridePending(true);
        await submitOverride({ formData: processedData, editingItem });
        showSuccessToast(
          editingItem ? `${entityType} updated` : `${entityType} created`
        );
        setShowModal(false);
        setEditingItem(null);
        setFormData({});
      } catch (error: unknown) {
        if (error instanceof ClientValidationError) {
          return;
        }
        showErrorToast(error);
      } finally {
        setSubmitOverridePending(false);
      }
      return;
    }

    if (transformSubmitData) {
      processedData = transformSubmitData(processedData);
    }

    if (omitDefaultSortOrder) {
      delete processedData.sortOrder;
    }

    if (editingItem) {
      updateMutation.mutate({ ...editingItem, ...processedData });
    } else {
      createMutation.mutate(processedData as Partial<T>);
    }
  };

  const handleOpenModal = () => {
    setEditingItem(null);
    setFormData({});
    setCreateFormSession((n) => n + 1);
    setShowModal(true);
  };

  return (
    <AdminSection
      title={title}
      description={description}
      sectionId={sectionId}
      onAdd={handleOpenModal}
      addButtonLabel={`+ Add ${entityType.toLowerCase()}`}
      isLoading={isLoading}
      headerAction={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search"
              aria-label={`Search ${title}`}
              className="h-9 w-44 rounded-md border border-slate-300 bg-white pr-3 pl-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>
          {showStatusFilter && (
            <Select
              value={filter}
              onValueChange={(value: any) => setFilter(value)}
            >
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
      }
    >
      {bodyLead ? (
        <div className="mb-4 text-sm text-slate-600">{bodyLead}</div>
      ) : null}
      {enableManualSort && reorderEntityKey ? (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <Tabs
            value={sortMode}
            onValueChange={(value) => {
              const mode = value as LookupSortMode;
              if (
                (mode === 'alphabetical' || mode === 'manual') &&
                mode !== sortMode
              ) {
                sortModeMutation.mutate(mode);
              }
            }}
            className="w-auto gap-0"
          >
            <TabsList size="sm" aria-label="Published sort order">
              <TabsTrigger value="alphabetical" disabled={!orderControlsReady}>
                A–Z
              </TabsTrigger>
              <TabsTrigger value="manual" disabled={!orderControlsReady}>
                Custom
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {isCustomSort ? (
            <LookupReorderMenu
              dragEnabled={reorderInteraction === 'drag'}
              disabled={!orderControlsReady}
              onDragEnabledChange={(drag) =>
                setReorderInteraction(drag ? 'drag' : 'step')
              }
            />
          ) : null}
        </div>
      ) : null}
      {error && (
        <div className="text-destructive text-sm">
          Error loading {title.toLowerCase()}
        </div>
      )}
      {filteredData && filteredData.length > 0 && (
        <>
          <div
            className={cn(
              tableContainer,
              'max-h-[min(720px,90vh)] bg-white shadow-none'
            )}
          >
            <div
              className={cn(
                tableScrollWrapper,
                'max-h-[min(720px,90vh)] [overflow-y:auto]'
              )}
            >
              <GenericDataTable
                data={filteredData}
                columns={baseColumns}
                showOrderColumn={enableManualSort && isCustomSort}
                getOrderDisplayValue={(row) => row.sortOrder}
                orderColumnClassName="w-24 min-w-24 max-w-24"
                reorderInteraction={reorderInteraction}
                onReorder={canReorder ? handleReorder : undefined}
                reorderDisabled={!orderControlsReady}
                onMoveUp={
                  canReorder ? (rowId) => handleMoveRow(rowId, 'up') : undefined
                }
                onMoveDown={
                  canReorder
                    ? (rowId) => handleMoveRow(rowId, 'down')
                    : undefined
                }
                highlightedRowIds={highlightedRowIds}
                highlightTicks={highlightTicks}
              />
            </div>
          </div>
        </>
      )}
      {filteredData && filteredData.length === 0 && (
        <div className="py-8 text-center text-slate-600">
          No {title.toLowerCase()} found
        </div>
      )}

      <AdminModal
        open={showModal}
        onOpenChange={setShowModal}
        contentRef={dialogContentRef}
        onEscapeKeyDown={(e) => {
          if (isNestedOverlayOpen) e.preventDefault();
        }}
        title={editingItem ? `Edit ${entityType}` : `Add ${entityType}`}
        description={
          editingItem
            ? `Update ${entityType.toLowerCase()} details`
            : `Create a new ${entityType.toLowerCase()}`
        }
        onConfirm={() => {
          void handleSubmit();
        }}
        confirmLabel={editingItem ? 'Update' : 'Create'}
        isLoading={
          createMutation.isPending ||
          updateMutation.isPending ||
          submitOverridePending
        }
      >
        {renderModalContent ? (
          renderModalContent({
            initialData: resolvedInitialData,
            onChange: setFormData,
            isSubmitting:
              createMutation.isPending ||
              updateMutation.isPending ||
              submitOverridePending,
            resetKey:
              editingItem != null
                ? String(editingItem.id)
                : `create-${createFormSession}`,
            dialogContentRef,
            onNestedOverlayOpenChange: setIsNestedOverlayOpen,
          })
        ) : (
          <LookupForm
            fields={formFields}
            omitDefaultSortOrder={omitDefaultSortOrder}
            resetKey={
              editingItem != null
                ? String(editingItem.id)
                : `create-${createFormSession}`
            }
            initialData={resolvedInitialData}
            onChange={setFormData}
          />
        )}
      </AdminModal>
    </AdminSection>
  );
}
