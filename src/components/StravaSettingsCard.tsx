import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Activity, Download, Link2, RefreshCw, Trash2, Unlink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  disconnectStrava,
  ensureStravaWebhook,
  getStravaAuthUrl,
  getStravaStatus,
  importStravaActivities,
} from "@/lib/strava.functions";
import { deleteMyAccount } from "@/lib/account.functions";
import { supabase } from "@/integrations/supabase/client";

export function StravaSettingsCard() {
  const queryClient = useQueryClient();
  const fetchStatus = useServerFn(getStravaStatus);
  const startAuth = useServerFn(getStravaAuthUrl);
  const disconnectFn = useServerFn(disconnectStrava);
  const importFn = useServerFn(importStravaActivities);
  const ensureWebhookFn = useServerFn(ensureStravaWebhook);
  const deleteAccountFn = useServerFn(deleteMyAccount);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const { data: status } = useQuery({
    queryKey: ["strava-status"],
    queryFn: () => fetchStatus(),
  });

  const connectMutation = useMutation({
    mutationFn: async () => {
      const res = await startAuth({ data: { origin: window.location.origin } });
      if (res.error || !res.url) {
        throw new Error(res.error ?? "No se pudo iniciar la conexión con Strava");
      }
      window.location.href = res.url;
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Error al conectar Strava"),
  });

  const importMutation = useMutation({
    mutationFn: async () => {
      const response = await importFn();
      if (!response.ok) throw new Error(response.error);
      return response.result;
    },
    onSuccess: (result) => {
      if (result.padelFound === 0) {
        toast.info(`Strava devolvió ${result.checked} actividades, pero ninguna de tipo Padel`);
      } else {
        toast.success(
          `${result.padelFound} de pádel: ${result.imported} nuevas y ${result.updated} ya importadas`,
        );
      }
      queryClient.invalidateQueries({ queryKey: ["strava-status"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo importar"),
  });

  const webhookMutation = useMutation({
    mutationFn: async () => {
      const response = await ensureWebhookFn();
      if (!response.ok) throw new Error(response.error);
      return response.webhook;
    },
    onSuccess: () => {
      toast.success("Avisos automáticos de Strava registrados y verificados");
      queryClient.invalidateQueries({ queryKey: ["strava-status"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "No se pudieron activar los avisos"),
  });

  const disconnectMutation = useMutation({
    mutationFn: () => disconnectFn(),
    onSuccess: () => {
      setConfirmDisconnect(false);
      toast.success("Strava desconectado y entrenamientos importados eliminados");
      queryClient.invalidateQueries({ queryKey: ["strava-status"] });
    },
    onError: () => toast.error("No se pudo desconectar Strava"),
  });

  return (
    <section className="mt-6 border-t border-border py-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-ink-foreground">
            <Activity className="h-[18px] w-[18px]" />
          </span>
          <h2 className="text-xl font-bold">Reloj · Strava</h2>
        </div>
        {status?.connected && (
          <span className="rounded-full bg-highlight px-2.5 py-1 text-[11px] font-semibold text-highlight-foreground">
            Conectado
          </span>
        )}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Tus actividades de pádel de Strava.</p>

      <div className="mt-4">
        {status?.connected ? (
          <div className="space-y-3">
            <Button
              type="button"
              size="sm"
              disabled={importMutation.isPending}
              onClick={() => importMutation.mutate()}
              className="w-full"
            >
              <Download className="mr-1.5 h-4 w-4" />
              {importMutation.isPending
                ? "Consultando Strava…"
                : "Importar mis últimas actividades de pádel"}
            </Button>

            {importMutation.data && (
              <div className="py-4 text-xs text-foreground">
                <p className="font-semibold">
                  {importMutation.data.checked} revisadas · {importMutation.data.padelFound} de
                  pádel
                </p>
                {importMutation.data.activities.map((activity) => (
                  <p key={activity.id} className="mt-1">
                    {activity.name} · {activity.isNew ? "importada" : "actualizada"}
                  </p>
                ))}
              </div>
            )}

            {status.workouts.length > 0 && (
              <div className="py-4">
                <p className="text-xs font-semibold text-foreground">Últimos entrenos importados</p>
                {status.workouts.slice(0, 3).map((workout) => (
                  <div
                    key={workout.id}
                    className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-muted-foreground">
                      {new Intl.DateTimeFormat("es-ES", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      }).format(new Date(workout.started_at))}
                    </span>
                    <span className="font-semibold text-foreground">
                      {workout.duration_minutes} min
                      {workout.avg_hr ? ` · ${workout.avg_hr} ppm` : ""}
                      {workout.calories ? ` · ${workout.calories} kcal` : ""}
                    </span>
                    <Button asChild size="sm" variant="outline">
                      <Link to="/registrar" search={{ entreno: workout.id }}>
                        Completar partido
                      </Link>
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {status.webhook && !status.webhook.registered && (
              <div className="py-4">
                <p className="text-xs text-muted-foreground">
                  {status.webhook.unavailable
                    ? "No se ha podido comprobar el registro de avisos automáticos."
                    : "Los avisos automáticos no están registrados en Strava."}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-2"
                  disabled={webhookMutation.isPending}
                  onClick={() => webhookMutation.mutate()}
                >
                  <RefreshCw className="mr-1.5 h-4 w-4" />
                  {webhookMutation.isPending ? "Registrando…" : "Activar avisos automáticos"}
                </Button>
              </div>
            )}

            {confirmDisconnect ? (
              <div className="space-y-3 rounded-2xl bg-destructive-soft p-4">
                <p className="text-xs font-medium text-foreground">
                  ¿Desconectar Strava? Se borrarán los entrenamientos importados de tu cuenta.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={disconnectMutation.isPending}
                    onClick={() => disconnectMutation.mutate()}
                  >
                    Sí, desconectar y borrar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirmDisconnect(false)}
                  >
                    Cancelar
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setConfirmDisconnect(true)}
              >
                <Unlink className="mr-1.5 h-4 w-4" />
                Desconectar Strava
              </Button>
            )}
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            disabled={connectMutation.isPending || status?.configured === false}
            onClick={() => connectMutation.mutate()}
            className="border border-border bg-background text-foreground hover:bg-secondary"
          >
            <Link2 className="mr-1.5 h-4 w-4" />
            {status?.configured === false
              ? "Pendiente de credenciales de Strava"
              : "Conectar con Strava"}
          </Button>
        )}
        <div className="flex items-center justify-between pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <span>Powered by Strava</span>
          <Link
            to="/privacidad"
            className="text-primary hover:underline normal-case tracking-normal"
          >
            Privacidad y datos
          </Link>
        </div>
      </div>

      <div className="mt-4 border-t border-border pt-4">
        {confirmDeleteAccount ? (
          <div className="space-y-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-3">
            <p className="text-xs text-foreground">
              Esto borrará tu cuenta, partidos, entrenamientos, mensajes e historias de forma
              permanente.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={deletingAccount}
                onClick={async () => {
                  setDeletingAccount(true);
                  try {
                    const res = await deleteAccountFn();
                    if (!res.ok) {
                      toast.error(res.error);
                      return;
                    }
                    await supabase.auth.signOut();
                    toast.success("Cuenta eliminada");
                    window.location.href = "/";
                  } finally {
                    setDeletingAccount(false);
                  }
                }}
              >
                {deletingAccount ? "Borrando..." : "Sí, borrar mi cuenta"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setConfirmDeleteAccount(false)}
              >
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setConfirmDeleteAccount(true)}
            className="text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
            Borrar mi cuenta y todos mis datos
          </Button>
        )}
      </div>
    </section>
  );
}
