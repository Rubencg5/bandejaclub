// Base de datos externa y real: OpenStreetMap, consultada en vivo con la API Overpass.
// Devuelve clubes de pádel de la zona de València (nunca se guardan hasta que el jugador elige uno).

export interface ExternalClub {
  osmId: string; // p. ej. "node/123"
  name: string;
  municipality: string | null;
  lat: number | null;
  lng: number | null;
}

interface OverpassElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

// Caja aproximada de València y su área metropolitana: sur, oeste, norte, este.
const VALENCIA_BBOX = "38.85,-0.75,39.75,-0.05";
export const OVERPASS_ENDPOINT = "https://overpass-api.de/api/interpreter";

export const OVERPASS_QUERY = `[out:json][timeout:25];nwr["sport"~"padel"]["name"](${VALENCIA_BBOX});out center tags 400;`;

export function parseOverpassClubs(elements: OverpassElement[]): ExternalClub[] {
  const seen = new Set<string>();
  const clubs: ExternalClub[] = [];
  for (const el of elements) {
    const name = el.tags?.["name"]?.trim();
    if (!name || name.length < 2 || name.length > 80) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const pos = el.center ?? (el.lat !== undefined && el.lon !== undefined ? { lat: el.lat, lon: el.lon } : null);
    clubs.push({
      osmId: `${el.type}/${el.id}`,
      name,
      municipality: el.tags?.["addr:city"]?.trim() || el.tags?.["addr:municipality"]?.trim() || null,
      lat: pos?.lat ?? null,
      lng: pos?.lon ?? null,
    });
  }
  return clubs.sort((a, b) => a.name.localeCompare(b.name, "es"));
}

let cache: Promise<ExternalClub[]> | null = null;

/** Consulta Overpass una sola vez por sesión de navegador (respeta los límites de uso de la API). */
export function fetchPadelClubsFromOverpass(signal?: AbortSignal): Promise<ExternalClub[]> {
  if (!cache) {
    cache = fetch(OVERPASS_ENDPOINT, {
      method: "POST",
      body: new URLSearchParams({ data: OVERPASS_QUERY }),
      ...(signal ? { signal } : {}),
    })
      .then((res) => {
        if (!res.ok) throw new Error(`Overpass respondió ${res.status}`);
        return res.json() as Promise<{ elements?: OverpassElement[] }>;
      })
      .then((json) => parseOverpassClubs(json.elements ?? []))
      .catch((err) => {
        cache = null; // permite reintentar
        throw err;
      });
  }
  return cache;
}
