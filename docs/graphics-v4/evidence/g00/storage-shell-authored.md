# D14 활성 2.5D 창고 외피 — 자산 출처 기록

새 자산은 LifeLens용으로 직접 그린 독립 SVG와 그 무손실 WebP 변환본이다.
기존 창고 SVG/WebP의 형상, 패스, 픽셀, 색상 견본을 원본으로 쓰거나 추출·추적·변형하지 않았다.
외부 이미지, 생성 서비스, 글꼴, 유료 요소, 제3자 자산 또는 별도 라이선스 의존성이 없다.
프로젝트 소유자의 LifeLens 저장소 내 사용을 위한 원본 납품이며, 기존 자산의 권리나 재사용 허용 상태는 변경하지 않는다.

- 원본: `web/public/field/storage-shell-authored.svg`
- 배포용 래스터: `web/public/field/storage-shell-authored.webp`
- 재현: `inkscape storage-shell-authored.svg --export-width=261 --export-height=219 -o shell.png` 후
  `magick -size 512x512 canvas:none shell.png -geometry +119+208 -compose over -composite -define webp:lossless=true storage-shell-authored.webp`.
- 기존 2.5D 창고의 표시 사각형·발 위치 및 클릭 대상과 기존 저장/관찰 계약을 유지한다.
- 외피는 지붕·기둥·바닥 등 구조만 그린다. 반입된 물품을 그리거나 빈 창고 표시로 사용하지 않으며, 실제 재고는 기존 Core·관찰 UI가 계속 표시한다.
