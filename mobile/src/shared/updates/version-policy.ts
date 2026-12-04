/** Compare store version names numerically, not lexicographically (1.10.0 > 1.9.0). */
export function requiresUpdate(
  installed: string | null,
  minimum: string,
): boolean {
  const parse = (value: string | null) => {
    if (!value || !/^\d+\.\d+\.\d+$/.test(value)) return null;
    const parts = value.split('.').map(Number);
    return parts.every(Number.isSafeInteger) ? parts : null;
  };
  const current = parse(installed);
  const required = parse(minimum);
  // Missing or malformed policy must never lock the user out.
  if (!current || !required) return false;
  for (let i = 0; i < current.length; i++) {
    if (current[i] !== required[i]) return current[i] < required[i];
  }
  return false;
}
