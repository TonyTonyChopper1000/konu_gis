import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  buildBasemap, showBasemap, show3d, GHMC_COLORS, PARCEL_COLORS, PICKED_COLOR, LABEL_FONT,
} from '../lib/basemap.js';
import { loadVillage, trimCache } from '../lib/data.js';
import { boxesTouch } from '../lib/geo.js';
import ParcelCard from './ParcelCard.jsx';

const TELANGANA = [[77.2, 15.8], [81.4, 19.95]];
const MIN_PARCEL_ZOOM = 12.5;       // below this, only the chosen village or mandal is drawn
const MAX_PARCELS_IN_VIEW = 25_000; // more than this in view means "zoom in closer"
const NOTHING = ['==', ['id'], -1];
const POPUP_GAP = 14;
const CARD = { width: 320, height: 440 };    // the details card, roughly, for placing it

const widthAt = (base) => ['interpolate', ['linear'], ['zoom'], 12, 0.35 * base, 15, base, 18, 1.8 * base];

// Leave room for what floats over the map, so the target is not hidden behind it:
// the filter panel on a wide screen; on a phone, the folded panel at the top and
// the details sheet at the bottom when it is open.
function cameraPadding(sheetOpen = false) {
  if (window.innerWidth > 760) return { top: 72, bottom: 56, left: 420, right: 72 };
  return sheetOpen
    ? { top: 96, bottom: 380, left: 28, right: 28 }
    : { top: 120, bottom: 72, left: 28, right: 28 };
}

// Everything that floats over the map, as boxes in map pixels (with a margin), so
// the details card never opens underneath it.
function blockedBoxes(map) {
  const frame = map.getContainer().getBoundingClientRect();
  const selector = '.panel, .tools, .maplibregl-ctrl-bottom-right .maplibregl-ctrl-group, .maplibregl-ctrl-bottom-left .maplibregl-ctrl';
  return [...document.querySelectorAll(selector)].map((element) => {
    const box = element.getBoundingClientRect();
    return [box.left - frame.left - 10, box.top - frame.top - 10, box.right - frame.left + 10, box.bottom - frame.top + 10];
  });
}

const REACH = POPUP_GAP + 10;    // the popup's offset plus its pointer
const EDGE = 12;                 // keep the card this far from the map's edges

// Where the card's box would be for each anchor, around a point on screen.
function cardBoxes(point, { width, height }) {
  const r = REACH;
  return {
    bottom: [point.x - width / 2, point.y - r - height],
    top: [point.x - width / 2, point.y + r],
    left: [point.x + r, point.y - height / 2],
    right: [point.x - r - width, point.y - height / 2],
    'bottom-left': [point.x, point.y - r - height],
    'bottom-right': [point.x - width, point.y - r - height],
    'top-left': [point.x, point.y + r],
    'top-right': [point.x - width, point.y + r],
  };
}

// A side of the point where the whole card shows and covers none of the panels,
// or undefined if there is none.
function clearAnchor(map, lngLat, size = CARD) {
  const point = map.project(lngLat);
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  const blocked = blockedBoxes(map);
  for (const [anchor, [x, y]] of Object.entries(cardBoxes(point, size))) {
    const box = [x, y, x + size.width, y + size.height];
    const inside = x >= EDGE && y >= EDGE && box[2] <= width - EDGE && box[3] <= height - EDGE;
    if (inside && !blocked.some((other) => boxesTouch(box, other))) return anchor;
  }
  return undefined;
}

// A screen point where the parcel can sit with the card fully visible above it:
// the middle of the widest strip of map not covered by the panel, near the top.
function roomForCard(map, size) {
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  let left = EDGE;
  let right = width - EDGE;
  for (const [x0, , x1] of blockedBoxes(map)) {
    // A box hugging the left edge (the panel) narrows the strip from the left.
    if (x0 <= EDGE + 20 && x1 < width / 2) left = Math.max(left, x1);
  }
  const x = Math.max(left + size.width / 2, Math.min((left + right) / 2, right - size.width / 2));
  const y = Math.min(height - EDGE - 40, EDGE + 56 + size.height + REACH);
  return [x, y];
}

