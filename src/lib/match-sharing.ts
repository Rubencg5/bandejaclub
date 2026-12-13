/** RLS still decides visibility; this filter includes a player's shared matches. */
export function followingMatchFilter(creatorIds: string[], participantMatchIds: string[]): string {
  const creators = [...new Set(creatorIds)];
  const matches = [...new Set(participantMatchIds)];
  const filters: string[] = [];
  if (creators.length) filters.push(`creator_id.in.(${creators.join(",")})`);
  if (matches.length) filters.push(`id.in.(${matches.join(",")})`);
  return filters.join(",");
}