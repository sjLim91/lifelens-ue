import csv,json,subprocess,collections,hashlib,re,posixpath
from pathlib import Path
R=Path("repo")
TARGET="a3502819c680de9f8f0943a709bcf232dc860073"
def git(*args):
 return subprocess.check_output(["git","-C",str(R),*args]).decode()
def tree(commit):
 result={}
 for entry in git("ls-tree","-rz",commit).split("\x00"):
  if not entry:continue
  meta,name=entry.split("\t",1)
  _,kind,oid=meta.split()
  if kind=="blob":result[name]=oid
 return result
def sha(content):return hashlib.sha256(content).hexdigest()
def blobsha(content):return hashlib.sha1(b"blob "+str(len(content)).encode()+b"\0"+content).hexdigest()
D="docs/graphics-v4/evidence/g00/"
original=list(csv.DictReader(open("results/g00-baseline.csv")))
old={x["path"]:x for x in original}
actual=tree(TARGET)
assert len(old)==705
assert not (set(old)-set(actual))
assert not git("diff","--name-only","229dc34790e34dc2b65f153fc79b1ceea2ee6f8a",TARGET,"--","web","Tools",".github").strip()
prefixes=(".github/workflows/","Tools/","web/src/","web/tests/","web/public/","web/scripts/")
changed=[p for p,v in old.items() if actual[p]!=v["blob_sha"]]
extra=[p for p in actual if p.startswith(prefixes) and p not in old]
assert len(changed)==39 and len(extra)==52
asset={x["path"]:x for x in csv.DictReader(open(R/D/"CURRENT_FIELD_ASSET_DELTA.csv"))}
route={x["path"]:x for x in json.load(open(R/D/"runtime-routes.json"))["rows"]}
native=json.load(open(R/D/"resident-rig-current-atlas.json"))["files"]
# Each evidence pairing names a precise scope, never a global quality pass.
routes="CURRENT_RUNTIME_ENTRY_ROUTES.md"
renderers="CURRENT_CHANGED_RENDERERS.md"
selection="CURRENT_FOUR_SCREEN_OBSERVER_CONTROLS.md"
lifecycle="CURRENT_REPEAT_MODE_RESIZE.md"
checkpoint="CURRENT_DIRECT_BROWSER_CHECKPOINT.md"
rig="CURRENT_RESIDENT_RIG_ATLAS.md"
canopy="CURRENT_ACTIVE_CANOPY_WINDOW.md"
river="CURRENT_STREAM_STRIP_TRACE.md"
animal="CURRENT_FIELD_WILDLIFE_ANCHORS.md"
deer="CURRENT_NATURAL_DEER_RUN.md"
legacy="CURRENT_WILDLIFE_LOD_AUDIT.md"
qa="CURRENT_WORKFLOW_SCOPE_AUDIT.md"
g02="../g02/acceptance/README.md"
g06="../g06/field-scene-coverage/README.md"
draw="CURRENT_FIELD_DRAW_CADENCE.md"
matrix={
 "App.tsx":("관찰 화면 진입과 보기 전환","화면 버튼·오버레이·도달 범위","네 크기에서 주요 조작","모든 제스처나 이용 경로 아님",selection),
 "browser-cognition-provider.ts":("브라우저 AI 연결; 그래픽 변경 밖","선택형 AI 업무 및 Core 경계","변경 바이트·정적 분류만","AI 작동이나 검증을 이 감사로 주장하지 않음",routes),
 "observer-engine.ts":("Core 접속·화면 그리기·저장 전환","쓰기 탭, 모드, 임의 주소 되감김","앱 안 전환과 실제 저장 검증","브라우저 임의 종료 시 신규 저장 보장 없음",lifecycle+";"+checkpoint+";"+draw),
 "field-asset-atlas.ts":("현장 이미지·동작 선택/로드","빈 이미지나 잘못된 애니메이션 칸","주민 2,144개 분기와 동물 기준점","모든 동물 행동 자연 장면·출처 별도",rig+";"+animal),
 "field-natural-art.ts":("Core 피복을 현장 나무와 지면에 표현","배치 불연속·중복 계산","넓은 실제 고정 장면과 후보 비교","후보 미반영, 장거리 모든 카메라 미확인",canopy),
 "field-observer-renderer.ts":("2.5D 현장 조합과 지표·표식 선택","실제 배치, 가림, 합성 순서","실제 고정 장면과 936개 지표 좌표 비교","모든 동적 표식 상황 미검증",canopy+";"+selection),
 "field-resident-actions.ts":("Core 반영 주민의 자세와 생애 크기 선택","동작 코드와 실제 행동 혼동","기록된 행동과 통제 확인","모든 나이·행동 조합은 자연 검증 아님",g06),
 "field-resident-presentation.ts":("2.5D 주민 자세, 그림, 대체 표현","옷·몸·지면 접촉 및 방향","주민 이미지 경로와 비교 범위","실제 아기 수면 및 밀집 가림 별도",rig+";"+g06),
 "field-river-presentation.ts":("대체 현장 수계 그리기","실제 표시 경로와 대체 경로 혼동","현재 개울 분석·대체 수계 범위","기본 메시 하천 증거와 구분",renderers+";"+river),
 "field-scene-clarity.ts":("시설 그림 선택과 장식 간격, 앞쪽 가림","가짜 시설·주민 가림","관찰 위치 기준 규칙과 통제 장면","다양한 실제 겹침 미확인",renderers+";"+g06),
 "field-settlement-illustration.ts":("관찰 시설 바닥과 표시","실제 없는 시설 단계 표현","그림 위치와 통제 장면","공사 전 과정 자연 증거 별도",renderers+";"+g06),
 "field-terrain-compositor.ts":("높이 메시, 수역, 선택, 캐시","공유 경계, 물 범위, 좌표 어긋남","실제 높이와 지표 선택 비교","모든 수계·기기 조합 아님",g02+";"+canopy),
 "resident-authored-garment.ts":("3D 주민 관찰 의상 연결 또는 제거","없는 복장을 새로 그릴 위험","3D 의상 연결 소스/통제 근거","전 연령·자세·기기 미검증",renderers),
 "resident-basic-clothing.ts":("3D 주민 기본 옷과 재질","신체에 맞지 않는 재질·붙이는 위치","모션·재질 통제 근거","실기기나 셰이더 모든 분기 미검증",renderers),
 "resident-procedural-motion.ts":("3D 월드의 주민 동작 표시","보행과 몸 접촉","통제와 일부 실제 보행 확인","모든 나이·자세·경사 미검증",renderers+";"+g06),
 "resident-sleep-motion.ts":("3D 수면 표시 및 대체 동작","침대·몸·지면 접촉","통제 수면 접촉과 실제 일부 확인","생애 단계 모든 조합과 자연 발생 아님",renderers+";"+g06),
 "resident-world-layer.ts":("3D 주민·소품과 현행 관찰 연결","2.5D와 다른 지형·의상 경로","3D 코드와 통제된 관찰 근거","여러 인구 장기 실행·기기 미검증",renderers),
 "core-types.ts":("Core 응답 타입 계약","타입 연결을 실행 경로로 오인","값 실행 경로와 분리","타입이 실제 상태 전달을 보증하지 않음",routes),
 "observer-actions.ts":("관찰 버튼과 런타임 명령 주입","저장 완료 전 보기 이동","현장↔지역 실제 입력과 저장 유지","직접 이동·다중 브라우저 예외 별도",selection+";"+checkpoint),
 "observer-readout.tsx":("관찰 화면 읽기 전용 값 표시","표시값 혼동, 겹침","주요 화면 제어·상태 표시","모든 상태 문장/수치 미확인",selection+";"+routes),
 "observer-shell.css":("현장과 반응형 메뉴 배치","버튼 가림과 짧은 화면","화면 네 크기로 260점 확인","모든 패널·시스템 글자 확대 미확인",selection),
 "resident-experiences.ts":("관찰된 주민 기억과 활동의 화면 분류","Core 행동/관찰 문구 혼동","사용 경로와 테스트 정의","모든 자연 장면을 확인한 것은 아님",routes+";"+g06),
 "resident-status.ts":("실제 주민 상태의 한국어 표시","이름·행동·대상 문구 불일치","화면 상태와 일부 주민 행동 확인","전체 문자열 전수 아님",routes+";"+g06),
 "field-rig-actions.ts":("현장 행동과 이미지 동작 연결","먹기·마시기 공유 등 자세 오해","실제 Canvas 선택 2,144회 일부","자연 발생이나 발 접촉 검증 아님",rig),
 "field-surface-mesh.mjs":("G01 비교 스크립트가 가져오는 지형 실험","현재 제품 지형과 혼동","docs 그래픽의 compare.mjs 정적 import","제품·web tests·Tools·CI의 문자 참조 없음", "../g01/compare.mjs;"+g02),
 "field-wildlife-motion.ts":("관찰된 야생동물 동작 표시","다른 종·방향·활동으로 표시할 위험","방향·이미지 칸과 사슴 자연 동작 두 장면","전 종·전 자세의 실제 브라우저 확인 아님",animal+";"+deer),
 "resident-fiber-cloth.ts":("3D 기본 옷 셰이더","재질과 실제 피부 연결","기본 옷 경로·통제 계약","실기기 GPU와 여러 자세 미확인",renderers),
 "resident-worn-garment.ts":("기존 착용 여부를 2.5D와 3D에서 판단","없는 옷의 시각 생성","주민 이미지와 3D 의상 연결","Core 아이템 지급·장착을 시험한 것이 아님",rig+";"+renderers),
}
direct={
 ".github/workflows/field-visual-qa.yml":("CI 현장 시각 회귀","실제 기본 렌더러, 화면 크기","PR #1117 Field Visual QA 성공","모든 실제 장면을 커버하지 않음",qa),
 ".github/workflows/g00-field-lifecycle.yml":("CI 현장 수명주기","모드 이동·중복 저장·메모리","12 크기와 8 앱 전환 결과","브라우저 전체 메모리 보장 아님",lifecycle),
 ".github/workflows/graphics-v4-g00-browser.yml":("CI 실제 Core 10분·WebGL 저장 검사","장시간 결과의 보존","605초 완료·실제 Canvas/콜백 구분","임의 종료에서 최신 저장은 보장되지 않음","CURRENT_BROWSER_2026-12-03.md"),
 "Tools/g00_seed_checkpoint.mjs":("실제 Core 시드 테스트 저장 생성","개인 월드 대신 통제 저장 사용","기록된 10분 실행의 고정 시드 준비","개인 저장 및 Core 규칙 변경 금지","CURRENT_BROWSER_2026-12-03.md"),
 "Tools/probe_lifelens_field_browser.mjs":("실제 현장 브라우저 관찰 스모크","불러오기·스크린·동작 모두 혼동","현장 시각 CI와 별도 실제 Canvas 확인","기본 화면 검사가 모든 장면을 대신하지 않음",qa+";"+selection),
 "web/public/vendor/wildlife/CREDITS.html":("제품 3D 야생동물 출처 HTML","현재 사용 조건과 가공 이미지 권리를 혼동","기존 영수증과 15개 모델 감사 연결","새 2.5D 사용권을 부여하지 않음",legacy),
 "web/public/vendor/wildlife/CREDITS.md":("3D 야생동물 출처와 이용 조건","라이선스 및 변경 고지 보존","기존 영수증과 15개 모델 감사 연결","새 2.5D 사용권을 부여하지 않음",legacy),
}
testnotes={
 "cognitive-agent/run.mjs":("AI 개발용 검사; 그래픽 범위 밖","Core 상태 불변성"),
 "input/browser-review.cjs":("입력 브라우저 QA","입력·조작 경로 확인"),
 "native-resident/fixture.html":("3D 주민 통제 장면","통제와 실제 플레이를 구분"),
 "presentation/field-clarity-f1b-checks.mjs":("현장 가독성 QA","장식 간격·가림"),
 "presentation/field-f2e-clarity-checks.mjs":("현장 수계와 가독성 QA","나무·하천 가림"),
 "presentation/field-observer-f0-f1-checks.mjs":("현장 기본 계약 QA","그리기·좌표·동물 초기화"),
 "presentation/field-reference-f2d-checks.mjs":("그래픽 방향 회귀 QA","조합과 표면 장면"),
 "presentation/field-resident-f2b-checks.mjs":("주민 작업 표시 QA","수면/채집 이미지를 확인"),
 "presentation/field-visual-rebuild-v3-checks.mjs":("V3 현장 화상 회귀 QA","시설과 지형 고정 장면"),
 "resident-experiences/run.mjs":("주민 관찰 경험 분류 QA","문구와 인과 연결"),
 "runtime-resilience/paused-world.mjs":("일시 정지 QA","시간과 표시 혼동 방지"),
 "runtime-resilience/world-lifecycle.mjs":("월드 수명주기 QA","저장·탭 해제"),
 "native-wildlife-observer/field-atlas.html":("동물 표시 통제 화면","통제 장면이 실제 개체 전수가 아님"),
 "native-wildlife-observer/field-atlas.mjs":("동물 아틀라스 통제 검사","아틀라스 선택이 자연 동작 전수 아님"),
}
def get_bytes(p):return subprocess.check_output(["git","-C",str(R),"show",f"{TARGET}:{p}"])
oper=[]
for path in changed+extra:
 content=get_bytes(path)
 oid=actual[path]; assert blobsha(content)==oid,path
 base=old.get(path,{})
 desc=direct.get(path) or matrix.get(Path(path).name)
 assetInfo=asset.get(path)
 if assetInfo:
  assert sha(content)==assetInfo["sha256"]
  iswild=assetInfo["family"]=="wildlife" or Path(path).name.startswith("wildlife-")
  if not iswild:assert sha(content)==native[Path(path).name]["sha256"]
  desc=("현장 이미지 읽기와 Canvas 선택","제작·재사용 권리와 현재 로딩은 별개",
   "현행 SHA-256·전체 치수·투명도, "+("동물 칸 1,184개/사슴 두 실제 재생" if iswild else "주민 칸 2,016개/브라우저 2,144 요청"),
   "출처·재사용 조건 인수 전 새 V4 사용 금지", "CURRENT_FIELD_ASSET_DELTA.csv;"+(animal+";"+deer if iswild else rig))
 if desc is None and path.startswith("web/tests/"):
  name=path.removeprefix("web/tests/")
  assert name in testnotes,path
  info=testnotes[name]
  ref=(lifecycle if name.startswith("runtime-resilience/") else animal if name.startswith("native-wildlife") else "CURRENT_MAIN_AUDIT_DELTA.md")
  desc=(info[0],info[1],"테스트 정의와 소스가 있음","경로 존재는 전체 실행·통과 아님",ref)
 assert desc is not None,path
 role,risk,coverage,remaining,evidence=desc
 for e in evidence.split(";"):
  assert posixpath.normpath(D+e) in actual,(path,e)
 curr=route.get(path,{})
 chain=" → ".join([x["from"] for x in curr.get("route",[])]+[path]) if curr.get("route") else ""
 stat=curr.get("runtimeGraph","")
 if path=="web/src/render/field-surface-mesh.mjs":stat="제품 미연결; G01 비교 스크립트만"
 if path.startswith("web/tests/"):stat="검사 전용"
 if assetInfo:stat="현장 이미지 로더 대상; 출처 인수 아님"
 if path.startswith(".github/workflows/"):stat="GitHub Actions 구성과 보존 기록"
 if path.startswith("Tools/"):stat="검증용 도구"
 if path.startswith("web/public/vendor/"):stat="3D 자산 출처표"
 if stat=="reachable":stat="제품 값 가져오기 경로 있음"
 if stat.startswith("no-"):stat="제품 값 경로 미확인"
 if not stat:
  if path.startswith("web/src/render/"):stat="렌더러별 연결 근거 대조"
  else:stat="현재 정적 진입 표 범위 밖; 역할·근거 별도"

 use="기존 배포 유지·신규 V4 재사용 대기" if assetInfo else ("제품 미연결 실험 보존" if path.endswith("field-surface-mesh.mjs") else ("그래픽 변경 대상에서 제외" if "cognitive" in path or "cognition/" in path else "유지; 링크의 검사 범위만 인정"))
 oper.append({"경로":path,"감사범위":"기준 변경" if base else "기준 목록 외 현행 운영 경로","기준 Git blob":base.get("blob_sha",""),"현행 Git blob":oid,"바이트":len(content),"사용 역할":role,"정적 연결":stat,"정적 진입 경로":chain,"명시적 테스트 참조":";".join(curr.get("literalTestReferences",[])),"확인한 범위":coverage,"위험":risk,"판정":use,"남은 범위":remaining,"근거":evidence})
assert len(oper)==91 and len({o["경로"] for o in oper})==91
with open("results/G00_CURRENT_OPERATIONAL_CROSSWALK.csv","w",newline="") as f:
 writer=csv.DictWriter(f,fieldnames=oper[0].keys(),lineterminator="\n")
 writer.writeheader();writer.writerows(oper)
print(json.dumps({"본경로수":len(oper),"기준변경":len(changed),"기준외":len(extra),"자산기록과같은바이트":sum(x["경로"] in asset for x in oper),"테스트등록":sum(x["경로"].startswith("web/tests/") for x in oper),"미확인표시":sum(bool(x["남은 범위"]) for x in oper)},ensure_ascii=False))
