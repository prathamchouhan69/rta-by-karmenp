// Keep only references to edited controls, never their values or credentials.
const edited = new Set<Element>();

function trackEdit(event: Event) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const control = target.closest('input, textarea, select, [contenteditable="true"]');
  if (!control || control.matches('input[type="range"], input[type="search"]')) return;
  if (control instanceof HTMLSelectElement && !control.closest('form, [data-open-form="true"]')) return;
  edited.add(control);
}

export function hasUnsavedInput() {
  for (const control of edited) {
    if (!control.isConnected) edited.delete(control);
  }
  return edited.size > 0 || Boolean(document.querySelector('[data-open-form="true"]'));
}

export function trackUnsavedInput() {
  document.addEventListener('input', trackEdit, true);
  document.addEventListener('reset', (event) => {
    const form = event.target;
    if (form instanceof HTMLFormElement) {
      for (const control of edited) if (form.contains(control)) edited.delete(control);
    }
  });
  window.addEventListener('beforeunload', (event) => {
    if (!hasUnsavedInput()) return;
    event.preventDefault();
    event.returnValue = true;
  });
}