function addParcelLayers(map, basemap) {
  const under = basemap.firstLabelId;    // keep place names readable above the parcels
  map.addSource('parcels', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });

  map.addLayer({
    id: 'parcel-fill',
    type: 'fill',
    source: 'parcels',
    paint: {
      'fill-color': PICKED_COLOR,
      'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.2, 0.02],
    },
  }, under);
  map.addLayer({
    id: 'parcel-casing',
    type: 'line',
    source: 'parcels',
    layout: { 'line-join': 'round' },
    paint: { 'line-color': PARCEL_COLORS.streets.casing, 'line-width': widthAt(2.4) },
  }, under);
  map.addLayer({
    id: 'parcel-line',
    type: 'line',
    source: 'parcels',
    layout: { 'line-join': 'round' },
    paint: { 'line-color': PARCEL_COLORS.streets.line, 'line-width': widthAt(1) },
  }, under);

  // The picked parcel (or every parcel with the chosen survey number).
  map.addLayer({
    id: 'picked-fill', type: 'fill', source: 'parcels', filter: NOTHING,
    paint: { 'fill-color': PICKED_COLOR, 'fill-opacity': 0.3 },
  }, under);
  map.addLayer({
    id: 'picked-casing', type: 'line', source: 'parcels', filter: NOTHING,
    layout: { 'line-join': 'round' },
    paint: { 'line-color': '#ffffff', 'line-width': 5.5 },
  }, under);
  map.addLayer({
    id: 'picked-line', type: 'line', source: 'parcels', filter: NOTHING,
    layout: { 'line-join': 'round' },
    paint: { 'line-color': PICKED_COLOR, 'line-width': 3 },
  }, under);

  map.addLayer({
    id: 'parcel-label',
    type: 'symbol',
    source: 'parcels',
    minzoom: 13,
    layout: {
      'text-field': ['get', 's'],
      'text-font': LABEL_FONT,
      'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 18, 13],
      'text-padding': 3,
    },
    paint: {
      'text-color': PARCEL_COLORS.streets.label,
      'text-halo-color': PARCEL_COLORS.streets.halo,
      'text-halo-width': 1.4,
    },
  });
}

/**
 * The full-screen map. It draws the parcels of the chosen village or mandal and,
 * once zoomed in, of every village in view, loading only those village files.
 */
