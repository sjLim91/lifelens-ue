"""Compare the actual sleep-frame Canvas pivot with the renderer's resident marker."""
import json
import math
import sys
from pathlib import Path

path = Path(sys.argv[1])
run = json.loads(path.read_text())
assert not run['errors']
scene, = run['results']
assert scene['paint']['minute'] == scene['minute']
markers = {marker['id']: marker for marker in scene['paint']['markers']}
draws = [draw for draw in scene['sleepDraws'] if draw['minute'] == scene['minute']]
rows = []
for resident in scene['sleepers']:
    marker = markers[resident['id']]
    ground = [marker['x'], marker['y'] + 6]
    draw = min(draws, key=lambda item: math.dist(item['pivot'], ground))
    error = math.dist(draw['pivot'], ground)
    assert error < 0.001
    facility = next((item for item in scene['facilities'] if item['kind'] == 'SleepingPlace'
                     and item['state'] == 'Operational'
                     and (item['gridX'], item['gridY']) == (resident['directive']['targetGridX'], resident['directive']['targetGridY'])), None)
    rows.append({'id': resident['id'], 'sleepContext': resident['directive']['sleepContext'],
                 'facility': facility, 'canvasPivot': draw['pivot'], 'groundFromMarker': ground,
                 'pixelError': error, 'source': draw['source'], 'cell': 11})
print(json.dumps({'seed': scene['seed'], 'minute': scene['minute'], 'checks': rows}, indent=2))
