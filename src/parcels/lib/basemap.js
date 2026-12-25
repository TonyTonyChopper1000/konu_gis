// Basemap: OpenStreetMap streets (vector tiles from OpenFreeMap) and satellite
// imagery, the tilted 3D view, and the paint for the parcel layers on each.

// Positron: a quiet, low-contrast basemap, so the parcel outlines carry the colour.
const STREETS_STYLE = 'https://tiles.openfreemap.org/styles/positron';
const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const LABEL_FONT = ['Noto Sans Regular'];

const EXTRA_SOURCES = {
  satellite: {
    type: 'raster',
    tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
    tileSize: 256,
    maxzoom: 18,
    attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
  },
};

const SATELLITE_LAYER = { id: 'satellite', type: 'raster', source: 'satellite', layout: { visibility: 'none' } };

// Used only if the streets style cannot be fetched: plain OpenStreetMap raster tiles.
function rasterFallback() {
  return {
    version: 8,
    glyphs: GLYPHS,
    sources: {
      osm: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      },
    },
    layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
  };
}

/**
 * Returns the map style plus what is needed to switch basemaps later:
 * which layers draw the streets map, and which layer parcels should sit under.
 */
export async function buildBasemap() {
  let style;
  try {
    const response = await fetch(STREETS_STYLE);
    if (!response.ok) throw new Error(`style answered ${response.status}`);
    style = await response.json();
  } catch {
    style = rasterFallback();
  }

  Object.assign(style.sources, EXTRA_SOURCES);
  const background = style.layers.findIndex((layer) => layer.type === 'background');
  style.layers.splice(background + 1, 0, SATELLITE_LAYER);

  // Everything that paints the streets map, with the visibility it starts with.
  // Place and road names (symbol layers) stay on over satellite imagery.
  const streetLayers = style.layers
    .filter((layer) => !['symbol', 'background'].includes(layer.type) && !['satellite', 'building-3d'].includes(layer.id))
    .map((layer) => ({ id: layer.id, visibility: layer.layout?.visibility ?? 'visible' }));

  // Buildings with height, shown only in the tilted 3D view over the streets map.
  const vector = Object.keys(style.sources).find((id) => style.sources[id].type === 'vector');
  if (vector) {
    const firstLabel = style.layers.findIndex((layer) => layer.type === 'symbol');
    style.layers.splice(firstLabel < 0 ? style.layers.length : firstLabel, 0, {
      id: 'building-3d',
      type: 'fill-extrusion',
      source: vector,
      'source-layer': 'building',
      minzoom: 14,
      layout: { visibility: 'none' },
      paint: {
        'fill-extrusion-color': '#dfe3e8',
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.85,
      },
    });
  }

  return {
    style,
    streetLayers,
    firstLabelId: style.layers.find((layer) => layer.type === 'symbol')?.id,
  };
}

export function showBasemap(map, basemap, name, is3d = false) {
  const satellite = name === 'satellite';
  if (map.getLayer('building-3d')) {
    map.setLayoutProperty('building-3d', 'visibility', is3d && !satellite ? 'visible' : 'none');
  }
  map.setLayoutProperty('satellite', 'visibility', satellite ? 'visible' : 'none');
  for (const layer of basemap.streetLayers) {
    map.setLayoutProperty(layer.id, 'visibility', satellite ? 'none' : layer.visibility);
  }
}

// 3D is a tilted camera; the streets map then shows buildings with height.
export function show3d(map, on) {
  map.easeTo({ pitch: on ? 60 : 0, bearing: on ? map.getBearing() : 0, duration: 800 });
}

// Parcel colours. Outlines need to read on a pale street map and on dark imagery.
export const PARCEL_COLORS = {
  streets: { line: '#8a94a3', focus: '#0e7c6b', casing: 'rgba(255,255,255,0)', label: '#344054', halo: '#ffffff' },
  satellite: { line: 'rgba(255,255,255,0.85)', focus: '#ffd23f', casing: 'rgba(0,0,0,0.55)', label: '#ffffff', halo: 'rgba(0,0,0,0.8)' },
};
export const PICKED_COLOR = '#f2561d';

// GHMC mode: town survey and ORR in their own colours; the chosen area in deep indigo.
export const GHMC_COLORS = {
  streets: { ts: '#7c83db', orr: '#c27c1a', focus: '#3730a3', casing: 'rgba(255,255,255,0)', label: '#312e81', halo: '#ffffff' },
  satellite: { ts: '#c7d2fe', orr: '#fcd34d', focus: '#ffffff', casing: 'rgba(0,0,0,0.55)', label: '#ffffff', halo: 'rgba(0,0,0,0.8)' },
};
