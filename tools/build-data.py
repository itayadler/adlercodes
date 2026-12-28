"""Builds data/*.json from the three projects' own data.
Usage: python3 tools/build-data.py <hungry repo> <needledrop-stats repo> <oldgames repo>   (needs Pillow)"""
import json, os, sqlite3, sys
from PIL import Image
hungry, needle, games = sys.argv[1:4]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
def save(name, rows):
    with open(f'{OUT}/{name}.json', 'w', encoding='utf8') as f:
        json.dump(rows, f, ensure_ascii=False, separators=(',', ':'))
    print(name, len(rows))

# name, latitude, longitude, score: one row per place in Israel, best review wins
db = sqlite3.connect(f'{hungry}/public/restaurant_reviews.db')
best = {}
for pid, name, lat, lon, score in db.execute('''select placeId, restaurantName, latitude, longitude, reviewRank from reviews
        where latitude between 29.4 and 33.4 and longitude between 34.2 and 35.95 and reviewRank is not null and restaurantName is not null'''):
    if pid not in best or score > best[pid][3]:
        best[pid] = [name, round(lat, 4), round(lon, 4), score]
save('hungry', sorted(best.values(), key=lambda r: -r[3]))

# score, artist, album: whole scores 0 to 10, newest first
db = sqlite3.connect(f'{needle}/public/tndstats.db')
save('needledrop', [[int(s), a, b] for s, a, b in db.execute('''select rank, artist_name, album_name from reviews
        where rank between 0 and 10 and rank = cast(rank as int) order by rank desc, cast(created_at as real) desc''')])

# Hebrew name, English name, 8x5 pixels as 3-digit hex
fill = ['00a', 'a05', '076', 'a40', '52a']
rows = []
for i, line in enumerate(open(f'{games}/public/games.txt', encoding='utf8').read().strip().split('\n')[1:]):
    gid, en, he, _, _, pics = line.split('|')[:6]
    px = fill[i % 5]
    if pics:
        im = Image.open(f'{games}/public/pics/{gid}.{pics[0]}.webp').convert('RGB').resize((8, 5), Image.BOX)
        px = ''.join('%x%x%x' % tuple(min(15, round(v * 1.15 / 17)) for v in im.getpixel((x, y))) for y in range(5) for x in range(8))
    rows.append([he, en, px])
save('oldgames', rows)
