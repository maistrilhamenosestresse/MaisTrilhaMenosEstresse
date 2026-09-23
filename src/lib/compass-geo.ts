export type GeoPoint = { latitude: number; longitude: number };

export function normalizeAngle(angle: number) {
  return ((angle % 360) + 360) % 360;
}

export function shortestAngleDifference(from: number, to: number) {
  return ((normalizeAngle(to) - normalizeAngle(from) + 540) % 360) - 180;
}

export function isWithinAngle(current: number, target: number, threshold: number) {
  return Math.abs(shortestAngleDifference(current, target)) <= threshold;
}

export function calculateBearing(origin: GeoPoint, destination: GeoPoint) {
  const latitude1 = degreesToRadians(origin.latitude);
  const latitude2 = degreesToRadians(destination.latitude);
  const longitudeDelta = degreesToRadians(destination.longitude - origin.longitude);
  const y = Math.sin(longitudeDelta) * Math.cos(latitude2);
  const x = Math.cos(latitude1) * Math.sin(latitude2)
    - Math.sin(latitude1) * Math.cos(latitude2) * Math.cos(longitudeDelta);
  return normalizeAngle(radiansToDegrees(Math.atan2(y, x)));
}

export function calculateDistance(origin: GeoPoint, destination: GeoPoint) {
  const earthRadiusKm = 6371.0088;
  const latitudeDelta = degreesToRadians(destination.latitude - origin.latitude);
  const longitudeDelta = degreesToRadians(destination.longitude - origin.longitude);
  const latitude1 = degreesToRadians(origin.latitude);
  const latitude2 = degreesToRadians(destination.latitude);
  const haversine = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(latitude1) * Math.cos(latitude2) * Math.sin(longitudeDelta / 2) ** 2;
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

export function getRelativeBearing(deviceHeading: number, destinationBearing: number) {
  return normalizeAngle(destinationBearing - deviceHeading);
}

function degreesToRadians(value: number) {
  return value * Math.PI / 180;
}

function radiansToDegrees(value: number) {
  return value * 180 / Math.PI;
}