export default function MapView({
  index, mode, pinned, highlighted, picked, popup: usePopup, view, basemap, is3d,
  onPick, onClosePicked, onZoomPicked, onStatus,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const basemapRef = useRef(null);
  const drawnRef = useRef('');          // which villages are on the map now
  const requestRef = useRef(0);         // guards against out-of-order loads
  const was3d = useRef(false);
  const latest = useRef(null);          // newest props, for map event handlers
  latest.current = { index, pinned, onPick, onStatus };
  const [ready, setReady] = useState(false);
  const [popupNode] = useState(() => document.createElement('div'));

  const refresh = useCallback(async () => {
    const map = mapRef.current;
    const { index: tree, pinned: chosen, onStatus: report } = latest.current;
    if (!map) return;
    if (!tree) {    // switching data set: clear the map until the new index arrives
      map.getSource('parcels')?.setData({ type: 'FeatureCollection', features: [] });
      drawnRef.current = '';
      report((status) => ({ ...status, parcels: 0 }));
      return;
    }

    const wanted = new Map(chosen.map((village) => [village.id, village]));
    let hint = null;
    if (map.getZoom() >= MIN_PARCEL_ZOOM) {
      const bounds = map.getBounds();
      const box = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
      const inView = tree.villages.filter((village) => village && boxesTouch(village.box, box));
      const parcels = inView.reduce((total, village) => total + village.count, 0);
      if (parcels > MAX_PARCELS_IN_VIEW) hint = 'zoom-closer';
      else for (const village of inView) wanted.set(village.id, village);
    } else if (wanted.size === 0) {
      hint = 'zoom-in';
    }

    // Every call supersedes the one before it, including one still loading.
    const request = ++requestRef.current;
    const current = () => request === requestRef.current && mapRef.current === map;

    const key = [...wanted.keys()].sort((a, b) => a - b).join(',');
    if (key === drawnRef.current) {
      report((status) => ({ ...status, loading: false, hint }));
      return;
    }

    // Only say "loading" when it takes long enough to notice.
    const slow = setTimeout(() => {
      if (current()) report((status) => ({ ...status, loading: true, hint }));
    }, 200);
    try {
      const loaded = await Promise.all([...wanted.values()].map((village) => loadVillage(village)));
      if (!current()) return;
      const features = loaded.flatMap((data) => data.features);
      map.getSource('parcels').setData({ type: 'FeatureCollection', features });
      drawnRef.current = key;
      trimCache(new Set(wanted.keys()));
      report({ loading: false, failed: false, hint, parcels: features.length });
    } catch {
      if (current()) report((status) => ({ ...status, loading: false, failed: true, hint }));
    } finally {
      clearTimeout(slow);
    }
  }, []);

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    let map;
    buildBasemap().then((built) => {
      if (cancelled) return;
      basemapRef.current = built;
      map = new maplibregl.Map({
        container: containerRef.current,
        style: built.style,
        bounds: TELANGANA,
        fitBoundsOptions: { padding: cameraPadding() },
        maxPitch: 75,
        attributionControl: { compact: true },
      });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');

      map.on('load', () => {
        addParcelLayers(map, built);

        map.on('moveend', refresh);
        map.on('click', (event) => {
          const [hit] = map.queryRenderedFeatures(event.point, { layers: ['parcel-fill'] });
          latest.current.onPick(hit && {
            villageId: hit.properties.v,
            position: hit.properties.i,
            lngLat: [event.lngLat.lng, event.lngLat.lat],
          });
        });

        // Hover tint, for pointers that can hover.
        if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
          let hovered = null;
          const setHover = (id) => {
            if (id === hovered) return;
            if (hovered !== null) map.setFeatureState({ source: 'parcels', id: hovered }, { hover: false });
            hovered = id;
            if (id !== null) map.setFeatureState({ source: 'parcels', id }, { hover: true });
            map.getCanvas().style.cursor = id === null ? '' : 'pointer';
          };
          map.on('mousemove', 'parcel-fill', (event) => setHover(event.features[0]?.id ?? null));
          map.on('mouseleave', 'parcel-fill', () => setHover(null));
        }

        setReady(true);
      });
    });
    return () => {
      cancelled = true;
      setReady(false);
      drawnRef.current = '';
      mapRef.current = null;
      map?.remove();
    };
  }, [refresh]);

  // Draw what the filters ask for, and whatever is in view.
  useEffect(() => {
    if (ready) refresh();
  }, [ready, index, pinned, refresh]);

  // Basemap, and parcel colours that suit it. Parcels of the chosen place stand out.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    showBasemap(map, basemapRef.current, basemap, is3d);
    const ghmc = mode === 'ghmc';
    const colors = ghmc ? GHMC_COLORS[basemap] : PARCEL_COLORS[basemap];
    const ids = pinned.map((village) => village.id);
    const chosen = ids.length ? ['in', ['get', 'v'], ['literal', ids]] : false;
    const hovered = ['boolean', ['feature-state', 'hover'], false];
    const line = ghmc ? ['match', ['get', 'l'], 'orr', colors.orr, colors.ts] : colors.line;
    map.setPaintProperty('parcel-line', 'line-color', ['case', chosen, colors.focus, line]);
    // Zoom must stay at the top of the expression, so the choice goes inside each stop.
    const focusWidth = ghmc ? 1.4 : 1;
    map.setPaintProperty('parcel-line', 'line-width', [
      'interpolate', ['linear'], ['zoom'],
      12, ['case', chosen, 0.35 * focusWidth, 0.35], 15, ['case', chosen, focusWidth, 1], 18, ['case', chosen, 1.8 * focusWidth, 1.8],
    ]);
    // A light tint marks the chosen village or mandal as an area, not just lines.
    map.setPaintProperty('parcel-fill', 'fill-color', ['case', chosen, colors.focus, PICKED_COLOR]);
    map.setPaintProperty('parcel-fill', 'fill-opacity', ['case', hovered, 0.24, chosen, 0.08, 0.02]);
    map.setPaintProperty('parcel-casing', 'line-color', colors.casing);
    map.setPaintProperty('parcel-label', 'text-color', colors.label);
    map.setPaintProperty('parcel-label', 'text-halo-color', colors.halo);
  }, [ready, basemap, pinned, is3d, mode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || is3d === was3d.current) return;
    was3d.current = is3d;
    show3d(map, is3d);
  }, [ready, is3d]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const filter = highlighted.length
      ? ['in', ['id'], ['literal', highlighted.map((feature) => feature.id)]]
      : NOTHING;
    for (const layer of ['picked-fill', 'picked-casing', 'picked-line']) map.setFilter(layer, filter);
  }, [ready, highlighted]);

  // Move the camera when the filters point somewhere new.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !view) return;
    const [west, south, east, north] = view.box;
    map.fitBounds([[west, south], [east, north]], {
      padding: cameraPadding(!usePopup && Boolean(picked)), maxZoom: view.maxZoom, duration: 1400,
    });
    // Only a new view moves the camera; opening or closing the details does not.
  }, [ready, view]);

  // The details card, anchored to the parcel. It is placed only once the camera has
  // stopped (a choice from the filters flies there first), on a side where the whole
  // card shows and nothing floats over it. If no side has room, the map moves the
  // parcel to where it does. On a phone the details open in a sheet instead, and this
  // only keeps the parcel in the part of the map still showing.
  const cardSize = useRef(CARD);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !picked) return undefined;

    if (!usePopup) {
      const point = map.project(picked.lngLat);
      const pad = cameraPadding(true);
      const { clientWidth: width, clientHeight: height } = map.getContainer();
      const hidden = point.x < pad.left || point.x > width - pad.right || point.y < pad.top || point.y > height - pad.bottom;
      if (picked.fromMap && hidden) {
        map.easeTo({ center: picked.lngLat, offset: [(pad.left - pad.right) / 2, (pad.top - pad.bottom) / 2], duration: 500 });
      }
      return undefined;
    }

    let popup = null;
    let cancelled = false;
    let moved = false;

    const open = (anchor) => {
      popup?.remove();
      popup = new maplibregl.Popup({
        className: 'parcel-popup',
        closeButton: false,
        closeOnClick: false,
        focusAfterOpen: false,
        maxWidth: 'none',
        offset: POPUP_GAP,
        anchor,
      }).setDOMContent(popupNode).setLngLat(picked.lngLat).addTo(map);
      // Remember the card's real size for the next placement.
      const box = popupNode.getBoundingClientRect();
      if (box.width && box.height) cardSize.current = { width: box.width, height: box.height };
    };

    const place = () => {
      if (cancelled) return;
      const anchor = clearAnchor(map, picked.lngLat, cardSize.current);
      if (!anchor && !moved) { moved = true; shift(); return; }
      open(anchor ?? 'bottom');
      // Opening measures the card. If its real size needs another side, or no side
      // fits, adjust once.
      const real = clearAnchor(map, picked.lngLat, cardSize.current);
      if (real && real !== anchor) open(real);
      else if (!real && !moved) {
        moved = true;
        popup.remove();
        popup = null;
        shift();
      }
    };

    // Move the map so the parcel sits where the card fits above it, then place it.
    const shift = () => {
      const [x, y] = roomForCard(map, cardSize.current);
      const { clientWidth: width, clientHeight: height } = map.getContainer();
      map.once('moveend', place);
      map.easeTo({ center: picked.lngLat, offset: [x - width / 2, y - height / 2], duration: 500 });
    };

    if (map.isMoving()) map.once('moveend', place);
    else place();

    return () => {
      cancelled = true;
      map.off('moveend', place);
      popup?.remove();
    };
  }, [ready, picked, usePopup, popupNode, view]);

  return (
    <>
      <div ref={containerRef} className="map" aria-label="Map of Telangana survey parcels" />
      {picked && usePopup && createPortal(
        <ParcelCard key={picked.feature.id} picked={picked} onClose={onClosePicked} onZoom={onZoomPicked} />,
        popupNode,
      )}
    </>
  );
}
