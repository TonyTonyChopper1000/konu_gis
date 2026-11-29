import { useMemo } from 'react';
import { ChevronUp, RotateCcw, Search } from 'lucide-react';
import Combobox from './Combobox.jsx';
import { formatCount } from '../lib/geo.js';
import { PARCEL_COLORS, PICKED_COLOR } from '../lib/basemap.js';

const plural = (count, one, many) => `${formatCount(count)} ${count === 1 ? one : many}`;

// One plain sentence about the current choice.
function describe({ district, mandal, village, villageData }) {
  if (village) {
    const numbers = villageData ? `, ${plural(villageData.surveyList.length, 'survey number', 'survey numbers')}` : '';
    return `${village.label} has ${plural(village.count, 'parcel', 'parcels')}${numbers}.`;
  }
  if (mandal) {
    return `${mandal.label} mandal has ${plural(mandal.villages.length, 'village', 'villages')} and ${plural(mandal.count, 'parcel', 'parcels')}.`;
  }
  if (district) {
    const villages = district.mandals.reduce((sum, m) => sum + m.villages.length, 0);
    return `${district.label} has ${plural(district.mandals.length, 'mandal', 'mandals')}, ${plural(villages, 'village', 'villages')} and ${plural(district.count, 'parcel', 'parcels')}. Choose a mandal to draw them.`;
  }
  return 'Search for a village or pick a district. Zoomed in, the map draws every parcel in view.';
}

function Legend({ basemap, hasChoice }) {
  const colors = PARCEL_COLORS[basemap];
  const items = [
    hasChoice && { label: 'Chosen place', color: colors.focus },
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

  return (
    <section className="panel" aria-label="Find a survey parcel" data-collapsed={collapsed || undefined}>
      <header className="panel-head">
        <svg className="panel-mark" viewBox="0 0 32 32" aria-hidden="true">
          <rect width="32" height="32" rx="8" />
          <path d="M7 10.5 17.5 7 25 12.5 22.5 24 10 25.5Z" />
        </svg>
        <div className="panel-title">
          <h1>Telangana survey parcels</h1>
          <p className="panel-sub">
            {index
              ? `${formatCount(index.parcels)} parcels in ${formatCount(index.villages.length)} villages`
              : 'Loading the village list…'}
          </p>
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
          placeholder={index ? `Search ${formatCount(index.villages.length)} villages by name` : 'Loading the village list…'}
          options={searchOptions}
          value={village?.id ?? null}
          disabled={!index}
          emptyText="No village with that name"
          onChange={(id) => onSearch(id === null ? null : index.villages[id])}
        />

        <div className="panel-fields">
          <Combobox
            label="District"
            placeholder="All districts"
            options={districtOptions}
            value={district?.name ?? null}
            disabled={!index}
            onChange={(name) => onDistrict(index.districts.find((d) => d.name === name) ?? null)}
          />
          <Combobox
            label="Mandal"
            placeholder="All mandals"
            options={mandalOptions}
            value={mandal?.name ?? null}
            disabled={!district}
            onChange={(name) => onMandal(district.mandals.find((m) => m.name === name) ?? null)}
          />
          <Combobox
            label="Village"
            placeholder={mandal ? 'All villages' : 'Choose a mandal first'}
            options={villageOptions}
            value={village?.id ?? null}
            disabled={!mandal}
            onChange={(id) => onVillage(mandal.villages.find((v) => v.id === id) ?? null)}
          />
          <Combobox
            label="Survey number"
            placeholder={!village ? 'Choose a village first' : villageData ? 'All survey numbers' : 'Loading survey numbers…'}
            options={surveyOptions}
            value={survey}
            disabled={!villageData}
            emptyText="No survey number matches"
            onChange={onSurvey}
          />
        </div>

        <div className="panel-summary">
          <p>{describe({ district, mandal, village, villageData })}</p>
          <p className="panel-count" aria-live="polite">
            {drawn > 0 ? `${plural(drawn, 'parcel', 'parcels')} on the map now` : 'No parcels on the map yet'}
          </p>
        </div>

        <div className="panel-foot">
          <Legend basemap={basemap} hasChoice={Boolean(mandal)} />
          <button type="button" className="button" onClick={onClear} disabled={!district}>
            <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
            Clear
          </button>
        </div>
      </div>
    </section>
  );
}
