// Real projects: published facts plus our own simplified tracing of each builder's published site layout.
// Pixel positions were read off the layout plan; the site is then scaled so its area equals the published acres.
// Output is in metres about the site centre (x east, y north). Run: node scripts/build-projects.mjs
import { writeFileSync } from 'node:fs';

const CHECKED = '2026-12-25';
const site = (slug) => ({ name: 'My Home Constructions, project page', url: `https://www.myhomeconstructions.com/${slug}` });
const SHAPES = {
  corners: [[-0.31, -0.31, 0.36, 0.38], [0.31, -0.31, 0.36, 0.38], [-0.31, 0.31, 0.36, 0.38], [0.31, 0.31, 0.36, 0.38], [0, 0, 0.92, 0.3]],
  cross: [[-0.2, -0.32, 0.36, 0.34], [0.22, -0.32, 0.32, 0.34], [-0.33, 0.03, 0.34, 0.3], [0.33, 0.03, 0.32, 0.3], [0.05, 0.34, 0.38, 0.34], [0, 0, 0.42, 0.5]],
  comb: [[-0.24, 0, 0.36, 1], [0.24, 0, 0.36, 1], [0, 0, 1.12, 0.17], [0, -0.3, 0.3, 0.08], [0, 0.3, 0.3, 0.08]],
  pinwheel: [[-0.31, 0.06, 0.36, 0.42], [0, -0.32, 0.34, 0.36], [0.06, 0.32, 0.34, 0.36], [0.32, 0.02, 0.34, 0.42], [0, 0, 0.72, 0.34]],
  slab: [[0, 0, 1, 1]],
};

