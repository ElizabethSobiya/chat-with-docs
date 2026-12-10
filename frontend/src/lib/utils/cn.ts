type ClassValue = string | number | false | null | undefined;

/** Tiny class joiner. No clsx dependency for something this small. */
export function cn(...values: ClassValue[]): string {
  let out = '';
  for (const value of values) {
    if (!value && value !== 0) continue;
    out = out ? `${out} ${value}` : String(value);
  }
  return out;
}
