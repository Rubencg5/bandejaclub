import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function PlayerAvatar({
  name,
  path,
  className = "h-10 w-10",
}: {
  name: string;
  path?: string | null;
  className?: string;
}) {
  const { data: url } = useQuery({
    queryKey: ["avatar", path],
    enabled: !!path,
    staleTime: 3000000,
    queryFn: async () => {
      if (!path) return null;
      if (path.startsWith("https://")) return path;
      const { data } = await supabase.storage.from("avatars").createSignedUrl(path, 3600);
      return data?.signedUrl ?? null;
    },
  });
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary font-score font-bold text-foreground ${className}`}
    >
      {url ? (
        <img src={url} alt={name} className="h-full w-full object-cover" />
      ) : (
        name.slice(0, 2).toUpperCase()
      )}
    </span>
  );
}
