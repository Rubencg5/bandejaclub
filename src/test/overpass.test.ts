import { describe, expect, it } from "vitest";
import { OVERPASS_QUERY, parseOverpassClubs } from "@/lib/overpass";

describe("parseOverpassClubs", () => {
  it("normaliza nombre, municipio y coordenadas, y descarta duplicados y sin nombre", () => {
    const clubs = parseOverpassClubs([
      { type: "node", id: 1, lat: 39.4, lon: -0.4, tags: { name: "Picanya Padel", "addr:city": "Picanya" } },
      { type: "way", id: 2, center: { lat: 39.5, lon: -0.3 }, tags: { name: "picanya padel" } },
      { type: "node", id: 3, lat: 39.1, lon: -0.2, tags: {} },
      { type: "way", id: 4, center: { lat: 39.6, lon: -0.5 }, tags: { name: "Club Padel La Terraza" } },
    ]);
    expect(clubs.map((c) => c.name)).toEqual(["Club Padel La Terraza", "Picanya Padel"]);
    expect(clubs[1]).toMatchObject({ osmId: "node/1", municipality: "Picanya", lat: 39.4, lng: -0.4 });
    expect(clubs[0]?.municipality).toBeNull();
  });

  it("consulta solo elementos de pádel con nombre en la zona de València", () => {
    expect(OVERPASS_QUERY).toContain('"sport"~"padel"');
    expect(OVERPASS_QUERY).toContain("38.85,-0.75,39.75,-0.05");
  });
});
