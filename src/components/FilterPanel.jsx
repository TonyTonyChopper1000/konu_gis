import { useMemo } from 'react';
import { ChevronRight, ChevronUp, Layers, MapPin, RotateCcw, Search } from 'lucide-react';
import Combobox from './Combobox.jsx';
import { formatCount, formatShort } from '../lib/geo.js';
import { PARCEL_COLORS, PICKED_COLOR } from '../lib/basemap.js';

const plural = (count, one, many) => `${formatCount(count)} ${count === 1 ? one : many}`;

// Figures for the current choice, shown as small stat tiles.
function figures({ index, district, mandal, village, villageData }) {
  if (village) {
    return [
      { label: 'Parcels', value: formatCount(village.count) },
      { label: 'Survey nos.', value: villageData ? formatCount(villageData.surveyList.length) : '…' },
    ];
  }
  if (mandal) {
    return [
      { label: 'Villages', value: formatCount(mandal.villages.length) },
      { label: 'Parcels', value: formatCount(mandal.count) },
    ];
  }
  if (district) {
    const villages = district.mandals.reduce((sum, m) => sum + m.villages.length, 0);
    return [
      { label: 'Mandals', value: formatCount(district.mandals.length) },
      { label: 'Villages', value: formatCount(villages) },
      { label: 'Parcels', value: formatShort(district.count) },
    ];
  }
  if (!index) return [];
  const mandals = index.districts.reduce((sum, d) => sum + d.mandals.length, 0);
  return [
    { label: 'Parcels', value: formatShort(index.parcels) },
    { label: 'Villages', value: formatCount(index.villages.length) },
    { label: 'Mandals', value: formatCount(mandals) },
  ];
}

