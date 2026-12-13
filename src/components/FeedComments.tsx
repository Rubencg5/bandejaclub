import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";

export function FeedComments({ matchId }: { matchId: string }) {
  const { user } = useAuthSession();
  const cache = useQueryClient();
  const [body, setBody] = useState("");
  const {
    data: comments = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["feed-comments", matchId, user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("comments")
        .select("id,body,user_id,author:profiles(display_name)")
        .eq("match_id", matchId)
        .order("created_at")
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });
  const refresh = async () => {
    await cache.invalidateQueries({ queryKey: ["feed-comments", matchId] });
    await cache.invalidateQueries({ queryKey: ["feed"] });
    await cache.invalidateQueries({ queryKey: ["match", matchId] });
  };
  const send = useMutation({
    mutationFn: async () => {
      if (!user || !body.trim()) return;
      const { error } = await supabase
        .from("comments")
        .insert({ match_id: matchId, user_id: user.id, body: body.trim() });
      if (error) throw error;
    },
    onSuccess: async () => {
      setBody("");
      await refresh();
    },
    onError: () => toast.error("No se pudo enviar el comentario"),
  });
  const remove = async (id: string) => {
    const { error } = await supabase.from("comments").delete().eq("id", id);
    if (error) toast.error("No se pudo borrar el comentario");
    else await refresh();
  };
  return (
    <section
      aria-label="Comentarios de la publicación"
      className="mt-4 space-y-3 border-t border-border pt-4"
    >
      {isLoading && <p className="text-xs text-muted-foreground">Cargando comentarios…</p>}
      {isError && (
        <p className="text-xs text-destructive">No se pudieron cargar los comentarios.</p>
      )}
      {comments.map((c) => (
        <div key={c.id} className="flex items-start justify-between gap-2 text-sm">
          <p className="min-w-0 break-words">
            <strong className="font-semibold text-foreground">
              {c.author?.display_name ?? "Jugador"}
            </strong>{" "}
            {c.body}
          </p>
          {c.user_id === user?.id && (
            <Button
              size="icon"
              variant="ghost"
              aria-label="Borrar comentario"
              onClick={() => void remove(c.id)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      ))}
      {user ? (
        <form
          className="flex gap-2"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            send.mutate();
          }}
        >
          <Input
            aria-label="Comentario"
            placeholder="Escribe un comentario…"
            value={body}
            maxLength={2000}
            onChange={(e) => setBody(e.target.value)}
            className="min-w-0 bg-background focus-visible:border-primary"
          />
          <Button
            size="icon"
            aria-label="Enviar comentario"
            disabled={!body.trim() || send.isPending}
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      ) : (
        <Link
          to="/login"
          className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
        >
          Inicia sesión para comentar
        </Link>
      )}
    </section>
  );
}
