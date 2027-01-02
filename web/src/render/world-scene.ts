import { CameraGroundProjection } from './camera-ground-projection';
import { FootTrafficLayer } from './foot-traffic-layer';
import { SettlementFocusLayer } from './settlement-focus-layer';
import * as THREE from 'three';
import type {
  CivilizationWorldPayload,
  DynamicEnvironment,
  RecentSocialEventsPayload,
  Resident,
  TerrainChunk,
  TerrainWindow,
  WorldObjectsPayload,
} from '../runtime/core-types';
import {
  OBSERVER_CAMERA_CONTRACT,
  WORLD_GRID_CONTRACT,
} from '../runtime/lifelens-contract';
import { AtmosphereLayer } from './atmosphere-layer';
import { AuthoritativeSpatialTargetLayer } from './authoritative-spatial-target-layer';
import { GroundDetailLayer } from './ground-detail-layer';
import { FacilityLayer } from './facility-layer';
import { ResidentLifeEventLayer } from './resident-life-event-layer';
import { HumanTraceLayer } from './human-trace-layer';
import { ResidentWorldLayer } from './resident-world-layer';
import { SocialEventLayer } from './social-event-layer';
import {
  createTerrainElevationSampler,
  createTerrainGeometryBuilder,
} from './terrain-geometry';
import { VegetationLayer } from './vegetation-layer';
import { WaterLayer } from './water-layer';
import { createTerrainSurfaceSignature } from './terrain-surface';
import { terrainDressingSignature } from './terrain-dressing-signature';
import { readWorldVisualStyle } from './world-visual-style';
import { WeatherLayer } from './weather-layer';
import { WildlifeLayer } from './wildlife-layer';

import { NaturalResourceProjectionCache } from './natural-resource-projection';
import { SurfaceConsequenceLayer } from './surface-consequence-layer';
import { FacilityEmissionLayer } from './facility-emission-layer';
import { SurfaceSnowModifier, snowPresentationCoverage, applyGroundWetness } from './environment-surface-presentation';

export interface WorldSceneCameraState {
  centerChunkX: number;
  centerChunkY: number;
  zoom: number;
  angle: number;
  elevation: number;
  panX?: number;
  panZ?: number;
}

interface TerrainMeshEntry {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  key: string;
  signature: string;
}

