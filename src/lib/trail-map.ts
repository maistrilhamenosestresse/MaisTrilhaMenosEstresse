/* Mais Trilha Menos Estresse — Wellington Ferreira de Oliveira. */

export type TrailCoordinate = {
  lat: number;
  lng: number;
  altitude?: number;
};

export type TrailPointKind = "start" | "waterfall" | "viewpoint" | "finish" | "point";

export type TrailPoint = TrailCoordinate & {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string;
  kind: TrailPointKind;
};

export type TrailMapData = {
  paths: TrailCoordinate[][];
  points: TrailPoint[];
  sourceName?: string;
};

type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const validCoordinate = (value: unknown): TrailCoordinate | null => {
  if (!Array.isArray(value) || value.length < 2) return null;
  const lng = Number(value[0]);
  const lat = Number(value[1]);
  const altitude = Number(value[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng, ...(Number.isFinite(altitude) ? { altitude } : {}) };
};

const pointKind = (value: unknown): TrailPointKind => {
  const normalized = String(value || "").toLocaleLowerCase("pt-BR");
  if (/cachoeira|waterfall|queda/.test(normalized)) return "waterfall";
  if (/mirante|viewpoint|vista/.test(normalized)) return "viewpoint";
  if (/fim|final|chegada|finish/.test(normalized)) return "finish";
  if (/in[ií]cio|partida|start/.test(normalized)) return "start";
  return "point";
};

const safeImageUrl = (value: unknown) => {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
};

function perpendicularDistance(point: TrailCoordinate, start: TrailCoordinate, end: TrailCoordinate) {
  const scale = Math.cos(((start.lat + end.lat) / 2) * Math.PI / 180);
  const x = point.lng * scale;
  const y = point.lat;
  const x1 = start.lng * scale;
  const y1 = start.lat;
  const x2 = end.lng * scale;
  const y2 = end.lat;
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) return Math.hypot(x - x1, y - y1);
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

function douglasPeucker(points: TrailCoordinate[], tolerance: number): TrailCoordinate[] {
  if (points.length <= 2) return points;
  let maxDistance = 0;
  let splitAt = 0;
  for (let index = 1; index < points.length - 1; index += 1) {
    const distance = perpendicularDistance(points[index], points[0], points[points.length - 1]);
    if (distance > maxDistance) {
      maxDistance = distance;
      splitAt = index;
    }
  }
  if (maxDistance <= tolerance) return [points[0], points[points.length - 1]];
  const first = douglasPeucker(points.slice(0, splitAt + 1), tolerance);
  const second = douglasPeucker(points.slice(splitAt), tolerance);
  return [...first.slice(0, -1), ...second];
}

/** Mantém o traçado real, reduzindo somente pontos redundantes para renderização. */
export function simplifyTrail(points: TrailCoordinate[], maximum = 900) {
  let simplified = douglasPeucker(points, 0.000018);
  if (simplified.length <= maximum) return simplified;
  const step = (simplified.length - 1) / (maximum - 1);
  simplified = Array.from({ length: maximum }, (_, index) => simplified[Math.round(index * step)]);
  return simplified;
}

function linePaths(geometry: JsonRecord): TrailCoordinate[][] {
  if (geometry.type === "LineString" && Array.isArray(geometry.coordinates)) {
    const path = geometry.coordinates.map(validCoordinate).filter((point): point is TrailCoordinate => Boolean(point));
    return path.length > 1 ? [simplifyTrail(path)] : [];
  }
  if (geometry.type === "MultiLineString" && Array.isArray(geometry.coordinates)) {
    return geometry.coordinates.flatMap((segment) => {
      if (!Array.isArray(segment)) return [];
      const path = segment.map(validCoordinate).filter((point): point is TrailCoordinate => Boolean(point));
      return path.length > 1 ? [simplifyTrail(path)] : [];
    });
  }
  return [];
}

function featureList(value: unknown): JsonRecord[] {
  if (!isRecord(value)) return [];
  if (value.type === "FeatureCollection" && Array.isArray(value.features)) return value.features.filter(isRecord);
  if (value.type === "Feature") return [value];
  if (typeof value.type === "string" && "coordinates" in value) return [{ type: "Feature", geometry: value, properties: {} }];
  return [];
}

export function normalizeTrailGeoJson(value: unknown): TrailMapData | null {
  const features = featureList(value);
  const paths: TrailCoordinate[][] = [];
  const points: TrailPoint[] = [];
  let sourceName: string | undefined;

  features.forEach((feature, featureIndex) => {
    const geometry = isRecord(feature.geometry) ? feature.geometry : null;
    const properties = isRecord(feature.properties) ? feature.properties : {};
    const name = typeof properties.name === "string" ? properties.name.trim() : "";
    if (!sourceName && name) sourceName = name;
    if (!geometry) return;
    paths.push(...linePaths(geometry));
    if (geometry.type !== "Point") return;
    const coordinate = validCoordinate(geometry.coordinates);
    if (!coordinate) return;
    points.push({
      ...coordinate,
      id: String(properties.id || `point-${featureIndex}`),
      name: name || `Ponto ${points.length + 1}`,
      description: typeof properties.description === "string" ? properties.description : undefined,
      imageUrl: safeImageUrl(properties.photo_url) || safeImageUrl(properties.image),
      kind: pointKind(properties.kind || properties.type || properties.symbol || name),
    });
  });

  if (!paths.length && !points.length) return null;
  if (paths.length) {
    const start = paths[0][0];
    const finish = paths[paths.length - 1][paths[paths.length - 1].length - 1];
    const closesLoop = Math.hypot(start.lat - finish.lat, start.lng - finish.lng) < 0.00008;
    if (!points.some((point) => point.kind === "start")) {
      points.unshift({ ...start, id: "route-start", name: closesLoop ? "Início e chegada" : "Início do percurso", kind: "start" });
    }
    if (!closesLoop && !points.some((point) => point.kind === "finish")) {
      points.push({ ...finish, id: "route-finish", name: "Chegada do percurso", kind: "finish" });
    }
  }
  return { paths, points, sourceName };
}

const xmlText = (element: Element, tagName: string) => element.getElementsByTagName(tagName)[0]?.textContent?.trim() || "";

/** Converte trilhas, rotas e waypoints de um GPX sem inferir coordenadas. */
export function gpxTextToGeoJson(text: string, fileName: string) {
  const xml = new DOMParser().parseFromString(text, "text/xml");
  if (xml.getElementsByTagName("parsererror").length) throw new Error("O arquivo GPX está corrompido ou é inválido.");
  const features: JsonRecord[] = [];
  const segments = Array.from(xml.getElementsByTagName("trkseg"));
  const pathGroups = segments.length
    ? segments.map((segment) => Array.from(segment.getElementsByTagName("trkpt")))
    : [Array.from(xml.getElementsByTagName("rtept"))];

  pathGroups.forEach((nodes, index) => {
    const coordinates = nodes.map((point) => [
      Number(point.getAttribute("lon")),
      Number(point.getAttribute("lat")),
      Number(xmlText(point, "ele")) || 0,
    ]).filter((coordinate) => validCoordinate(coordinate));
    if (coordinates.length > 1) {
      features.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates },
        properties: { name: pathGroups.length > 1 ? `${fileName} — trecho ${index + 1}` : fileName },
      });
    }
  });

  Array.from(xml.getElementsByTagName("wpt")).forEach((waypoint, index) => {
    const coordinate = [
      Number(waypoint.getAttribute("lon")),
      Number(waypoint.getAttribute("lat")),
      Number(xmlText(waypoint, "ele")) || 0,
    ];
    if (!validCoordinate(coordinate)) return;
    const link = waypoint.getElementsByTagName("link")[0]?.getAttribute("href") || "";
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: coordinate },
      properties: {
        id: `gpx-waypoint-${index}`,
        name: xmlText(waypoint, "name") || `Ponto ${index + 1}`,
        description: xmlText(waypoint, "desc") || xmlText(waypoint, "cmt"),
        kind: xmlText(waypoint, "type") || xmlText(waypoint, "sym"),
        ...(link ? { photo_url: link } : {}),
      },
    });
  });

  if (!features.some((feature) => isRecord(feature.geometry) && ["LineString", "MultiLineString"].includes(String((feature.geometry as JsonRecord).type)))) {
    throw new Error("Nenhum percurso com coordenadas foi encontrado neste GPX.");
  }
  return { type: "FeatureCollection", features };
}
