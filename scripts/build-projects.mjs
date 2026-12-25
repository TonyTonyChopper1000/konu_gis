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
  rows4: [-0.38, -0.13, 0.13, 0.38].flatMap((y) => [[-0.27, y, 0.45, 0.21], [0.27, y, 0.45, 0.21]]).concat([[0, 0, 0.26, 0.94]]),
  rows5: [[-0.18, -0.4, 0.34, 0.18], [0.24, -0.4, 0.34, 0.18], [-0.18, -0.2, 0.34, 0.17], [0.24, -0.2, 0.34, 0.17], [-0.3, 0, 0.36, 0.17], [0.3, 0, 0.36, 0.17], [-0.26, 0.2, 0.34, 0.17], [0.16, 0.2, 0.34, 0.17], [-0.28, 0.4, 0.36, 0.18], [0.18, 0.4, 0.36, 0.18], [0, 0, 0.2, 0.94]],
  plus: [[0, -0.3, 0.42, 0.4], [-0.32, 0.02, 0.36, 0.42], [0.32, 0.02, 0.36, 0.42], [0, 0.32, 0.36, 0.36], [0, 0, 0.5, 0.42]],
};

// My Home Bhooja, block by block, as plan rectangles [x1, y1, x2, y2].
const BHOOJA = {
  A: [[1206, 328, 1249, 404]],
  B: [[1117, 412, 1154, 452], [1160, 446, 1190, 482], [1120, 486, 1152, 522], [1160, 486, 1196, 522], [1108, 458, 1162, 488]],
  C: [[1068, 412, 1105, 452], [1033, 446, 1060, 482], [1024, 486, 1060, 522], [1073, 486, 1105, 522], [1058, 458, 1108, 488]],
  D: [[1120, 212, 1152, 250], [1160, 212, 1196, 250], [1160, 253, 1190, 290], [1117, 284, 1154, 324], [1108, 248, 1162, 286]],
  E: [[1024, 212, 1060, 250], [1073, 212, 1105, 250], [1033, 253, 1060, 290], [1068, 284, 1105, 324], [1058, 248, 1108, 286]],
  F: [[815, 433, 852, 470], [872, 433, 902, 464], [922, 433, 958, 470], [815, 482, 852, 522], [922, 482, 958, 522], [835, 462, 940, 488]],
  G: [[815, 212, 852, 250], [872, 212, 902, 248], [922, 212, 958, 250], [815, 262, 852, 302], [922, 262, 958, 302], [835, 244, 940, 270]],
  H: [[668, 412, 705, 452], [712, 446, 742, 482], [672, 486, 703, 522], [712, 486, 748, 522], [658, 448, 714, 488]],
  I: [[620, 412, 656, 452], [583, 446, 612, 482], [577, 486, 613, 522], [626, 486, 656, 522], [610, 448, 658, 488]],
  J: [[672, 212, 703, 250], [712, 212, 748, 250], [712, 253, 742, 290], [668, 284, 706, 324], [658, 248, 714, 286]],
  K: [[575, 212, 612, 250], [625, 212, 655, 250], [583, 253, 612, 290], [620, 284, 658, 324], [610, 248, 658, 286]],
};
const P = [
  {
    id: 'my-home-vyoma', village: 'Nanakramguda', name: 'My Home Vyoma', locality: 'Nanakramguda, Financial District', at: [78.3525707, 17.4145233], slug: 'my-home-vyoma',
    acres: 22.34, towers: 12, floors: 'G+50', units: 2360, bhk: '3 and 4 BHK', rera: 'P02400010883', permit: '3039/GHMC/SWBP/SLP1/2026',
    survey: '92/P, 93/P, 94/P, 95, 95A, 96/P, 97, AA/P', openSpace: '83%', sizes: '2,606 to 4,197 sq ft (area type not stated on the plan)', status: 'Under construction',
    trace: { north: 'up', shape: 'pinwheel',
      boundary: [[505,158],[985,375],[985,540],[968,705],[610,780],[607,1195],[765,1200],[690,1345],[540,1265],[180,1230],[35,1135],[75,1130],[15,495],[340,575],[435,385],[430,330],[490,235]],
      towers: [[1,240,1140,150,115],[2,495,1145,150,115],[3,165,975,135,90],[4,495,970,150,115],[5,160,810,125,125],[6,520,800,125,125],[7,150,650,130,90],[8,500,540,145,125],[9,582,365,145,115],[10,783,440,145,115],[11,850,605,145,115],[12,672,680,120,75,-15]],
      club: [[350,672,130,95],[650,1258,110,75,22]], pools: [[515,662,80,52],[360,1035,70,45]], lawns: [[320,825,115,120],[345,962,85,85]], courts: [[690,565,95,65],[950,425,34,90]],
      roads: [[[655,300],[560,275],[480,350],[430,480],[355,590],[90,590],[62,720],[90,900],[90,1040],[150,1190],[290,1215],[540,1210],[590,1150],[590,790],[625,725],[900,690],[960,590],[905,420],[780,350],[655,300]]] },
  },
  {
    id: 'my-home-grava', village: 'Kokapet', name: 'My Home Grava', locality: 'Neopolis, Kokapet', at: [78.31314, 17.397505], slug: 'my-home-grava',
    acres: 17.52, towers: 7, floors: 'Tower 1 G+54, others G+49', units: 1289, bhk: '4 BHK', rera: 'P02400007342', permit: '7/MSB/SKP/HMDA/PLG/2022',
    openSpace: '80%', sizes: '4,365 to 8,640 sq ft (area type not stated on the plan)', status: 'Under construction',
    trace: { north: 'right', shape: 'corners', floors: { 1: 54 }, defaultFloors: 49,
      boundary: [[150,95],[1112,90],[1112,550],[350,545],[322,592],[250,550]],
      towers: [[1,270,222,85,180,0,'slab'],[2,450,190,155,115],[3,435,430,115,155],[4,617,437,130,135],[5,765,202,140,135],[6,962,187,160,115],[7,980,428,120,155]],
      club: [[288,447,90,175]], pools: [[1088,305,30,45]], lawns: [[828,413,112,95],[617,178,70,36]], courts: [[607,212,70,33],[607,257,70,33],[614,137,64,34]],
      roads: [[[345,115],[1070,115],[1070,520],[345,520],[345,115]],[[225,330],[540,325],[540,297],[1085,297]]] },
  },
  {
    id: 'my-home-apas', village: 'Kokapet', name: 'My Home Apas', locality: 'Kokapet', at: [78.328696, 17.403182], slug: 'my-home-apas',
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
    acres: 24.12, towers: 8, floors: 'G+48', units: 3766, openSpace: '83%', bhk: '2, 2.5, 3 and 4 BHK', rera: 'P01100010613', permit: '012471/HMDA/03670/SWBP/SKP2/2025', status: 'Under construction',
    trace: { north: 'up', shape: 'comb', defaultFloors: 48,
      boundary: [[0,520],[455,365],[700,262],[1455,55],[1455,545],[1500,560],[1500,645],[1232,590],[1187,858],[778,823],[778,770],[655,762],[712,545],[10,555]],
      towers: [[1,568,452,100,165,90],[2,795,640,100,185],[3,780,408,100,185],[4,955,690,100,185],[5,960,362,100,185],[6,1115,690,100,185],[7,1143,315,100,185],[8,1322,268,100,185]],
      club: [[355,490,160,85]], pools: [[650,334,90,52],[545,374,70,48],[1290,138,110,30]], lawns: [[940,522,85,60],[1085,498,130,90]], courts: [[1230,437,40,88],[1230,543,40,75],[1313,543,46,75],[1293,430,60,55]],
      roads: [[[475,385],[700,380],[705,520],[750,530],[720,620],[725,750],[850,745],[880,690],[890,800],[1165,800],[1195,720],[1195,395],[1400,380],[1400,155],[1280,155],[1270,195],[1100,205],[920,250],[915,295],[745,300],[705,370]],[[1195,395],[1420,390],[1430,560]]] },
  },
  {
    id: 'my-home-99', village: 'Kokapet', name: 'My Home 99', locality: 'Neopolis, Kokapet (Khanapur)', at: [78.314105, 17.398245], slug: 'my-home-99',
    acres: 1.74, towers: 1, floors: 'G+53', units: 99, bhk: '4 BHK', rera: 'P02400005469', permit: '6/SKP/PLG/HMDA/2022', survey: '240/P', status: 'Under construction',
    trace: { north: 'up', shape: 'slab', defaultFloors: 53,
      boundary: [[128,1065],[448,977],[635,1598],[42,1590],[125,1240]],
      towers: [[1,345,1325,185,290]], club: [], pools: [[238,1225,16,90]], lawns: [[215,1385,60,140],[370,1140,130,50]], courts: [[483,1325,75,80],[515,1445,55,75]],
      roads: [[[100,1180],[230,1180],[250,1115],[380,1070],[450,1130]]] },
  },
  {
    id: 'my-home-sayuk', village: 'Tellapur', name: 'My Home Sayuk', locality: 'Tellapur', at: [78.2950206, 17.4591842], slug: 'my-home-sayuk',
    acres: 25.37, towers: 12, floors: 'G+39', units: 3780, bhk: '2, 2.5 and 3 BHK', rera: 'P01100004593', permit: '11/BP/SKP/PLG/HMDA/2021', survey: '366/P, 368/P, 369/P', status: 'Under construction',
    trace: { north: 'up', shape: 'rows4', defaultFloors: 39,
      boundary: [[597,28],[1062,515],[1000,610],[965,697],[905,705],[575,1040],[105,505]],
      towers: [[1,593,867,72,126],[2,483,758,72,126],[3,370,636,72,126],[4,256,508,72,126],[5,368,421,72,126],[6,483,326,72,126],[7,589,188,72,126],[8,701,326,72,126],[9,811,421,72,126],[10,924,536,72,126],[11,811,636,72,126],[12,701,758,72,126]],
      club: [[594,611,142,86]], pools: [[595,716,54,92]], lawns: [[592,474,94,108],[590,312,30,26]], courts: [[490,200,36,66],[694,194,48,42],[385,756,30,40]],
      roads: [[[545,105],[640,105],[655,240],[755,250],[765,330],[870,340],[880,445],[960,440],[1010,490],[985,615],[880,620],[865,720],[765,725],[755,840],[655,845],[645,950],[535,950],[525,845],[430,835],[425,720],[315,715],[300,595],[200,560],[210,440],[310,420],[315,335],[415,330],[430,245],[530,235],[545,105]],[[545,275],[638,275],[640,410],[750,415],[755,505],[860,505],[862,548],[755,552],[750,670],[640,675],[635,780],[545,780],[540,675],[430,670],[425,552],[318,548],[318,505],[425,503],[430,415],[540,410],[545,275]]] },
  },
  {
    id: 'my-home-akrida', village: 'Tellapur', name: 'My Home Akrida', locality: 'Gopanpally to Tellapur road', at: [78.2930597, 17.4614894], slug: 'my-home-akrida',
    acres: 24.99, towers: 12, floors: 'G+39', units: 3780, bhk: '2, 2.5 and 3 BHK', rera: 'P01100007443', permit: '2722/SKP/PLG/HMDA/2022', survey: '366/P, 368/P, 369/P, 371/P, 372/P', openSpace: '81%', status: 'Under construction',
    trace: { north: 'up', shape: 'rows4', defaultFloors: 39,
      boundary: [[590,90],[1125,157],[1115,355],[1385,410],[1095,770],[865,535],[540,865],[350,1035],[295,1005],[35,745],[90,650],[270,470],[480,255]],
      towers: [[1,198,711,80,152],[2,344,871,80,152],[3,324,580,80,152],[4,458,758,80,152],[5,575,646,80,152],[6,573,350,80,152],[7,692,533,80,152],[8,700,243,80,152],[9,851,265,80,152],[10,1006,291,80,152],[11,982,480,80,152],[12,1118,509,80,152]],
      club: [[430,445,105,68,-38],[835,487,105,68,-45]], pools: [[585,172,55,82]], lawns: [[545,502,86,72],[448,620,80,56],[718,386,115,62]], courts: [[320,723,88,88],[1075,647,40,76],[1026,625,32,70]],
      roads: [[[150,630],[255,620],[270,490],[370,480],[395,395],[500,360],[515,255],[620,250],[640,160],[870,170],[900,205],[1055,200],[1065,390],[1175,420],[1180,590],[1065,600],[900,550],[870,520]],[[150,630],[150,790],[290,860],[300,960],[410,960],[425,850],[530,840],[540,740],[640,730],[650,630],[740,620],[840,530]],[[255,665],[500,665],[500,560],[620,440],[760,440],[830,390],[930,400],[925,210]],[[770,190],[770,330],[650,335],[620,440]]] },
  },
  {
    id: 'my-home-vipina', village: 'Tellapur', name: 'My Home Vipina', locality: 'Tellapur', at: [78.278566, 17.461693], slug: 'my-home-vipina',
    acres: 20.61, towers: 8, floors: 'G+46', rera: 'P01100006053', permit: '12/SKP/PLG/HMDA/2022', openSpace: '81%', bhk: '2, 2.5 and 3 BHK', status: 'Under construction',
    trace: { north: 'up', shape: 'rows5', defaultFloors: 46,
      boundary: [[740,80],[742,830],[610,790],[370,735],[122,662],[122,240]],
      towers: [[1,213,558,94,154],[2,213,369,94,154],[3,358,597,94,154],[4,360,335,94,154],[5,506,297,94,154],[6,652,667,94,154],[7,652,461,94,154],[8,652,258,94,154]],
      club: [[466,605,40,90],[538,640,40,96],[535,570,66,34]], pools: [[666,131,76,34]], lawns: [[497,453,86,100],[285,430,46,40]], courts: [[566,379,32,68],[422,448,34,60],[311,522,22,70]],
      roads: [[[150,300],[320,265],[330,235],[470,225],[480,205],[610,210],[625,165],[715,165],[715,690],[690,760],[600,760],[560,700],[430,690],[300,690],[285,650],[150,645],[150,300]],[[240,410],[300,405],[390,425],[400,370],[440,370],[455,390],[540,380],[550,335],[600,335],[630,365],[710,365]],[[240,410],[245,480],[265,500],[270,580],[340,585],[345,510],[430,510],[435,690]],[[600,430],[595,560],[625,570],[710,570]]] },
  },
  {
    id: 'my-home-nishada', village: 'Kokapet', name: 'My Home Nishada', locality: 'Neopolis, Kokapet', at: [78.3056523, 17.4051503], slug: 'my-home-nishada',
    acres: 16.68, towers: 8, units: 1398, bhk: '3 and 4 BHK', rera: 'P02400004696', permit: '5/SKP/PLG/HMDA/2022', openSpace: '80%', status: 'Under construction',
    note: 'The builder does not state the number of floors, so the plan is flat and there is no 3D model.',
    trace: { north: 'up', shape: 'corners', noHeights: true,
      boundary: [[262,58],[520,112],[700,165],[1170,238],[1085,345],[1010,445],[920,560],[895,640],[850,770],[838,910],[620,862],[400,805],[125,775],[165,590],[200,400],[240,170]],
      towers: [[1,277,658,125,160],[2,552,693,145,150],[3,743,747,143,150],[4,328,446,143,152],[5,784,544,132,152],[6,360,226,124,157],[7,553,301,137,147],[8,909,337,132,155]],
      club: [[728,295,113,200]], pools: [[753,411,90,14]], lawns: [[515,515,80,60],[640,270,45,80]], courts: [[550,156,92,50],[1062,286,42,78]],
      roads: [[[285,140],[450,140],[450,320],[285,325],[285,140]],[[450,205],[640,205],[640,405],[450,395],[450,320]],[[430,395],[430,590],[215,555]],[[430,590],[690,590],[690,440],[850,440],[850,200],[1010,240],[1010,400],[900,420],[860,500],[875,600]],[[425,590],[425,760],[640,790],[640,600]],[[640,640],[840,650],[830,840],[640,790]],[[200,760],[425,760]]] },
  },
  {
    id: 'my-home-avali', village: 'Tellapur', name: 'My Home Avali', locality: 'Tellapur, near Gopanpally', at: [78.294698, 17.458069], slug: 'my-home-avali',
    acres: 8.37, towers: 4, floors: 'G+46', bhk: '3 and 4 BHK', rera: 'P01100006233', permit: '271222/SKP/BP/PLG/HMDA/2022', survey: '365/P, 366/P, 367/P', openSpace: '81%', status: 'Under construction',
    trace: { north: 'up', shape: 'plus', defaultFloors: 46,
      boundary: [[310,10],[460,130],[600,235],[750,380],[905,545],[990,565],[830,745],[668,905],[570,800],[400,640],[168,500],[235,250],[290,60]],
      towers: [[1,661,705,166,138],[2,620,505,166,138],[3,362,450,166,138],[4,397,247,166,138]],
      club: [[830,588,115,95,38]], pools: [], lawns: [[562,357,170,90],[772,510,75,50]], courts: [[447,606,45,94],[507,657,45,94],[207,484,44,42]],
      roads: [[[330,90],[300,165],[262,320],[245,385],[285,500],[350,550],[470,530],[545,590],[560,720],[620,820],[690,840],[750,760],[765,680],[730,600],[730,480],[640,410],[470,410],[470,300],[540,250],[470,160]],[[250,345],[470,340]],[[470,410],[470,530]],[[560,600],[730,600]]] },
  },
  {
    id: 'my-home-tridasa', village: 'Tellapur', name: 'My Home Tridasa', locality: 'Tellapur', at: [78.2596683, 17.4694763], slug: 'my-home-tridasa',
    acres: 22.56, towers: 9, floors: 'G+29', bhk: '2, 2.5 and 3 BHK', rera: 'P01100002276', status: 'Completed',
    trace: { north: 'up', shape: 'rows5', defaultFloors: 29,
      boundary: [[845,28],[847,343],[440,685],[262,660],[262,835],[105,955],[98,250],[380,165]],
      towers: [[1,183,765,92,148],[2,183,561,92,148],[3,183,358,92,148],[4,328,561,92,148],[5,328,316,92,148],[6,473,520,92,148],[7,473,277,92,148],[8,616,236,92,148],[9,760,275,92,148]],
      club: [[768,138,116,54]], pools: [[787,71,92,36]], lawns: [[545,385,110,40]], courts: [[268,498,40,62],[400,418,46,60],[659,293,14,32],[659,327,14,32]],
      roads: [[[125,300],[260,280],[300,235],[400,235],[440,190],[570,200],[590,155],[680,150],[690,200],[815,200],[815,340],[700,365],[590,520]],[[125,300],[125,845],[210,845],[215,790],[240,780],[240,645],[360,640],[380,600],[540,600],[550,480]],[[140,460],[380,465],[500,440],[570,460]]] },
  },
  {
    id: 'my-home-bhooja', name: 'My Home Bhooja', locality: 'Raidurg, HITEC City', at: [78.3747145, 17.4313744], slug: 'my-home-bhooja',
    acres: 17.8, towers: 11, floors: '36', bhk: '3 and 4 BHK', survey: '83/1', plots: '22 to 24 and 31 to 33', village: 'Raidurg Panmaktha', status: 'Completed',
    sizes: '2,595 to 4,070 sq ft (area type not stated on the plan)', extra: [['Clubhouse', '78,000 sq ft']],
    note: 'The builder gives 17.8 acres in one place and 18 in another, and does not publish a RERA number or permit number for this project. Listing sites show several different RERA numbers, so none is shown here.',
    trace: { north: 'left', defaultFloors: 36, blocks: BHOOJA,
      boundary: [[475,155],[1300,155],[1300,580],[475,580]],
      towers: [], club: [[516,360,32,266]], pools: [[506,190,32,26]], lawns: [[788,371,80,58],[880,369,24,62],[1125,367,80,46]], courts: [[1264,206,64,20],[1264,242,64,20],[1260,276,72,28],[1258,513,64,38]],
      roads: [[[557,202],[1212,202],[1215,300],[1262,305],[1262,425],[1215,430],[1212,535],[557,535],[557,430],[590,400],[735,400],[765,430],[782,535]],[[557,202],[557,305],[590,335],[735,335],[765,305],[782,202]],[[992,202],[992,300],[1030,335],[1180,335],[1215,300]],[[992,535],[992,430],[1030,400],[1180,400],[1215,430]]] },
  },
  {
    id: 'my-home-tarkshya', village: 'Kokapet', name: 'My Home Tarkshya', locality: 'Kokapet', at: [78.3389021, 17.3915006], slug: 'my-home-tarkshya',
    acres: 5.82, towers: 4, floors: 'G+32', bhk: '3 and 4 BHK', rera: 'P02400001620', survey: '147(P)', openSpace: '78%', status: 'Completed',
    note: 'The published plan does not show which way is north, so it was not traced.',
  },
  {
    id: 'my-home-avatar', village: 'Puppalguda', name: 'My Home Avatar', locality: 'Puppalguda', at: [78.3539424, 17.3984213], slug: 'my-home-avatar',
    acres: 22.57, bhk: '3, 3.5 and 4 BHK', survey: '263 to 267', openSpace: '83.5%', status: 'Completed',
    note: 'The builder gives 22.57 acres in one place and 18.40 in another.',
  },
  {
    id: 'my-home-ankura', village: 'Tellapur', name: 'My Home Ankura', locality: 'Tellapur', at: [78.263457, 17.46703], slug: 'my-home-ankura',
    acres: 75.46, units: 603, bhk: 'Triplex villas', rera: 'P01100000375', extra: [['Plot sizes', '272 to 350 sq yd, as read from the plan']], status: 'Completed',
  },
  {
    id: 'my-home-krishe', village: 'Gopanapally', name: 'My Home Krishe', locality: 'Gopanapally, Gachibowli', at: [78.329103, 17.432259], slug: 'my-home-krishe',
    acres: 6.7, towers: 4, bhk: '2 and 3 BHK', rera: 'P02400000003', survey: '38 to 41', openSpace: '80%', status: 'Completed',
  },
  {
    id: 'my-home-raka', village: 'Madinaguda', name: 'My Home Raka', locality: 'Madinaguda', at: [78.3359469, 17.4952354], slug: 'my-home-raka',
    acres: 2.5, towers: 1, floors: 'G+34', units: 300, bhk: '3 BHK', rera: 'P02400003777', permit: '1/C21/10154/2021', status: 'Under construction',
  },
];

