import { zodResolver } from '@hookform/resolvers/zod';
import { act, renderHook } from '@testing-library/react';
import { useForm, type Resolver } from 'react-hook-form';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { useRef } from 'react';

import { useActivityFormDirtyFlag } from './useActivityFormDirtyFlag';

const schema = z.object({
  title: z.string(),
});

type FormValues = z.infer<typeof schema>;

function useDirtyFlagHarness() {
  const form = useForm<FormValues>({
    resolver: zodResolver(schema) as Resolver<FormValues>,
    defaultValues: { title: '' },
  });
  const renderCountRef = useRef(0);
  renderCountRef.current += 1;
  const isDirty = useActivityFormDirtyFlag(form);
  return { form, isDirty, renderCountRef };
}

describe('useActivityFormDirtyFlag', () => {
  it('starts false and becomes true when the form is dirtied', () => {
    const { result } = renderHook(() => useDirtyFlagHarness());

    expect(result.current.isDirty).toBe(false);

    act(() => {
      result.current.form.setValue('title', 'edited', { shouldDirty: true });
    });

    expect(result.current.isDirty).toBe(true);
  });

  it('returns to false after reset', () => {
    const { result } = renderHook(() => useDirtyFlagHarness());

    act(() => {
      result.current.form.setValue('title', 'edited', { shouldDirty: true });
    });
    expect(result.current.isDirty).toBe(true);

    act(() => {
      result.current.form.reset({ title: '' });
    });
    expect(result.current.isDirty).toBe(false);
  });

  it('does not re-render the hook consumer on each keystroke while already dirty', () => {
    const { result } = renderHook(() => useDirtyFlagHarness());

    act(() => {
      result.current.form.setValue('title', 'a', { shouldDirty: true });
    });
    const afterFirstDirty = result.current.renderCountRef.current;

    act(() => {
      result.current.form.setValue('title', 'ab', { shouldDirty: true });
      result.current.form.setValue('title', 'abc', { shouldDirty: true });
    });

    expect(result.current.isDirty).toBe(true);
    expect(result.current.renderCountRef.current).toBe(afterFirstDirty);
  });
});
