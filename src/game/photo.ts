// The camera visits actual locations in the live scene. Coordinates are in metres.
export const VIEWS = [
  { name: "12th Street Beach", eye: [-5, 45, 88], target: [79, 0, 1], fov: 58 },
  { name: "At the water’s edge", eye: [161, 5, 100], target: [127, 1, -38], fov: 49 },
  { name: "Lakefront Trail", eye: [5, 2.8, 56], target: [7, 2, -48], fov: 65 },
  { name: "Grant Park", eye: [-483, 202, -709], target: [-1410, 132, -1912], fov: 55 },
  { name: "Above the Loop", eye: [-1680, 508, -1092], target: [-2105, 158, -2027], fov: 60 },
  { name: "Chicago skyline", eye: [1045, 511, -350], target: [-1540, 70, -2080], fov: 46 },
] as const;
export type Viewfinder = {
  index: number;
  yaw: number;
  pitch: number;
  zoom: number;
  capture: ((blob: Blob | null) => void) | null;
};
export function viewAt(index: number): Viewfinder {
  return {
    index: ((index % VIEWS.length) + VIEWS.length) % VIEWS.length,
    yaw: 0,
    pitch: 0,
    zoom: 1,
    capture: null,
  };
}
export function zoomBy(current: number, factor: number) {
  return Math.min(3, Math.max(0.77, current * factor));
}
