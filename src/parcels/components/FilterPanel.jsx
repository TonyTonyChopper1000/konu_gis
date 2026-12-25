import { useMemo } from 'react';
import { Building2, ChevronRight, ChevronUp, Layers, MapPin, RotateCcw, Search, Trees } from 'lucide-react';
import Combobox from './Combobox.jsx';
import { formatCount, formatShort } from '../lib/geo.js';
import { GHMC_COLORS, PARCEL_COLORS, PICKED_COLOR } from '../lib/basemap.js';

const plural = (count, one, many) => `${formatCount(count)} ${count === 1 ? one : many}`;
const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);

// Figures for the current choice, shown as small stat tiles.
function figures({ mode, index, district, mandal, ward, village, villageData }) {
  const numbers = village?.district.layer.id === 'ts' ? 'TS nos.' : 'Survey nos.';
  if (village) {
    return [
      { label: 'Parcels', value: formatCount(village.count) },
      { label: numbers, value: villageData ? formatCount(villageData.surveyList.length) : '…' },
    ];
  }
  if (ward) {
    return [
      { label: 'Blocks', value: formatCount(ward.villages.length) },
      { label: 'Parcels', value: formatCount(ward.count) },
    ];
  }
  if (mandal) {
    return mandal.wards
      ? [
        { label: 'Wards', value: formatCount(mandal.wards.length) },
        { label: 'Blocks', value: formatCount(mandal.villages.length) },
        { label: 'Parcels', value: formatShort(mandal.count) },
      ]
      : [
        { label: 'Villages', value: formatCount(mandal.villages.length) },
        { label: 'Parcels', value: formatCount(mandal.count) },
      ];
  }
  if (district) {
    const areas = sum(district.mandals, (m) => m.villages.length);
    return [
      { label: 'Mandals', value: formatCount(district.mandals.length) },
      { label: district.layer.id === 'ts' ? 'Blocks' : 'Villages', value: formatCount(areas) },
      { label: 'Parcels', value: formatShort(district.count) },
    ];
  }
  if (!index) return [];
  if (mode === 'ghmc') {
    return [
      { label: 'Parcels', value: formatShort(index.parcels) },
      ...index.layers.map((layer) => ({ label: layer.id === 'ts' ? 'Town survey' : 'ORR', value: formatShort(layer.parcels) })),
    ];
  }
  return [
    { label: 'Parcels', value: formatShort(index.parcels) },
    { label: 'Villages', value: formatCount(index.villages.filter(Boolean).length) },
    { label: 'Mandals', value: formatCount(sum(index.districts, (d) => d.mandals.length)) },
  ];
}

