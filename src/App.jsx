import { useEffect, useMemo, useState } from 'react';
import MapView from './components/MapView.jsx';
import FilterPanel from './components/FilterPanel.jsx';
import MapTools from './components/MapTools.jsx';
import ParcelCard from './components/ParcelCard.jsx';
import StatusPill from './components/StatusPill.jsx';
import { loadIndex, loadVillage } from './lib/data.js';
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

function statusMessage({ index, indexFailed, status }) {
  if (indexFailed) return 'The parcel data could not be loaded. Check that public/data is in place, then reload.';
  if (!index) return 'Loading the village list…';
  if (status.failed) return 'Some parcels could not be loaded. Move the map to try again.';
  if (status.loading) return 'Loading parcels…';
  if (status.hint === 'zoom-in') return 'Zoom in, or choose a village, to draw survey parcels.';
  if (status.hint === 'zoom-closer') return 'Zoom in closer to draw the parcels here.';
  return null;
}

export default function App() {
  const [index, setIndex] = useState(null);
  const [indexFailed, setIndexFailed] = useState(false);
  const [district, setDistrict] = useState(null);
  const [mandal, setMandal] = useState(null);
  const [village, setVillage] = useState(null);
  const [villageData, setVillageData] = useState(null);    // parcels of the chosen village
  const [survey, setSurvey] = useState(null);
  const [picked, setPicked] = useState(null);              // { feature, village, lngLat, sameNumber, fromMap }
  const [view, setView] = useState(null);                  // where the camera should go
  const [basemap, setBasemap] = useState('streets');
  const [is3d, setIs3d] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [status, setStatus] = useState({ loading: false, failed: false, hint: 'zoom-in', parcels: 0 });
  const small = useMediaQuery(SMALL_SCREEN);

  useEffect(() => {
    loadIndex().then(setIndex, () => setIndexFailed(true));
  }, []);

  // Survey numbers come from the chosen village's own file.
  useEffect(() => {
    setVillageData(null);
    if (!village || !index) return undefined;
    let stale = false;
    loadVillage(village, index.group).then(
      (data) => { if (!stale) setVillageData(data); },
      () => { if (!stale) setStatus((current) => ({ ...current, failed: true })); },
    );
    return () => { stale = true; };
  }, [village, index]);

  // On a phone the details take the bottom of the screen, so fold the filters away.
  function showDetails(details) {
    setPicked(details);
    if (small) setCollapsed(true);
  }

  function chooseDistrict(next) {
    setDistrict(next);
    setMandal(null);
    setVillage(null);
    setSurvey(null);
    setPicked(null);
    setView(next ? { box: next.box, maxZoom: 12 } : { box: index.box, maxZoom: 9 });
  }

  function chooseMandal(next) {
    setMandal(next);
    setVillage(null);
    setSurvey(null);
    setPicked(null);
    setView(next ? { box: next.box, maxZoom: 14 } : { box: district.box, maxZoom: 12 });
  }

  function chooseVillage(next) {
    setVillage(next);
    setSurvey(null);
    setPicked(null);
    setView(next ? { box: next.box, maxZoom: 16 } : { box: mandal.box, maxZoom: 14 });
  }

  // From the search box: a village sets its mandal and district too.
  function searchVillage(found) {
    if (!found) { chooseVillage(null); return; }
    setDistrict(found.district);
    setMandal(found.mandal);
    chooseVillage(found);
    if (small) setCollapsed(true);
  }

  function chooseSurvey(number) {
    setSurvey(number);
    if (!number) {
      setPicked(null);
      setView({ box: village.box, maxZoom: 16 });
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
    try {
      const data = await loadVillage(home, index.group);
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
    () => (village ? [village] : mandal?.villages ?? NO_VILLAGES),
    [village, mandal],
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
    <main className="app">
      <MapView
        index={index}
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
        index={index}
        district={district}
        mandal={mandal}
        village={village}
        survey={survey}
        villageData={villageData}
        drawn={status.parcels}
        basemap={basemap}
        collapsed={collapsed}
        onDistrict={chooseDistrict}
        onMandal={chooseMandal}
        onVillage={chooseVillage}
        onSurvey={chooseSurvey}
        onSearch={searchVillage}
        onClear={() => chooseDistrict(null)}
        onToggle={() => setCollapsed((value) => !value)}
      />
      <MapTools basemap={basemap} is3d={is3d} onBasemap={setBasemap} on3d={setIs3d} />
      <StatusPill
        message={small && picked ? null : statusMessage({ index, indexFailed, status })}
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
