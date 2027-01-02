import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useCanvasCompatibilityProfile } from '../runtime/device-performance';
import { GlobeInput } from '../input/globe-input';
import {
  paintNaturalEarthTexture,
  type EarthLandFeatureCollection,
} from '../earth/natural-earth-land';
import { geoFromGlobeUV, globeSurfaceUnitVector,
  formatPreviewGeoPoint, type EarthPreviewGeoPoint } from '../earth/globe-region-picking';
import type { WorldOverview } from '../runtime/core-types';
import type { CoreEarthScenarioObservation } from '../earth/core-earth-scenario';
import { formatSolarHour, type CoreEarthSolarObservation } from '../earth/core-earth-solar';

export function EarthGlobePreview({
  onClose, onBeginEarthWorld, onEnterLife, earthScenario, earthSolar, world,
}: {
  onClose: () => void;
  onBeginEarthWorld: (position: EarthPreviewGeoPoint) => boolean;
  onEnterLife: () => void;
  earthScenario: CoreEarthScenarioObservation;
  earthSolar: CoreEarthSolarObservation;
  world: WorldOverview;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const zoomRef = useRef<(amount: number) => void>(() => {});
  const enterLifeRef = useRef(onEnterLife);
  enterLifeRef.current = onEnterLife;
  const bindingRef = useRef(earthScenario);
  bindingRef.current = earthScenario;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSlot, setActiveSlot] = useState<'A' | 'B'>('A');
  const [regionScale, setRegionScale] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const activeSlotRef = useRef<'A' | 'B'>('A');
  const [selectedSites, setSelectedSites] = useState<{
    A: EarthPreviewGeoPoint | null;
    B: EarthPreviewGeoPoint | null;
  }>({ A: null, B: null });

  const selectSlot = (slot: 'A' | 'B') => {
    activeSlotRef.current = slot;
    setActiveSlot(slot);
  };

  // Same modal focus contract as the region-map dialog: opening moves focus
  // into the dialog, Tab stays inside it, and closing returns focus to the
  // topbar opener (aria-modal makes the background inert for assistive tech).
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      const active = document.activeElement;
      if (previous?.isConnected && (active === document.body || (active && dialog?.contains(active)))) {
        previous.focus({ preventScroll: true });
      }
    };
  }, []);

  function keepDialogTabFocus(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
    const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled)');
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (event.shiftKey ? active !== first : active !== last) return;
    event.preventDefault();
    (event.shiftKey ? last : first).focus({ preventScroll: true });
  }

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  useEffect(() => {
    let aborted = false;
    let cleanup = () => {};
    const start = async () => {
      if (useCanvasCompatibilityProfile()) {
        throw new Error('호환 모드에서는 3D 지구본을 준비하지 않습니다. 일반 브라우저에서 이용해 주세요.');
      }
      const THREE = await import('three');
      if (aborted) return;
      const response = await fetch(`${import.meta.env.BASE_URL}earth/ne_110m_land.geojson`);
      if (!response.ok) throw new Error('지구 자연지리 자료를 읽지 못했습니다.');
      const land = await response.json() as EarthLandFeatureCollection;
      if (aborted || !holder.current) return;

      const textureCanvas = document.createElement('canvas');
      textureCanvas.width = 1024;
      textureCanvas.height = 512;
      const context = textureCanvas.getContext('2d');
      if (!context) throw new Error('지구본 텍스처를 만들 수 없습니다.');
      paintNaturalEarthTexture(context, land, 1024, 512);

      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-label', '회전 가능한 자연지리 지구본 미리보기');
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.touchAction = 'none';
      const renderer = new THREE.WebGLRenderer({
        canvas, antialias: !window.matchMedia('(pointer: coarse)').matches,
        alpha: false, powerPreference: 'low-power',
      });
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x07111f);
      const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 20);
      camera.position.z = 4.1;
      scene.add(new THREE.HemisphereLight(0xc6eaff, 0x101b25, 2.5));
      const light = new THREE.DirectionalLight(0xffffff, 2.2);
      light.position.set(3, 2, 5);
      scene.add(light);
      const texture = new THREE.CanvasTexture(textureCanvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 2;
      const material = new THREE.MeshStandardMaterial({
        map: texture, roughness: 1, metalness: 0,
      });
      const geometry = new THREE.SphereGeometry(1.35, 64, 40);
      const globe = new THREE.Mesh(geometry, material);
      globe.rotation.y = -0.75;
      globe.rotation.x = 0.1;
      scene.add(globe);
      // Preview pins travel with the globe; they are NOT Core residents.
      const siteMarkerGeometry = new THREE.SphereGeometry(0.037, 14, 10);
      const siteMarkerMaterials = {
        A: new THREE.MeshBasicMaterial({ color: 0xf4ca79, depthTest: false }),
        B: new THREE.MeshBasicMaterial({ color: 0x76d8d0, depthTest: false }),
      };
      const siteMarkers = {
        A: new THREE.Mesh(siteMarkerGeometry, siteMarkerMaterials.A),
        B: new THREE.Mesh(siteMarkerGeometry, siteMarkerMaterials.B),
      };
      siteMarkers.A.visible = false;
      siteMarkers.B.visible = false;
      globe.add(siteMarkers.A, siteMarkers.B);
      const actualMarkerGeometry = new THREE.SphereGeometry(0.055, 14, 10);
      const actualMarkerMaterial = new THREE.MeshBasicMaterial({
        color: 0xffffff, depthTest: true,
      });
      const actualMarker = new THREE.Mesh(
        actualMarkerGeometry, actualMarkerMaterial,
      );
      actualMarker.visible = false;
      globe.add(actualMarker);
      const bound = bindingRef.current;
      if (bound.available === true
          && bound.latitudeDeg !== undefined
          && bound.longitudeDeg !== undefined) {
        // The same spherical equirectangular mapping as SphereGeometry UV.
        const direction = globeSurfaceUnitVector({
          latitudeDeg: bound.latitudeDeg,
          longitudeDeg: bound.longitudeDeg,
        });
        if (direction) {
          actualMarker.position.set(
            direction.x, direction.y, direction.z,
          ).multiplyScalar(1.40);
          actualMarker.visible = true;
          // Reopening the globe after a local visit centers the *actual*
          // Core-authorized region, not the observer-only A/B preview pin.
          // In XYZ Euler order, yaw acts first, then pitch levels the site.
          globe.rotation.y = -Math.atan2(direction.x, direction.z);
          globe.rotation.x = Math.atan2(
            direction.y, Math.hypot(direction.x, direction.z),
          );
        }
      }
      // A faint outer atmosphere is presentation-only.
      const shellGeometry = new THREE.SphereGeometry(1.37, 48, 32);
      const shellMaterial = new THREE.MeshBasicMaterial({
        color: 0x4e83be, transparent: true, opacity: 0.08,
        depthWrite: false, side: THREE.BackSide,
      });
      const shell = new THREE.Mesh(shellGeometry, shellMaterial);
      scene.add(shell);

      const area = holder.current;
      area.appendChild(canvas);
      let frame = 0, lastFrame = -Infinity;
      const frameBudget = window.matchMedia('(pointer: coarse)').matches ? 40 : 24;
      const draw = (time: number) => {
        frame = 0;
        if (aborted || document.hidden) return;
        if (time - lastFrame < frameBudget) { frame = requestAnimationFrame(draw); return; }
        lastFrame = time;
        renderer.render(scene, camera);
      };
      const requestDraw = () => {
        if (!aborted && !document.hidden && !frame) frame = requestAnimationFrame(draw);
      };
      const onVisibility = () => {
        cancelAnimationFrame(frame); frame = 0; lastFrame = -Infinity;
        if (!document.hidden) requestDraw();
      };
      document.addEventListener('visibilitychange', onVisibility);

      const resize = () => {
        const width = Math.max(1, area.clientWidth);
        const height = Math.max(1, area.clientHeight);
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        requestDraw();
      };
      const observer = new ResizeObserver(resize);
      observer.observe(area);
      resize();

      const picker = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      const select = (clientX: number, clientY: number) => {
        const bounds = canvas.getBoundingClientRect();
        if (bounds.width <= 0 || bounds.height <= 0) return;
        pointer.set(
          ((clientX - bounds.left) / bounds.width) * 2 - 1,
          -((clientY - bounds.top) / bounds.height) * 2 + 1,
        );
        globe.updateMatrixWorld(true);
        picker.setFromCamera(pointer, camera);
        const hit = picker.intersectObject(globe, false)[0];
        if (!hit?.uv) return;
        const location = geoFromGlobeUV(hit.uv.x, hit.uv.y);
        if (!location) return;
        const slot = activeSlotRef.current;
        const marker = siteMarkers[slot];
        marker.position.copy(globe.worldToLocal(hit.point.clone()))
          .normalize().multiplyScalar(1.385);
        marker.visible = true;
        setSelectedSites((current) => ({ ...current, [slot]: location }));
        requestDraw();
      };
      const zoom = (change: number) => {
        camera.position.z = THREE.MathUtils.clamp(
          camera.position.z + change, 1.55, 6.5,
        );
        setRegionScale(camera.position.z < 2.8);
        requestDraw();
        // A closer look at an arbitrary selected point must never expose
        // a different Core settlement. Only the Core-bound surface point
        // immediately in front of the camera can hand off to living residents.
        if (camera.position.z > 1.8 || !actualMarker.visible) return;
        globe.updateMatrixWorld(true);
        const centerPicker = new THREE.Raycaster();
        centerPicker.setFromCamera(new THREE.Vector2(0, 0), camera);
        const hit = centerPicker.intersectObject(globe, false)[0];
        if (!hit) return;
        const actual = actualMarker.getWorldPosition(new THREE.Vector3()).normalize();
        if (hit.point.clone().normalize().dot(actual) > 0.992) {
          enterLifeRef.current();
        }
      };
      zoomRef.current = zoom;
      const gestures = new GlobeInput(canvas, {
        rotate(dx, dy) {
          globe.rotation.y += dx * .006;
          globe.rotation.x = THREE.MathUtils.clamp(globe.rotation.x + dy * .004, -Math.PI / 2, Math.PI / 2);
          requestDraw();
        },
        zoom,
        select,
      });
      requestDraw();
      cleanup = () => {
        window.cancelAnimationFrame(frame);
        observer.disconnect();
        gestures.dispose();
        document.removeEventListener('visibilitychange', onVisibility);
        zoomRef.current = () => {};
        actualMarkerGeometry.dispose();
        actualMarkerMaterial.dispose();
        siteMarkerGeometry.dispose();
        siteMarkerMaterials.A.dispose();
        siteMarkerMaterials.B.dispose();
        geometry.dispose();
        material.dispose();
        texture.dispose();
        shellGeometry.dispose();
        shellMaterial.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        canvas.remove();
      };
      if (aborted) cleanup();
      else setLoading(false);
    };
    void start().catch((reason: unknown) => {
      if (!aborted) {
        setLoading(false);
        setError(reason instanceof Error ? reason.message : '지구본을 표시할 수 없습니다.');
      }
    });
    return () => {
      aborted = true;
      cleanup();
    };
  }, []);

  return (
    <div
      className="earth-globe-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section ref={dialogRef} className="earth-globe-dialog" role="dialog" aria-modal="true"
        aria-label="지구 자연지리 관찰 미리보기" onKeyDown={keepDialogTabFocus}>
        <header className="earth-globe-header">
          <div>
            <strong>지구 → 지역 → 주민 생활</strong>
            <span>{regionScale ? '지역 확대' : '행성 관찰'} · Core 연결 지역만 실제 생활 관찰</span>
          </div>
          <button ref={closeRef} type="button" aria-label="지구본 닫기" onClick={onClose}>×</button>
        </header>
        <div className="earth-scale-controls" aria-label="지구 관찰 단계">
          <span>행성</span><span>→</span>
          <b>{regionScale ? '지역 자연지리' : '지역'}</b>
          <span>→</span><span>생활</span>
          <button type="button" onClick={() => zoomRef.current(-0.55)}
            aria-label="지구본 확대">＋</button>
          <button type="button" onClick={() => zoomRef.current(0.55)}
            aria-label="지구본 축소">－</button>
        </div>
        <div ref={holder} className="earth-globe-stage">
          {loading && <span className="earth-globe-message">자연지리 지구본 준비 중…</span>}
          {error && <span className="earth-globe-message" role="alert">{error}</span>}
        </div>
        <div className="earth-globe-footer">
          {earthScenario.available === true &&
           earthScenario.worldSeed === String(world.worldSeed) ? (
            <div className="earth-life-region">
              <strong>● 현재 실제 생활 중인 지역</strong>
              <span>{formatPreviewGeoPoint({
                latitudeDeg: earthScenario.latitudeDeg!,
                longitudeDeg: earthScenario.longitudeDeg!,
              })} · 시드 #{earthScenario.worldSeed}</span>
              {earthSolar.available === true && (
                <div className="earth-solar-observation" aria-label="실제 지구 지역 태양 관찰">
                  <strong>이 지역의 태양</strong>
                  <span>현지 태양시 {formatSolarHour(earthSolar.localSolarHour!)} · {earthSolar.sunlightAboveHorizon ? '해가 떠 있음' : '해가 지평선 아래'}</span>
                  <span>태양 고도 {earthSolar.solarElevationDeg!.toFixed(1)}° · 일조 {earthSolar.daylightHours!.toFixed(1)}시간</span>
                  <small>Core 지구 좌표·시뮬레이션 시간 기준의 천문 관찰값입니다. 지역 실제 날씨에는 아직 적용되지 않았습니다.</small>
                </div>
              )}
              <button type="button" onClick={onEnterLife}>
                이 지역의 주민 생활로 확대
              </button>
              <p>이 위치에 연결된 실제 Core 주민 생활입니다.
                지형과 날씨는 아직 해당 지구 위치에 맞게 생성되지 않았습니다.</p>
            </div>
          ) : (
            <p className="earth-life-unbound">
              현재 세계에는 지구 위치가 지정되지 않았습니다.
              지역을 선택한 뒤 새 지구 연계 생활을 시작해야 지도에서 주민에게 들어갈 수 있습니다.
            </p>
          )}
          <div className="earth-globe-sites" aria-label="지구 지역 후보 좌표 선택">
            {(['A', 'B'] as const).map((slot) => (
              <button key={slot} type="button"
                className={activeSlot === slot ? 'active' : ''}
                aria-pressed={activeSlot === slot}
                onClick={() => selectSlot(slot)}>
                <b>지역 {slot}</b>
                <span>{selectedSites[slot]
                  ? formatPreviewGeoPoint(selectedSites[slot]!)
                  : '좌표 미선택'}</span>
              </button>
            ))}
          </div>
          {selectedSites[activeSlot] && (
            <button className="earth-start-world" type="button"
              onClick={() => {
                setStartError(null);
                if (!onBeginEarthWorld(selectedSites[activeSlot]!)) {
                  setStartError(
                    '월드를 시작하지 못했습니다. 육지 좌표 또는 Core 연결 상태를 확인하세요.',
                  );
                }
              }}>
              선택한 지역 {activeSlot}에서 새로운 4인 생활 시작
            </button>
          )}
          {startError && <p role="alert" className="earth-world-error">{startError}</p>}
          <p>드래그로 지구를 회전하고 터치로 지역을 선택하세요.
            두 손가락 핀치·확대 버튼·휠로 지역에 접근할 수 있습니다.
            실제 Core 거주 지역을 확대할 때만 주민 화면으로 전환됩니다.</p>
          <p><b>A/B 좌표는 선택 후보입니다.</b> '새로운 생활 시작' 버튼을 누르기 전에는
            주민 위치·시드·세계 상태를 변경하지 않습니다.
            현재 신규 Earth 시작은 지역 한 곳의 주민 4명만 지원합니다.</p>
          <p><b>지구 자연지리:</b> 실제 대륙·해안선을 보여줍니다.
            기존 지역의 강·숲·기온·비·해류는 아직 실제 지구 데이터로 조성되지 않았고
            현재 기상 실황도 아닙니다.</p>
          <small>Made with Natural Earth · 1:110m land · Public Domain</small>
        </div>
      </section>
    </div>
  );
}
