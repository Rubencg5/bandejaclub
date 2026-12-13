import { useMemo, useState } from "react";
import { MapPin, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { filterAndSortClubs, formatClubWithMunicipality, type ClubOption } from "@/lib/clubs";

export function ClubPicker({
  clubs,
  recentClubIds,
  selectedClubId,
  clubName,
  onSelectClub,
  onProposeClub,
  canPropose,
}: {
  clubs: ClubOption[];
  recentClubIds: string[];
  selectedClubId: string | null;
  clubName: string;
  onSelectClub: (club: ClubOption) => void;
  onProposeClub: (name: string, municipality: string) => Promise<void>;
  canPropose: boolean;
}) {
  const [query, setQuery] = useState(clubName);
  const [open, setOpen] = useState(false);
  const [proposing, setProposing] = useState(false);
  const [propName, setPropName] = useState("");
  const [propMunicipality, setPropMunicipality] = useState("");
  const [saving, setSaving] = useState(false);

  const results = useMemo(
    () => filterAndSortClubs(clubs, query, recentClubIds).slice(0, 12),
    [clubs, query, recentClubIds],
  );

  const handlePropose = async () => {
    if (propName.trim().length < 2) return;
    setSaving(true);
    try {
      await onProposeClub(propName.trim(), propMunicipality.trim());
      setQuery(propName.trim());
      setProposing(false);
      setOpen(false);
      setPropName("");
      setPropMunicipality("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Buscar club o municipio"
          aria-label="Club"
          className="h-12 pl-10 text-sm"
        />
      </div>

      {open && (
        <div className="max-h-56 overflow-y-auto rounded-2xl border border-border bg-popover p-1.5">
          {results.map((c) => {
            const active = selectedClubId === c.id;
            const isRecent = recentClubIds.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onSelectClub(c);
                  setQuery(formatClubWithMunicipality(c.name, c.municipality ?? c.city));
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors ${
                  active ? "bg-highlight text-highlight-foreground font-semibold" : "hover:bg-card"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="truncate">{c.name}</span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {isRecent ? "Reciente · " : ""}
                  {c.municipality ?? c.city ?? "València"}
                </span>
              </button>
            );
          })}
          {results.length === 0 && (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              No encontramos ese club en el listado de Valencia.
            </p>
          )}
          {canPropose && (
            <button
              type="button"
              onClick={() => {
                setPropName(query.trim());
                setProposing(true);
                setOpen(false);
              }}
              className="mt-1 flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-primary hover:bg-card"
            >
              <Plus className="h-3.5 w-3.5" />
              Mi club no está en la lista
            </button>
          )}
        </div>
      )}

      {proposing && (
        <div className="space-y-2 border-t border-border py-4">
          <p className="text-xs font-semibold text-foreground">Proponer club</p>
          <Input
            value={propName}
            onChange={(e) => setPropName(e.target.value)}
            placeholder="Nombre del club"
            className="h-11 bg-background text-sm"
          />
          <Input
            value={propMunicipality}
            onChange={(e) => setPropMunicipality(e.target.value)}
            placeholder="Municipio (ej. Paterna, Torrent, Xàtiva...)"
            className="h-11 bg-background text-sm"
          />
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={saving || propName.trim().length < 2}
              onClick={handlePropose}
            >
              {saving ? "Guardando..." : "Guardar club"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setProposing(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
