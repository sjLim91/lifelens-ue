from pathlib import Path
p=Path('repo/web/src/render/field-asset-atlas.ts')
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
a='  private readonly rigSheets=new Map<string,HTMLImageElement>();'
change(a,a+"""
  private creator?:Map<string,HTMLImageElement>;
  private creatorStarted=false;
  private creatorAbort?:AbortController;
  private creatorEpoch=0;
  private async stageCreatorPack():Promise<void>{
    const state=globalThis as any;
    if(this.creatorStarted||!new URLSearchParams(location.search).has('qaCreatorAtomic'))return;
    this.creatorStarted=true;
    const ac=new AbortController(),epoch=++this.creatorEpoch;
    this.creatorAbort=ac;state.__qaCreatorAtomic='loading';
    const verified=new Map<string,HTMLImageElement>();
    const root=new URL('qa-creator/',document.baseURI);
    const specs={walk:[1248,896,'png'],gather:[768,896,'webp'],action:[3456,896,'webp'],sleep:[96,896,'webp'],lay:[960,896,'png'],wake:[960,896,'png']} as const;
    const targets=Object.entries(specs).flatMap(([family,[w,h,ext]])=>['male','female'].flatMap(sex=>['','-wrap'].map(wrap=>{
      const name=family+'-rig-adult-'+sex+wrap+'.'+ext;
      const key=family==='walk'?sex+wrap:family==='action'?sex+wrap+'-actions':family==='gather'?sex+wrap+'-gather':name.split('.')[0];
      return {name,key,w,h};
    })));
    try{
      const got=await fetch(new URL('creator-package.json',root),{signal:ac.signal});
      if(!got.ok)throw Error('missing package');
      const pack=await got.json();
      if(!pack.artifactOnly||pack.fileCount!==24||pack.cellCount!==2496||!Array.isArray(pack.assets)||pack.assets.length!==24)throw Error('unexpected manifests');
      // Limit bitmap/hash work during staging. Nothing becomes visible until the complete set is verified.
      let at=0;
      const completed=await Promise.allSettled(Array.from({length:4},async()=>{
        while(at<targets.length){
          if(ac.signal.aborted)throw Error('package preparation cancelled');
          const t=targets[at++],proof=pack.assets.find((a:any)=>a.filename===t.name);
          if(!proof||proof.size?.[0]!==t.w||proof.size?.[1]!==t.h||!/^([0-9a-f]{64})$/.test(proof.sha256))throw Error('unexpected asset proof');
          const file=await fetch(new URL(t.name,root),{signal:ac.signal});
          if(!file.ok)throw Error('unavailable '+t.name);
          const data=await file.arrayBuffer(),bytes=await crypto.subtle.digest('SHA-256',data);
          const hash=[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
          if(hash!==proof.sha256)throw Error('digest mismatch');
          const im=new Image(), url=URL.createObjectURL(new Blob([data]));
          try{
            im.src=url;await im.decode();
            if(im.naturalWidth!==t.w||im.naturalHeight!==t.h)throw Error('unexpected dimensions');
            verified.set(t.key,im);
          }finally{URL.revokeObjectURL(url);}
        }
      }));
      if(completed.some(x=>x.status==='rejected')||verified.size!==24)throw Error('unverified assets: '+completed.filter(x=>x.status==='rejected').map(x=>String(x.reason)).join('; '));
      if(this.disposed||epoch!==this.creatorEpoch||ac.signal.aborted)return;
      this.creator=verified;state.__qaCreatorAtomic='creator';this.onReady();
    }catch(error){
      if(!this.disposed&&epoch===this.creatorEpoch){state.__qaCreatorFailure=String(error);state.__qaCreatorAtomic='stock';this.onReady();}
    }finally{if(this.creatorAbort===ac)this.creatorAbort=undefined;}
  }
""")
a='    this.started = true;'
change(a,a+'\n    void this.stageCreatorPack();')
a='  private loadRigSheet(key: string): HTMLImageElement {'
change(a,a+"""
    const newSheet=this.creator?.get(key);
    if(newSheet){
      (globalThis as any).__qaCreatorDrawn={licenseSource:'creator',key};
      return newSheet;
    }
""")
a='    this.rigSheets.clear();'
change(a,"    this.creatorEpoch++;this.creatorAbort?.abort();this.creator=undefined;\n"+a)
p.write_text(s)
