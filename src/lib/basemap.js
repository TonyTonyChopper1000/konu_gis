// Basemap: OpenStreetMap streets (vector tiles from OpenFreeMap) and satellite
// imagery, the tilted 3D view, and the paint for the parcel layers on each.

const STREETS_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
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
    .filter((layer) => !['symbol', 'background'].includes(layer.type) && layer.id !== 'satellite')
    .map((layer) => ({ id: layer.id, visibility: layer.layout?.visibility ?? 'visible' }));

  return {
    style,
    streetLayers,
    firstLabelId: style.layers.find((layer) => layer.type === 'symbol')?.id,
  };
}

export function showBasemap(map, basemap, name) {
  const satellite = name === 'satellite';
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
  streets: { line: '#56635d', focus: '#0f766e', casing: 'rgba(255,255,255,0)', label: '#27302c', halo: '#ffffff' },
  satellite: { line: '#ffffff', focus: '#ffd23f', casing: 'rgba(0,0,0,0.55)', label: '#ffffff', halo: 'rgba(0,0,0,0.8)' },
};
export const PICKED_COLOR = '#ff5a1f';
