import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Check, Plus, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CompactList } from "@/components/CompactList";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import {
  formatUserRacketLabel,
  type CatalogRacket,
  type RacketShape,
  type RacketStatSummary,
  type UserRacketRow,
} from "@/lib/rackets";

const SHAPE_LABELS: Record<RacketShape, string> = {
  redonda: "Redonda",
  lagrima: "Lágrima",
  diamante: "Diamante",
};

export function UserRacketsSection({
  userId,
  isOwnProfile,
  racketStats,
}: {
  userId: string;
  isOwnProfile: boolean;
  racketStats: RacketStatSummary[];
}) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [mode, setMode] = useState<"catalog" | "custom">("catalog");
  const [search, setSearch] = useState("");
  const [selectedCatalogId, setSelectedCatalogId] = useState<string>("");
  const [customBrand, setCustomBrand] = useState("");
  const [customModel, setCustomModel] = useState("");
  const [customShape, setCustomShape] = useState<RacketShape>("lagrima");
  const [nickname, setNickname] = useState("");
  const [markCurrent, setMarkCurrent] = useState(true);

  const { data: catalog = [] } = useQuery({
    queryKey: ["racket-catalog"],
    enabled: isOwnProfile && adding,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rackets")
        .select("id, brand, model, year, shape")
        .order("brand")
        .order("model");
      if (error) throw error;
      return (data ?? []) as CatalogRacket[];
    },
  });

  const { data: userRackets = [] } = useQuery({
    queryKey: ["user-rackets", userId],
    enabled: isOwnProfile,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_rackets")
        .select(
          "id, user_id, racket_id, custom_brand, custom_model, custom_shape, nickname, is_current, retired_at, created_at, racket:rackets(id, brand, model, year, shape)",
        )
        .eq("user_id", userId)
        .order("is_current", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as UserRacketRow[];
    },
  });

  const addRacket = useMutation({
    mutationFn: async () => {
      if (mode === "catalog" && !selectedCatalogId) {
        throw new Error("Elige una pala del catálogo");
      }
      if (mode === "custom" && (!customBrand.trim() || !customModel.trim())) {
        throw new Error("Escribe marca y modelo");
      }
      if (markCurrent) {
        await supabase
          .from("user_rackets")
          .update({ is_current: false })
          .eq("user_id", userId)
          .eq("is_current", true);
      }
      const { error } = await supabase.from("user_rackets").insert({
        user_id: userId,
        racket_id: mode === "catalog" ? selectedCatalogId : null,
        custom_brand: mode === "custom" ? customBrand.trim() : null,
        custom_model: mode === "custom" ? customModel.trim() : null,
        custom_shape: mode === "custom" ? customShape : null,
        nickname: nickname.trim() || null,
        is_current: markCurrent,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Pala añadida");
      setAdding(false);
      setSelectedCatalogId("");
      setCustomBrand("");
      setCustomModel("");
      setNickname("");
      queryClient.invalidateQueries({ queryKey: ["user-rackets", userId] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "No se pudo guardar la pala"),
  });

  const setCurrent = useMutation({
    mutationFn: async (racketId: string) => {
      await supabase.from("user_rackets").update({ is_current: false }).eq("user_id", userId);
      const { error } = await supabase
        .from("user_rackets")
        .update({ is_current: true, retired_at: null })
        .eq("id", racketId)
        .eq("user_id", userId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Pala actual actualizada");
      queryClient.invalidateQueries({ queryKey: ["user-rackets", userId] });
    },
  });

  const retireRacket = useMutation({
    mutationFn: async (racketId: string) => {
      const { error } = await supabase
        .from("user_rackets")
        .update({ is_current: false, retired_at: new Date().toISOString() })
        .eq("id", racketId)
        .eq("user_id", userId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Pala retirada (tus partidos anteriores conservan el dato)");
      queryClient.invalidateQueries({ queryKey: ["user-rackets", userId] });
    },
  });

  const filteredCatalog = catalog.filter((r) =>
    `${r.brand} ${r.model}`.toLowerCase().includes(search.trim().toLowerCase()),
  );

  if (!isOwnProfile && racketStats.length === 0) return null;

  return (
    <section className="mt-6 space-y-4">
      {isOwnProfile && (
        <div className="border-t border-border py-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold">Mis palas</h2>
            <Button type="button" size="sm" onClick={() => setAdding((v) => !v)}>
              <Plus className="mr-1 h-4 w-4" />
              Añadir pala
            </Button>
          </div>

          {adding && (
            <div className="mt-4 space-y-3 py-4">
              <div className="grid grid-cols-2 gap-1 rounded-full bg-card p-1">
                <button
                  type="button"
                  onClick={() => setMode("catalog")}
                  className={`py-2 text-xs font-semibold ${
                    mode === "catalog"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Catálogo
                </button>
                <button
                  type="button"
                  onClick={() => setMode("custom")}
                  className={`py-2 text-xs font-semibold ${
                    mode === "custom"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Otra pala
                </button>
              </div>

              {mode === "catalog" ? (
                <div className="space-y-2">
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar marca o modelo"
                    className="h-11 bg-card text-sm"
                  />
                  <div className="max-h-40 space-y-1 overflow-y-auto rounded-2xl bg-card p-1.5">
                    {filteredCatalog.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedCatalogId(r.id)}
                        className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs ${
                          selectedCatalogId === r.id
                            ? "bg-highlight font-semibold text-highlight-foreground"
                            : "hover:bg-secondary"
                        }`}
                      >
                        <span>
                          {r.brand} {r.model}
                        </span>
                        <span className="text-muted-foreground">{SHAPE_LABELS[r.shape]}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={customBrand}
                    onChange={(e) => setCustomBrand(e.target.value)}
                    placeholder="Marca"
                    className="h-11 bg-card text-sm"
                  />
                  <Input
                    value={customModel}
                    onChange={(e) => setCustomModel(e.target.value)}
                    placeholder="Modelo"
                    className="h-11 bg-card text-sm"
                  />
                  <select
                    value={customShape}
                    onChange={(e) => setCustomShape(e.target.value as RacketShape)}
                    className="field col-span-2 min-h-11 py-2"
                  >
                    <option value="redonda">Forma: Redonda</option>
                    <option value="lagrima">Forma: Lágrima</option>
                    <option value="diamante">Forma: Diamante</option>
                  </select>
                </div>
              )}

              <Input
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Apodo opcional (ej. La de invierno)"
                className="h-11 bg-card text-sm"
              />
              <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={markCurrent}
                  onChange={(e) => setMarkCurrent(e.target.checked)}
                />
                Marcar como mi pala actual
              </label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={addRacket.isPending}
                  onClick={() => addRacket.mutate()}
                >
                  Guardar pala
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>
                  Cancelar
                </Button>
              </div>
            </div>
          )}

          <div className="mt-3 space-y-2">
            {userRackets.length === 0 ? (
              <p className="text-sm text-muted-foreground">Todavía no has añadido ninguna pala.</p>
            ) : (
              userRackets.map((ur) => (
                <div
                  key={ur.id}
                  className="flex items-center justify-between gap-2 border-b border-border py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {formatUserRacketLabel(ur)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {ur.is_current ? "Pala actual" : ur.retired_at ? "Retirada" : "En la bolsa"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {ur.is_current ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-highlight px-2.5 py-1 text-[11px] font-semibold text-highlight-foreground">
                        <Star className="h-3 w-3" />
                        Actual
                      </span>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setCurrent.mutate(ur.id)}
                        className="h-8 text-xs font-semibold text-primary"
                      >
                        <Check className="mr-1 h-3.5 w-3.5" />
                        Usar
                      </Button>
                    )}
                    {!ur.retired_at && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => retireRacket.mutate(ur.id)}
                        aria-label="Retirar pala"
                        className="h-8 text-xs text-muted-foreground"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {racketStats.length > 0 && (
        <div className="border-t border-border py-5">
          <h2 className="text-xl font-bold">Estadísticas por pala</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Solo cuentan partidos confirmados por rivales.
          </p>
          <div className="mt-3 space-y-2">
            <CompactList>
              {racketStats.map((rs) => (
                <div key={rs.key} className="border-b border-border py-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-foreground">{rs.label}</p>
                    {rs.streak > 0 && (
                      <span className="rounded-full bg-highlight px-2 py-0.5 text-[11px] font-semibold text-highlight-foreground">
                        Racha {rs.streak}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                    <div className="py-2.5">
                      <p className="font-score text-xl font-bold text-foreground">{rs.matches}</p>
                      <p className="text-[11px] text-muted-foreground">Partidos</p>
                    </div>
                    <div className="py-2.5">
                      <p className="font-score text-xl font-bold text-foreground">{rs.winRate}%</p>
                      <p className="text-[11px] text-muted-foreground">Victorias</p>
                    </div>
                    <div className="py-2.5">
                      <p className="font-score text-xl font-bold text-foreground">
                        {rs.setWinRate}%
                      </p>
                      <p className="text-[11px] text-muted-foreground">Sets</p>
                    </div>
                  </div>
                  {rs.lowSample && (
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      Menos de 5 partidos confirmados: aún es pronto para sacar conclusiones.
                    </p>
                  )}
                </div>
              ))}
            </CompactList>
          </div>
        </div>
      )}
    </section>
  );
}
