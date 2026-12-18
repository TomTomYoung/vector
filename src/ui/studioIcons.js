// Shared 24-unit line icons. Keep the controls' text and accessible names independent.
const paths = {
  nodes: 'M2 3h7v6H2zM2 15h7v6H2zM15 9h7v6h-7zM9 6c4 0 2 6 6 6M9 18c4 0 2-6 6-6',
  select: 'M5 3l15 10-8 1-4 7Z',
  line: 'M6 18 18 6M3 17h4v4H3zM17 3h4v4h-4z',
  rectangle: 'M3 5H21V19H3Z',
  circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z',
  arc: 'M4 16A9 10 0 0 1 20 7M2 16h4v4H2zM18 4h4v4h-4z',
  polygon: 'm12 2 10 8-4 11H6L2 10Z',
  polyline: 'm5 16 5-10 8 10M2 16h4v4H2zM8 3h4v4H8zM17 16h4v4h-4z',
  path: 'm4 19 5-5c5 1 9-2 11-11L8 8l-4 11Zm5-5 3-3M4 19l5-1',
  spline: 'M2 17C4-2 12 26 21 5M2 17h.01M11 13h.01M21 5h.01',
  quadraticBezier: 'M3 18Q12 -5 21 18M3 18h.1M21 18h.1M8 4h8M10 2h4v4h-4Z',
  cubicBezier: 'M3 18C3-10 21 34 21 6M3 18V6m18 0v12M1 4h4v4H1zM19 16h4v4h-4z',
  nthBezier: 'M2 17Q5 1 12 12T22 6M3 6V3m-1 2h3m13 14v3m-1-2h3',
  bSplineCurve: 'M3 18 8 4l8 16 5-14M3 18Q6 7 12 12T21 6',
  nurbsCurve: 'M3 17Q8 1 13 12t8-6M2 16h3v3H2zM9 3h5v5H9zM19 4h3v3h-3z',
  vertices: 'M5 6 17 9l-5 9-7-12ZM2 3h5v5H2zm14 4h5v5h-5zM9 16h5v5H9z',
  text: 'M4 8V4h16v4m-8-4v16m-4 0h8',
  dimension: 'M3 4v16M21 4v16M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4',
  offset: 'M4 4h12v12H4zM9 20h11V9',
  trim: 'M5 3v18M19 3v18M2 12h3m3 0h8m3 0h3M10 7l4 10',
  extend: 'M3 17 16 4m-7 0h7v7M20 3v18',
  fillet: 'M4 20v-7A9 9 0 0 1 13 4h7M4 5V4h1',
  chamfer: 'M4 20V12l8-8h8M4 5V4h1',
  split: 'M3 18 9 12M15 12l6-6M12 3v4m0 3v4m0 3v4',
  join: 'M2 6h6l8 12h6M2 18h6l8-12h6',
  convexHull: 'M3 9 11 3l10 4-2 11-12 3ZM9 10h.1m6 4h.1m-5 2h.1',
  triangulatePolygon: 'M3 20 11 3l10 17ZM7 12h9L12 20Zm0 0 5 8',
  delaunayTriangles: 'M3 6 17 3l4 12-9 6-9-5ZM3 6l9 5 5-8m-5 18V11l9 4m-18 1 9-5',
  voronoiCells: 'M3 3h18v18H3ZM3 9l6-2 5 6-4 8m4-8 7-2M9 7l2-4',
  fitLine: 'M3 19 21 5M6 9h.2m2 10h.2m6-14h.2m4 8h.2',
  fitCircle: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM6 4h.2m4 12h.2m11-6h.2',
  minimumEnclosingCircle: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM5 17l7-14 7 14Z',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  undo: 'M9 4 3 10l6 6m-6-6h11q7 0 7 8',
  redo: 'm15 4 6 6-6 6m6-6H10q-7 0-7 8',
  align: 'M4 3v18M8 5h13v5H8zM8 14h8v5H8z',
  lab: 'M9 3h6M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 13h8',
  external: 'M6 18 18 6M6 6h12v12',
  more: 'M4 12h.5m7.2 0h.6m7.2 0h.5',
  load: 'M21 11H6L3 20H2V5h7l2 3h9v3M3 20h15l4-9',
  save: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  image: 'M3 4h18v16H3ZM3 17l5-6 4 4 3-3 6 6M16 8h.1',
  grid: 'M3 3h18v18H3Zm6 0v18m6 0v18M3 9h18M3 15h18',
  magnet: 'M4 4v10a8 8 0 0 0 16 0V4h-5v10a3 3 0 0 1-6 0V4ZM4 9h5m6 0h5',
  ortho: 'M4 3v17h17M4 13h7v7',
  fit: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M8 9h8v6H8z',
  plus: 'M5 12h14M12 5v14', minus: 'M5 12h14',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3h.01',
  layers: 'm2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  sheet: 'M3 6h18v13H3ZM8 6v3m4-3v2m4-2v3',
  close: 'M5 5l14 14M5 19 19 5',
  sliders: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z',
  tools: 'm4 20 1-5L17 3l4 4L9 19Zm9-13 4 4',
  lock: 'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  unlock: 'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0M12 14v3',
  settings: 'M10 2h4l1 3 2 1 3-.3 2 3-2 2v2l2 2-2 3-3-.3-2 1-1 3h-4l-1-3-2-1-3 .3-2-3 2-2v-2l-2-2 2-3 3 .3 2-1ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
};

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'ui-icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', Object.hasOwn(paths, name) ? paths[name] : paths.tools);
  svg.append(path);
  return svg;
}
