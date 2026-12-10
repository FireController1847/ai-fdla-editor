export const MAX_FILE_BYTES = 16 * 1024 * 1024;
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected an object.');
  return value as Record<string, unknown>;
}
export function array(value: unknown, limit: number): unknown[] {
  if (!Array.isArray(value) || value.length > limit) throw new Error('Invalid or oversized array.');
  return value;
}
export function text(value: unknown, limit: number): string {
  if (typeof value !== 'string' || value.length > limit) throw new Error('Invalid or oversized text.');
  return value;
}
export function id(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > Number.MAX_SAFE_INTEGER - 128) throw new Error('Invalid ID.');
  return value;
}
export function envelope(value: unknown, kind: string): Record<string, unknown> {
  const result = object(value);
  if (result.format !== 'fdla-editor.workspace' || result.version !== 1 || result.kind !== kind) throw new Error('Unsupported document format, version, or editor.');
  return result;
}
export async function readDocument<T>(file: File, decode: (value: unknown) => T): Promise<T> {
  if (file.size > MAX_FILE_BYTES) throw new Error('JSON files must be no larger than 16 MiB.');
  let value: unknown;
  try { value = JSON.parse(await file.text()); }
  catch { throw new Error('The selected file is not valid JSON.'); }
  return decode(value);
}
export function downloadDocument(value: object, filename: string): void {
  const blob = new Blob([JSON.stringify(value, null, 2) + '\n'], { type: 'application/json' });
  if (blob.size > MAX_FILE_BYTES) throw new Error('Document exceeds the 16 MiB export limit.');
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = filename;
  document.body.append(link);
  try { link.click(); } finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