const P = [
  {
    id: 'my-home-vyoma', name: 'My Home Vyoma', locality: 'Nanakramguda, Financial District', at: [78.3525707, 17.4145233], slug: 'my-home-vyoma',
    acres: 22.34, towers: 12, floors: 'G+50', units: 2360, bhk: '3 and 4 BHK', rera: 'P02400010883', permit: '3039/GHMC/SWBP/SLP1/2026',
    survey: '92/P, 93/P, 94/P, 95, 95A, 96/P, 97, AA/P', openSpace: '83%', sizes: '2,606 to 4,197 sq ft (area type not stated on the plan)', status: 'Under construction',
    trace: { north: 'up', shape: 'pinwheel',
      boundary: [[505,158],[985,375],[985,540],[968,705],[610,780],[607,1195],[765,1200],[690,1345],[540,1265],[180,1230],[35,1135],[75,1130],[15,495],[340,575],[435,385],[430,330],[490,235]],
      towers: [[1,240,1140,150,115],[2,495,1145,150,115],[3,165,975,135,90],[4,495,970,150,115],[5,160,810,125,125],[6,520,800,125,125],[7,150,650,130,90],[8,500,540,145,125],[9,582,365,145,115],[10,783,440,145,115],[11,850,605,145,115],[12,672,680,120,75,-15]],
      club: [[350,672,130,95],[650,1258,110,75,22]], pools: [[515,662,80,52],[360,1035,70,45]], lawns: [[320,825,115,120],[345,962,85,85]], courts: [[690,565,95,65],[950,425,34,90]],
      roads: [[[655,300],[560,275],[480,350],[430,480],[355,590],[90,590],[62,720],[90,900],[90,1040],[150,1190],[290,1215],[540,1210],[590,1150],[590,790],[625,725],[900,690],[960,590],[905,420],[780,350],[655,300]]] },
  },
  {
    id: 'my-home-grava', name: 'My Home Grava', locality: 'Neopolis, Kokapet', at: [78.31314, 17.397505], slug: 'my-home-grava',
    acres: 17.52, towers: 7, floors: 'Tower 1 G+54, others G+49', units: 1289, bhk: '4 BHK', rera: 'P02400007342', permit: '7/MSB/SKP/HMDA/PLG/2022',
    openSpace: '80%', sizes: '4,365 to 8,640 sq ft (area type not stated on the plan)', status: 'Under construction',
    trace: { north: 'right', shape: 'corners', floors: { 1: 54 }, defaultFloors: 49,
      boundary: [[150,95],[1112,90],[1112,550],[350,545],[322,592],[250,550]],
      towers: [[1,270,222,85,180,0,'slab'],[2,450,190,155,115],[3,435,430,115,155],[4,617,437,130,135],[5,765,202,140,135],[6,962,187,160,115],[7,980,428,120,155]],
      club: [[288,447,90,175]], pools: [[1088,305,30,45]], lawns: [[828,413,112,95],[617,178,70,36]], courts: [[607,212,70,33],[607,257,70,33],[614,137,64,34]],
      roads: [[[345,115],[1070,115],[1070,520],[345,520],[345,115]],[[225,330],[540,325],[540,297],[1085,297]]] },
  },
  {
    id: 'my-home-apas', name: 'My Home Apas', locality: 'Kokapet', at: [78.328696, 17.403182], slug: 'my-home-apas',
    acres: 13.52, towers: 6, floors: 'G+44', bhk: '3 BHK', rera: 'P02400006812', permit: '3257/MSB/EXC/SKP/PLP/HMDA/2022',
    openSpace: '81.6%', sizes: '2,765 to 3,860 sq ft (area type not stated on the plan)', status: 'Under construction',
    trace: { north: 'up', shape: 'cross', defaultFloors: 44,
      boundary: [[283,68],[620,160],[790,160],[925,330],[765,455],[745,858],[560,770],[375,620],[300,580],[240,570],[15,465],[180,235]],
      towers: [[1,237,345,122,142,8],[2,480,578,120,140],[3,640,668,120,140],[4,375,220,122,142,8],[5,550,282,120,140],[6,732,315,120,140]],
      club: [[685,490,82,115]], pools: [[264,206,50,50]], lawns: [[418,405,105,120],[557,432,85,80]], courts: [[323,537,38,70],[270,537,36,34]],
      roads: [[[310,125],[480,165],[640,225],[640,190],[850,190],[880,320],[740,400],[750,560],[725,755],[600,755],[545,680],[455,670],[395,620],[390,525],[350,465],[180,430],[145,370],[165,255],[290,240],[310,125]]] },
  },
  {
    id: 'my-home-udyan', name: 'My Home Udyan', locality: 'Tellapur', at: [78.2541055, 17.4681073], slug: 'my-home-udyan',
    acres: 24.12, towers: 8, floors: 'G+48', bhk: '2, 2.5, 3 and 4 BHK', rera: 'P01100010613', permit: '012471/HMDA/03670/SWBP/SKP2/2025', status: 'Under construction',
    trace: { north: 'up', shape: 'comb', defaultFloors: 48,
      boundary: [[0,520],[455,365],[700,262],[1455,55],[1455,545],[1500,560],[1500,645],[1232,590],[1187,858],[778,823],[778,770],[655,762],[712,545],[10,555]],
      towers: [[1,568,452,100,165,90],[2,795,640,100,185],[3,780,408,100,185],[4,955,690,100,185],[5,960,362,100,185],[6,1115,690,100,185],[7,1143,315,100,185],[8,1322,268,100,185]],
      club: [[355,490,160,85]], pools: [[650,334,90,52],[545,374,70,48],[1290,138,110,30]], lawns: [[940,522,85,60],[1085,498,130,90]], courts: [[1230,437,40,88],[1230,543,40,75],[1313,543,46,75],[1293,430,60,55]],
      roads: [[[475,385],[700,380],[705,520],[750,530],[720,620],[725,750],[850,745],[880,690],[890,800],[1165,800],[1195,720],[1195,395],[1400,380],[1400,155],[1280,155],[1270,195],[1100,205],[920,250],[915,295],[745,300],[705,370]],[[1195,395],[1420,390],[1430,560]]] },
  },
  {
    id: 'my-home-99', name: 'My Home 99', locality: 'Neopolis, Kokapet (Khanapur)', at: [78.314105, 17.398245], slug: 'my-home-99',
    acres: 1.74, towers: 1, floors: 'G+53', units: 99, bhk: '4 BHK', rera: 'P02400005469', permit: '6/SKP/PLG/HMDA/2022', survey: '240/P', status: 'Under construction',
    trace: { north: 'up', shape: 'slab', defaultFloors: 53,
      boundary: [[128,1065],[448,977],[635,1598],[42,1590],[125,1240]],
      towers: [[1,345,1325,185,290]], club: [], pools: [[238,1225,16,90]], lawns: [[215,1385,60,140],[370,1140,130,50]], courts: [[483,1325,75,80],[515,1445,55,75]],
      roads: [[[100,1180],[230,1180],[250,1115],[380,1070],[450,1130]]] },
  },
  {
    id: 'my-home-sayuk', name: 'My Home Sayuk', locality: 'Tellapur', at: [78.2950206, 17.4591842], slug: 'my-home-sayuk',
    acres: 25.37, towers: 12, floors: 'G+39', units: 3780, bhk: '2, 2.5 and 3 BHK', rera: 'P01100004593', permit: '11/BP/SKP/PLG/HMDA/2021', survey: '366/P, 368/P, 369/P', status: 'Under construction',
  },
  {
    id: 'my-home-akrida', name: 'My Home Akrida', locality: 'Gopanpally to Tellapur road', at: [78.2930597, 17.4614894], slug: 'my-home-akrida',
    acres: 24.99, towers: 12, floors: 'G+39', units: 3780, bhk: '2, 2.5 and 3 BHK', rera: 'P01100007443', permit: '2722/SKP/PLG/HMDA/2022', survey: '366/P, 368/P, 369/P, 371/P, 372/P', openSpace: '81%', status: 'Under construction',
  },
  {
    id: 'my-home-vipina', name: 'My Home Vipina', locality: 'Tellapur', at: [78.278566, 17.461693], slug: 'my-home-vipina',
    acres: 20.61, towers: 8, floors: 'G+46', rera: 'P01100006053', permit: '12/SKP/PLG/HMDA/2022', openSpace: '81%', status: 'Under construction',
  },
  {
    id: 'my-home-bhooja', name: 'My Home Bhooja', locality: 'Rai Durg, near HITEC City', at: [78.3795, 17.4305], status: 'Completed', unverified: true,
    source: { name: 'Property portal listing (Housing.com)', url: 'https://housing.com/in/buy/resale/page/18418240-3-bhk-apartment-in-rai-durg-for-rs-82500000' },
    facts: [['Site area', 'About 18 acres (listings differ: 17.8 to 18)'], ['Floors', '36 above ground'], ['Units', '1,544 to 1,760, sources disagree'], ['Home types', '3 and 4 BHK']],
    note: 'Collected from listing sites, which disagree with each other. No official page, RERA record or layout plan has been checked yet. The pin is approximate.',
  },
];

