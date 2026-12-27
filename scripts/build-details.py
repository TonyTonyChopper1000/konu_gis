"""Amenities and travel times that a builder publishes on its project pages.
Run: python3 -I scripts/build-details.py <folder of saved pages> <date read> <out.json>
Each page is saved as <name>.html for the project my-home-<name>. Nothing is filled in when a page does not say it."""
import html, json, re, sys
from pathlib import Path
FIX = {'atm': 'ATM', 'f & b': 'Food and drinks', 'outdoor gym': 'Outdoor gym', 'pavilon': 'Pavilion', 'skating ring': 'Skating rink', 'basket ball court': 'Basketball court', 'indoor game': 'Indoor games', 'spa & saloon': 'Spa and salon', 'creche': 'Crèche', 'net cricket': 'Cricket nets', 'yoga aerobics hall': 'Yoga and aerobics hall', 'central court yard': 'Central courtyard'}
folder, day, out = sys.argv[1:4]; res = {}
SKIP = re.compile(r'^(entry ?/ ?exit|security cabin|basement|mep services|clubhouse|club house|club house reception|legends|central landscape( area)?)', re.I)
for page in sorted(Path(folder).glob('*.html')):
    t = re.sub(r'<(script|style|noscript)[\s\S]*?</\1>', '', page.read_text(errors='ignore'))
    lines = [x.strip() for x in html.unescape(re.sub(r'<[^>]+>', '\n', t)).split('\n') if x.strip()]
    travel, seen = [], set()
    for x in lines:
        m = re.match(r'^(.{3,60}?)\s*[-–]\s*(\d{1,2})\s*min', x, re.I)
        if m and m[1].strip().lower() not in seen: seen.add(m[1].strip().lower()); travel.append([m[1].strip().replace("'", '’'), int(m[2])])
    low = [x.lower() for x in lines]; amenities = []
    if 'the luxury of choice' in low:
        i = low.index('the luxury of choice')
        for x in lines[i + 3:i + 60]:
            if re.match(r'(space with purpose|spaces designed|plans & layouts|homes that give)', x, re.I): break
            x = x.replace("'", '’'); x = x[0].upper() + (x[1:].lower() if x.isupper() else x[1:])
            x = FIX.get(x.lower(), x)
            if len(x) < 45 and not SKIP.match(x) and x.lower() not in [a.lower() for a in amenities]: amenities.append(x)
    if travel or amenities: res['my-home-' + page.stem] = {'checked': day, 'amenities': amenities, 'travel': sorted(travel, key=lambda v: v[1])}
Path(out).write_text(json.dumps(res, ensure_ascii=False, indent=1) + '\n')
for k, v in res.items(): print(k, len(v['amenities']), len(v['travel']), v['amenities'][:40])
