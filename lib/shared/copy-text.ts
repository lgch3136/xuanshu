export async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch { /* Some LAN browsers only allow a selected field. */ }
  }
  const previous = document.activeElement;
  const field = document.createElement('textarea');
  field.readOnly = true;
  field.value = text;
  field.style.cssText = 'position:fixed;top:0;left:-9999px';
  document.body.appendChild(field);
  try {
    field.select();
    return document.execCommand('copy');
  } catch { return false; }
  finally {
    field.remove();
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
  }
}
