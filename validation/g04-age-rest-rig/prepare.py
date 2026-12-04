from pathlib import Path
import json,urllib.request,hashlib
repo=Path('repo');base=repo/'docs/asset-reviews/resident-makehuman/source/official/makehuman/data/targets/macrodetails'
receipt=json.loads(Path('validation/validation/g04-age-rest-rig/source-receipt.json').read_text())
for x in receipt['sources']:
    if '-baby.' in x['file']: continue
    u=x['download'];assert u.startswith('https://raw.githubusercontent.com/makehumancommunity/makehuman/'+receipt['upstreamCommit']+'/')
    dest=base/x['file']
    if not dest.exists():
        with urllib.request.urlopen(u,timeout=30) as feed: raw=feed.read()
        assert hashlib.sha256(raw).hexdigest()==x['sha256']
        dest.write_bytes(raw)
    assert hashlib.sha256(dest.read_bytes()).hexdigest()==x['sha256']
file=repo/'Tools/blender/retarget_native_residents.py'
s=file.read_text()
def edit(a,b):
  global s
  assert s.count(a)==1,a
  s=s.replace(a,b)
edit("    parser.add_argument('--donor',type=Path", "    parser.add_argument('--review-age',choices=['young','child','old'],required=True)\n    parser.add_argument('--donor',type=Path")
a=s.index('            import bpy\n',s.index('    def material('))
b=s.index("            self.doc['textures'].append",a)
s=s[:a]+"""            self.doc['images'].append({'bufferView':self.view(texture.read_bytes()),'mimeType':'image/png'})
"""+s[b:]
edit('        vertices=base.copy()\n        for prefix', '''        adults=base.copy()
        vertices=base.copy()
        for prefix''')
edit("                    v,*delta=line.split();vertices[int(v)]+=np.array(delta,dtype=float)","""                    v,*delta=line.split();step=np.array(delta,dtype=float);adults[int(v)]+=step
                    if prefix=='universal' or args.review_age=='young': vertices[int(v)]+=step
        if args.review_age!='young':
            for line in (OFFICIAL/f'targets/macrodetails/caucasian-{sex}-{args.review_age}.target').read_text().splitlines():
                if line and not line.startswith('#'):
                    v,*delta=line.split();vertices[int(v)]+=np.array(delta,dtype=float)""")
edit('        scale=.103\n        transforms={}; segment_ratios={}', '''        # Preserve the published donor joint directions, but set its rest lengths
        # from the actual age source versus the official young geometry.
        original={name:np.linalg.inv(matrix) for name,matrix in zip(names,inv)}
        node_index={donor['nodes'][i]['name']:i for i in skin['joints']}
        parents={child:i for i,n in enumerate(donor['nodes']) for child in n.get('children',[])}
        name_at={i:name for name,i in node_index.items()}
        neighbor={name:name_at.get(parents.get(i,-1)) for name,i in node_index.items()}
        new={}
        factors={}
        def bone_point(mesh,bone):
            return mesh[rig['joints'][rig['bones'][groups[bone][0]]['head']]].mean(axis=0)
        # Use anatomical chains, not an arbitrary common drift limit for
        # the short helper joints inside one torso. Shape landmarks determine
        # the entire real torso; the donor distributes it along its spine.
        def landmark(mesh,bone):
            key=rig['bones'][bone]['head']
            return mesh[rig['joints'][key]].mean(axis=0)
        def source_span(mesh,pair):
            return np.linalg.norm(landmark(mesh,pair[0])-landmark(mesh,pair[1]))
        spans={}
        for side,axis in [('L','l'),('R','r')]:
            spans['calf_'+axis]=('upperleg01.'+side,'lowerleg01.'+side)
            spans['foot_'+axis]=('lowerleg01.'+side,'foot.'+side)
            spans['lowerarm_'+axis]=('upperarm01.'+side,'lowerarm01.'+side)
            spans['hand_'+axis]=('lowerarm01.'+side,'wrist.'+side)
            spans['thigh_'+axis]=('upperleg01.L','upperleg01.R')
            spans['upperarm_'+axis]=('upperarm01.L','upperarm01.R')
        for name in ['spine_01','spine_02','spine_03','neck_01','Head']:
            spans[name]=('spine05','neck01')
        def place(name):
            if name in new: return new[name]
            old=original[name][:3,3]
            parent=neighbor[name]
            if parent is None:
                new[name]=old.copy()
                return new[name]
            offset=old-original[parent][:3,3]
            ratio=1.
            pair=spans.get(name)
            if pair is not None:
                baseline=source_span(adults,pair)
                assert baseline>.01,(name,pair,baseline)
                ratio=source_span(vertices,pair)/baseline
                assert .55 < ratio < 1.35,(name,pair,float(ratio))
            factors[name]={'ratio':float(ratio),'sourceSpan':pair,'keptDonorSegment':pair is None}
            new[name]=place(parent)+offset*ratio
            return new[name]
        target={name:place(name) for name in names}
        scale=.103
        transforms={}; segment_ratios={}''')
edit('        writer=Writer(donor,binary)\n', '''        writer=Writer(donor,binary)
        for name,i in node_index.items():
            n=writer.doc['nodes'][i]
            parent=neighbor[name]
            delta=target[name]-original[name][:3,3]
            if parent:
                delta-=target[parent]-original[parent][:3,3]
                delta=np.linalg.solve(original[parent][:3,:3],delta)
            if np.linalg.norm(delta)>1e-9:
                assert 'matrix' not in n,('matrix node cannot adjust review rest pose',name)
                n['translation']=(np.asarray(n.get('translation',[0,0,0]))+delta).tolist()
        rest=[]
        for name in names:
            matrix=original[name].copy();matrix[:3,3]=target[name]
            rest.append(np.linalg.inv(matrix).T.reshape(16))
        writer.doc['skins'][0]['inverseBindMatrices']=writer.attribute(rest,'MAT4')
''')
edit("        output=ROOT/f'web/public/vendor/characters/resident-{sex}.glb'","        output=ROOT/f'web/public/age-review/{args.review_age}-{sex}.glb'")
a=s.index('        if not args.geometry_only:\n            import bpy',s.index('        output=ROOT'))
b=s.index('        reports.append',a)
s=s[:a]+s[b:]
edit("'segmentLengthRatios':segment_ratios,'lods':lods","'segmentLengthRatios':segment_ratios,'sourceAgeBindRatios':factors,'lods':lods")
edit("path=ROOT/'docs/asset-reviews/resident-makehuman/generated/retarget.json'","path=ROOT/f'../results/rest-rig-{args.review_age}.json'")
file.with_name('author_age_rest_review.py').write_text(s)
