import { useState } from 'react';
import { Check, Copy, ExternalLink, Info, MapPin, Maximize2, X } from 'lucide-react';
import { formatArea, formatCentre, measure } from '../lib/geo.js';

/** Details of one parcel: in the popup anchored to it, or in the bottom sheet on a phone. */
export default function ParcelCard({ picked, onClose, onZoom }) {
  const { feature, village, sameNumber } = picked;
  const [copied, setCopied] = useState(false);
  const survey = feature.properties.s;
  const gisId = feature.properties.g;
  const layer = village.district.layer;
  const townSurvey = layer.id === 'ts';
  // Place, most specific first: block, ward, mandal for town survey; else village, mandal, district.
  const place = townSurvey
    ? [village.block, village.ward, village.mandal.label, 'Hyderabad']
    : [village.label, village.mandal.label, village.district.label];
  const extras = layer.extras
    .filter(({ column }) => !['ward', 'block'].includes(column) && feature.extra?.[column])
    .map(({ column, label }) => ({ label, value: feature.extra[column] }));
  const source = layer.id === 'tg' ? 'TGRAC reference mapping'
    : townSurvey ? 'GHMC town survey mapping' : 'ORR cadastral mapping';
  const { areaSqM, centre, parts } = measure(feature);
  const area = formatArea(areaSqM);
  const position = formatCentre(centre);
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${centre[1].toFixed(6)},${centre[0].toFixed(6)}`;

  async function copyCentre() {
    try {
      await navigator.clipboard.writeText(position.copied);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked by the browser: the coordinates stay on screen to copy by hand.
    }
  }

  const notes = [
    sameNumber > 1 && `${sameNumber} parcels in this village carry this survey number.`,
    parts > 1 && `Drawn in ${parts} separate pieces.`,
  ].filter(Boolean);

  return (
    <article className="card" aria-label={survey ? `Survey ${survey}` : 'Parcel details'}>
      <header className="card-head">
        <div className="card-id">
          <p className="eyebrow">
            {survey ? layer.numberLabel : 'Parcel'}
            {layer.id !== 'tg' && <span className="layer-tag" data-layer={layer.id}>{townSurvey ? 'Town survey' : 'ORR'}</span>}
          </p>
          <h2>{survey || (townSurvey ? 'No TS number' : 'Unnumbered')}</h2>
          {gisId && (
            <p className="gis-id">
              <span>GIS ID</span>
              <code>{gisId}</code>
            </p>
          )}
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close parcel details">
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </header>

      <p className="card-place">
        <MapPin size={14} strokeWidth={2} aria-hidden="true" />
        <span>
          {place.map((part, position) => (
            <span key={position}>
              {position > 0 && <span className="sep" aria-hidden="true">·</span>}
              {position === 0 ? <strong>{part}</strong> : part}
            </span>
          ))}
        </span>
      </p>

      <div className="area">
        <p className="area-label">Area (approx.)</p>
        <p className="area-main">
          {area.acres.replace(' acres', '')}<span className="unit">acres</span>
        </p>
        <dl className="area-grid">
          <div><dt>Acres – guntas</dt><dd>{area.acresGuntas}</dd></div>
          <div><dt>Hectares</dt><dd>{area.hectares.replace(' ha', '')}</dd></div>
          <div><dt>Sq. metres</dt><dd>{area.squareMetres.replace(' m²', '')}</dd></div>
        </dl>
      </div>

      <div className="coords">
        <div>
          <p className="coords-label">Centre point</p>
          <p className="coords-value">{position.shown}</p>
        </div>
        <button
          type="button"
          className="icon-button icon-button-boxed"
          onClick={copyCentre}
          aria-label={copied ? 'Coordinates copied' : 'Copy coordinates'}
          title={copied ? 'Copied' : 'Copy coordinates'}
          data-done={copied || undefined}
        >
          {copied
            ? <Check size={15} strokeWidth={2.2} aria-hidden="true" />
            : <Copy size={15} strokeWidth={2} aria-hidden="true" />}
        </button>
      </div>

      {extras.length > 0 && (
        <dl className="extras">
          {extras.map((item) => (
            <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>
          ))}
        </dl>
      )}

      <div className="card-actions">
        <button type="button" className="button button-strong" onClick={onZoom}>
          <Maximize2 size={15} strokeWidth={2} aria-hidden="true" />
          Zoom to parcel
        </button>
        <a className="button" href={mapsUrl} target="_blank" rel="noreferrer">
          <ExternalLink size={15} strokeWidth={2} aria-hidden="true" />
          Google Maps
        </a>
      </div>

      <p className="card-note">
        <Info size={13} strokeWidth={2} aria-hidden="true" />
        <span>
          {notes.length > 0 && `${notes.join(' ')} `}
          Measured from the map outline. {source}, not a legal boundary.
        </span>
      </p>
    </article>
  );
}
