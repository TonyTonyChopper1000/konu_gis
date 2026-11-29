import { useState } from 'react';
import { Check, Copy, ExternalLink, Maximize2, X } from 'lucide-react';
import { formatArea, formatCentre, measure } from '../lib/geo.js';

/** Details of one parcel: in the popup anchored to it, or in the bottom sheet on a phone. */
export default function ParcelCard({ picked, onClose, onZoom }) {
  const { feature, village, sameNumber } = picked;
  const [copied, setCopied] = useState(false);
  const survey = feature.properties.s;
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

  return (
    <article className="card" aria-label={survey ? `Survey ${survey}` : 'Parcel details'}>
      <header className="card-head">
        <div>
          <h2>{survey ? `Survey ${survey}` : 'Unnumbered parcel'}</h2>
          <p className="card-place">
            {village.label}, {village.mandal.label}, {village.district.label}
          </p>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close parcel details">
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </header>

      <dl className="facts">
        <div>
          <dt>Area</dt>
          <dd>
            <strong>{area.acres}</strong> <span className="quiet">({area.acresGuntas})</span>
            <span className="sub-line">{area.hectares} · {area.squareMetres}</span>
          </dd>
        </div>
        <div>
          <dt>Centre</dt>
          <dd>
            {position.shown}
            <button type="button" className="text-button" onClick={copyCentre}>
              {copied
                ? <Check size={14} strokeWidth={2} aria-hidden="true" />
                : <Copy size={14} strokeWidth={2} aria-hidden="true" />}
              <span aria-live="polite">{copied ? 'Copied' : 'Copy coordinates'}</span>
            </button>
          </dd>
        </div>
      </dl>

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
        {sameNumber > 1 && `${sameNumber} parcels in this village carry this survey number. `}
        {parts > 1 && `This parcel is drawn in ${parts} separate pieces. `}
        Area and centre are measured from the map outline. TGRAC reference mapping, not a legal boundary.
      </p>
    </article>
  );
}
