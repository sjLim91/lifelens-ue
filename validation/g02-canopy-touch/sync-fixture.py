"""Keep the QA initial view and CameraInput model in sync before trusted touches."""
from pathlib import Path
p=Path('repo/web/src/input/camera-input.ts')
s=p.read_text()
needle='  snapshot(): CameraInputState {'
assert s.count(needle)==1
s=s.replace(needle,'''  // Only compiled in the isolated verification build.
  qaSetInitialZoom(zoom: number):void {
    if(this.pointers.size||!Number.isFinite(zoom)||zoom<this.minZoom||zoom>this.maxZoom)
      throw new RangeError('invalid idle QA zoom');
    this.zoom=zoom;
  }

'''+needle)
p.write_text(s)
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
needle='      pose:(z:number,x:number,q:number)=>{\n        zoom=z;localPanX=x;localPanZ=q;'
assert s.count(needle)==1
s=s.replace(needle,needle+'\n        cameraInput.qaSetInitialZoom(z);')
needle='      status:()=>({world:observerStore.getSnapshot().world'
assert s.count(needle)==1
s=s.replace(needle,'''      qaInputZoom:()=>cameraInput.snapshot().zoom,
'''+needle)
p.write_text(s)
