import { useEffect, useMemo, useState } from 'react';
import MapView from './components/MapView.jsx';
import FilterPanel from './components/FilterPanel.jsx';
import MapTools from './components/MapTools.jsx';
import ParcelCard from './components/ParcelCard.jsx';
import StatusPill from './components/StatusPill.jsx';
import { loadGhmcIndex, loadIndex, loadVillage } from './lib/data.js';
import { boundsOf, measure } from './lib/geo.js';

const NO_VILLAGES = [];
const NO_FEATURES = [];
const SMALL_SCREEN = '(max-width: 640px)';

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

function statusTone({ index, indexFailed, status }) {
  if (indexFailed || status.failed) return 'error';
  if (!index || status.loading) return 'loading';
  return 'hint';
}

function statusMessage({ mode, index, indexFailed, status }) {
  const place = mode === 'ghmc' ? 'an area' : 'a village';
  if (indexFailed) return 'The parcel data could not be loaded. Check that public/data is in place, then reload.';
  if (!index) return mode === 'ghmc' ? 'Loading the GHMC areas…' : 'Loading the village list…';
  if (status.failed) return 'Some parcels could not be loaded. Move the map to try again.';
  if (status.loading) return 'Loading parcels…';
  if (status.hint === 'zoom-in') return `Zoom in, or choose ${place}, to draw parcels.`;
  if (status.hint === 'zoom-closer') return 'Zoom in closer to draw the parcels here.';
  return null;
}

