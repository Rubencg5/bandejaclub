import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { BarChart3, Bell, CalendarDays, Flame, MessageCircle, Mic, Plus, Search, Trophy, User, Users } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuthSession } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/BrandLogo";
import { useIsAdmin } from "@/hooks/use-is-admin";

export function AppShell({
  children,
  title,
  hideNav = false,
  hideHeader = false,
}: {
  children: ReactNode;
  title?: string;
  hideNav?: boolean;
  hideHeader?: boolean;
}) {
  const { user, profile } = useAuthSession();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const typing = useTouchKeyboardOpen();
  const { isAdmin } = useIsAdmin();

  const { data: unreadCount = 0 } = useQuery({
    queryKey: ["notifications-unread", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return 0;
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("read", false);
      return count ?? 0;
    },
  });

  const { data: unreadDMs = 0 } = useQuery({
    queryKey: ["dm-unread-total", user?.id],
    enabled: !!user,
    refetchInterval: 10000,
    queryFn: async () => {
      if (!user) return 0;
      const { data: members, error } = await supabase
        .from("conversation_members")
        .select("conversation_id, last_read_at")
        .eq("user_id", user.id);
      if (error || !members || members.length === 0) return 0;

      const convIds = members.map((m) => m.conversation_id);
      const { data: msgs } = await supabase
        .from("messages")
        .select("conversation_id, created_at")
        .in("conversation_id", convIds)
        .neq("sender_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100);

      const readAt = new Map(
        members.map((m) => [m.conversation_id, new Date(m.last_read_at).getTime()]),
      );
      return (msgs ?? []).filter(
        (m) => (readAt.get(m.conversation_id) ?? 0) < new Date(m.created_at).getTime(),
      ).length;
    },
  });

  const navItem = (active: boolean) =>
    `relative flex h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-semibold tracking-tight transition-colors ${
      active
        ? "bg-primary-soft text-primary shadow-[0_1px_2px_color-mix(in_oklab,var(--foreground)_12%,transparent)]"
        : "text-muted-foreground hover:text-foreground"
    }`;
  const iconButton =
    "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground";

  const badge = (n: number) =>
    n > 0 && (
      <span className="absolute right-1 top-0.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-highlight px-[3px] text-[9px] font-bold leading-none text-highlight-foreground ring-2 ring-background">
        {n > 9 ? "9+" : n}
      </span>
    );

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto flex min-h-dvh max-w-md bandeja-shell flex-col bg-background">
        {!hideHeader && (
          <header className="bandeja-header sticky top-0 z-30 flex items-center justify-between gap-2 bg-background/95 px-4 pb-3 backdrop-blur-sm">
            <Link
              to={user ? "/feed" : "/"}
              className="flex items-center gap-2"
              aria-label="Bandeja, ir al inicio"
            >
              <BrandLogo />
            </Link>
            <div className="flex shrink-0 items-center gap-0.5">
              {(pathname === "/feed" || pathname === "/") && (
                <>
                  {user && (
                    <Link
                      to="/entrenador"
                      aria-label="Entrenador de voz"
                      title="Entrenador"
                      className="mr-1 flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-highlight px-3 text-xs font-bold text-highlight-foreground shadow-[var(--shadow-float)] transition-transform active:scale-95"
                    >
                      <Mic className="h-[18px] w-[18px]" />
                      <span className="hidden min-[420px]:inline">Entrenador</span>
                    </Link>
                  )}
                  {user && (
                    <Button asChild variant="ghost" size="icon" className={iconButton}>
                      <Link to="/torneos" search={{}} aria-label="Torneos y apuestas" title="Torneos">
                        <Trophy className="h-[18px] w-[18px]" />
                      </Link>
                    </Button>
                  )}
                  <Button asChild variant="ghost" size="icon" className={iconButton}>
                    <Link
                      to="/grupos"
                      search={{ id: undefined, invitacion: undefined }}
                      aria-label="Grupos de jugadores"
                      title="Grupos"
                    >
                      <Users className="h-[18px] w-[18px]" />
                    </Link>
                  </Button>
                  <Button asChild variant="ghost" size="icon" className={iconButton}>
                    <Link
                      to="/mensajes"
                      search={{ c: undefined, con: undefined }}
                      aria-label="Mensajes directos"
                      title="Mensajes"
                    >
                      <MessageCircle className="h-[18px] w-[18px]" />
                      {badge(unreadDMs)}
                    </Link>
                  </Button>
                </>
              )}
              {user ? (
                <Link
                  to="/buscar"
                  search={{ tab: "notificaciones" }}
                  aria-label="Notificaciones"
                  className={iconButton}
                >
                  <Bell className="h-[18px] w-[18px]" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-highlight px-1 text-[10px] font-bold text-highlight-foreground ring-2 ring-background">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </Link>
              ) : (
                <Link
                  to="/login"
                  className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-ink-foreground"
                >
                  Entrar
                </Link>
              )}
            </div>
          </header>
        )}

        <main
          className={
            hideNav
              ? "flex flex-1 flex-col"
              : "bandeja-main flex-1 px-5 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5"
          }
        >
          {title && <h1 className="headline mb-8 text-3xl text-foreground">{title}</h1>}
          {children}
          {!hideNav && (
            <footer className="mt-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
              <Link to="/privacidad" className="hover:text-primary">
                Privacidad
              </Link>
              <Link to="/condiciones" className="hover:text-primary">
                Condiciones
              </Link>
            </footer>
          )}
        </main>

        {!hideNav && !typing && (
          <nav
            aria-label="Navegación principal"
            className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-30 w-[calc(100%-1.5rem)] max-w-[26rem] -translate-x-1/2"
          >
            <div className={`grid ${isAdmin ? "grid-cols-6" : "grid-cols-5"} items-stretch gap-0.5 rounded-full border border-border bg-background px-1.5 py-1.5 shadow-[var(--shadow-float)]`}>
              <Link
                to="/feed"
                aria-label="Inicio"
                className={navItem(pathname === "/feed")}
              >
                <Flame className="h-5 w-5" />
                <span className="max-w-full truncate">Inicio</span>
              </Link>

              <Link
                to="/buscar"
                aria-label="Buscar jugadores y clubes"
                className={navItem(pathname === "/buscar")}
              >
                <Search className="h-5 w-5" />
                <span className="max-w-full truncate">Buscar</span>
              </Link>

              <Link
                to="/registrar"
                aria-label="Registrar partido"
                className="flex min-w-0 flex-1 items-center justify-center"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-ink-foreground shadow-[var(--shadow-float)] transition-transform hover:bg-ink/90 active:scale-95">
                  <Plus className="h-5 w-5 stroke-[2.5]" />
                </span>
              </Link>

              <Link
                to="/quedadas"
                aria-label="Retos y calendario"
                className={navItem(pathname === "/quedadas")}
              >
                <CalendarDays className="h-5 w-5" />
                <span className="max-w-full truncate">Retos</span>
              </Link>

              {profile ? (
                <Link
                  to="/u/$username"
                  params={{ username: profile.username }}
                  aria-label="Perfil"
                  className={navItem(pathname.startsWith("/u/"))}
                >
                  <User className="h-5 w-5" />
                  <span className="max-w-full truncate">Perfil</span>
                </Link>
              ) : (
                <Link to="/login" aria-label="Perfil" className={navItem(false)}>
                  <User className="h-5 w-5" />
                  <span className="max-w-full truncate">Perfil</span>
                </Link>
              )}

              {isAdmin && (
                <Link to="/admin" aria-label="Administración" className={navItem(pathname === "/admin")}>
                  <BarChart3 className="h-5 w-5" />
                  <span className="max-w-full truncate">Admin</span>
                </Link>
              )}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}

const TEXT_INPUT_TYPES = new Set(["text", "search", "email", "url", "tel", "password", "number", ""]);

function isTextEntry(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el instanceof HTMLTextAreaElement) return true;
  return el instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(el.type);
}

// On touch devices the bottom navigation hides while typing, so the on-screen
// keyboard never pushes it up over the field the user is writing in.
function useTouchKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const onIn = (e: FocusEvent) => setOpen(isTextEntry(e.target));
    const onOut = (e: FocusEvent) => {
      if (!isTextEntry(e.relatedTarget)) setOpen(false);
    };
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);
  return open;
}
