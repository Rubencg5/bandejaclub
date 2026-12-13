export function splitVisibleItems<T>(items: readonly T[]): { visible: T[]; remaining: T[] } {
  return { visible: items.slice(0, 3), remaining: items.slice(3) };
}
