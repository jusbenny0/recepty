export interface IngredientCheckboxKeyboardEvent {
  key: string;
  repeat?: boolean;
  target: EventTarget | null;
  currentTarget: EventTarget | null;
  preventDefault(): void;
  stopPropagation(): void;
}

export function handleIngredientCheckboxKeyDown(
  event: IngredientCheckboxKeyboardEvent,
  toggle: () => void,
) {
  if (event.target !== event.currentTarget) return;
  if (event.key !== ' ' && event.key !== 'Spacebar' && event.key !== 'Enter') return;

  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat) toggle();
}

export function isNestedIngredientControl(target: EventTarget | null, currentTarget: EventTarget | null) {
  const element = target as (EventTarget & { closest?: (selector: string) => Element | null }) | null;
  if (!element || typeof element.closest !== 'function') return false;
  const control = element.closest(
    'button, a, input, select, textarea, [role="button"], [role="link"], [tabindex]:not([tabindex="-1"])',
  );
  return control !== null && control !== currentTarget;
}
