/**
 * Lighter models sometimes drop the wrapper object of a JSON answer: they send the bare list,
 * or, for a list of one, the item itself (gemini-3.1-flash-lite in Quick Add, 13/12/2026).
 * wrapBareList puts such an answer back under its key; the schema then checks every item as
 * usual. Pure; shared by the Edge Functions and Jest.
 */
export function wrapBareList(key: string, itemKey: string): (value: unknown) => unknown {
  return (value) => {
    if (Array.isArray(value)) return { [key]: value };
    if (value !== null && typeof value === 'object' && itemKey in value && !(key in value)) return { [key]: [value] };
    return value;
  };
}
