import { zodResolver } from '@hookform/resolvers/zod';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm, useFormContext, type Resolver } from 'react-hook-form';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { useRef, type ReactElement } from 'react';

import { Input } from '@/components/ui/input';

import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from './form';

const twoFieldSchema = z.object({
  title: z.string().min(1, 'Title required'),
  notes: z.string().optional(),
});

type TwoFieldForm = z.infer<typeof twoFieldSchema>;

function NotesFieldChrome(): ReactElement {
  const notesRendersRef = useRef(0);
  notesRendersRef.current += 1;
  const { control } = useFormContext<TwoFieldForm>();

  return (
    <FormField
      control={control}
      name="notes"
      render={({ field }) => (
        <FormItem data-testid="notes-field">
          <FormLabel data-render-count={notesRendersRef.current}>
            Notes
          </FormLabel>
          <FormControl>
            <Input {...field} value={field.value ?? ''} aria-label="Notes" />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function TwoFieldFormHarness({
  mode = 'onChange' as const,
  defaultValues,
  formRef,
}: {
  mode?: 'onChange' | 'onTouched';
  defaultValues?: Partial<TwoFieldForm>;
  formRef?: { current: ReturnType<typeof useForm<TwoFieldForm>> | null };
}): ReactElement {
  const form = useForm<TwoFieldForm>({
    resolver: zodResolver(twoFieldSchema) as Resolver<TwoFieldForm>,
    mode,
    defaultValues: { title: '', notes: '', ...defaultValues },
  });

  if (formRef) {
    formRef.current = form;
  }

  return (
    <Form {...form}>
      <form
        onSubmit={(event) => {
          void form.handleSubmit(() => undefined)(event);
        }}
        noValidate
      >
        <FormField
          control={form.control}
          name="title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Title</FormLabel>
              <FormControl>
                <Input {...field} aria-label="Title" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <NotesFieldChrome />
        <button type="submit">Submit</button>
      </form>
    </Form>
  );
}

const nestedSchema = z.object({
  venueAddress: z.object({
    city: z.string().min(1, 'City required'),
  }),
});

type NestedForm = z.infer<typeof nestedSchema>;

function NestedFieldFormHarness(): ReactElement {
  const form = useForm<NestedForm>({
    resolver: zodResolver(nestedSchema) as Resolver<NestedForm>,
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: { venueAddress: { city: '' } },
  });

  return (
    <Form {...form}>
      <form
        onSubmit={(event) => {
          void form.handleSubmit(() => undefined)(event);
        }}
        noValidate
      >
        <FormField
          control={form.control}
          name="venueAddress.city"
          render={({ field }) => (
            <FormItem>
              <FormLabel>City</FormLabel>
              <FormControl>
                <Input {...field} value={field.value ?? ''} aria-label="City" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </form>
    </Form>
  );
}

describe('useFormField (field-scoped formState)', () => {
  it('does not re-render unrelated field chrome when another field changes', async () => {
    const user = userEvent.setup();
    render(<TwoFieldFormHarness />);

    const baseline = Number(
      screen.getByText('Notes').getAttribute('data-render-count')
    );

    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'a');

    const afterTitleEdits = Number(
      screen.getByText('Notes').getAttribute('data-render-count')
    );

    expect(afterTitleEdits).toBe(baseline);
  });

  it('defers inline FormMessage until the field is dirty or touched', async () => {
    const formRef: {
      current: ReturnType<typeof useForm<TwoFieldForm>> | null;
    } = { current: null };
    render(<TwoFieldFormHarness mode="onChange" formRef={formRef} />);

    expect(screen.queryByText('Title required')).toBeNull();

    act(() => {
      formRef.current?.setValue('title', '', {
        shouldDirty: true,
        shouldValidate: true,
        shouldTouch: true,
      });
    });

    await waitFor(() => {
      expect(screen.getByText('Title required')).toBeTruthy();
    });
  });

  it('shows errors on untouched fields after a failed submit (submitCount)', async () => {
    const user = userEvent.setup();
    render(<TwoFieldFormHarness mode="onTouched" />);

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(screen.getByText('Title required')).toBeTruthy();
    });

    const titleInput = screen.getByRole('textbox', { name: 'Title' });
    expect(titleInput.getAttribute('aria-invalid')).toBe('true');
  });

  it('shows nested field errors after touch', async () => {
    const user = userEvent.setup();
    render(<NestedFieldFormHarness />);

    expect(screen.queryByText('City required')).toBeNull();

    const cityInput = screen.getByRole('textbox', { name: 'City' });
    await user.click(cityInput);
    await user.type(cityInput, 'x');
    await user.clear(cityInput);
    await user.tab();

    await waitFor(() => {
      expect(screen.getByText('City required')).toBeTruthy();
      expect(cityInput.getAttribute('aria-invalid')).toBe('true');
    });
  });
});
