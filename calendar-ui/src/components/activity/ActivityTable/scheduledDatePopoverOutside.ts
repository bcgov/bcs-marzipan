type OutsidePointerEvent = {
  preventDefault: () => void;
  target: EventTarget | null;
};

/** Ignore outside interactions that land on nested scheduled-date calendar popovers. */
export function scheduledDateFilterPopoverInteractOutside(
  event: OutsidePointerEvent
): void {
  const target = event.target;
  if (
    target instanceof Element &&
    target.closest('[data-scheduled-date-popover]')
  ) {
    event.preventDefault();
  }
}
