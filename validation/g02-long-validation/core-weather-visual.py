from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('wet-output-buffer.py')))
p=Path('repo/web/src/render/field-weather-presentation.ts')
s=p.read_text()
q='  const v=fieldLightAndWeather(state);'
assert s.count(q)==1
s=s.replace(q,q+'''
  const qa=(globalThis as any);
  if(qa.__qaWeatherEvidence===true)qa.__qaWeatherRendered={v,weather:state.environment,width,height};
''')
p.write_text(s)
