from pathlib import Path
p=Path('repo/web/src/render/field-asset-atlas.ts')
s=p.read_text()
before='export function fieldArtworkWidth'
const="""// Browser same-size calibration built from actual alpha bounds. QA opt-in.
const facilityFallbackBounds:Partial<Record<FieldSpriteName, readonly [readonly number[],readonly number[]]>>={"hut":[[0.01795,0.01042,0.99036,0.98958],[0.14262,0.09375,0.89063,0.95833]],"workbench":[[0.0068,0.03125,0.9932,0.98958],[0.08333,0.20833,0.91667,0.97917]],"store":[[0.01054,0.01042,0.98946,0.98958],[0.09794,0.17708,0.92828,0.95833]],"sleeping":[[0.005,0.01042,0.9875,0.98958],[0.0725,0.30208,0.9425,1]],"furnace":[[0.01087,0.01042,0.98913,0.98958],[0.13768,0.10417,0.90761,0.94792]],"fire":[[0.01557,0.05208,0.99357,0.98958],[0.10698,0.1875,0.85646,0.95833]],"farm":[[0.0218,0.05208,0.98645,0.97917],[0.06302,0.26042,0.92873,0.97917]],"site":[[0.01767,0.01042,0.98233,0.98958],[0.13251,0.33333,0.87515,0.95833]],"flag":[[0.05048,0.01042,0.99038,0.98958],[0.15264,0.15625,0.82692,0.96875]]};

"""
assert s.count(before)==1
s=s.replace(before,const+before)
a="""    }else{
      ctx.drawImage(variant??image,x,y,width,height);
    }
    return true;"""
b="""    }else{
      const bounds=facilityFallbackBounds[name];
      if(bounds && new URLSearchParams(location.search).get('facilityFit')==='1'){
        const [[nl,nt,nr,nb],[sl,st,sr,sb]]=bounds;
        const sw=image.naturalWidth,sh=image.naturalHeight;
        // Fit uniformly (do not stretch the original vector silhouette).
        // Share the optical center and bottom with the normal painted asset.
        const scale=Math.min(width*(nr-nl)/((sr-sl)*sw),height*(nb-nt)/((sb-st)*sh));
        const dw=sw*scale,dh=sh*scale;
        ctx.drawImage(variant??image,x+width*(nl+nr)/2-dw*(sl+sr)/2,y+height*nb-dh*sb,dw,dh);
      }else{
        ctx.drawImage(variant??image,x,y,width,height);
      }
    }
    return true;"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))
