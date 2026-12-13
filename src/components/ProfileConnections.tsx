import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function ProfileConnections({ profileId, kind, onClose }: {
  profileId: string;
  kind: "followers" | "following";
  onClose: () => void;
}) {
  const { data: players = [], isPending, isError, refetch } = useQuery({
    queryKey: ["profile-connections", profileId, kind],
    queryFn: async () => {
      const { data: follows, error } = await supabase.from("follows")
        .select("follower_id, following_id")
        .eq(kind === "followers" ? "following_id" : "follower_id", profileId);
      if (error) throw error;
      const ids = (follows ?? []).map((row) => kind === "followers" ? row.follower_id : row.following_id);
      if (!ids.length) return [];
      const { data, error: profileError } = await supabase.from("profiles")
        .select("id, username, display_name, avatar_url")
        .in("id", ids).order("display_name");
      if (profileError) throw profileError;
      return data ?? [];
    },
  });

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{kind === "followers" ? "Seguidores" : "Siguiendo"}</DialogTitle>
          <DialogDescription className="sr-only">Jugadores conectados con este perfil</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60dvh] overflow-y-auto">
          {isPending ? <p role="status" className="py-6 text-center text-sm text-muted-foreground">Cargando jugadores…</p>
            : isError ? <div className="py-6 text-center"><p className="mb-3 text-sm text-muted-foreground">No se pudieron cargar los jugadores.</p><Button variant="outline" onClick={() => void refetch()}>Reintentar</Button></div>
            : players.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">{kind === "followers" ? "Todavía no hay seguidores." : "Todavía no sigue a nadie."}</p>
            : players.map((player) => (
              <Button key={player.id} asChild variant="ghost" className="h-auto w-full justify-start gap-3 rounded-lg py-3">
                <Link to="/u/$username" params={{ username: player.username }} onClick={onClose}>
                  <PlayerAvatar name={player.display_name} path={player.avatar_url} className="h-11 w-11 shrink-0" />
                  <span className="min-w-0 text-left"><span className="block truncate font-semibold">{player.display_name}</span><span className="block truncate text-xs text-muted-foreground">@{player.username}</span></span>
                </Link>
              </Button>
            ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}