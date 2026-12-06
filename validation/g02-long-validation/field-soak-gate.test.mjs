import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluate} from './field-soak-gate.mjs';
const context={webTree:'a'.repeat(64),runtime:'b'.repeat(64),flags:'c'.repeat(64),
  run:'https://github.com/sjLim91/lifelens-ue/actions/runs/1'};
// Synthetic regression record. It is not product sign-off.
const clean={context,routes:['coast/portrait','coast/landscape','valley/portrait','valley/landscape'].map(k=>{
 const [scene,direction]=k.split('/');
 return {scene,direction,context,elapsedSeconds:605,gapP95:48,drawHz:32,
  trustedEvents:2027,orientationChanges:40,errors:0,sameGround:true,samePicks:true};
})};
test('네 방향 모두 통과해도 배포를 승인하지 않는다',()=>{
 const r=evaluate(clean);
 assert.equal(r.performancePassed,true);assert.equal(r.releaseAuthorized,false);
});
test('계곡 세로와 해안 가로가 50ms를 넘으면 둘 다 분리해 표시한다',()=>{
 const f=structuredClone(clean);f.routes[1].gapP95=52.9;f.routes[2].gapP95=55.5;
 const r=evaluate(f);
 assert.equal(r.performancePassed,false);
 assert.deepEqual(r.rows.filter(x=>!x.passed).map(x=>x.route),['coast/landscape','valley/portrait']);
});
test('다른 빌드·실행이나 결과 재사용은 불합격',()=>{
 const f=structuredClone(clean);
 f.routes[0].context={...context,webTree:'d'.repeat(64)};
 f.routes[1].context={...context,run:context.run+'2'};
 f.routes[2].context={...context,flags:'e'.repeat(64)};
 f.routes.push({...f.routes[3]});
 const r=evaluate(f);assert.equal(r.performancePassed,false);assert.equal(r.blockers.length,4);
});
test('짧은 검사·빈 터치·오류·선택의 누락을 통과시키지 않는다',()=>{
 const f=structuredClone(clean);
 f.routes[0].elapsedSeconds=599.99;
 f.routes[1].trustedEvents=0;
 f.routes[2].errors=1;
 delete f.routes[3].samePicks;
 const r=evaluate(f);assert.equal(r.performancePassed,false);assert.equal(r.blockers.length,4);
});
test('잘못된 숫자·없는 방향은 통과하지 않는다',()=>{
 const f=structuredClone(clean);
 f.routes[0].drawHz='31';
 f.routes[1].gapP95=0;
 f.routes.pop();
 assert.equal(evaluate(f).blockers.length,3);
 assert.equal(evaluate(null).performancePassed,false);
});
