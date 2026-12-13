export const DM_QUICK_EMOJIS = ["🔥", "👏", "😂", "🎾", "💪", "❤️"] as const;

export function canMessagePair(input: {
  aId: string;
  bId: string;
  aFollowsB: boolean;
  bFollowsA: boolean;
  blocked: boolean;
}): boolean {
  if (!input.aId || !input.bId || input.aId === input.bId) return false;
  if (input.blocked) return false;
  return input.aFollowsB || input.bFollowsA;
}

export function countUnreadMessages(
  messages: { sender_id: string; created_at: string }[],
  userId: string,
  lastReadAt: string,
): number {
  const cutoff = new Date(lastReadAt).getTime();
  return messages.filter(
    (m) => m.sender_id !== userId && new Date(m.created_at).getTime() > cutoff,
  ).length;
}