const round = (n) => Math.round(n * 10) / 10;
const polygonArea = (r) => Math.abs(r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y; }, 0) / 2);

function buildLayout(p) {
  const t = p.trace;
  const scale = Math.sqrt((p.acres * 4046.856) / polygonArea(t.boundary));
  const xs = t.boundary.map((q) => q[0]); const ys = t.boundary.map((q) => q[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2; const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  // Plan pixels to metres, x east and y north. `north: right` plans have east pointing down, `north: left` plans have east pointing up.
  const m = ([x, y]) => (t.north === 'left' ? [round((cy - y) * scale), round((cx - x) * scale)] : t.north === 'right' ? [round((y - cy) * scale), round((x - cx) * scale)] : [round((x - cx) * scale), round((cy - y) * scale)]);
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
        const floors = t.noHeights ? null : t.floors?.[n] ?? t.defaultFloors ?? Number(p.floors.replace(/\D/g, ''));
        const blocks = p.id === 'my-home-99'
          ? [[[290,1178],[385,1178],[440,1350],[437,1472],[250,1472],[252,1310],[290,1310]].map(m)]
          : SHAPES[shape ?? t.shape].map(([dx, dy, bw, bh]) => {
            const px = dx * w; const py = dy * h;
            return rect([x + px * Math.cos(a) - py * Math.sin(a), y + px * Math.sin(a) + py * Math.cos(a), bw * w, bh * h, deg]);
          });
        return { id: `tower-${n}`, name: `Tower ${n}`, kind: 'tower', floors, height: floors ? round((floors + 1) * 3.2) : 0, blocks };
      }),
      ...Object.entries(t.blocks ?? {}).map(([n, list]) => ({ id: `block-${n.toLowerCase()}`, name: `Block ${n}`, kind: 'tower', floors: t.defaultFloors, height: round(t.defaultFloors * 3.2), blocks: list.map(([a, b, c, d]) => rect([(a + c) / 2, (b + d) / 2, c - a, d - b])) })),
      ...t.club.map((c, i) => ({ id: `club-${i + 1}`, name: 'Clubhouse', kind: 'club', floors: t.noHeights ? null : 3, height: t.noHeights ? 0 : 14, blocks: [rect(c)] })),
    ],
    pools: t.pools.map(rect), lawns: t.lawns.map(rect), courts: t.courts.map(rect),
  };
}

const projects = P.map((p) => {
  const src = p.source ?? site(p.slug);
  const facts = p.facts ?? [
    ['Site area', `${p.acres} acres`], ['Towers', p.towers && `${p.towers}`], ['Floors', p.floors], ['Units', p.units?.toLocaleString('en-IN')], ['Home types', p.bhk],
    ['Unit sizes', p.sizes], ...(p.extra ?? []), ['Open space', p.openSpace], 
  ];
  return {
    id: p.id, name: p.name, builder: 'My Home Group', locality: p.locality, status: p.status, lng: p.at[0], lat: p.at[1],
    unverified: !!p.unverified, note: p.note ?? null, source: src, checked: CHECKED,
    legal: { rera: p.rera ?? null, permit: p.permit ?? null, survey: p.survey ?? null, plots: p.plots ?? null, village: p.village ?? null },
    facts: facts.filter(([, v]) => v).map(([label, value]) => ({ label, value })),
    layout: p.trace ? buildLayout(p) : null,
  };
});
writeFileSync(new URL('../data/projects.json', import.meta.url), JSON.stringify(projects));
console.log(projects.map((p) => `${p.id} facts=${p.facts.length} buildings=${p.layout?.buildings.length ?? 0}`).join('\n'));
