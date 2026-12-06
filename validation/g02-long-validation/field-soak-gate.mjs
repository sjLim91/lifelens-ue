import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const routes=['coast/portrait','coast/landscape','valley/portrait','valley/landscape'];
const HEX=/^[0-9a-f]{64}$/;
const RUN=/^https:\/\/github\.com\/sjLim91\/lifelens-ue\/actions\/runs\/[1-9][0-9]*$/;
// Only the measured four-route performance gate, not a release or a visual decision.
export function evaluate(record){
 const blockers=[],rows=[],index=new Map();
 if(!HEX.test(record?.context?.webTree??'')||!HEX.test(record?.context?.runtime??'')||
    !HEX.test(record?.context?.flags??'')||!RUN.test(record?.context?.run??''))
  blockers.push('검사한 빌드·Core·렌더 설정의 출처가 없습니다.');
 for(const row of Array.isArray(record?.routes)?record.routes:[]){
  const label=row?.scene+'/'+row?.direction;
  if(!routes.includes(label)){blockers.push('알 수 없는 화면: '+label);continue;}
  if(index.has(label)){blockers.push('중복 검사: '+label);continue;}
  index.set(label,row);
 }
 for(const route of routes){
  const row=index.get(route);
  if(!row){blockers.push('검사 없음: '+route);continue;}
  const notes=[];
  for(const k of ['webTree','runtime','flags','run'])
   if(row.context?.[k]!==record.context?.[k])notes.push('같은 빌드의 검사가 아님: '+k);
  if(!Number.isFinite(row.elapsedSeconds)||row.elapsedSeconds<600)notes.push('실측 10분 미만');
  if(!Number.isFinite(row.gapP95)||row.gapP95<=0||row.gapP95>50)notes.push('실제 갱신 간격 50ms 초과 또는 미기록');
  if(!Number.isFinite(row.drawHz)||row.drawHz<30)notes.push('실제 초당 갱신 30회 미만 또는 미기록');
  if(!Number.isInteger(row.trustedEvents)||row.trustedEvents<=0||
    !Number.isInteger(row.orientationChanges)||row.orientationChanges<=0)notes.push('실제 터치·화면 방향 전환 누락');
  if(row.errors!==0||row.sameGround!==true||row.samePicks!==true)notes.push('오류 또는 복귀한 지면·선택 미검증');
  rows.push({route,gapP95:row.gapP95??null,drawHz:row.drawHz??null,passed:!notes.length,notes});
  for(const note of notes)blockers.push(route+': '+note);
 }
 return {performancePassed:blockers.length===0,releaseAuthorized:false,
  pendingSeparateChecks:['동일 후보의 실제 저장 복원과 자원 안정','화면의 원경·이음새·날씨 및 표시 자산','공개판 반영 전 최종 인수'],rows,blockers};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const file=process.argv[2];
  if(!file)throw new Error('네 방향 결과 JSON 경로를 넣어 주세요.');
  const result=evaluate(JSON.parse(readFileSync(file,'utf8')));
  console.log(JSON.stringify(result,null,2));
  process.exitCode=result.performancePassed?0:1;
 }catch(e){console.error('검사 파일을 읽을 수 없습니다: '+e.message);process.exitCode=2;}
}