export default function App() {
  const [mode, setMode] = useState('tg');                  // 'tg' (Telangana) or 'ghmc'
  const [indexes, setIndexes] = useState({});              // mode -> loaded index
  const [failed, setFailed] = useState({});                // mode -> true if its index failed
  const [district, setDistrict] = useState(null);
  const [mandal, setMandal] = useState(null);
  const [ward, setWard] = useState(null);                  // town survey only
  const [village, setVillage] = useState(null);            // a village, or a ward/block area
  const [villageData, setVillageData] = useState(null);    // parcels of the chosen village
  const [survey, setSurvey] = useState(null);
  const [picked, setPicked] = useState(null);              // { feature, village, lngLat, sameNumber, fromMap }
  const [view, setView] = useState(null);                  // where the camera should go
  const [basemap, setBasemap] = useState('streets');
  const [is3d, setIs3d] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [status, setStatus] = useState({ loading: false, failed: false, hint: 'zoom-in', parcels: 0 });
  const small = useMediaQuery(SMALL_SCREEN);

  const index = indexes[mode] ?? null;
  const indexFailed = Boolean(failed[mode]);

  useEffect(() => {
    if (indexes[mode] || failed[mode]) return;
    const load = mode === 'ghmc' ? loadGhmcIndex : loadIndex;
    load().then(
      (loaded) => {
        setIndexes((current) => ({ ...current, [mode]: loaded }));
        if (mode === 'ghmc') setView({ box: loaded.box, maxZoom: 12 });
      },
      () => setFailed((current) => ({ ...current, [mode]: true })),
    );
  }, [mode, indexes, failed]);

  // Survey numbers come from the chosen village's own file.
  useEffect(() => {
    setVillageData(null);
    if (!village) return undefined;
    let stale = false;
    loadVillage(village).then(
      (data) => { if (!stale) setVillageData(data); },
      () => { if (!stale) setStatus((current) => ({ ...current, failed: true })); },
    );
    return () => { stale = true; };
  }, [village]);

  // On a phone the details take the bottom of the screen, so fold the filters away.
  function showDetails(details) {
    setPicked(details);
    if (small) setCollapsed(true);
  }

  function clearBelowDistrict() {
    setMandal(null);
    setWard(null);
    setVillage(null);
    setSurvey(null);
    setPicked(null);
  }

  function chooseMode(next) {
    if (next === mode) return;
    setMode(next);
    setDistrict(null);
    clearBelowDistrict();
    const loaded = indexes[next];
    if (loaded) setView({ box: loaded.box, maxZoom: next === 'ghmc' ? 12 : 9 });
  }

  function chooseDistrict(next) {
    setDistrict(next);
    clearBelowDistrict();
    setView(next ? { box: next.box, maxZoom: 12 } : { box: index.box, maxZoom: mode === 'ghmc' ? 12 : 9 });
  }

  function chooseMandal(next) {
    setMandal(next);
    setWard(null);
    setVillage(null);
    setSurvey(null);
    setPicked(null);
    setView(next ? { box: next.box, maxZoom: 14 } : { box: district.box, maxZoom: 12 });
  }

  function chooseWard(next) {
    setWard(next);
    setVillage(null);
    setSurvey(null);
    setPicked(null);
    setView(next ? { box: next.box, maxZoom: 16 } : { box: mandal.box, maxZoom: 14 });
  }

  function chooseVillage(next) {
    setVillage(next);
    setSurvey(null);
    setPicked(null);
    const parent = ward ?? mandal;
    setView(next ? { box: next.box, maxZoom: 17 } : { box: parent.box, maxZoom: ward ? 16 : 14 });
  }

  // From the search box: a village (or ward/block) sets everything above it too.
  function searchVillage(found) {
    if (!found) { chooseVillage(null); return; }
    setDistrict(found.district);
    setMandal(found.mandal);
    setWard(found.wardGroup ?? null);
    setVillage(found);
    setSurvey(null);
    setPicked(null);
    setView({ box: found.box, maxZoom: 17 });
    if (small) setCollapsed(true);
  }

  function chooseSurvey(number) {
    setSurvey(number);
    if (!number) {
      setPicked(null);
      setView({ box: village.box, maxZoom: 17 });
      return;
    }
    const parcels = villageData.surveys.get(number).map((position) => villageData.features[position]);
    showDetails({
      feature: parcels[0], village, lngLat: measure(parcels[0]).centre, sameNumber: parcels.length,
    });
    setView({ box: boundsOf(parcels), maxZoom: 18 });
  }

  // A click on the map: show that parcel's details, or close them on empty ground.
  async function pickOnMap(hit) {
    if (!hit) { setPicked(null); return; }
    const home = index.villages[hit.villageId];
    if (!home) return;
    try {
      const data = await loadVillage(home);
      const feature = data.features[hit.position];
      const sameNumber = data.surveys.get(feature.properties.s)?.length ?? 1;
      showDetails({ feature, village: home, lngLat: hit.lngLat, sameNumber, fromMap: true });
    } catch {
      setStatus((current) => ({ ...current, failed: true }));
    }
  }

  const closeDetails = () => setPicked(null);
  const zoomToPicked = () => setView({ box: boundsOf([picked.feature]), maxZoom: 18 });

  const pinned = useMemo(
    () => (village ? [village] : ward?.villages ?? mandal?.villages ?? NO_VILLAGES),
    [village, ward, mandal],
  );

  // Everything carrying the chosen survey number, plus the parcel whose details are open.
  const highlighted = useMemo(() => {
    const parcels = survey && villageData
      ? villageData.surveys.get(survey).map((position) => villageData.features[position])
      : [];
    if (picked && !parcels.includes(picked.feature)) parcels.push(picked.feature);
    return parcels.length ? parcels : NO_FEATURES;
  }, [survey, villageData, picked]);

  return (
    <main className="app" data-mode={mode}>
      <MapView
        index={index}
        mode={mode}
        pinned={pinned}
        highlighted={highlighted}
        picked={picked}
        popup={!small}
        view={view}
        basemap={basemap}
        is3d={is3d}
        onPick={pickOnMap}
        onClosePicked={closeDetails}
        onZoomPicked={zoomToPicked}
        onStatus={setStatus}
      />
      <FilterPanel
        mode={mode}
        index={index}
        totals={{ tg: indexes.tg?.parcels, ghmc: indexes.ghmc?.parcels }}
        district={district}
        mandal={mandal}
        ward={ward}
        village={village}
        survey={survey}
        villageData={villageData}
        drawn={status.parcels}
        basemap={basemap}
        collapsed={collapsed}
        onMode={chooseMode}
        onDistrict={chooseDistrict}
        onMandal={chooseMandal}
        onWard={chooseWard}
        onVillage={chooseVillage}
        onSurvey={chooseSurvey}
        onSearch={searchVillage}
        onClear={() => chooseDistrict(null)}
        onToggle={() => setCollapsed((value) => !value)}
      />
      <MapTools basemap={basemap} is3d={is3d} onBasemap={setBasemap} on3d={setIs3d} />
      <StatusPill
        message={small && picked ? null : statusMessage({ mode, index, indexFailed, status })}
        tone={statusTone({ index, indexFailed, status })}
      />
      {small && picked && (
        <div className="sheet">
          <ParcelCard key={picked.feature.id} picked={picked} onClose={closeDetails} onZoom={zoomToPicked} />
        </div>
      )}
    </main>
  );
}
