import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const require=createRequire(import.meta.url);
const built=await build({entryPoints:['src/ui/world-activity.tsx'],bundle:true,write:false,
  format:'cjs',platform:'node',packages:'external',jsx:'automatic'});
const module={exports:{}};
new Function('require','module','exports',built.outputFiles[0].text)(require,module,module.exports);
const {WorldActivityPanel}=module.exports;
const {renderToStaticMarkup}=require('react-dom/server');
const traces=[],grid=[];
const id='4723425380928265583';
const resource={id,gridX:-957,gridY:-620,material:'PlantFood',quantity:32,maxQuantity:95,renewable:true};
const actual={id:'resource:'+id,kind:'ResourceUse',gridX:-957,gridY:-620,material:'PlantFood',quantity:32,baselineQuantity:95,renewable:true};
const facility={id:'1',kind:'SleepingPlace',state:'Operational',gridX:-937,gridY:-629,
  initiatedBy:'3',lastWorkedBy:'3',constructionWork:5,workProgress:1,requiredMaterialUnits:6,deliveredMaterialUnits:6};
const panel=(visibleTraces)=>WorldActivityPanel({civilization:{available:true,resources:[resource],facilities:[facility]},
  residents:[],worldObjects:{available:false},visibleTraces,
  onFocusResourceTrace:id=>traces.push(id),onFocusGrid:(x,y)=>grid.push([x,y])});
const list=node=>!node||typeof node!=='object'?[]:Array.isArray(node)?node.flatMap(list):[node,...list(node.props?.children)];
const resourceButton=node=>list(node).find(x=>x.type==='button'&&renderToStaticMarkup(x).includes('잔량 32/95'));
const route=(matches,exact)=>{
  const element=panel(matches), chosen=resourceButton(element);
  assert.ok(chosen);
  assert.match(renderToStaticMarkup(chosen),exact?/자원 흔적 보기/:/주변 보기/);
  traces.length=grid.length=0;chosen.props.onClick();
  assert.deepEqual(traces,exact?[actual.id]:[]);
  assert.deepEqual(grid,exact?[]:[[-957,-620]]);
  const sleeping=list(element).find(x=>x.type==='button'&&renderToStaticMarkup(x).includes('잠자리'));
  assert.ok(sleeping);sleeping.props.onClick();
  assert.deepEqual(grid,exact?[[-937,-629]]:[[-957,-620],[-937,-629]]);
};
route([actual],true);
route([],false);
for(const mismatch of [{id:'resource:42'},{gridX:-956},{gridY:-619},{material:'Wood'},
  {quantity:31},{baselineQuantity:94},{kind:'Facility'}])route([{...actual,...mismatch}],false);
console.log('PASS resource pressure uses exact visible Core trace, otherwise chunk vicinity, and preserves facility focus');
