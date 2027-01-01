import type { UrbanMap } from "./osmUrban";

type Ring = [number, number][];

function pointInRing(lng: number, lat: number, ring: Ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const hit = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

export function pointInRings(lng: number, lat: number, rings: Ring[]) {
  return rings.some((ring) => ring.length >= 3 && pointInRing(lng, lat, ring));
}

function cross(a: [number, number], b: [number, number], c: [number, number], d: [number, number]) {
  const den = (a[0] - b[0]) * (c[1] - d[1]) - (a[1] - b[1]) * (c[0] - d[0]);
  if (Math.abs(den) < 1e-14) return null;
  const t = ((a[0] - c[0]) * (c[1] - d[1]) - (a[1] - c[1]) * (c[0] - d[0])) / den;
  const u = ((a[0] - c[0]) * (a[1] - b[1]) - (a[1] - c[1]) * (a[0] - b[0])) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] as [number, number];
}

function hitsOnSegment(a: [number, number], b: [number, number], rings: Ring[]) {
  const hits: { t: number; point: [number, number] }[] = [];
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const point = cross(a, b, ring[i], ring[(i + 1) % ring.length]);
      if (!point) continue;
      const t = Math.hypot(point[0] - a[0], point[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
      hits.push({ t, point });
    }
  }
  return hits.sort((left, right) => left.t - right.t);
}

export function clipPolyline(coords: [number, number][], rings: Ring[]) {
  if (coords.length < 2 || !rings.length) return coords.length >= 2 ? [coords] : [];
  const pieces: [number, number][][] = [];
  let current: [number, number][] = [];
  const push = (point: [number, number]) => {
    const last = current[current.length - 1];
    if (!last || last[0] !== point[0] || last[1] !== point[1]) current.push(point);
  };
  const close = () => {
    if (current.length >= 2) pieces.push(current);
    current = [];
  };
  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i];
    const b = coords[i + 1];
    const aIn = pointInRings(a[0], a[1], rings);
    const bIn = pointInRings(b[0], b[1], rings);
    const hits = hitsOnSegment(a, b, rings);
    if (aIn) push(a);
    for (const hit of hits) push(hit.point);
    if (bIn) push(b);
    else if (!aIn && hits.length === 0) close();
    else if (!bIn) close();
  }
  close();
  return pieces;
}

function centroid(coords: [number, number][]) {
  const n = Math.max(1, coords.length);
  return {
    lng: coords.reduce((sum, point) => sum + point[0], 0) / n,
    lat: coords.reduce((sum, point) => sum + point[1], 0) / n,
  };
}

export function clipUrbanMap(map: UrbanMap, rings: Ring[] | undefined): UrbanMap {
  if (!rings?.length) return map;
  const inside = (lat: number, lng: number) => pointInRings(lng, lat, rings);
  const roads = map.roads.flatMap((road) => clipPolyline(road.coords, rings).map((coords, index) => ({
    ...road,
    id: index ? `${road.id}-${index}` : road.id,
    coords,
  })));
  const waters = map.waters.flatMap((water) => clipPolyline(water.coords, rings).map((coords, index) => ({
    ...water,
    id: index ? `${water.id}-${index}` : water.id,
    coords,
  })));
  const buildings = map.buildings.filter((building) => {
    const c = centroid(building.coords);
    return inside(c.lat, c.lng);
  });
  const centerInside = inside(map.center.lat, map.center.lng);
  const daneInside = inside(map.dane.lat, map.dane.lng);
  return {
    ...map,
    center: centerInside || !daneInside ? map.center : map.dane,
    centerSource: centerInside ? map.centerSource : "dane",
    roads,
    waters,
    buildings,
    buildingsFound: buildings.length,
    buildingsApprox: buildings.length < 36,
    pois: map.pois.filter((poi) => inside(poi.lat, poi.lng)),
    places: map.places.filter((place) => inside(place.lat, place.lng)),
    seats: map.seats.filter((seat) => inside(seat.lat, seat.lng)),
    blocks: map.blocks.filter((block) => inside(block.lat, block.lng)),
    landuses: map.landuses.filter((land) => {
      const c = centroid(land.coords);
      return inside(c.lat, c.lng);
    }),
  };
}
