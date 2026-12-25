import { Box, Map as MapIcon, Satellite } from 'lucide-react';

const BASEMAPS = [
  { name: 'streets', label: 'Map', Icon: MapIcon },
  { name: 'satellite', label: 'Satellite', Icon: Satellite },
];

/** Basemap choice and the 3D view, in one toolbar at the top right of the map. */
export default function MapTools({ basemap, is3d, onBasemap, on3d }) {
  return (
    <div className="tools">
      <div className="segmented" role="radiogroup" aria-label="Basemap">
        {BASEMAPS.map(({ name, label, Icon }) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={basemap === name}
            onClick={() => onBasemap(name)}
          >
            <Icon size={16} strokeWidth={2} aria-hidden="true" />
            {label}
          </button>
        ))}
        <span className="tools-divider" aria-hidden="true" />
        <button type="button" className="toggle" aria-pressed={is3d} onClick={() => on3d(!is3d)}>
          <Box size={16} strokeWidth={2} aria-hidden="true" />
          3D
        </button>
      </div>
    </div>
  );
}