const round = (n) => Math.round(n * 10) / 10;
const polygonArea = (r) => Math.abs(r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y; }, 0) / 2);

function buildLayout(p) {
  const t = p.trace;
  const scale = Math.sqrt((p.acres * 4046.856) / polygonArea(t.boundary));
  const xs = t.boundary.map((q) => q[0]); const ys = t.boundary.map((q) => q[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2; const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  // Plan pixels to metres, x east and y north. `north: right` plans have east pointing down.
  const m = ([x, y]) => (t.north === 'right' ? [round((y - cy) * scale), round((x - cx) * scale)] : [round((x - cx) * scale), round((cy - y) * scale)]);
  const rect = ([x, y, w, h, deg = 0]) => {
    const a = (deg * Math.PI) / 180;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
      const dx = (i * w) / 2; const dy = (j * h) / 2;
      return m([x + dx * Math.cos(a) - dy * Math.sin(a), y + dx * Math.sin(a) + dy * Math.cos(a)]);
    });
  };
  return {
    boundary: t.boundary.map(m),
    roads: t.roads.map((r) => ({ width: p.acres < 5 ? 5 : 8, path: r.map(m) })),
    buildings: [
      ...t.towers.map(([n, x, y, w, h, deg = 0, shape]) => {
        const a = (deg * Math.PI) / 180;
        const floors = t.floors?.[n] ?? t.defaultFloors ?? Number(p.floors.replace(/\D/g, ''));
        const blocks = p.id === 'my-home-99'
          ? [[[290,1178],[385,1178],[440,1350],[437,1472],[250,1472],[252,1310],[290,1310]].map(m)]
          : SHAPES[shape ?? t.shape].map(([dx, dy, bw, bh]) => {
            const px = dx * w; const py = dy * h;
            return rect([x + px * Math.cos(a) - py * Math.sin(a), y + px * Math.sin(a) + py * Math.cos(a), bw * w, bh * h, deg]);
          });
        return { id: `tower-${n}`, name: `Tower ${n}`, kind: 'tower', floors, height: round((floors + 1) * 3.2), blocks };
      }),
      ...t.club.map((c, i) => ({ id: `club-${i + 1}`, name: 'Clubhouse', kind: 'club', floors: 3, height: 14, blocks: [rect(c)] })),
    ],
    pools: t.pools.map(rect), lawns: t.lawns.map(rect), courts: t.courts.map(rect),
  };
}

const projects = P.map((p) => {
  const src = p.source ?? site(p.slug);
  const facts = p.facts ?? [
    ['Site area', `${p.acres} acres`], ['Towers', `${p.towers}`], ['Floors', p.floors], ['Units', p.units?.toLocaleString('en-IN')], ['Home types', p.bhk],
    ['Unit sizes', p.sizes], ['Open space', p.openSpace], ['TG RERA number', p.rera], ['Building permit', p.permit], ['Survey numbers', p.survey],
  ];
  return {
    id: p.id, name: p.name, builder: 'My Home Group', locality: p.locality, status: p.status, lng: p.at[0], lat: p.at[1],
    unverified: !!p.unverified, note: p.note ?? null, source: src, checked: CHECKED,
    facts: facts.filter(([, v]) => v).map(([label, value]) => ({ label, value })),
    layout: p.trace ? buildLayout(p) : null,
  };
});
writeFileSync(new URL('../data/projects.json', import.meta.url), JSON.stringify(projects));
console.log(projects.map((p) => `${p.id} facts=${p.facts.length} buildings=${p.layout?.buildings.length ?? 0}`).join('\n'));
