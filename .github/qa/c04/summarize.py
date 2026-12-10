"""Conservatively report timing signal; shared runners are not device benchmarks."""
import math
import statistics as stats
import sys
from pathlib import Path
data={}
for line in Path(sys.argv[1]).read_text().splitlines()[1:]:
    pair, arm, wall, cpu, minute, events=line.split()
    pair=int(pair); wall=float(wall); cpu=float(cpu)
    assert math.isfinite(wall) and math.isfinite(cpu) and 0 < cpu <= wall*1.05
    assert int(minute)==43680 and int(events)>=0
    assert (pair,arm) not in data
    data[pair,arm]=(wall,cpu)
assert len(data)==10 and all((i,a) in data for i in range(1,6) for a in ('base','candidate'))
def metrics(arm,index):
    vals=[data[i,arm][index] for i in range(1,6)]
    med=stats.median(vals)
    return med,min(vals),max(vals),stats.median(abs(v-med) for v in vals)
for i,name in enumerate(('wall_ms','CPU_ms')):
    for arm in ('base','candidate'):
        median,low,high,mad=metrics(arm,i)
        print(f'{name} {arm}: median={median:.3f} range={low:.3f}..{high:.3f} MAD={mad:.3f}')
pairs=[(data[i,'base'][1]-data[i,'candidate'][1])/data[i,'base'][1] for i in range(1,6)]
median=stats.median(pairs)
mad=stats.median(abs(n-median) for n in pairs)
wallpairs=[(data[i,'base'][0]-data[i,'candidate'][0])/data[i,'base'][0] for i in range(1,6)]
quiet=all(cpu/wall>=.90 for wall,cpu in data.values())
credible=(quiet and min(pairs)>0 and min(wallpairs)>0 and median>=.015 and median>3*mad)
print(f'paired_CPU_delta_median={median:.2%} range={min(pairs):.2%}..{max(pairs):.2%} dispersion_MAD={mad:.2%}, runner_contention_screen={"ok" if quiet else "failed"}')
print('QUALIFICATION: C04_TIMING_SIGNAL=' + ('POSITIVE_NATIVE_ONLY' if credible else 'UNPROVEN'))
