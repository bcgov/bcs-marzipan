import { zodResolver } from '@hookform/resolvers/zod';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormProvider, useForm, type Resolver } from 'react-hook-form';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createActivityRequestSchema,
  type ActivityFormData,
} from '@corpcal/shared/schemas';
import { getDefaultFormValues } from '@/lib/activity-form-defaults';
import { buildPayloadForUpdate } from '@/lib/activity-form-payload';

import { ActivityEditProvider } from '../activity-edit-context';
import { ActivityLookAheadSection } from './ActivityLookAheadSection';

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => undefined;
    Element.prototype.releasePointerCapture = () => undefined;
  }
});

vi.mock('@/components/ui/rich-text-field', () =>
  import('@/test-utils/rich-text-field-mock').then((m) => ({
    RichTextField: m.RichTextFieldMock,
  }))
);

vi.mock('@/hooks/useLookAheadSectionRows', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/hooks/useLookAheadSectionRows')>();
  return {
    ...actual,
    useLookAheadSectionRows: () => ({
      rows: [
        {
          sectionId: 'events',
          order: 1,
          lookAheadKey: 'events',
          uiLabel: 'Events',
          legendColor: '#000000',
          isLongTermOutlookSection: false,
        },
        {
          sectionId: 'news',
          order: 2,
          lookAheadKey: 'news',
          uiLabel: 'In the News',
          legendColor: '#111111',
          isLongTermOutlookSection: false,
        },
      ],
      isLoading: false,
      hasConfig: true,
    }),
  };
});

const useLookupsMock = vi.hoisted(() => ({
  categories: [] as Array<{ id: number; lookAheadSection: string | null }>,
  dateStatuses: [{ id: 1, name: 'tbd' }] as Array<{ id: number; name: string }>,
}));

vi.mock('@/hooks/useLookups', () => ({
  useCategories: () => ({ data: useLookupsMock.categories }),
  useDateStatuses: () => ({ data: useLookupsMock.dateStatuses }),
}));

vi.mock('../activity-info-icon-settings-context', () => ({
  ActivityFieldInfoIcon: () => null,
}));

function ActivityLookAheadSectionHarness({
  defaultValues,
  onFormReady,
  canViewLookAhead = true,
}: {
  defaultValues?: Partial<ActivityFormData>;
  onFormReady?: (form: ReturnType<typeof useForm<ActivityFormData>>) => void;
  canViewLookAhead?: boolean;
}) {
  const form = useForm<ActivityFormData>({
    resolver: zodResolver(
      createActivityRequestSchema
    ) as Resolver<ActivityFormData>,
    mode: 'onChange',
    defaultValues: {
      ...(getDefaultFormValues() as ActivityFormData),
      ...defaultValues,
    },
  });

  onFormReady?.(form);

  return (
    <FormProvider {...form}>
      <ActivityEditProvider
        value={{
          readOnly: false,
          canViewFieldScope: (scope) =>
            scope === 'lookAhead' ? canViewLookAhead : false,
          canEditFieldScope: () => true,
        }}
      >
        <ActivityLookAheadSection />
      </ActivityEditProvider>
    </FormProvider>
  );
}

function getLookAheadSectionNoneRadio(): HTMLElement {
  const radio = document.getElementById('lookAhead-section-none');
  if (!radio) {
    throw new Error('Expected look-ahead section None radio');
  }
  return radio;
}

describe('ActivityLookAheadSection', () => {
  beforeEach(() => {
    useLookupsMock.categories = [];
    useLookupsMock.dateStatuses = [{ id: 1, name: 'tbd' }];
  });

  it('renders nothing when user cannot view Look Ahead scope', () => {
    const { container } = render(
      <ActivityLookAheadSectionHarness canViewLookAhead={false} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders a None option for look-ahead section', () => {
    render(<ActivityLookAheadSectionHarness />);

    expect(getLookAheadSectionNoneRadio()).toBeInTheDocument();
    expect(screen.getByLabelText('Events')).toBeInTheDocument();
  });

  it('clears lookAheadSection when None is selected', async () => {
    const user = userEvent.setup();
    let formRef: ReturnType<typeof useForm<ActivityFormData>> | undefined;

    render(
      <ActivityLookAheadSectionHarness
        defaultValues={{ lookAheadSection: 'events' }}
        onFormReady={(form) => {
          formRef = form;
        }}
      />
    );

    await user.click(getLookAheadSectionNoneRadio());

    expect(formRef?.getValues('lookAheadSection')).toBeNull();
  });

  it('maps cleared lookAheadSection to null in update payloads', async () => {
    const user = userEvent.setup();
    let formRef: ReturnType<typeof useForm<ActivityFormData>> | undefined;

    render(
      <ActivityLookAheadSectionHarness
        defaultValues={{ lookAheadSection: 'events' }}
        onFormReady={(form) => {
          formRef = form;
        }}
      />
    );

    await user.click(getLookAheadSectionNoneRadio());

    const formValues = formRef!.getValues();
    const payload = buildPayloadForUpdate(formValues, formValues);

    expect(payload.lookAheadSection).toBeNull();
  });

  it('keeps None selected when overriding automatic category section', async () => {
    useLookupsMock.categories = [{ id: 1, lookAheadSection: 'news' }];
    useLookupsMock.dateStatuses = [
      { id: 1, name: 'tbd' },
      { id: 2, name: 'confirmed' },
    ];

    const user = userEvent.setup();
    let formRef: ReturnType<typeof useForm<ActivityFormData>> | undefined;

    render(
      <ActivityLookAheadSectionHarness
        defaultValues={{
          categoryIds: [1],
          dateStatusId: 2,
          lookAheadSectionIsManual: false,
        }}
        onFormReady={(form) => {
          formRef = form;
        }}
      />
    );

    await screen.findByLabelText('In the News');

    const newsRadio = screen.getByLabelText('In the News');
    expect(newsRadio).toBeChecked();

    await user.click(getLookAheadSectionNoneRadio());

    expect(formRef?.getValues('lookAheadSectionIsManual')).toBe(true);
    expect(formRef?.getValues('lookAheadSection')).toBeNull();
    expect(getLookAheadSectionNoneRadio()).toBeChecked();
    expect(newsRadio).not.toBeChecked();
    expect(
      screen.getByRole('button', { name: 'Use default section' })
    ).toBeInTheDocument();
  });
});