function Legend({ basemap, hasChoice }) {
  const colors = PARCEL_COLORS[basemap];
  const items = [
    hasChoice && { label: 'Selected area', color: colors.focus },
    { label: hasChoice ? 'Other parcels' : 'Parcels', color: colors.line },
    { label: 'Picked parcel', color: PICKED_COLOR },
  ].filter(Boolean);
  return (
    <ul className="legend" aria-label="Map key" data-basemap={basemap}>
      {items.map((item) => (
        <li key={item.label}>
          <span className="swatch" style={{ color: item.color }} aria-hidden="true" />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/** Search for a village, or step through District > Mandal > Village > Survey number. */
export default function FilterPanel({
  index, district, mandal, village, survey, villageData, drawn, basemap, collapsed,
  onDistrict, onMandal, onVillage, onSurvey, onSearch, onClear, onToggle,
}) {
  const searchOptions = useMemo(
    () => (index?.villages ?? []).map((v) => ({
      value: v.id, label: v.label, hint: `${v.mandal.label}, ${v.district.label}`,
    })),
    [index],
  );
  const districtOptions = useMemo(
    () => (index?.districts ?? []).map((d) => ({ value: d.name, label: d.label, hint: formatCount(d.count) })),
    [index],
  );
  const mandalOptions = useMemo(
    () => (district?.mandals ?? []).map((m) => ({ value: m.name, label: m.label, hint: formatCount(m.count) })),
    [district],
  );
  const villageOptions = useMemo(
    () => (mandal?.villages ?? []).map((v) => ({ value: v.id, label: v.label, hint: formatCount(v.count) })),
    [mandal],
  );
  const surveyOptions = useMemo(
    () => (villageData?.surveyList ?? []).map((number) => {
      const count = villageData.surveys.get(number).length;
      return { value: number, label: number, hint: count > 1 ? `${count} parcels` : undefined };
    }),
    [villageData],
  );

  const trail = [district, mandal, village].filter(Boolean).map((place) => place.label);
  const stats = figures({ index, district, mandal, village, villageData });
  const scope = village ? 'Village' : mandal ? 'Mandal' : district ? 'District' : 'State';

  return (
    <section className="panel" aria-label="Find a survey parcel" data-collapsed={collapsed || undefined}>
      <header className="panel-head">
        <svg className="panel-mark" viewBox="0 0 32 32" aria-hidden="true">
          <rect width="32" height="32" rx="9" />
          <path className="mark-back" d="M6 12.5 13 9l7 3.2-6.6 3.6Z" />
          <path className="mark-front" d="M11.5 17.2 19.8 13l6.2 3.4-2 8.1-9.8 1.5Z" />
        </svg>
        <div className="panel-title">
          <p className="eyebrow">Telangana · Land records</p>
          <h1>Survey Parcel Explorer</h1>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-expanded={!collapsed}
          aria-controls="filters"
          aria-label={collapsed ? 'Show filters' : 'Hide filters'}
          onClick={onToggle}
        >
          <ChevronUp size={18} strokeWidth={2} aria-hidden="true" className="panel-chevron" />
        </button>
      </header>

      <div className="panel-body" id="filters">
        <Combobox
          label="Search villages"
          hideLabel
          icon={Search}
          placeholder={index ? `Search ${formatCount(index.villages.length)} villages…` : 'Loading the village list…'}
          options={searchOptions}
          value={village?.id ?? null}
          disabled={!index}
          emptyText="No village with that name"
          onChange={(id) => onSearch(id === null ? null : index.villages[id])}
        />

        <div className="section-label">
          <Layers size={14} strokeWidth={2} aria-hidden="true" />
          Browse by area
        </div>

        <div className="panel-fields">
          <Combobox
            label="District"
            step={1}
            placeholder="All districts"
            options={districtOptions}
            value={district?.name ?? null}
            disabled={!index}
            onChange={(name) => onDistrict(index.districts.find((d) => d.name === name) ?? null)}
          />
          <Combobox
            label="Mandal"
            step={2}
            placeholder="All mandals"
            options={mandalOptions}
            value={mandal?.name ?? null}
            disabled={!district}
            onChange={(name) => onMandal(district.mandals.find((m) => m.name === name) ?? null)}
          />
          <Combobox
            label="Village"
            step={3}
            placeholder={mandal ? 'All villages' : 'Choose a mandal first'}
            options={villageOptions}
            value={village?.id ?? null}
            disabled={!mandal}
            onChange={(id) => onVillage(mandal.villages.find((v) => v.id === id) ?? null)}
          />
          <Combobox
            label="Survey number"
            step={4}
            placeholder={!village ? 'Choose a village first' : villageData ? 'All survey numbers' : 'Loading survey numbers…'}
            options={surveyOptions}
            value={survey}
            disabled={!villageData}
            emptyText="No survey number matches"
            onChange={onSurvey}
          />
        </div>

        <div className="summary" aria-live="polite">
          <div className="summary-head">
            <MapPin size={15} strokeWidth={2} aria-hidden="true" />
            {trail.length ? (
              <ol className="trail" aria-label="Selected place">
                {trail.map((label, position) => (
                  <li key={label + position}>
                    {position > 0 && <ChevronRight size={13} strokeWidth={2} aria-hidden="true" />}
                    <span>{label}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <span className="trail-empty">All of Telangana</span>
            )}
            <span className="scope-tag">{scope}</span>
          </div>
          {stats.length > 0 && (
            <dl className="stats">
              {stats.map((stat) => (
                <div key={stat.label}>
                  <dt>{stat.label}</dt>
                  <dd>{stat.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="summary-note">
            <span className="live-dot" data-on={drawn > 0 || undefined} aria-hidden="true" />
            {drawn > 0
              ? `${plural(drawn, 'parcel', 'parcels')} drawn on the map`
              : district && !mandal ? 'Choose a mandal to draw its parcels' : 'Zoom in or pick a village to draw parcels'}
          </p>
        </div>

        <div className="panel-foot">
          <Legend basemap={basemap} hasChoice={Boolean(mandal)} />
          <button type="button" className="button button-quiet" onClick={onClear} disabled={!district}>
            <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>
    </section>
  );
}