export class WorldScene {
  private readonly inputProjection = new CameraGroundProjection();
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 5000);

  private readonly visualStyle = readWorldVisualStyle();
  private readonly terrainGroup = new THREE.Group();
  private readonly terrainMeshes = new Map<string, TerrainMeshEntry>();
  private readonly resourceProjectionCache = new NaturalResourceProjectionCache();
  private resourceDressingSignature = '';
  private civilization: CivilizationWorldPayload = { available: false };
  private readonly groundDetailLayer = new GroundDetailLayer();
  private readonly authoritativeSpatialTargetLayer =
    new AuthoritativeSpatialTargetLayer();
  private readonly footTrafficLayer = new FootTrafficLayer();
  private readonly settlementFocusLayer = new SettlementFocusLayer();
  private footTrafficResidents: Resident[] = [];
  private footTrafficTerrain: TerrainWindow | null = null;
  private readonly facilityLayer = new FacilityLayer();
  private readonly lifeEventLayer = new ResidentLifeEventLayer(id => this.residentLayer.socialEventAnchor(id));
  private lifeResidents: Resident[] = [];
  private selectedResidentId: string | null = null;
  private readonly humanTraceLayer = new HumanTraceLayer();
  private readonly waterLayer = new WaterLayer();
  private readonly vegetationLayer = new VegetationLayer();
  private readonly wildlifeLayer = new WildlifeLayer();
  private readonly residentLayer = new ResidentWorldLayer();
  private readonly socialEventLayer = new SocialEventLayer(id => this.residentLayer.socialEventAnchor(id));
  private socialEventCenter: { x: number; y: number } | null = null;
  private readonly weatherLayer = new WeatherLayer();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly foliageLookTarget = new THREE.Vector3();
  private readonly atmosphere: AtmosphereLayer;
  private surfaceWetness01 = 0;
  private snowCoverage = 0;
  private originX = 0;
  private originZ = 0;
  private readonly surfaceSnow = new SurfaceSnowModifier();
  private readonly surfaceConsequenceLayer = new SurfaceConsequenceLayer();
  private readonly facilityEmissionLayer = new FacilityEmissionLayer();
  private cameraInitialized = false;
  private terrainWorldSeed: string | undefined;
  private facilityDressingSignature = '';
  private sampleGroundHeight: (x: number, z: number) => number = () => 0;
  private currentCameraState: WorldSceneCameraState = {
    centerChunkX: 0,
    centerChunkY: 0,
    zoom: OBSERVER_CAMERA_CONTRACT.defaultDesktopZoom,
    angle: OBSERVER_CAMERA_CONTRACT.defaultAngleRadians,
    elevation: OBSERVER_CAMERA_CONTRACT.defaultElevationRadians,
    panX: 0,
    panZ: 0,
  };
  private desiredCameraState: WorldSceneCameraState = {
    ...this.currentCameraState,
  };

  constructor() {
    this.scene.add(this.terrainGroup);
    this.scene.add(this.groundDetailLayer.group);
    this.scene.add(this.authoritativeSpatialTargetLayer.group);
    this.scene.add(this.facilityLayer.group);
    this.scene.add(this.lifeEventLayer.group);
    this.scene.add(this.footTrafficLayer.group);
    this.scene.add(this.settlementFocusLayer.group);
    this.scene.add(this.humanTraceLayer.group);
    this.scene.add(this.waterLayer.group);
    this.scene.add(this.vegetationLayer.group);
    this.scene.add(this.wildlifeLayer.group);
    this.scene.add(this.residentLayer.group);
    this.scene.add(this.socialEventLayer.group);
    this.scene.add(this.weatherLayer.group);
    this.scene.add(this.surfaceConsequenceLayer.group, this.facilityEmissionLayer.group);
    this.atmosphere = new AtmosphereLayer(this.scene);

    this.camera.position.set(0, 160, 180);
    this.camera.lookAt(0, 0, 0);
  }

  resize(width: number, height: number): void {
    this.camera.aspect = Math.max(1, width) / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  setCamera(state: WorldSceneCameraState, immediate = false): void {
    const current = this.currentCameraState;
    const originChanged = current.centerChunkX !== state.centerChunkX
      || current.centerChunkY !== state.centerChunkY;
    if (this.cameraInitialized && originChanged) {
      // Terrain/residents have already moved into the new local origin. Rebase
      // the in-flight camera by the same amount before smoothing its new goal.
      current.panX = (current.panX ?? 0)
        + (current.centerChunkX - state.centerChunkX) * WORLD_GRID_CONTRACT.worldUnitsPerChunk;
      current.panZ = (current.panZ ?? 0)
        + (current.centerChunkY - state.centerChunkY) * WORLD_GRID_CONTRACT.worldUnitsPerChunk;
      current.centerChunkX = state.centerChunkX;
      current.centerChunkY = state.centerChunkY;
    }
    this.desiredCameraState = {
      ...state,
      panX: Number(state.panX) || 0,
      panZ: Number(state.panZ) || 0,
    };

    if (!this.cameraInitialized || immediate) {
      this.currentCameraState = { ...this.desiredCameraState };
      this.cameraInitialized = true;
      this.applyCamera(this.currentCameraState);
    } else if (originChanged) {
      this.applyCamera(current);
    }
  }

  groundPoint(normalizedX: number, normalizedY: number): { x: number; z: number } | null {
    const state = this.currentCameraState;
    const height = this.sampleGroundHeight(state.panX ?? 0, state.panZ ?? 0);
    return this.inputProjection.point(this.camera, normalizedX, normalizedY, height);
  }

  setSimulationMinute(minute: number): void {
    if (this.footTrafficTerrain) this.footTrafficLayer.observe(this.footTrafficResidents, this.footTrafficTerrain, minute);
    this.atmosphere.setSimulationMinute(minute);
    this.waterLayer.setSimulationMinute(minute);
    this.facilityEmissionLayer.setSimulationMinute(minute);
  }

  setSocialEvents(payload: RecentSocialEventsPayload, minute: number): void {
    this.lifeEventLayer.observe(this.lifeResidents, minute);
    this.socialEventLayer.observe(payload, minute);
  }

  resetSocialEvents(): void { this.settlementFocusLayer.reset(); this.selectedResidentId = null; this.socialEventLayer.reset(); this.lifeEventLayer.reset(); this.lifeResidents = []; }

  setEnvironment(environment: DynamicEnvironment | null): void {
    if (environment?.available === false) environment = null;
    this.snowCoverage = snowPresentationCoverage(environment);
    this.facilityEmissionLayer.setEnvironment(environment);
    this.atmosphere.setEnvironment(environment);
    this.weatherLayer.setEnvironment(environment);
    this.waterLayer.setEnvironment(environment);
    this.vegetationLayer.setEnvironment(environment, this.originX, this.originZ);
    this.groundDetailLayer.setEnvironment(environment, this.originX, this.originZ);

    const precipitation = Math.max(
      0,
      Math.min(1, Number(environment?.precipitationIntensity01) || 0),
    );
    const summaryFloor = environment?.summary === 'Storm'
      ? 0.78
      : environment?.summary === 'Rain'
        ? 0.5
        : environment?.summary === 'Snow'
          ? 0.24
          : 0;
    const wetness = Math.max(
      Math.max(
        0,
        Math.min(1, Number(environment?.surfaceWetness01) || 0),
      ),
      precipitation * 0.76,
      summaryFloor,
    );
    this.surfaceWetness01 = Math.max(
      0,
      Math.min(1, wetness),
    );
    this.updateTerrainWeather();
    this.groundDetailLayer.setWetness(this.surfaceWetness01);
    this.footTrafficLayer.setWetness(this.surfaceWetness01);
    this.surfaceConsequenceLayer.setWetness(this.surfaceWetness01, this.snowCoverage);
    this.updateSurfaceSnow();
  }

  setSimulationSpeed(speed: number): void {
    this.residentLayer.setSimulationSpeed(speed);
    this.wildlifeLayer.setSimulationSpeed(speed);
    this.facilityLayer.setSimulationSpeed(speed);
    this.lifeEventLayer.setSimulationSpeed(speed);
    this.footTrafficLayer.setSpeed(speed);
  }

  breakFootTrafficContinuity(): void {
    this.footTrafficLayer.breakContinuity();
    this.socialEventLayer.clearActive();
    this.lifeEventLayer.clearActive();
  }

  rebaseResidentPresentation(): void { this.residentLayer.rebasePresentation(); }

  rebasePresentation(): void {
    // A concealed view has no visual travel history to replay. Place actors
    // at their latest observed Core positions without creating any new move.
    this.rebaseResidentPresentation();
    this.wildlifeLayer.rebasePresentation();
    this.breakFootTrafficContinuity();
  }

  pickResident(normalizedX: number, normalizedY: number): string | null {
    this.pointer.set(normalizedX, normalizedY);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.residentLayer.pickResident(this.raycaster);
  }

  setSelectedResident(residentId: string | null): void {
    this.selectedResidentId = residentId;
    this.residentLayer.setSelectedResident(residentId);
    this.settlementFocusLayer.setSelectedResident(this.lifeResidents.find(entry => entry.id === residentId));
  }

  pickHumanTrace(normalizedX: number, normalizedY: number): string | null {
    this.camera.updateMatrixWorld();
    this.pointer.set(normalizedX, normalizedY);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    this.facilityLayer.group.updateMatrixWorld(true);
    const facility = this.facilityLayer.pickTrace(this.raycaster);
    if (facility) return facility;
    this.humanTraceLayer.group.updateMatrixWorld(true);
    return this.humanTraceLayer.pickTrace(this.raycaster);
  }

  setSelectedHumanTrace(id: string | null): void {
    this.humanTraceLayer.setSelectedTrace(id);
    // Keep a genuine constructed facility's close-up cutaway in sync with
    // the Core trace selected by the observer. No independent UI site state.
    this.facilityLayer.setSelectedTrace(id);
  }

  setSelectedSettlement(id: string | null): void { this.settlementFocusLayer.select(id); }

  pickSettlement(normalizedX: number, normalizedY: number): string | null {
    this.camera.updateMatrixWorld();
    this.pointer.set(normalizedX, normalizedY);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.settlementFocusLayer.pick(this.raycaster);
  }

  setAuthoritativeSpatialTargets(
    civilization: CivilizationWorldPayload,
    worldObjects: WorldObjectsPayload,
    terrain: TerrainWindow,
  ): void {
    this.civilization = civilization;
    this.residentLayer.setCivilization(civilization);
    this.residentLayer.setWorldObjects(worldObjects);
    const resources = this.resourceProjectionCache.get(civilization, terrain);
    if (resources.signature !== this.resourceDressingSignature) {
      this.resourceDressingSignature = resources.signature;
      const dressingSignature = terrainDressingSignature(terrain);
      this.groundDetailLayer.setTerrain(terrain, resources, dressingSignature);
      this.vegetationLayer.setTerrain(terrain, resources, dressingSignature);
    }
    this.facilityLayer.setCivilization(civilization, terrain);
    this.settlementFocusLayer.setTargets(civilization, terrain);
    this.authoritativeSpatialTargetLayer.setTargets(
      civilization,
      worldObjects,
      terrain,
    );
  }

  setResidents(
    residents: Resident[],
    terrain: TerrainWindow,
    centerX: number,
    centerY: number,
    confirmedDeaths: readonly Resident[] = [],
  ): void {
    // Capture the old rendered anchor before updating the live-only layer.
    // Compact Core death receipts must never enter that resident list.
    this.lifeEventLayer.captureDepartures(residents, confirmedDeaths);
    this.lifeResidents = residents;
    this.settlementFocusLayer.setSelectedResident(residents.find(entry => entry.id === this.selectedResidentId));
    if (this.socialEventCenter) {
      this.lifeEventLayer.rebase(
        (this.socialEventCenter.x - centerX) * WORLD_GRID_CONTRACT.worldUnitsPerChunk,
        (this.socialEventCenter.y - centerY) * WORLD_GRID_CONTRACT.worldUnitsPerChunk);
      this.socialEventLayer.rebase(
        (this.socialEventCenter.x - centerX) * WORLD_GRID_CONTRACT.worldUnitsPerChunk,
        (this.socialEventCenter.y - centerY) * WORLD_GRID_CONTRACT.worldUnitsPerChunk,
      );
    }
    this.socialEventCenter = { x: centerX, y: centerY };
    this.footTrafficResidents = residents;
    this.footTrafficTerrain = terrain;
    this.facilityLayer.setResidents(residents);
    this.residentLayer.setResidents(
      residents,
      terrain,
      centerX,
      centerY,
    );
  }

  updateReflections(renderer: THREE.WebGLRenderer): void {
    this.waterLayer.updateReflection(renderer, this.scene, this.camera);
  }

  update(deltaSeconds: number): void {
    const t = 1 - Math.exp(-Math.max(0, deltaSeconds) * 9);
    const current = this.currentCameraState;
    const desired = this.desiredCameraState;

    current.angle += (desired.angle - current.angle) * t;
    current.elevation += (desired.elevation - current.elevation) * t;
    current.zoom += (desired.zoom - current.zoom) * t;
    current.panX = (Number(current.panX) || 0)
      + ((Number(desired.panX) || 0) - (Number(current.panX) || 0)) * t;
    current.panZ = (Number(current.panZ) || 0)
      + ((Number(desired.panZ) || 0) - (Number(current.panZ) || 0)) * t;
    this.applyCamera(current);

    this.residentLayer.update(deltaSeconds, this.camera);
    this.wildlifeLayer.update(deltaSeconds,this.camera);
    this.settlementFocusLayer.update(this.camera, this.selectedResidentId
      ? this.residentLayer.socialEventAnchor(this.selectedResidentId) : null);
    this.facilityLayer.update(deltaSeconds, this.camera);
    this.lifeEventLayer.update(this.camera, deltaSeconds);
    this.socialEventLayer.update(this.camera, this.lifeEventLayer.presentation.majorPairs);
    const selectedAnchor = this.selectedResidentId
      ? this.residentLayer.socialEventAnchor(this.selectedResidentId) : null;
    if (selectedAnchor) {
      this.foliageLookTarget.set(selectedAnchor.x, selectedAnchor.y + .7, selectedAnchor.z);
    } else {
      const panX = Number(current.panX) || 0;
      const panZ = Number(current.panZ) || 0;
      this.foliageLookTarget.set(panX, this.sampleGroundHeight(panX, panZ) + .8, panZ);
    }
    this.vegetationLayer.setObservationFocus(
      this.camera, this.foliageLookTarget, Boolean(selectedAnchor),
      this.residentLayer.observationFocuses(this.camera),
      selectedAnchor ? this.foliageLookTarget : null,
    );
    this.vegetationLayer.update(this.camera);
    this.waterLayer.update(deltaSeconds);
    this.weatherLayer.update(deltaSeconds);
  }

  private facilityTraceSignature(window: TerrainWindow): string {
    return (window.humanTraces?.entries ?? [])
      .filter((trace) => trace.kind === 'Facility')
      .map((trace) => [
        trace.id,
        trace.gridX,
        trace.gridY,
        trace.facilityKind,
      ].join(':'))
      .sort()
      .join('|');
  }

  private applyCamera(state: WorldSceneCameraState): void {
    const distance = OBSERVER_CAMERA_CONTRACT.orbitDistanceWorldUnitsAtZoom1
      / Math.max(OBSERVER_CAMERA_CONTRACT.minZoom, state.zoom);
    const elevation = Math.max(0.12, Math.min(1.35, state.elevation));
    const groundRadius = Math.cos(elevation) * distance;
    const panX = Number(state.panX) || 0;
    const panZ = Number(state.panZ) || 0;
    const focusHeight = this.sampleGroundHeight(panX, panZ);
    const cameraX = Math.cos(state.angle) * groundRadius + panX;
    const cameraZ = Math.sin(state.angle) * groundRadius + panZ;

    this.camera.position.set(
      cameraX,
      Math.max(
        focusHeight + Math.sin(elevation) * distance,
        this.sampleGroundHeight(cameraX, cameraZ) + 1.6,
      ),
      cameraZ,
    );
    this.camera.lookAt(panX, focusHeight, panZ);
    this.weatherLayer.setFocus(panX, panZ);
  }

  setHumanTraces(window: TerrainWindow): void {
    const dressingSignature = terrainDressingSignature(window);
    this.wildlifeLayer.setTerrain(window, dressingSignature);
    const facilitySignature = this.facilityTraceSignature(window);
    this.facilityLayer.setTerrain(window);
    this.humanTraceLayer.setDynamicTraces(window);
    this.surfaceConsequenceLayer.setTerrain(window, dressingSignature);
    this.facilityEmissionLayer.setTerrain(window);

    // Trees/grass/rocks only need an expensive placement rebuild when the
    // actual facility footprint set changes. Ordinary residue/resource-use
    // trace refreshes stay on the lightweight path.
    if (facilitySignature !== this.facilityDressingSignature) {
      this.facilityDressingSignature = facilitySignature;
      this.groundDetailLayer.setTerrain(window, this.resourceProjectionCache.get(this.civilization, window), dressingSignature);
      this.vegetationLayer.setTerrain(window, this.resourceProjectionCache.get(this.civilization, window), dressingSignature);
    }
  }

  setTerrain(window: TerrainWindow): void {
    const dressingSignature = terrainDressingSignature(window);
    this.wildlifeLayer.setTerrain(window, dressingSignature);
    if (
      this.terrainWorldSeed !== undefined
      && window.worldSeed !== undefined
      && this.terrainWorldSeed !== window.worldSeed
    ) {
      this.cameraInitialized = false;
      this.settlementFocusLayer.reset();
      this.selectedResidentId = null;
      this.socialEventLayer.reset();
    }
    this.terrainWorldSeed = window.worldSeed;
    this.originX = (window.centerChunkX + 0.5) * WORLD_GRID_CONTRACT.worldUnitsPerChunk;
    this.originZ = (window.centerChunkY + 0.5) * WORLD_GRID_CONTRACT.worldUnitsPerChunk;
    this.updateSurfaceSnow();
    this.surfaceConsequenceLayer.setTerrain(window, dressingSignature);
    this.facilityEmissionLayer.setTerrain(window);
    const sampleElevation = createTerrainElevationSampler(window);
    const chunkSize = WORLD_GRID_CONTRACT.worldUnitsPerChunk;
    this.sampleGroundHeight = (x, z) => {
      // Terrain meshes are centered on their chunk; grid-cell positions start
      // at its negative edge. Use that same half-chunk offset for the camera.
      const chunkOffsetX = Math.floor(x / chunkSize + 0.5);
      const chunkOffsetY = Math.floor(z / chunkSize + 0.5);
      return sampleElevation(
        window.centerChunkX + chunkOffsetX,
        window.centerChunkY + chunkOffsetY,
        x / chunkSize - chunkOffsetX + 0.5,
        z / chunkSize - chunkOffsetY + 0.5,
      ) * WORLD_GRID_CONTRACT.elevationScale;
    };
    const active = new Set<string>();
    const buildGeometry = createTerrainGeometryBuilder(window, {
      chunkWorldSize: WORLD_GRID_CONTRACT.worldUnitsPerChunk,
      elevationScale: WORLD_GRID_CONTRACT.elevationScale,
      visualStyle: this.visualStyle,
    });
    const terrainSignature = createTerrainSurfaceSignature(window);

    this.waterLayer.setTerrain(window);
    this.facilityDressingSignature = this.facilityTraceSignature(window);
    this.groundDetailLayer.setTerrain(window, this.resourceProjectionCache.get(this.civilization, window), dressingSignature);
    this.facilityLayer.setTerrain(window);
    this.humanTraceLayer.setTerrain(window);
    this.vegetationLayer.setTerrain(window, this.resourceProjectionCache.get(this.civilization, window), dressingSignature);

    for (const chunk of window.chunks) {
      const key = this.chunkKey(chunk);
      const signature = terrainSignature(chunk);
      active.add(key);
      const existing = this.terrainMeshes.get(key);
      if (existing) {
        this.positionTerrainMesh(existing.mesh, chunk, window);
        if (existing.signature !== signature) {
          const previousGeometry = existing.mesh.geometry;
          existing.mesh.geometry = buildGeometry(chunk);
          previousGeometry.dispose();
          this.applyTerrainWeather(existing.mesh.material);
          existing.signature = signature;
        }
        continue;
      }

      const mesh = this.createTerrainMesh(
        chunk,
        window,
        buildGeometry,
      );
      this.terrainMeshes.set(
        key,
        { mesh, key, signature },
      );
      this.terrainGroup.add(mesh);
    }

    for (const [key, entry] of this.terrainMeshes) {
      if (active.has(key)) continue;
      this.terrainGroup.remove(entry.mesh);
      entry.mesh.geometry.dispose();
      entry.mesh.material.dispose();
      this.terrainMeshes.delete(key);
    }
  }

  dispose(): void {
    for (const entry of this.terrainMeshes.values()) {
      entry.mesh.geometry.dispose();
      entry.mesh.material.dispose();
    }
    this.terrainMeshes.clear();
    this.groundDetailLayer.dispose();
    this.authoritativeSpatialTargetLayer.dispose();
    this.facilityLayer.dispose();
    this.lifeEventLayer.dispose();
    this.footTrafficLayer.dispose();
    this.settlementFocusLayer.dispose();
    this.humanTraceLayer.dispose();
    this.waterLayer.dispose();
    this.vegetationLayer.dispose();
    this.wildlifeLayer.dispose();
    this.residentLayer.dispose();
    this.socialEventLayer.dispose();
    this.weatherLayer.dispose();
    this.surfaceConsequenceLayer.dispose();
    this.facilityEmissionLayer.dispose();
    this.atmosphere.dispose();
  }

  private chunkKey(chunk: TerrainChunk): string {
    return `${chunk.x}:${chunk.y}`;
  }

  private createTerrainMesh(
    chunk: TerrainChunk,
    window: TerrainWindow,
    buildGeometry: (chunk: TerrainChunk) => THREE.BufferGeometry,
  ): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
    const geometry = buildGeometry(chunk);

    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0,
      vertexColors: true,
    });
    this.surfaceSnow.install(material);
    this.applyTerrainWeather(material);

    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    this.positionTerrainMesh(mesh, chunk, window);
    return mesh;
  }

  private positionTerrainMesh(
    mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>,
    chunk: TerrainChunk,
    window: TerrainWindow,
  ): void {
    const chunkWorldSize = WORLD_GRID_CONTRACT.worldUnitsPerChunk;
    mesh.position.set(
      (chunk.x - window.centerChunkX) * chunkWorldSize,
      0,
      (chunk.y - window.centerChunkY) * chunkWorldSize,
    );
    mesh.scale.set(1, 1, 1);
  }

  private updateSurfaceSnow(): void {
    this.surfaceSnow.setState({ snow: this.snowCoverage, originX: this.originX, originZ: this.originZ });
    this.groundDetailLayer.setSnowCoverage(this.snowCoverage, this.originX, this.originZ);
    this.facilityLayer.setSurfaceWeather(this.surfaceWetness01, this.snowCoverage, this.originX, this.originZ);
  }

  private updateTerrainWeather(): void {
    for (const entry of this.terrainMeshes.values()) {
      this.applyTerrainWeather(entry.mesh.material);
    }
  }

  private applyTerrainWeather(
    material: THREE.MeshStandardMaterial,
  ): void {
    applyGroundWetness(material, this.surfaceWetness01);
  }

}









