import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";

/** Solo decide qué se enseña; los datos de administración los protege la base de datos. */
export function useIsAdmin() {
  const { user } = useAuthSession();
  const { data = false, isLoading } = useQuery({
    queryKey: ["is-admin", user?.id],
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      if (!user) return false;
      const { data: ok } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
      return ok === true;
    },
  });
  return { isAdmin: !!user && data, loading: !!user && isLoading };
}
