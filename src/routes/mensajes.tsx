import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BellOff,
  BellRing,
  Check,
  CheckCheck,
  Flag,
  ImagePlus,
  MessageCircle,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";
import { DM_QUICK_EMOJIS } from "@/lib/messages";
import { storyPathIsVideo } from "@/lib/social";

export const Route = createFileRoute("/mensajes")({
  validateSearch: (search: Record<string, unknown>) => ({
    c: typeof search["c"] === "string" ? search["c"] : undefined,
    con: typeof search["con"] === "string" ? search["con"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Mensajes — Bandeja" },
      {
        name: "description",
        content: "Mensajes directos, respuestas a historias y reacciones en Bandeja.",
      },
      { property: "og:title", content: "Mensajes — Bandeja" },
      { property: "og:description", content: "Chatea con jugadores que sigues en Bandeja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MensajesPage,
});

interface ConversationSummary {
  id: string;
  updatedAt: string;
  muted: boolean;
  lastReadAt: string;
  otherLastReadAt: string;
  unreadCount: number;
  lastMessage: string | null;
  requestStatus: "accepted" | "pending" | "declined";
  otherRequestStatus: "accepted" | "pending" | "declined";
  other: {
    id: string;
    username: string;
    display_name: string | null;
    avatar_url: string | null;
  };
}

function MensajesPage() {
  const { c: activeConvId, con: targetUserId } = Route.useSearch();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const { user, loading: authLoading } = useAuthSession();
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [otherTyping, setOtherTyping] = useState(false);
  const [tab, setTab] = useState<"primary" | "requests">("primary");
  const [signedImages, setSignedImages] = useState<Record<string, string>>({});
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const [chatViewport, setChatViewport] = useState<{ top: number; height: number } | null>(null);
  const typingChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastTypingEmitRef = useRef(0);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!user || !targetUserId) return;
    void (async () => {
      const { data: convId, error } = await supabase.rpc("get_or_create_dm_conversation", {
        _other_user_id: targetUserId,
      });
      if (error) {
        toast.error(error.message || "No puedes escribir a este jugador");
        return;
      }
      await cache.invalidateQueries({ queryKey: ["dm-conversations", user.id] });
      if (convId) navigate({ to: "/mensajes", search: { c: convId, con: undefined } });
    })();
  }, [user, targetUserId, cache, navigate]);

  const { data: conversations = [] } = useQuery({
    queryKey: ["dm-conversations", user?.id],
    enabled: Boolean(user),
    refetchInterval: 5000,
    queryFn: async () => {
      const { data: myRows, error } = await supabase
        .from("conversation_members")
        .select("conversation_id, muted, last_read_at, request_status, conversations(id, updated_at)")
        .eq("user_id", user!.id);
      if (error) throw error;
      const convIds = (myRows ?? []).map((r) => r.conversation_id);
      if (convIds.length === 0) return [] as ConversationSummary[];

      const [{ data: allMembers }, { data: recentMsgs }] = await Promise.all([
        supabase
          .from("conversation_members")
          .select(
            "conversation_id, user_id, request_status, last_read_at, profiles(id, username, display_name, avatar_url)",
          )
          .in("conversation_id", convIds)
          .neq("user_id", user!.id),
        supabase
          .from("messages")
          .select("conversation_id, sender_id, body, image_path, deleted_at, created_at")
          .in("conversation_id", convIds)
          .order("created_at", { ascending: false })
          .limit(200),
      ]);

      const otherByConv = new Map<string, ConversationSummary["other"]>();
      const otherStatusByConv = new Map<string, "accepted" | "pending" | "declined">();
      const otherReadByConv = new Map<string, string>();
      for (const m of allMembers ?? []) {
        const p = m.profiles as unknown as ConversationSummary["other"] | null;
        if (p) otherByConv.set(m.conversation_id, p);
        const st = (m as { request_status?: string }).request_status;
        otherStatusByConv.set(
          m.conversation_id,
          st === "pending" || st === "declined" ? st : "accepted",
        );
        otherReadByConv.set(m.conversation_id, m.last_read_at);
      }

      const list: ConversationSummary[] = [];
      for (const row of myRows ?? []) {
        const other = otherByConv.get(row.conversation_id);
        if (!other) continue;
        const mySt = (row as { request_status?: string }).request_status;
        const requestStatus: "accepted" | "pending" | "declined" =
          mySt === "pending" || mySt === "declined" ? mySt : "accepted";
        if (requestStatus === "declined") continue;
        const conv = row.conversations as unknown as { updated_at: string } | null;
        const convMsgs = (recentMsgs ?? []).filter(
          (m) => m.conversation_id === row.conversation_id,
        );
        const cutoff = new Date(row.last_read_at).getTime();
        const unreadCount = convMsgs.filter(
          (m) => m.sender_id !== user!.id && new Date(m.created_at).getTime() > cutoff,
        ).length;
        const latest = convMsgs[0];
        const lastMessage = !latest
          ? null
          : latest.deleted_at
            ? "Este mensaje fue eliminado"
            : latest.body
              ? latest.body
              : latest.image_path
                ? "Foto"
                : null;
        list.push({
          id: row.conversation_id,
          updatedAt: conv?.updated_at ?? row.last_read_at,
          muted: row.muted,
          lastReadAt: row.last_read_at,
          otherLastReadAt: otherReadByConv.get(row.conversation_id) ?? row.last_read_at,
          unreadCount,
          lastMessage,
          requestStatus,
          otherRequestStatus: otherStatusByConv.get(row.conversation_id) ?? "accepted",
          other,
        });
      }
      const sorted = list.sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      );
      const seenUsers = new Set<string>();
      const unique: ConversationSummary[] = [];
      for (const item of sorted) {
        if (seenUsers.has(item.other.id)) continue;
        seenUsers.add(item.other.id);
        unique.push(item);
      }
      return unique;
    },
  });

  const primaryConversations = useMemo(
    () => conversations.filter((c) => c.requestStatus === "accepted"),
    [conversations],
  );
  const requestConversations = useMemo(
    () => conversations.filter((c) => c.requestStatus === "pending"),
    [conversations],
  );
  const visibleConversations = tab === "requests" ? requestConversations : primaryConversations;

  const currentConv = useMemo(
    () => (activeConvId ? conversations.find((c) => c.id === activeConvId) ?? null : null),
    [conversations, activeConvId],
  );

  const handleRespondRequest = async (decision: "accepted" | "declined") => {
    if (!currentConv || !user) return;
    const { error } = await supabase.rpc("respond_dm_request", {
      _conv_id: currentConv.id,
      _decision: decision,
    });
    if (error) {
      toast.error("No se pudo actualizar la solicitud");
      return;
    }
    await cache.invalidateQueries({ queryKey: ["dm-conversations", user.id] });
    if (decision === "accepted") {
      setTab("primary");
      toast.success("Solicitud aceptada");
    } else {
      toast.success("Solicitud rechazada");
      void navigate({ to: "/mensajes", search: { c: undefined, con: undefined } });
    }
  };

  const { data: thread = [] } = useQuery({
    queryKey: ["dm-thread", currentConv?.id],
    enabled: Boolean(currentConv?.id && user),
    refetchInterval: 3000,
    queryFn: async () => {
      const { data: msgs, error } = await supabase
        .from("messages")
        .select(
          "id, sender_id, body, story_id, story_image_path, image_path, deleted_at, created_at, message_reactions(id, user_id, emoji)",
        )
        .eq("conversation_id", currentConv!.id)
        .order("created_at", { ascending: true })
        .limit(150);
      if (error) throw error;
      return msgs ?? [];
    },
  });

  useEffect(() => {
    if (!currentConv || !user) return;
    void supabase
      .from("conversation_members")
      .update({ last_read_at: new Date().toISOString() })
      .eq("conversation_id", currentConv.id)
      .eq("user_id", user.id);
  }, [currentConv?.id, thread.length, user]);

  const scrollThreadToEnd = () => {
    const el = messagesScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  useEffect(() => {
    if (!currentConv) return;
    scrollThreadToEnd();
  }, [currentConv?.id, thread.length]);

  // Pin the open chat to the visible area so the mobile keyboard keeps the
  // header, latest messages and composer on screen without moving the page.
  const chatOpen = Boolean(currentConv);
  const keyboardOpen =
    chatViewport !== null &&
    typeof window !== "undefined" &&
    window.innerHeight - chatViewport.height > 120;
  useEffect(() => {
    if (!chatOpen) {
      setChatViewport(null);
      return;
    }
    const vv = window.visualViewport;
    const update = () => {
      setChatViewport({
        top: vv ? vv.offsetTop : 0,
        height: vv ? vv.height : window.innerHeight,
      });
      requestAnimationFrame(scrollThreadToEnd);
    };
    update();
    const html = document.documentElement;
    const prevHtml = html.style.overflow;
    const prevBody = document.body.style.overflow;
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      html.style.overflow = prevHtml;
      document.body.style.overflow = prevBody;
    };
  }, [chatOpen]);

  useEffect(() => {
    if (!currentConv || currentConv.requestStatus === "pending") return;
    inputRef.current?.focus();
  }, [currentConv?.id, currentConv?.requestStatus]);

  useEffect(() => {
    if (!currentConv || !user) return;
    setOtherTyping(false);
    const channel = supabase
      .channel(`dm-typing-${currentConv.id}`)
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (!payload || payload["userId"] === user.id) return;
        setOtherTyping(true);
        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(() => setOtherTyping(false), 3000);
      })
      .on("broadcast", { event: "stop_typing" }, ({ payload }) => {
        if (!payload || payload["userId"] === user.id) return;
        setOtherTyping(false);
      })
      .subscribe();
    typingChannelRef.current = channel;
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingChannelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [currentConv?.id, user?.id]);

  useEffect(() => {
    const paths = thread
      .flatMap((m) => [m.story_image_path, m.image_path])
      .filter((p): p is string => Boolean(p && !signedImages[p]));
    if (paths.length === 0) return;
    void (async () => {
      const updates: Record<string, string> = {};
      for (const path of [...new Set(paths)]) {
        const { data } = await supabase.storage.from("match-photos").createSignedUrl(path, 300);
        if (data?.signedUrl) updates[path] = data.signedUrl;
      }
      if (Object.keys(updates).length > 0) {
        setSignedImages((prev) => ({ ...prev, ...updates }));
      }
    })();
  }, [thread, signedImages]);

  const emitTyping = () => {
    if (!user || !typingChannelRef.current) return;
    const now = Date.now();
    if (now - lastTypingEmitRef.current < 1500) return;
    lastTypingEmitRef.current = now;
    void typingChannelRef.current.send({
      type: "broadcast",
      event: "typing",
      payload: { userId: user.id },
    });
  };

  const sendMessage = async () => {
    if (!user || !currentConv || !body.trim() || sending) return;
    setSending(true);
    try {
      const { error } = await supabase.from("messages").insert({
        conversation_id: currentConv.id,
        sender_id: user.id,
        body: body.trim(),
      });
      if (error) {
        toast.error("No se pudo enviar el mensaje (comprueba seguimiento o bloqueos)");
        return;
      }
      setBody("");
      void typingChannelRef.current?.send({
        type: "broadcast",
        event: "stop_typing",
        payload: { userId: user.id },
      });
      await cache.invalidateQueries({ queryKey: ["dm-thread", currentConv.id] });
      await cache.invalidateQueries({ queryKey: ["dm-conversations", user.id] });
      inputRef.current?.focus();
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendMessage();
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user || !currentConv) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Selecciona un archivo de imagen");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("La foto no puede superar los 8 MB");
      return;
    }
    setUploadingPhoto(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${user.id}/dm/${currentConv.id}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("match-photos")
        .upload(path, file, { contentType: file.type });
      if (uploadError) {
        toast.error("No se pudo subir la foto");
        return;
      }
      const { error } = await supabase.from("messages").insert({
        conversation_id: currentConv.id,
        sender_id: user.id,
        body: body.trim(),
        image_path: path,
      });
      if (error) {
        toast.error("No se pudo enviar la foto");
        return;
      }
      setBody("");
      await cache.invalidateQueries({ queryKey: ["dm-thread", currentConv.id] });
      await cache.invalidateQueries({ queryKey: ["dm-conversations", user.id] });
      inputRef.current?.focus();
    } finally {
      setUploadingPhoto(false);
    }
  };

  const deleteMessage = async (messageId: string) => {
    if (!user || !currentConv) return;
    const { error } = await supabase.rpc("soft_delete_dm_message", {
      _message_id: messageId,
    });
    if (error) {
      toast.error("No se pudo eliminar el mensaje");
      return;
    }
    await cache.invalidateQueries({ queryKey: ["dm-thread", currentConv.id] });
    await cache.invalidateQueries({ queryKey: ["dm-conversations", user.id] });
  };

  const toggleReaction = async (messageId: string, emoji: string, existingId?: string) => {
    if (!user || !currentConv) return;
    if (existingId) {
      await supabase.from("message_reactions").delete().eq("id", existingId);
    } else {
      await supabase.from("message_reactions").insert({
        message_id: messageId,
        user_id: user.id,
        emoji,
      });
    }
    await cache.invalidateQueries({ queryKey: ["dm-thread", currentConv.id] });
  };

  const toggleMute = async () => {
    if (!user || !currentConv) return;
    const next = !currentConv.muted;
    const { error } = await supabase
      .from("conversation_members")
      .update({ muted: next })
      .eq("conversation_id", currentConv.id)
      .eq("user_id", user.id);
    if (!error) {
      toast.success(next ? "Conversación silenciada" : "Notificaciones activadas");
      await cache.invalidateQueries({ queryKey: ["dm-conversations", user.id] });
    }
  };

  const reportMessage = async (messageId: string) => {
    if (!user || !currentConv) return;
    const { error } = await supabase.from("reports").insert({
      reporter_id: user.id,
      target_user_id: currentConv.other.id,
      message_id: messageId,
      reason: "Mensaje inapropiado",
    });
    if (error) {
      toast.error("No se pudo enviar la denuncia");
      return;
    }
    toast.success("Mensaje denunciado");
  };

  return (
    <AppShell hideNav={Boolean(currentConv)} hideHeader={Boolean(currentConv)}>
      <div
        className={
          currentConv
            ? "fixed inset-x-0 top-0 z-40 mx-auto flex h-dvh max-w-md flex-col overflow-hidden bg-background"
            : "space-y-5"
        }
        style={
          currentConv && chatViewport
            ? { top: chatViewport.top, height: chatViewport.height }
            : undefined
        }
      >
        {!currentConv && (
          <div className="flex items-center gap-3">
            <Link
              to="/feed"
              aria-label="Volver al inicio"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground transition hover:bg-secondary/80"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <h1 className="headline text-3xl sm:text-4xl">Mensajes</h1>
          </div>
        )}

        {!authLoading && !user && (
          <div className="rounded-3xl bg-card p-6 text-center space-y-3">
            <p className="text-sm text-muted-foreground">
              Inicia sesión para ver tus mensajes directos.
            </p>
            <Link
              to="/login"
              className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
            >
              Entrar
            </Link>
          </div>
        )}

        {user && (
          <div className={currentConv ? "flex min-h-0 flex-1 flex-col" : "space-y-6"}>
            <div className={currentConv ? "hidden" : "space-y-2.5"}>
              <div className="flex items-center gap-2 px-1">
                <Button
                  type="button"
                  size="sm"
                  variant={tab === "primary" ? "ink" : "secondary"}
                  onClick={() => setTab("primary")}
                >
                  Principal
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={tab === "requests" ? "ink" : "secondary"}
                  onClick={() => setTab("requests")}
                >
                  Solicitudes
                  {requestConversations.length > 0 && (
                    <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground">
                      {requestConversations.length}
                    </span>
                  )}
                </Button>
              </div>
              {visibleConversations.length === 0 ? (
                <p className="px-2 py-4 text-sm text-muted-foreground">
                  {tab === "requests"
                    ? "No tienes solicitudes de mensajes pendientes."
                    : "Todavía no tienes conversaciones."}
                </p>
              ) : (
                visibleConversations.map((conv) => (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() =>
                      navigate({ to: "/mensajes", search: { c: conv.id, con: undefined } })
                    }
                    className="flex w-full items-center gap-3 rounded-2xl bg-secondary/70 p-3.5 text-left transition hover:bg-secondary active:scale-[0.99]"
                  >
                    <PlayerAvatar
                      name={conv.other.display_name || conv.other.username}
                      path={conv.other.avatar_url}
                      className="h-10 w-10 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-sm font-semibold">
                          {conv.other.display_name || `@${conv.other.username}`}
                        </span>
                        {conv.unreadCount > 0 && (
                          <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {conv.muted ? "Silenciada · " : ""}
                        {conv.lastMessage ?? "Sin mensajes aún"}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>

            <div className={currentConv ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
              {!currentConv ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-muted-foreground">
                  <MessageCircle className="h-8 w-8" />
                  <p className="text-sm">Selecciona una conversación para chatear</p>
                </div>
              ) : (
                <>
                  <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-background/95 px-3 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Volver a mensajes"
                        onClick={() =>
                          void navigate({
                            to: "/mensajes",
                            search: { c: undefined, con: undefined },
                          })
                        }
                        className="h-9 w-9 shrink-0 rounded-full"
                      >
                        <ArrowLeft className="h-5 w-5" />
                      </Button>
                      <Link
                        to="/u/$username"
                        params={{ username: currentConv.other.username }}
                        className="flex min-w-0 items-center gap-2.5"
                      >
                        <PlayerAvatar
                          name={currentConv.other.display_name || currentConv.other.username}
                          path={currentConv.other.avatar_url}
                          className="h-9 w-9 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">
                            {currentConv.other.display_name || `@${currentConv.other.username}`}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {otherTyping ? (
                              <span className="font-medium text-primary">escribiendo...</span>
                            ) : (
                              <>
                                @{currentConv.other.username}
                                {currentConv.otherRequestStatus === "pending"
                                  ? " · Solicitud pendiente"
                                  : ""}
                              </>
                            )}
                          </p>
                        </div>
                      </Link>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => void toggleMute()}
                      aria-label={
                        currentConv.muted ? "Activar notificaciones" : "Silenciar conversación"
                      }
                      className="h-9 w-9 shrink-0 rounded-full"
                    >
                      {currentConv.muted ? (
                        <BellOff className="h-4 w-4" />
                      ) : (
                        <BellRing className="h-4 w-4" />
                      )}
                    </Button>
                  </div>

                  <div
                    ref={messagesScrollRef}
                    className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4"
                  >
                    {thread.map((msg, idx) => {
                      const mine = msg.sender_id === user.id;
                      const isDeleted = Boolean(msg.deleted_at);
                      const isLast = idx === thread.length - 1;
                      const isRead =
                        mine &&
                        isLast &&
                        !isDeleted &&
                        new Date(currentConv.otherLastReadAt).getTime() >=
                          new Date(msg.created_at).getTime();
                      const thumb = msg.story_image_path ? signedImages[msg.story_image_path] : null;
                      const photoUrl = msg.image_path ? signedImages[msg.image_path] : null;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${mine ? "items-end" : "items-start"}`}
                        >
                          {!isDeleted && thumb && (
                            <div className="mb-1 flex items-center gap-2 rounded-xl bg-background/80 p-1.5 text-xs text-muted-foreground">
                              {storyPathIsVideo(msg.story_image_path ?? "") ? (
                                <video
                                  src={thumb}
                                  muted
                                  playsInline
                                  preload="metadata"
                                  aria-label="Historia citada"
                                  className="h-12 w-8 rounded-lg object-cover"
                                />
                              ) : (
                                <img
                                  src={thumb}
                                  alt="Historia citada"
                                  className="h-12 w-8 rounded-lg object-cover"
                                />
                              )}
                              <span>Respondió a tu historia</span>
                            </div>
                          )}
                          <div
                            className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap break-words ${
                              isDeleted
                                ? "bg-secondary text-muted-foreground italic"
                                : mine
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-secondary text-foreground"
                            }`}
                          >
                            {isDeleted ? (
                              "Este mensaje fue eliminado"
                            ) : (
                              <>
                                {photoUrl && (
                                  <a
                                    href={photoUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="block mb-1.5"
                                  >
                                    <img
                                      src={photoUrl}
                                      alt="Foto enviada"
                                      className="max-h-60 w-full rounded-xl object-cover"
                                    />
                                  </a>
                                )}
                                {msg.body}
                              </>
                            )}
                          </div>
                          {mine && isLast && !isDeleted && (
                            <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                              {isRead ? (
                                <>
                                  <CheckCheck className="h-3.5 w-3.5 text-primary" />
                                  Leído
                                </>
                              ) : (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  Enviado
                                </>
                              )}
                            </span>
                          )}
                          {!isDeleted && (
                            <div className="mt-0.5 flex items-center gap-2">
                              {mine ? (
                                <button
                                  type="button"
                                  onClick={() => void deleteMessage(msg.id)}
                                  aria-label="Eliminar mensaje"
                                  className="text-muted-foreground/60 hover:text-destructive"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void reportMessage(msg.id)}
                                  aria-label="Denunciar mensaje"
                                  className="text-muted-foreground/60 hover:text-destructive"
                                >
                                  <Flag className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>

                  {currentConv.requestStatus === "pending" && (
                    <div className="mx-3 mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl bg-card px-4 py-3 text-xs">
                      <span className="text-muted-foreground">
                        Solicitud de mensaje: acepta para responder.
                      </span>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void handleRespondRequest("accepted")}
                        >
                          Aceptar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleRespondRequest("declined")}
                        >
                          Rechazar
                        </Button>
                      </div>
                    </div>
                  )}

                  <form
                    onSubmit={handleSend}
                    className={`flex shrink-0 items-end gap-2 border-t border-border bg-background px-3 py-2.5 ${
                      keyboardOpen ? "" : "pb-[max(0.625rem,env(safe-area-inset-bottom))]"
                    } ${
                      currentConv.requestStatus === "pending" ? "hidden" : ""
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handlePhotoSelected(e)}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      aria-label="Enviar foto"
                      disabled={uploadingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      className="shrink-0"
                    >
                      <ImagePlus className="h-4 w-4" />
                    </Button>
                    <textarea
                      ref={inputRef}
                      rows={1}
                      value={body}
                      onChange={(e) => {
                        setBody(e.target.value);
                        emitTyping();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          void sendMessage();
                        }
                      }}
                      placeholder="Escribe un mensaje…"
                      aria-label="Mensaje"
                      maxLength={2000}
                      className="flex min-h-10 max-h-28 w-full resize-none rounded-2xl border border-input bg-background px-3.5 py-2 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                    <Button
                      type="submit"
                      aria-label="Enviar mensaje"
                      disabled={sending || uploadingPhoto || !body.trim()}
                      className="shrink-0"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </form>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
