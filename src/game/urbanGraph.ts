import type { DivertSide, EmergencyPoint } from "../types";
import { isDrivable, metersBetween, type UrbanMap, type UrbanPoi, type UrbanRoad } from "./osmUrban";

export interface GraphNode {
  id: string;
  lat: number;
  lng: number;
}

export interface GraphEdge {
  to: string;
  meters: number;
  roadId: string;
  bridge: boolean;
  name: string | null;
}

export interface UrbanGraph {
  nodes: Map<string, GraphNode>;
  edges: Map<string, GraphEdge[]>;
}

function nodeId(lat: number, lng: number) {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`;
}

export function buildGraph(map: UrbanMap): UrbanGraph {
  const nodes = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge[]>();
  const addNode = (lat: number, lng: number) => {
    const id = nodeId(lat, lng);
    if (!nodes.has(id)) nodes.set(id, { id, lat, lng });
    if (!edges.has(id)) edges.set(id, []);
    return id;
  };
  const addEdge = (a: string, b: string, road: UrbanRoad) => {
    if (a === b) return;
    const na = nodes.get(a)!;
    const nb = nodes.get(b)!;
    const meters = Math.max(4, metersBetween(na, nb));
    edges.get(a)!.push({ to: b, meters, roadId: road.id, bridge: road.bridge, name: road.name });
    edges.get(b)!.push({ to: a, meters, roadId: road.id, bridge: road.bridge, name: road.name });
  };
  for (const road of map.roads) {
    if (!isDrivable(road.highway) || road.coords.length < 2) continue;
    let prev: string | null = null;
    for (const [lng, lat] of road.coords) {
      const id = addNode(lat, lng);
      if (prev) addEdge(prev, id, road);
      prev = id;
    }
  }
  return { nodes, edges };
}

export function nearestNode(graph: UrbanGraph, point: EmergencyPoint) {
  let best: GraphNode | null = null;
  let bestD = Infinity;
  for (const node of graph.nodes.values()) {
    const d = metersBetween(node, point);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

export function astar(
  graph: UrbanGraph,
  from: EmergencyPoint,
  to: EmergencyPoint,
  blocked?: (edge: GraphEdge, node: GraphNode) => boolean,
) {
  const start = nearestNode(graph, from);
  const goal = nearestNode(graph, to);
  if (!start || !goal) return [] as EmergencyPoint[];
  const open = new Set<string>([start.id]);
  const came = new Map<string, string>();
  const g = new Map<string, number>([[start.id, 0]]);
  const f = new Map<string, number>([[start.id, metersBetween(start, goal)]]);
  while (open.size) {
    let current = "";
    let best = Infinity;
    for (const id of open) {
      const score = f.get(id) ?? Infinity;
      if (score < best) {
        best = score;
        current = id;
      }
    }
    if (current === goal.id) {
      const path: EmergencyPoint[] = [];
      let walk: string | undefined = current;
      while (walk) {
        const node = graph.nodes.get(walk)!;
        path.push({ lat: node.lat, lng: node.lng });
        walk = came.get(walk);
      }
      return path.reverse();
    }
    open.delete(current);
    for (const edge of graph.edges.get(current) ?? []) {
      const next = graph.nodes.get(edge.to);
      if (!next) continue;
      if (blocked?.(edge, next)) continue;
      const tentative = (g.get(current) ?? Infinity) + edge.meters;
      if (tentative < (g.get(edge.to) ?? Infinity)) {
        came.set(edge.to, current);
        g.set(edge.to, tentative);
        f.set(edge.to, tentative + metersBetween(next, goal));
        open.add(edge.to);
      }
    }
  }
  return [] as EmergencyPoint[];
}

export function pathMeters(path: EmergencyPoint[]) {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += metersBetween(path[i - 1], path[i]);
  return total;
}

export function minutesFor(meters: number) {
  return Math.max(3, Math.round((meters / 1000) * 3.4 + 2));
}

export function sidePoint(center: EmergencyPoint, side: DivertSide, radiusM: number): EmergencyPoint {
  const dLat = (radiusM * 0.42) / 110540;
  const dLng = (radiusM * 0.42) / (111320 * Math.max(0.4, Math.cos((center.lat * Math.PI) / 180)));
  if (side === "norte") return { lat: center.lat + dLat, lng: center.lng };
  if (side === "sur") return { lat: center.lat - dLat, lng: center.lng };
  if (side === "oriente") return { lat: center.lat, lng: center.lng + dLng };
  if (side === "occidente") return { lat: center.lat, lng: center.lng - dLng };
  return { lat: center.lat + dLat * 0.6, lng: center.lng + dLng * 0.6 };
}

export function routeVia(
  graph: UrbanGraph,
  from: EmergencyPoint,
  to: EmergencyPoint,
  via: EmergencyPoint | null,
  risk: EmergencyPoint,
  closeRisk: boolean,
) {
  const blocked = closeRisk
    ? (_edge: GraphEdge, node: GraphNode) => metersBetween(node, risk) < 70
    : undefined;
  if (!via) return astar(graph, from, to, blocked);
  const a = astar(graph, from, via, blocked);
  const b = astar(graph, via, to, blocked);
  if (a.length && b.length) return [...a, ...b.slice(1)];
  return astar(graph, from, to, blocked);
}

export function nearestPoi(pois: UrbanPoi[], point: EmergencyPoint, kind?: UrbanPoi["kind"]) {
  let best: UrbanPoi | null = null;
  let bestD = Infinity;
  for (const poi of pois) {
    if (kind && poi.kind !== kind) continue;
    const d = metersBetween(poi, point);
    if (d < bestD) {
      bestD = d;
      best = poi;
    }
  }
  return best;
}

export function snapRoute(graph: UrbanGraph, clicks: EmergencyPoint[]) {
  if (clicks.length === 0) return [] as EmergencyPoint[];
  if (clicks.length === 1) {
    const node = nearestNode(graph, clicks[0]);
    return node ? [{ lat: node.lat, lng: node.lng }] : clicks;
  }
  const path: EmergencyPoint[] = [];
  for (let i = 1; i < clicks.length; i++) {
    const leg = astar(graph, clicks[i - 1], clicks[i]);
    if (!leg.length) continue;
    if (path.length) path.push(...leg.slice(1));
    else path.push(...leg);
  }
  return path;
}