function Legend({ mode, basemap, hasChoice }) {
  const colors = mode === 'ghmc' ? GHMC_COLORS[basemap] : PARCEL_COLORS[basemap];
  const items = mode === 'ghmc'
    ? [
      hasChoice && { label: 'Selected area', color: colors.focus },
      { label: 'Town survey', color: colors.ts },
      { label: 'ORR', color: colors.orr },
      { label: 'Picked parcel', color: PICKED_COLOR },
    ]
    : [
      hasChoice && { label: 'Selected area', color: colors.focus },
      { label: hasChoice ? 'Other parcels' : 'Parcels', color: colors.line },
      { label: 'Picked parcel', color: PICKED_COLOR },
    ];
  return (
    <ul className="legend" aria-label="Map key" data-basemap={basemap}>
      {items.filter(Boolean).map((item) => (
        <li key={item.label}>
          <span className="swatch" style={{ color: item.color }} aria-hidden="true" />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

const MODES = [
  { id: 'tg', label: 'Telangana', Icon: Trees },
  { id: 'ghmc', label: 'GHMC', Icon: Building2 },
];

function ModeTabs({ mode, totals, onMode }) {
  return (
    <div className="mode-tabs" role="tablist" aria-label="Data set">
      {MODES.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={mode === id}
          aria-controls="filter-steps"
          onClick={() => onMode(id)}
        >
          <Icon size={15} strokeWidth={2} aria-hidden="true" />
          <span>{label}</span>
          {totals[id] ? <span className="mode-count">{formatShort(totals[id])}</span> : null}
        </button>
      ))}
    </div>
  );
}

/**
 * Search, then a Telangana | GHMC switch, then step-by-step filters:
 * Telangana and GHMC ORR: District > Mandal > Village > Survey number
 * GHMC town survey:       District > Mandal > Ward > Block > TS number
 */
export default function FilterPanel({
  mode, index, totals, district, mandal, ward, village, survey, villageData, drawn, basemap, collapsed,
  onMode, onDistrict, onMandal, onWard, onVillage, onSurvey, onSearch, onClear, onToggle,
}) {
  const ghmc = mode === 'ghmc';
  const townSurvey = district?.layer.id === 'ts';
  const numberLabel = townSurvey ? 'TS number' : 'Survey number';

  const searchOptions = useMemo(
    () => (index?.villages ?? []).filter(Boolean).map((v) => ({
      value: v.id,
      label: v.label,
      hint: ghmc
        ? `${v.mandal.label} · ${v.district.layer.id === 'ts' ? 'Town survey' : `${v.district.label}, ORR`}`
        : `${v.mandal.label}, ${v.district.label}`,
    })),
    [index, ghmc],
  );
  const districtOptions = useMemo(
    () => (index?.districts ?? []).map((d) => ({
      value: d.name,
      label: ghmc ? `${d.label} · ${d.layer.id === 'ts' ? 'Town survey' : 'ORR'}` : d.label,
      hint: formatCount(d.count),
    })),
    [index, ghmc],
  );
  const mandalOptions = useMemo(
    () => (district?.mandals ?? []).map((m) => ({ value: m.name, label: m.label, hint: formatCount(m.count) })),
    [district],
  );
  const wardOptions = useMemo(
    () => (mandal?.wards ?? []).map((w) => ({ value: w.name, label: w.label, hint: formatCount(w.count) })),
    [mandal],
  );
  const villageOptions = useMemo(
    () => (townSurvey ? ward?.villages ?? [] : mandal?.villages ?? []).map((v) => ({
      value: v.id, label: townSurvey ? v.block : v.label, hint: formatCount(v.count),
    })),
    [mandal, ward, townSurvey],
  );
  const surveyOptions = useMemo(
    () => (villageData?.surveyList ?? []).map((number) => {
      const count = villageData.surveys.get(number).length;
      return { value: number, label: number, hint: count > 1 ? `${count} parcels` : undefined };
    }),
    [villageData],
  );

  const trail = (townSurvey
    ? [district, mandal, ward, village && { label: village.block }]
    : [district, mandal, village]
  ).filter(Boolean).map((place) => place.label);
  const stats = figures({ mode, index, district, mandal, ward, village, villageData });
  const scope = village ? (townSurvey ? 'Block' : 'Village')
    : ward ? 'Ward' : mandal ? 'Mandal' : district ? 'District' : ghmc ? 'City' : 'State';
  const everywhere = ghmc ? 'All of GHMC' : 'All of Telangana';
  const areaWord = ghmc ? 'area' : 'village';

  const numberField = (
    <Combobox
      label={numberLabel}
      step={townSurvey ? 5 : 4}
      placeholder={!village ? `Choose a ${townSurvey ? 'block' : 'village'} first` : villageData ? `All ${numberLabel.toLowerCase()}s` : `Loading ${numberLabel.toLowerCase()}s…`}
      options={surveyOptions}
      value={survey}
      disabled={!villageData}
      emptyText={`No ${numberLabel} matches`}
      onChange={onSurvey}
    />
  );

  return (
    <section className="panel" aria-label="Find a survey parcel" data-collapsed={collapsed || undefined}>
      <header className="panel-head">
        <svg className="panel-mark" viewBox="0 0 32 32" aria-hidden="true">
          <rect width="32" height="32" rx="9" />
          <path className="mark-back" d="M6 12.5 13 9l7 3.2-6.6 3.6Z" />
          <path className="mark-front" d="M11.5 17.2 19.8 13l6.2 3.4-2 8.1-9.8 1.5Z" />
        </svg>
        <div className="panel-title">
          <p className="eyebrow">{ghmc ? 'GHMC · Town survey & ORR' : 'Telangana · Land records'}</p>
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
          key={mode}
          label={ghmc ? 'Search GHMC areas' : 'Search villages'}
          hideLabel
          icon={Search}
          placeholder={index
            ? (ghmc ? 'Search wards, blocks and ORR villages…' : `Search ${formatCount(searchOptions.length)} villages…`)
            : 'Loading…'}
          options={searchOptions}
          value={village?.id ?? null}
          disabled={!index}
          emptyText={`No ${areaWord} with that name`}
          onChange={(id) => onSearch(id === null ? null : index.villages[id])}
        />

        <div className="section-label">
          <Layers size={14} strokeWidth={2} aria-hidden="true" />
          Browse by area
        </div>

        <ModeTabs mode={mode} totals={totals} onMode={onMode} />

        <div className="panel-fields" id="filter-steps" data-mode={mode} data-steps={townSurvey ? 5 : 4}>
          <Combobox
            label="District"
            step={1}
            placeholder={index ? 'All districts' : 'Loading…'}
            options={districtOptions}
            value={district?.name ?? null}
            disabled={!index}
            onChange={(name) => onDistrict(index.districts.find((d) => d.name === name) ?? null)}
          />
          <Combobox
            label="Mandal"
            step={2}
            placeholder={district ? 'All mandals' : 'Choose a district first'}
            options={mandalOptions}
            value={mandal?.name ?? null}
            disabled={!district}
            onChange={(name) => onMandal(district.mandals.find((m) => m.name === name) ?? null)}
          />
          {townSurvey ? (
            <>
              <Combobox
                label="Ward"
                step={3}
                placeholder={mandal ? 'All wards' : 'Choose a mandal first'}
                options={wardOptions}
                value={ward?.name ?? null}
                disabled={!mandal}
                onChange={(name) => onWard(mandal.wards.find((w) => w.name === name) ?? null)}
              />
              <Combobox
                label="Block"
                step={4}
                placeholder={ward ? 'All blocks' : 'Choose a ward first'}
                options={villageOptions}
                value={village?.id ?? null}
                disabled={!ward}
                onChange={(id) => onVillage(ward.villages.find((v) => v.id === id) ?? null)}
              />
            </>
          ) : (
            <Combobox
              label="Village"
              step={3}
              placeholder={mandal ? 'All villages' : 'Choose a mandal first'}
              options={villageOptions}
              value={village?.id ?? null}
              disabled={!mandal}
              onChange={(id) => onVillage(mandal.villages.find((v) => v.id === id) ?? null)}
            />
          )}
          {numberField}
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
              <span className="trail-empty">{everywhere}</span>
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
              : district && !mandal ? 'Choose a mandal to draw its parcels' : `Zoom in or pick ${ghmc ? 'an area' : 'a village'} to draw parcels`}
          </p>
        </div>

        <div className="panel-foot">
          <Legend mode={mode} basemap={basemap} hasChoice={Boolean(mandal)} />
          <button type="button" className="button button-quiet" onClick={onClear} disabled={!district}>
            <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>
    </section>
  );
}
