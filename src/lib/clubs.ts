export interface ClubOption {
  id: string;
  name: string;
  municipality: string | null;
  city: string | null;
  status: string;
}

const normalizeText = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

export function formatClubWithMunicipality(name: string, municipality?: string | null): string {
  const cleanName = name.trim();
  const cleanMuni = municipality?.trim();
  if (!cleanMuni) return cleanName;
  if (normalizeText(cleanName).includes(normalizeText(cleanMuni))) return cleanName;
  return `${cleanName} (${cleanMuni})`;
}

export function filterAndSortClubs(
  clubs: ClubOption[],
  query: string,
  recentClubIds: string[] = [],
): ClubOption[] {
  const q = normalizeText(query);
  const recentRank = new Map<string, number>();
  recentClubIds.forEach((id, idx) => recentRank.set(id, idx));

  const filtered = q
    ? clubs.filter((c) => {
        const haystack = normalizeText(`${c.name} ${c.municipality ?? ""} ${c.city ?? ""}`);
        return haystack.includes(q);
      })
    : clubs;

  return [...filtered].sort((a, b) => {
    const ra = recentRank.get(a.id);
    const rb = recentRank.get(b.id);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return a.name.localeCompare(b.name, "es");
  });
}