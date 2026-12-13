import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Swords } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";

export function ChallengeButton({ opponentId }: { opponentId: string }) {
  const { user } = useAuthSession();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const create = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Inicia sesión para retar a este jugador");
      const { data: existing, error: findError } = await supabase
        .from("challenges")
        .select("id")
        .or(
          `and(challenger_id.eq.${user.id},opponent_id.eq.${opponentId}),and(challenger_id.eq.${opponentId},opponent_id.eq.${user.id})`,
        )
        .in("status", ["pending", "accepted"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (findError) throw findError;
      if (existing) return existing.id;
      const { data, error } = await supabase
        .from("challenges")
        .insert({ challenger_id: user.id, opponent_id: opponentId })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: async (id) => {
      await cache.invalidateQueries({ queryKey: ["challenges"] });
      await navigate({ to: "/quedadas", search: { reto: id } });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo enviar el reto"),
  });
  if (user?.id === opponentId) return null;
  return (
    <Button
      variant="outline"
      size="sm"
      className="bg-transparent"
      disabled={create.isPending}
      onClick={() => create.mutate()}
    >
      <Swords className="h-4 w-4" />
      Retar
    </Button>
  );
}
