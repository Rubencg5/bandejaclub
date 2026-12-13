import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/lib/auth-context";
import { LEVEL_QUIZ, quizLevel } from "@/lib/level-quiz";

/** Cuestionario paso a paso que fija el nivel inicial del jugador. */
export function LevelQuiz({ onClose }: { onClose: () => void }) {
  const { user, refreshProfile } = useAuthSession();
  const cache = useQueryClient();
  const [answers, setAnswers] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const step = answers.length;
  const question = LEVEL_QUIZ[step];
  const level = quizLevel(answers);

  const save = async () => {
    if (!user || level === null) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ level, level_assessed_at: new Date().toISOString() })
      .eq("id", user.id);
    setSaving(false);
    if (error) {
      toast.error("No se pudo guardar tu nivel. Prueba otra vez.");
      return;
    }
    await refreshProfile();
    await cache.invalidateQueries({ queryKey: ["profile"] });
    toast.success(`Tu nivel inicial es ${level.toFixed(1)}`);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cuestionario de nivel"
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/70 sm:items-center"
    >
      <div className="flex max-h-[94dvh] w-full max-w-md flex-col gap-5 overflow-y-auto rounded-t-[2rem] bg-background p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-[2rem]">
        <div className="flex items-center justify-between gap-2">
          {step > 0 ? (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Pregunta anterior"
              onClick={() => setAnswers((a) => a.slice(0, -1))}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
          ) : (
            <span className="h-9 w-9" aria-hidden />
          )}
          <p className="text-xs font-semibold text-muted-foreground">
            {question ? `Pregunta ${step + 1} de ${LEVEL_QUIZ.length}` : "Resultado"}
          </p>
          <Button variant="ghost" size="icon" aria-label="Cerrar cuestionario" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${(step / LEVEL_QUIZ.length) * 100}%` }}
          />
        </div>
        {question ? (
          <>
            <h2 className="headline text-2xl">{question.title}</h2>
            <ul className="grid gap-2">
              {question.options.map((option, i) => (
                <li key={option.label}>
                  <button
                    type="button"
                    onClick={() => setAnswers((a) => [...a, i])}
                    className="w-full rounded-2xl bg-card px-4 py-3.5 text-left text-sm font-semibold hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    {option.label}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <div className="rounded-3xl bg-ink p-6 text-center text-ink-foreground">
              <p className="text-sm font-semibold text-ink-muted">Tu nivel inicial</p>
              <p className="font-score text-6xl font-bold">{level?.toFixed(1)}</p>
            </div>
            <p className="text-sm text-muted-foreground">
              Es tu punto de partida. A partir de aquí sube o baja solo con cada partido que confirmen tus
              rivales, y ya no se podrá cambiar a mano.
            </p>
            <Button disabled={saving} onClick={() => void save()} className="h-12 rounded-full">
              {saving ? "Guardando…" : "Guardar mi nivel"}
            </Button>
            <Button variant="outline" onClick={() => setAnswers([])} className="h-11 rounded-full">
              Repetir cuestionario
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
