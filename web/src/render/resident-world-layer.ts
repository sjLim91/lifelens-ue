import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type {
  Resident,
  CivilizationWorldPayload,
  ResidentPresentationDirective,
  TerrainWindow,
  WorldObjectsPayload,
} from '../runtime/core-types';
import {
  RESIDENT_PRESENTATION_CONTRACT,
  RESIDENT_VISUAL_SPEED_WORLD_UNITS_PER_SECOND_AT_1X,
  SIMULATION_TIME_CONTRACT,
  WORLD_GRID_CONTRACT,
  normalizeSimulationSpeed,
  residentPresentationMotionTimeScale,
} from '../runtime/lifelens-contract';
import type { SimulationSpeed } from '../runtime/lifelens-contract';
import { createTerrainElevationSampler } from './terrain-geometry';
import {
  applyResidentMaterialVariant,
  createResidentAppearanceProfile,
} from './resident-appearance';
import { syncResidentAuthoredHair, syncResidentAuthoredFace, setResidentFaceDetailVisibility } from './resident-authored-appearance';
import { syncResidentAuthoredGarment } from './resident-authored-garment';
import { setResidentSkinMaterialQuality } from './resident-surface-material';
import { syncResidentAnatomicalBody } from './resident-anatomical-body';
import { loadNativeResidentTemplates, nativeResidentTemplatesReady, setNativeResidentLOD } from './resident-native-body';
import { ResidentInventoryProps, ResidentPropResources } from './resident-props';
import { ResidentProductionTargets, residentLocalCraft } from './resident-production-context';
import { residentPortableRepair } from './resident-portable-repair';
import { residentHuntPrey } from './resident-hunt-presentation';
import { residentActionCue } from './resident-action-context';
import {
  residentSleepPostureActive,
  resolveResidentSemanticMotion,
  type ResidentSemanticMotion,
} from './resident-semantic-motion';
import {
  residentSocialCuePairs,
  type ResidentSocialCueKind,
} from './resident-social-cues';
import { createResidentMotionLibrary, residentGestureRate } from './resident-motion-library';
import { calibrateResidentSleep, residentSleepFallbackClip, residentStandingFallbackClip, ResidentSleepMotion, type ResidentSleepCalibration } from './resident-sleep-motion';
import { residentToWorldPosition } from './resident-world-coordinates';
import type { SocialEventAnchor } from './social-event-presentation';
import { deriveResidentLifeVisualState, parentingPresentationPair } from './resident-life-presentation';
import { ResidentLifeShape } from './resident-life-shape';
import { WORLD_PRESENTATION } from './world-presentation-config';

import { createResidentAuthoredMotions } from './resident-authored-motion';
import { ResidentGroundSurface } from './resident-grounding';
import { ResidentProceduralMotion } from './resident-procedural-motion';
import { ResidentPhysicalTargets } from './resident-interaction-context';
import { boundedVisualWorkReach } from './resident-work-reach';

const BASE_MODEL_COMMIT = 'ddd5fc34a445bcded3cf9836607aaeebc19a5c78';
const BASE_MODEL_URL =
  `https://raw.githubusercontent.com/programasweights/avatar/${BASE_MODEL_COMMIT}/public/assets/character.glb`;

const ANIMATION_COMMIT = 'aa02a4e6d8337a0604d2da131bcbbeb1f01badf0';
const ANIMATION_URL =
  `https://raw.githubusercontent.com/Seyamalam/blood-league-kickoff/${ANIMATION_COMMIT}/public/assets/vendor/quaternius/universal-animation-library.glb`;

// Quaternius Universal Animation Library 2 Standard, CC0 1.0.
// Official source: https://quaternius.com/packs/universalanimationlibrary2.html
// Pinned public mirror commit contains only the CC0 animation GLB we consume;
// unrelated avatar meshes in that repository are never requested.
const ANIMATION2_COMMIT = '84fd636910bf713099010efbab7f3c84550f4bcb';
const ANIMATION2_URL =
  `https://raw.githubusercontent.com/richardanaya/metaverse-avatar/${ANIMATION2_COMMIT}/anims/UAL2_Standard.glb`;

type MotionName = ResidentSemanticMotion;

interface ResidentActionCueSprite {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
  text: string;
}

interface ResidentSocialConnector {
  line: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  sourceId: string;
  targetId: string;
  kind: ResidentSocialCueKind;
}

interface ResidentActor {
  root: THREE.Group;
  visual: THREE.Group;
  model: THREE.Group;
  appearanceFacts: Resident;
  appearanceSignature: string;
  lifeShape: ResidentLifeShape;
  procedural: ResidentProceduralMotion;
  motionFacts: Resident;
  animationElapsed: number;
  lifeStageVisual: string;
  parentingTargetId: string;
  inventoryProps: ResidentInventoryProps;
  mixer: THREE.AnimationMixer;
  actions: Map<MotionName, THREE.AnimationAction>;
  uniqueActions: THREE.AnimationAction[];
  sleepMotion: ResidentSleepMotion;
  active: MotionName | '';
  activityLabel: string;
  activityTargetId: string;
  presentation: ResidentPresentationDirective | null;
  actionCue: ResidentActionCueSprite | null;
  current: THREE.Vector3;
  target: THREE.Vector3;
  targetYaw: number;
  targetTravelSpeedWorldUnitsPerSecond: number;
  smoothedTravelSpeedWorldUnitsPerSecond: number;
  displayedTravelSpeedWorldUnitsPerSecond: number;
  walkGraceRemainingSeconds: number;
  gaitRateBias: number;
  sleepSupportHeightWorldUnits: number;
  initialized: boolean;
}

function createActionCueSprite(): ResidentActionCueSprite | null {
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 144;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    opacity: 0.96,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(2.4, 0.45, 1);
  sprite.renderOrder = 8;
  sprite.visible = false;

  return {
    sprite,
    texture,
    canvas,
    text: '',
  };
}

function paintActionCue(
  cue: ResidentActionCueSprite,
  text: string,
  phase: ResidentPresentationDirective['phase'],
): void {
  if (cue.text === text) return;
  cue.text = text;

  const context = cue.canvas.getContext('2d');
  if (!context) return;

  context.clearRect(0, 0, cue.canvas.width, cue.canvas.height);
  context.fillStyle = 'rgba(8, 15, 11, 0.84)';
  context.fillRect(4, 8, cue.canvas.width - 8, cue.canvas.height - 16);

  context.strokeStyle = phase === 'Moving'
    ? 'rgba(150, 190, 169, 0.72)'
    : 'rgba(222, 201, 143, 0.76)';
  context.lineWidth = 3;
  context.strokeRect(5.5, 9.5, cue.canvas.width - 11, cue.canvas.height - 19);

  const safeText = text.length > 28
    ? `${text.slice(0, 27)}…`
    : text;
  let fontSize = 42;
  context.font = `600 ${fontSize}px system-ui, sans-serif`;
  while (
    fontSize > 29
    && context.measureText(safeText).width > cue.canvas.width - 38
  ) {
    fontSize -= 1;
    context.font = `600 ${fontSize}px system-ui, sans-serif`;
  }

  context.fillStyle = '#f0f5ef';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(
    safeText,
    cue.canvas.width * 0.5,
    cue.canvas.height * 0.5,
  );
  cue.texture.needsUpdate = true;
}

export class ResidentWorldLayer {
  readonly group = new THREE.Group();

  private readonly loader = new GLTFLoader();
  private readonly actors = new Map<string, ResidentActor>();
  private readonly eventResidentIds = new Set<string>();
  private readonly socialConnectors =
    new Map<string, ResidentSocialConnector>();
  private readonly selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.84, 36),
    new THREE.MeshBasicMaterial({
      color: 0xdde9c8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  private selectedResidentId: string | null = null;
  private template: THREE.Group | null = null;
  private motionClips = new Map<MotionName, THREE.AnimationClip>();
  private sleepClip: THREE.AnimationClip | null = null;
  private sleepCalibration: ResidentSleepCalibration | null = null;
  private readonly movementDelta = new THREE.Vector3();
  private disposed = false;
  private readonly propResources = new ResidentPropResources();
  private readonly productionTargets = new ResidentProductionTargets();
  private readonly interactionSites = new Map<string, { gridX: number; gridY: number }>();
  private readonly ground = new ResidentGroundSurface();
  private readonly physicalTargets = new ResidentPhysicalTargets();
  private readonly cameraPosition = new THREE.Vector3();
  private readonly handTarget = new THREE.Vector3();
  private readonly workGazeTarget = new THREE.Vector3();
  private readonly reachShoulder = new THREE.Vector3();
  private readonly gazeTarget = new THREE.Vector3();
  private readonly frustum = new THREE.Frustum();
  private readonly viewProjection = new THREE.Matrix4();
  private readonly actorSphere = new THREE.Sphere();
  private ready = false;
  private pendingResidents: Resident[] = [];
  private pendingTerrain: TerrainWindow | null = null;
  private pendingCenterX = 0;
  private pendingCenterY = 0;
  private simulationSpeed: SimulationSpeed =
    SIMULATION_TIME_CONTRACT.defaultSpeed;

  constructor() {
    this.selectionRing.rotation.x = -Math.PI * 0.5;
    this.selectionRing.visible = false;
    this.selectionRing.renderOrder = 4;
    this.group.add(this.selectionRing);
    void this.loadAssets();
  }

  setResidents(
    residents: Resident[],
    terrain: TerrainWindow,
    centerX: number,
    centerY: number,
  ): void {
    const previousCenterX = this.pendingCenterX;
    const previousCenterY = this.pendingCenterY;
    const centerChanged = this.pendingTerrain !== null
      && (
        previousCenterX !== centerX
        || previousCenterY !== centerY
      );

    if (centerChanged) {
      const offsetX = (previousCenterX - centerX) * WORLD_GRID_CONTRACT.worldUnitsPerChunk;
      const offsetZ = (previousCenterY - centerY) * WORLD_GRID_CONTRACT.worldUnitsPerChunk;

      for (const actor of this.actors.values()) {
        if (!actor.initialized) continue;
        actor.procedural.resetFootPlants();
        actor.current.x += offsetX;
        actor.current.z += offsetZ;
        actor.target.x += offsetX;
        actor.target.z += offsetZ;
        actor.root.position.copy(actor.current);
      }
    }

    this.pendingResidents = residents;
    const lifeResidentsById = new Map(residents.map(r => [r.id, r]));
    this.eventResidentIds.clear();
    for (const resident of residents) {
      if (resident.alive !== false && resident.hasPosition
        && Number.isFinite(resident.gridX) && Number.isFinite(resident.gridY)) {
        this.eventResidentIds.add(resident.id);
      }
    }
    this.pendingTerrain = terrain;
    this.ground.setTerrain(terrain, centerX, centerY);
    this.physicalTargets.setTerrain(terrain);
    this.pendingCenterX = centerX;
    this.pendingCenterY = centerY;

    if (!this.ready || !this.template) return;

    const sampleElevation = createTerrainElevationSampler(terrain);
    for (const actor of this.actors.values()) {
      actor.root.visible = false;
      if (actor.actionCue) actor.actionCue.sprite.visible = false;
    }

    for (const resident of residents) {
      if (
        resident.alive === false
        || !resident.hasPosition
        || resident.gridX === undefined
        || resident.gridY === undefined
        || !Number.isFinite(resident.gridX)
        || !Number.isFinite(resident.gridY)
      ) {
        continue;
      }

      const gridCellsPerChunk = WORLD_GRID_CONTRACT.gridCellsPerChunk;
      const chunkX = Math.floor(resident.gridX / gridCellsPerChunk);
      const chunkY = Math.floor(resident.gridY / gridCellsPerChunk);
      const localX = (
        resident.gridX - (chunkX * gridCellsPerChunk)
      ) / gridCellsPerChunk;
      const localY = (
        resident.gridY - (chunkY * gridCellsPerChunk)
      ) / gridCellsPerChunk;
      const elevation = sampleElevation(
        chunkX,
        chunkY,
        localX,
        localY,
      );
      const position = residentToWorldPosition(
        resident,
        centerX,
        centerY,
        elevation,
      );
      if (!position) continue;

      const actor = this.ensureActor(resident);
      const parenting = parentingPresentationPair(resident, lifeResidentsById);
      actor.parentingTargetId = parenting?.interacting ? parenting.targetId : '';
      const next = new THREE.Vector3(
        position.x,
        position.y,
        position.z,
      );

      if (actor.initialized) {
        const targetDelta = next.clone().sub(actor.target);
        const targetChanged = targetDelta.lengthSq()
          > (
            RESIDENT_PRESENTATION_CONTRACT.movementEpsilonWorldUnits
            ** 2
          );

        if (targetChanged) {
          const travelDelta = next.clone().sub(actor.current);
          const travelDistance = travelDelta.length();

          if (
            travelDistance
            > RESIDENT_PRESENTATION_CONTRACT.movementEpsilonWorldUnits
          ) {
            actor.targetYaw =
              Math.atan2(travelDelta.x, travelDelta.z)
              + RESIDENT_PRESENTATION_CONTRACT.modelForwardYawOffsetRadians;

            const effectiveSpeed = Math.max(
              SIMULATION_TIME_CONTRACT.defaultSpeed,
              this.simulationSpeed,
            );
            const locomotionBudget =
              RESIDENT_VISUAL_SPEED_WORLD_UNITS_PER_SECOND_AT_1X
              * effectiveSpeed;
            const presentationSeconds =
              RESIDENT_PRESENTATION_CONTRACT.movementSampleSeconds
              + RESIDENT_PRESENTATION_CONTRACT.targetArrivalPaddingSeconds;

            actor.targetTravelSpeedWorldUnitsPerSecond = Math.min(
              locomotionBudget,
              travelDistance / Math.max(0.001, presentationSeconds) * effectiveSpeed,
            );
            actor.targetTravelSpeedWorldUnitsPerSecond /= effectiveSpeed;
            // A new Core coordinate is a target, not proof that the feet
            // have already advanced. Walking grace begins on actual motion.
          }
        }
      }

      actor.activityLabel = resident.activityLabel ?? 'Idle';
      actor.activityTargetId = resident.activityTargetId ?? '';
      actor.presentation = resident.presentation ?? null;
      actor.motionFacts = resident;
      actor.procedural.setFacts(resident);
      actor.sleepSupportHeightWorldUnits =
        this.sleepSupportHeightWorldUnits(
          actor,
          resident,
          terrain,
          sampleElevation,
          next,
          centerX,
          centerY,
        );
      const visualDx = next.x - actor.current.x;
      const visualDz = next.z - actor.current.z;
      const visuallyMovingToAuthoritativePosition =
        actor.initialized
        && (
          (visualDx * visualDx) + (visualDz * visualDz)
          > RESIDENT_PRESENTATION_CONTRACT.movementEpsilonWorldUnits ** 2
        );
      this.updateActionCue(
        actor,
        resident,
        residents,
        visuallyMovingToAuthoritativePosition,
      );
      actor.target.copy(next);

      if (!actor.initialized) {
        actor.current.copy(next);
        actor.root.position.copy(next);
        actor.targetYaw = actor.root.rotation.y;
        actor.targetTravelSpeedWorldUnitsPerSecond = 0;
        actor.smoothedTravelSpeedWorldUnitsPerSecond = 0;
        actor.walkGraceRemainingSeconds = 0;
        actor.initialized = true;
      }

      actor.root.visible = true;
    }

    // Keep a small re-entry cache, not an unbounded skeleton for every resident
    // ever seen while panning or across generations.
    const inactive = [...this.actors.entries()].filter(([, actor]) => !actor.root.visible);
    for (const [id, actor] of inactive.slice(0, Math.max(0, inactive.length - 32))) this.releaseActor(id, actor);
    this.syncSocialConnectors(residents);
  }

  rebasePresentation(): void {
    for (const actor of this.actors.values()) {
      actor.procedural.resetFootPlants();
      actor.current.copy(actor.target);
      actor.root.position.copy(actor.target);
      actor.targetTravelSpeedWorldUnitsPerSecond = 0;
      actor.smoothedTravelSpeedWorldUnitsPerSecond = 0;
      actor.displayedTravelSpeedWorldUnitsPerSecond = 0;
      actor.walkGraceRemainingSeconds = 0;
    }
  }

  setWorldObjects(objects: WorldObjectsPayload): void { this.physicalTargets.setObjects(objects); }

  setCivilization(civilization: CivilizationWorldPayload): void {
    this.productionTargets.setSnapshot(civilization);
    this.interactionSites.clear();
    if (!civilization.available) return;
    for (const resource of civilization.resources ?? []) this.interactionSites.set(`resource:${resource.id}`, resource);
    for (const facility of civilization.facilities ?? []) this.interactionSites.set(`facility:${facility.id}`, facility);
    for (const storage of civilization.storages ?? []) this.interactionSites.set(`storage:${storage.id}`, storage);
  }

  private cargoTargetVerified(p: ResidentPresentationDirective | null | undefined): boolean {
    return p?.kind !== 'Civilization'
      || residentLocalCraft(p)
      || this.productionTargets.resolve(p) !== null;
  }

  // Read the current interpolated actor position, never its future Core target.
  // Return a copy so presentation snapshots cannot mutate resident movement.
  socialEventAnchor(id: string): SocialEventAnchor | null {
    const actor = this.actors.get(id);
    if (!this.eventResidentIds.has(id) || !actor?.initialized || !actor.root.visible) return null;
    return { x: actor.current.x, y: actor.current.y, z: actor.current.z };
  }

  setSimulationSpeed(speed: number): void {
    this.simulationSpeed = normalizeSimulationSpeed(speed);
  }

  setSelectedResident(residentId: string | null): void {
    this.selectedResidentId = residentId;
    // A clear world is the default. The sole action caption belongs to the
    // selected resident, never to every visible pedestrian.
    for (const actor of this.actors.values())
      if (actor.actionCue) actor.actionCue.sprite.visible = false;
    if (residentId) {
      const actor = this.actors.get(residentId);
      if (actor?.root.visible)
        this.updateActionCue(actor, actor.motionFacts, this.pendingResidents, false);
    }
    this.updateSelectionRing();
  }

  observationFocuses(camera: THREE.Camera): THREE.Vector3[] {
    camera.getWorldPosition(this.cameraPosition);
    return [...this.actors.values()]
      .filter(actor => actor.initialized && actor.root.visible
        && actor.current.distanceToSquared(this.cameraPosition) < 50 * 50)
      .sort((a, b) => a.current.distanceToSquared(this.cameraPosition)
        - b.current.distanceToSquared(this.cameraPosition))
      .slice(0, 4)
      .map(actor => actor.current.clone().add(new THREE.Vector3(0, actor.root.scale.y * .55, 0)));
  }

  pickResident(raycaster: THREE.Raycaster): string | null {
    const roots = [...this.actors.values()]
      .filter((actor) => actor.root.visible)
      .map((actor) => actor.root);
    const intersections = raycaster.intersectObjects(roots, true);

    for (const intersection of intersections) {
      // Three's raycaster also intersects hidden donor meshes and descendants
      // of invisible groups. They are not a visible surface to select.
      const material = (intersection.object as THREE.Mesh).material;
      const hitMaterial = Array.isArray(material)
        ? material[intersection.face?.materialIndex ?? -1] : material;
      if (hitMaterial?.visible === false) continue;

      let current: THREE.Object3D | null = intersection.object;
      let residentId: string | null = null;
      let visible = true;
      while (current && current !== this.group) {
        if (!current.visible) { visible = false; break; }
        if (residentId === null && typeof current.userData.residentId === 'string') {
          residentId = current.userData.residentId;
        }
        current = current.parent;
      }
      if (visible && residentId !== null) return residentId;
    }

    // A small bounded world-space touch radius for children; actual mesh hits
    // retain priority. Never make a large invisible collider over neighbours.
    let best: { id: string; distance: number } | undefined;
    for (const [id, actor] of this.actors) {
      if (!actor.root.visible || !['Baby','Toddler','Child'].includes(actor.lifeStageVisual)) continue;
      const center = actor.current.clone();center.y += actor.root.scale.y * 0.45;
      const distance = raycaster.ray.distanceSqToPoint(center);
      const radius = Math.min(WORLD_PRESENTATION.residentLife.touchRadiusCap, WORLD_PRESENTATION.residentLife.childTouchRadius);
      if (distance <= radius*radius && (!best || distance < best.distance)) best = {id,distance};
    }
    return best?.id ?? null;
  }

  update(deltaSeconds: number, camera?: THREE.Camera): void {
    if (camera) {
      camera.updateWorldMatrix(true, false); camera.getWorldPosition(this.cameraPosition);
      this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this.frustum.setFromProjectionMatrix(this.viewProjection);
    }
    const dt = Math.min(
      RESIDENT_PRESENTATION_CONTRACT.maxAnimationDeltaSeconds,
      Math.max(0, deltaSeconds),
    );
    const motionTimeScale =
      residentPresentationMotionTimeScale(this.simulationSpeed);
    const motionDt = dt * motionTimeScale;

    for (const actor of this.actors.values()) {
      if (!actor.root.visible) continue;
      actor.lifeShape.updateScale(this.simulationSpeed > 0 ? dt : 0);
      if (camera) {
        const distance = this.cameraPosition.distanceTo(actor.root.position);
        setResidentSkinMaterialQuality(actor.model, distance);
        setNativeResidentLOD(actor.model, distance);
      }
      // Reverse procedural overlays before reversing lifecycle overlays.
      actor.procedural.beforeMotion();
      actor.lifeShape.beforeMotion();

      const delta = this.movementDelta.subVectors(actor.target, actor.current);
      // Horizontal movement uses the current Core target; Y follows the actual terrain.
      delta.y = 0;
      const distance = delta.length();
      if (distance > RESIDENT_PRESENTATION_CONTRACT.movementEpsilonWorldUnits) {
        actor.targetYaw = Math.atan2(delta.x, delta.z) + RESIDENT_PRESENTATION_CONTRACT.modelForwardYawOffsetRadians;
      }
      const moving =
        distance > RESIDENT_PRESENTATION_CONTRACT.movementEpsilonWorldUnits;

      actor.displayedTravelSpeedWorldUnitsPerSecond = 0;
      const desiredTravelSpeed = moving
        ? actor.targetTravelSpeedWorldUnitsPerSecond * this.simulationSpeed
        : 0;
      const speedBlend = 1 - Math.exp(
        -RESIDENT_PRESENTATION_CONTRACT.speedResponsivenessPerSecond
          * motionDt,
      );
      actor.smoothedTravelSpeedWorldUnitsPerSecond += (
        desiredTravelSpeed
        - actor.smoothedTravelSpeedWorldUnitsPerSecond
      ) * speedBlend;

      if (moving) {
        const yawDelta = Math.atan2(
          Math.sin(actor.targetYaw - actor.root.rotation.y),
          Math.cos(actor.targetYaw - actor.root.rotation.y),
        );
        const turnBlend = 1 - Math.exp(
          -RESIDENT_PRESENTATION_CONTRACT.turnResponsivenessPerSecond
            * motionDt,
        );
        if (!actor.sleepMotion.active) actor.root.rotation.y += yawDelta * turnBlend;

        // Do not translate backward while smoothing a large heading reversal.
        // This is interpolation only; the Core target and access cell are intact.
        const headingError = actor.targetYaw - actor.root.rotation.y;
        const forwardFraction = actor.sleepMotion.active ? 1 : Math.max(0, Math.cos(headingError));
        const maxDistance =
          actor.smoothedTravelSpeedWorldUnitsPerSecond * dt
          * (this.simulationSpeed > 0 ? forwardFraction : 0);
        actor.displayedTravelSpeedWorldUnitsPerSecond = Math.min(distance, maxDistance) / Math.max(.001, dt);
        // Do not animate in place during a heading reversal. Only actual
        // presentation displacement credits a short gait-to-idle grace.
        if (actor.displayedTravelSpeedWorldUnitsPerSecond >
            RESIDENT_PRESENTATION_CONTRACT.movementEpsilonWorldUnits) {
          actor.walkGraceRemainingSeconds =
            RESIDENT_PRESENTATION_CONTRACT.walkStopGraceSeconds;
        } else {
          actor.walkGraceRemainingSeconds = Math.max(
            0, actor.walkGraceRemainingSeconds - motionDt,
          );
        }
        if (distance <= maxDistance) {
          actor.current.copy(actor.target);
        } else if (maxDistance > 0) {
          actor.current.addScaledVector(
            delta.multiplyScalar(1 / distance),
            maxDistance,
          );
        }
      } else {
        actor.targetTravelSpeedWorldUnitsPerSecond = 0;
        actor.walkGraceRemainingSeconds = Math.max(
          0,
          actor.walkGraceRemainingSeconds - motionDt,
        );

        const interactionYaw = this.interactionTargetYaw(actor);
        if (interactionYaw !== null) {
          const yawDelta = Math.atan2(
            Math.sin(interactionYaw - actor.root.rotation.y),
            Math.cos(interactionYaw - actor.root.rotation.y),
          );
          const turnBlend = 1 - Math.exp(
            -RESIDENT_PRESENTATION_CONTRACT.turnResponsivenessPerSecond
              * motionDt,
          );
          if (!actor.sleepMotion.active) actor.root.rotation.y += yawDelta * turnBlend;
        }
      }

      const groundHeight = this.ground.height(actor.current.x, actor.current.z);
      if (groundHeight !== null) actor.current.y = groundHeight;
      actor.root.position.copy(actor.current);
      if (actor.actionCue) {
        actor.actionCue.sprite.position.set(
          actor.current.x,
          actor.current.y + actor.root.scale.y * 1.16,
          actor.current.z,
        );
      }
      // Core's phase may lag a position sample. It does not authorize
      // infinite walking-in-place when the visible resident is stationary.
      const presentationMoving = this.simulationSpeed > 0 && (
        actor.displayedTravelSpeedWorldUnitsPerSecond >
          RESIDENT_PRESENTATION_CONTRACT.movementEpsilonWorldUnits
        || actor.walkGraceRemainingSeconds > 0
      );
      const localCraft = residentLocalCraft(actor.presentation);
      const observedTarget = this.productionTargets.resolve(actor.presentation);
      // Core's target ID, kind, access cell and snapshot must all agree before
      // rendering goods/tools. A mere inventory stack never creates a task.
      actor.inventoryProps.setTargetVerified(actor.presentation?.kind !== 'Civilization'
        || localCraft || observedTarget !== null);
      actor.inventoryProps.setInteractionAllowed(localCraft || actor.presentation?.kind !== 'Civilization'
        || this.productionTargets.interacting(actor.presentation, actor.current.x, actor.current.z, this.pendingCenterX, this.pendingCenterY));
      actor.inventoryProps.setVisuallyMoving(presentationMoving);
      const physicalAllowed = actor.presentation?.kind !== 'Physical' || this.physicalTargets.allows(actor.motionFacts, actor.presentation, actor.current.x, actor.current.z, this.pendingCenterX, this.pendingCenterY);
      const sleeping = physicalAllowed && residentSleepPostureActive(actor.presentation, presentationMoving);
      this.actorSphere.center.copy(actor.current); this.actorSphere.center.y += actor.root.scale.y * .5;
      this.actorSphere.radius = actor.root.scale.y;
      const onScreen = !camera || this.frustum.intersectsSphere(this.actorSphere);
      const detailed = !camera || (onScreen && actor.current.distanceToSquared(this.cameraPosition) < 35 * 35) || actor.root.userData.residentId === this.selectedResidentId;
      // Facial microgeometry is expensive only as extra draw calls. Preserve
      // distant silhouettes, but cull tiny details beyond face-reading range.
      setResidentFaceDetailVisibility(actor.model,
        !camera || (onScreen && actor.current.distanceToSquared(this.cameraPosition) < 9 * 9)
        || actor.root.userData.residentId === this.selectedResidentId);
      actor.animationElapsed += motionDt;
      const animationInterval = detailed ? 0 : (onScreen ? 1/15 : 1/5) * motionTimeScale;
      const animate = detailed || actor.animationElapsed >= animationInterval;
      const animationDt = animate ? actor.animationElapsed : 0;
      if (animate) actor.animationElapsed = 0;

      const sleepWasActive = actor.sleepMotion.active;
      const sleepHandled = actor.sleepMotion.update(sleeping, animationDt,
        actor.sleepSupportHeightWorldUnits, actor.root.scale.y,
        actor.mixer, actor.uniqueActions, this.simulationSpeed === 0);
      if (sleepHandled) {
        actor.active = 'sleep';
      } else {
        if (sleepWasActive || actor.active === 'sleep') actor.active = '';
        this.syncWalkPlaybackRate(actor, motionTimeScale);
        this.setAction(actor, presentationMoving);
        if (animate) actor.mixer.update(animationDt);
      }
      const child = actor.parentingTargetId ? this.actors.get(actor.parentingTargetId) : undefined;
      const parentingPoseAllowed = this.physicalTargets.permitsDesignatedCarePose(actor.motionFacts, actor.presentation);
      actor.lifeShape.afterMotion(sleepHandled, Boolean(parentingPoseAllowed && child?.root.visible && child.initialized
        && actor.current.distanceTo(child.current) <= 3 && !presentationMoving));
      const interaction = !presentationMoving && physicalAllowed && (!actor.presentation || actor.presentation.kind !== 'Civilization' || this.productionTargets.interacting(actor.presentation, actor.current.x, actor.current.z, this.pendingCenterX, this.pendingCenterY));
      const targetActor = actor.presentation?.targetResidentId ? this.actors.get(actor.presentation.targetResidentId) : undefined;
      const hand = interaction ? this.interactionHandTarget(actor) : null;
      const socialGaze = interaction && targetActor?.root.visible && targetActor.initialized
        && actor.current.distanceTo(targetActor.current) <= 3
        ? this.gazeTarget.set(targetActor.current.x, targetActor.current.y + targetActor.root.scale.y * .85, targetActor.current.z) : null;
      // Look at the real Core resource center, not the optional near-hand
      // visual gesture waypoint. Neither target changes action authority.
      const workGaze = interaction && actor.presentation?.kind === 'Civilization'
        && observedTarget && hand ? this.workGazeTarget : null;
      actor.procedural.afterMotion({ dt: motionDt, moving: presentationMoving, sleeping: sleepHandled,
        detailed, ground: this.ground, handTarget: hand, gazeTarget: socialGaze ?? workGaze });
      actor.inventoryProps.update();
    }

    this.updateSocialConnectors();
    this.updateSelectionRing();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.productionTargets.clear();
    this.eventResidentIds.clear();
    for (const connector of this.socialConnectors.values()) {
      this.group.remove(connector.line);
      connector.line.geometry.dispose();
      connector.line.material.dispose();
    }
    this.socialConnectors.clear();

    for (const [id, actor] of this.actors) this.releaseActor(id, actor);
    this.actors.clear();
    this.propResources.dispose();
    this.selectionRing.geometry.dispose();
    const selectionMaterial = this.selectionRing.material;
    if (!Array.isArray(selectionMaterial)) selectionMaterial.dispose();
  }

  private releaseActor(id: string, actor: ResidentActor): void {
    actor.mixer.stopAllAction(); actor.mixer.uncacheRoot(actor.root);
    actor.inventoryProps.dispose();
    actor.root.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
      if (object.userData.residentOwnsGeometry) object.geometry.dispose();
    });
    if (actor.actionCue) {
      this.group.remove(actor.actionCue.sprite); actor.actionCue.texture.dispose(); actor.actionCue.sprite.material.dispose();
    }
    this.group.remove(actor.root); this.actors.delete(id);
  }

  private socialCueColor(kind: ResidentSocialCueKind): number {
    switch (kind) {
      case 'Approach':
        return RESIDENT_PRESENTATION_CONTRACT.socialConnectorApproachColorHex;
      case 'Comfort':
        return RESIDENT_PRESENTATION_CONTRACT.socialConnectorComfortColorHex;
      case 'Repair':
        return RESIDENT_PRESENTATION_CONTRACT.socialConnectorRepairColorHex;
      case 'KnowledgeTeaching':
        return RESIDENT_PRESENTATION_CONTRACT.socialConnectorTeachingColorHex;
      case 'Parenting':
        return RESIDENT_PRESENTATION_CONTRACT.socialConnectorParentingColorHex;
      case 'Social':
      default:
        return RESIDENT_PRESENTATION_CONTRACT.socialConnectorDefaultColorHex;
    }
  }

  private createSocialConnector(
    sourceId: string,
    targetId: string,
    kind: ResidentSocialCueKind,
  ): ResidentSocialConnector {
    const geometry = new THREE.BufferGeometry();
    const positions = new THREE.Float32BufferAttribute(
      new Float32Array(9),
      3,
    );
    positions.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', positions);

    const material = new THREE.LineBasicMaterial({
      color: this.socialCueColor(kind),
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
    });
    const line = new THREE.Line(geometry, material);
    line.renderOrder = 6;
    line.frustumCulled = false;
    line.visible = false;
    this.group.add(line);

    return {
      line,
      sourceId,
      targetId,
      kind,
    };
  }

  private syncSocialConnectors(residents: Resident[]): void {
    const pairs = residentSocialCuePairs(residents);
    const activeKeys = new Set(pairs.map((pair) => pair.key));

    for (const pair of pairs) {
      const existing = this.socialConnectors.get(pair.key);
      if (existing) {
        existing.sourceId = pair.sourceId;
        existing.targetId = pair.targetId;
        if (existing.kind !== pair.kind) {
          existing.kind = pair.kind;
          existing.line.material.color.setHex(
            this.socialCueColor(pair.kind),
          );
        }
        continue;
      }

      this.socialConnectors.set(
        pair.key,
        this.createSocialConnector(
          pair.sourceId,
          pair.targetId,
          pair.kind,
        ),
      );
    }

    for (const [key, connector] of this.socialConnectors) {
      if (activeKeys.has(key)) continue;
      this.group.remove(connector.line);
      connector.line.geometry.dispose();
      connector.line.material.dispose();
      this.socialConnectors.delete(key);
    }

    this.updateSocialConnectors();
  }

  private updateSocialConnectors(): void {
    for (const connector of this.socialConnectors.values()) {
      const source = this.actors.get(connector.sourceId);
      const target = this.actors.get(connector.targetId);

      if (
        !source?.root.visible
        || !target?.root.visible
        || !source.initialized
        || !target.initialized
      ) {
        connector.line.visible = false;
        continue;
      }

      if (source.current.distanceToSquared(source.target) > RESIDENT_PRESENTATION_CONTRACT.movementEpsilonWorldUnits ** 2
        || source.sleepMotion.active) {
        connector.line.visible = false;
        continue;
      }
      const horizontalDistance = Math.hypot(
        target.current.x - source.current.x,
        target.current.z - source.current.z,
      );
      if (horizontalDistance > 4.5 || horizontalDistance < 0.08) {
        connector.line.visible = false;
        continue;
      }

      const sourceY = source.current.y + (connector.kind === 'Parenting' ? source.root.scale.y * 0.6 : 1.18);
      const targetY = target.current.y + (connector.kind === 'Parenting' ? target.root.scale.y * 0.6 : 1.18);
      const midpointLift = Math.min(
        0.42,
        0.18 + horizontalDistance * 0.08,
      );

      const positions = connector.line.geometry.getAttribute(
        'position',
      ) as THREE.BufferAttribute;
      positions.setXYZ(
        0,
        source.current.x,
        sourceY,
        source.current.z,
      );
      positions.setXYZ(
        1,
        (source.current.x + target.current.x) * 0.5,
        ((sourceY + targetY) * 0.5) + midpointLift,
        (source.current.z + target.current.z) * 0.5,
      );
      positions.setXYZ(
        2,
        target.current.x,
        targetY,
        target.current.z,
      );
      positions.needsUpdate = true;
      connector.line.visible = true;
    }
  }

  private updateSelectionRing(): void {
    const actor = this.selectedResidentId
      ? this.actors.get(this.selectedResidentId)
      : undefined;

    if (!actor?.root.visible || !actor.initialized) {
      this.selectionRing.visible = false;
      return;
    }

    this.selectionRing.position.set(
      actor.current.x,
      actor.current.y + 0.035,
      actor.current.z,
    );
    this.selectionRing.visible = true;
  }

  private async loadCharacterAsset(file: string, fallback: string) {
    try {
      return await this.loader.loadAsync(`${import.meta.env.BASE_URL}vendor/characters/${file}`);
    } catch {
      return this.loader.loadAsync(fallback);
    }
  }

  private async loadAssets(): Promise<void> {
    try {
      const base = await this.loadCharacterAsset('character.glb', BASE_MODEL_URL);

      let animationClips: THREE.AnimationClip[] = [];
      try {
        const animationAsset = await this.loadCharacterAsset('ual1.glb', ANIMATION_URL);
        animationClips = animationAsset.animations;
      } catch (error) {
        console.warn(
          'LifeLens Three World animation asset unavailable',
          error,
        );
      }

      try {
        const animation2Asset = await this.loadCharacterAsset('ual2.glb', ANIMATION2_URL);
        animationClips = [
          ...animationClips,
          ...animation2Asset.animations,
        ];
      } catch (error) {
        // UAL2 is a presentation enhancement. Failure must never take down the
        // resident layer or remove the proven UAL1 locomotion baseline.
        console.warn(
          'LifeLens Three World UAL2 animation asset unavailable',
          error,
        );
      }

      if (this.disposed) return;
      const source = base.scene;
      source.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(source);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const modelHeight = Math.max(0.001, size.y);

      source.position.x -= center.x;
      source.position.y -= box.min.y;
      source.position.z -= center.z;

      const normalized = new THREE.Group();
      normalized.add(source);
      normalized.scale.setScalar(1 / modelHeight);

      this.template = normalized;
      this.motionClips = createResidentMotionLibrary([...base.animations, ...animationClips]);
      const authored = createResidentAuthoredMotions(cloneSkeleton(normalized));
      for (const [motion, clip] of authored) if (!this.motionClips.has(motion)) this.motionClips.set(motion, clip);
      if (!this.motionClips.has('idle')) this.motionClips.set('idle', residentStandingFallbackClip());
      this.sleepClip = animationClips.find(clip => clip.name === 'LayToIdle') ?? residentSleepFallbackClip();
      // A single shared calibration. The temporary skeleton is not retained per resident.
      const calibrationModel = cloneSkeleton(normalized) as THREE.Group;
      // The old GLB sleep clearance did not include the newly authored limbs.
      // Measure the REAL skinned new body through all 97 animation samples,
      // including lying, to keep infant/adult feet and hands above the ground.
      const calibrationAppearance = createResidentAppearanceProfile({
        id: 'lifelens-anatomy-sleep-calibration', name: 'Anatomy Calibration', sex: 'Female',
        ageYears: 30, lifeStage: 'Adult',
      });
      applyResidentMaterialVariant(calibrationModel, calibrationAppearance);
      syncResidentAnatomicalBody(calibrationModel, calibrationAppearance);
      this.sleepCalibration = calibrateResidentSleep(calibrationModel, this.sleepClip);
      this.ready = true;

      if (this.pendingTerrain) {
        this.setResidents(
          this.pendingResidents,
          this.pendingTerrain,
          this.pendingCenterX,
          this.pendingCenterY,
        );
      }

      // Optional source-derived surfaces must never gate the first residents.
      // Keep the established body visible while downloads are pending, then
      // refresh those same actors from their existing Core observations.
      void loadNativeResidentTemplates(this.loader).then(() => {
        if (this.disposed || !this.pendingTerrain || !nativeResidentTemplatesReady()) return;
        const nativeCalibration = cloneSkeleton(normalized) as THREE.Group;
        applyResidentMaterialVariant(nativeCalibration, calibrationAppearance);
        syncResidentAnatomicalBody(nativeCalibration, calibrationAppearance);
        const calibrated = calibrateResidentSleep(nativeCalibration, this.sleepClip!);
        this.sleepCalibration?.offsets.set(calibrated.offsets);
        for (const actor of this.actors.values()) actor.appearanceSignature = '';
        this.setResidents(this.pendingResidents, this.pendingTerrain,
          this.pendingCenterX, this.pendingCenterY);
      });
    } catch (error) {
      console.warn(
        'LifeLens Three World resident model unavailable',
        error,
      );
    }
  }

  private materialAppearanceSignature(profile: ReturnType<typeof createResidentAppearanceProfile>): string {
    const { heightWorldUnits: _height, widthScale: _width, depthScale: _depth, gaitRateBias: _gait, ...materials } = profile;
    return JSON.stringify(materials);
  }

  private ensureActor(resident: Resident): ResidentActor {
    const existing = this.actors.get(resident.id);
    if (existing) {
      this.actors.delete(resident.id); this.actors.set(resident.id, existing);
      // Full observations can arrive after the lightweight runtime summary.
      // Preserve known phenotype fields when a partial summary omits them.
      const facts = { ...existing.appearanceFacts };
      if (resident.sex !== undefined) facts.sex = resident.sex;
      if (resident.ageYears !== undefined) facts.ageYears = resident.ageYears;
      if (resident.lifeStage !== undefined) facts.lifeStage = resident.lifeStage;
      facts.pregnancy = resident.pregnancy;
      facts.alive = resident.alive;
      if (resident.genetics !== undefined) facts.genetics = { ...facts.genetics, ...resident.genetics };
      if (resident.lifeCondition !== undefined) facts.lifeCondition = { ...facts.lifeCondition, ...resident.lifeCondition };
      const appearance = createResidentAppearanceProfile(facts);
      const signature = this.materialAppearanceSignature(appearance);
      if (signature !== existing.appearanceSignature) {
        applyResidentMaterialVariant(existing.model, appearance);
        syncResidentAnatomicalBody(existing.model, appearance);
        const newAnatomy = existing.model.getObjectByName('LifeLensAuthoredAnatomicalBody');
        existing.sleepMotion.setAnatomicalBody(
          newAnatomy instanceof THREE.SkinnedMesh ? newAnatomy : null,
        );
        existing.procedural.setAnatomicalBody(newAnatomy);
        // Rebuild only when an actual phenotype/pigment value changes,
        // never every observer refresh. The attachment follows its Head bone.
        syncResidentAuthoredHair(existing.model, appearance);
        syncResidentAuthoredFace(existing.model, appearance);
        existing.lifeShape.install();
        existing.appearanceSignature = signature;
      }
      // Only the Core-observed worn item can produce a new garment silhouette.
      // Missing later observations explicitly invalidate previous clothing.
      syncResidentAuthoredGarment(existing.model, resident.civilization?.wornGarment, appearance);
      existing.lifeShape.setFacts(facts, new THREE.Vector3(appearance.heightWorldUnits * appearance.widthScale,
        appearance.heightWorldUnits, appearance.heightWorldUnits * appearance.depthScale));
      existing.gaitRateBias = appearance.gaitRateBias;
      existing.lifeStageVisual = deriveResidentLifeVisualState(facts).stage;
      existing.appearanceFacts = facts;
      // Missing inventory is unknown: do not leave an already-consumed tool visible.
      // Verify the new Core target before a DTO refresh can display cargo.
      existing.inventoryProps.setTargetVerified(this.cargoTargetVerified(resident.presentation));
      existing.inventoryProps.setInventory(resident.civilization?.inventory, resident.presentation);
      return existing;
    }
    if (!this.template) {
      throw new Error('Three World resident template is not loaded');
    }

    const appearance = createResidentAppearanceProfile(resident);
    const root = new THREE.Group();
    root.userData.residentId = resident.id;

    const model = cloneSkeleton(this.template) as THREE.Group;
    applyResidentMaterialVariant(model, appearance);
    syncResidentAnatomicalBody(model, appearance);
    syncResidentAuthoredHair(model, appearance);
    syncResidentAuthoredFace(model, appearance);
    syncResidentAuthoredGarment(model, resident.civilization?.wornGarment, appearance);

    const visual = new THREE.Group();
    visual.name = 'LifeLensResidentVisual';
    visual.add(model);
    root.add(visual);

    root.scale.set(
      appearance.heightWorldUnits * appearance.widthScale,
      appearance.heightWorldUnits,
      appearance.heightWorldUnits * appearance.depthScale,
    );

    const lifeShape = new ResidentLifeShape(root, model);
    lifeShape.install();lifeShape.setFacts(resident, root.scale.clone(), true);
    const mixer = new THREE.AnimationMixer(root);
    const actions = new Map<MotionName, THREE.AnimationAction>();
    for (const [motion, clip] of this.motionClips) {
      actions.set(motion, mixer.clipAction(clip, root).setLoop(THREE.LoopRepeat, Infinity));
    }
    if (!this.sleepClip || !this.sleepCalibration) throw new Error('Resident sleep calibration unavailable');
    const sleepAction = mixer.clipAction(this.sleepClip, root);
    actions.set('sleep', sleepAction);
    const uniqueActions = [...new Set(actions.values())];
    const skinnedAnatomy = model.getObjectByName('LifeLensAuthoredAnatomicalBody');
    const sleepMotion = new ResidentSleepMotion(
      sleepAction, this.sleepCalibration, visual,
      skinnedAnatomy instanceof THREE.SkinnedMesh ? skinnedAnatomy : null,
    );
    const idle = actions.get('idle'), walk = actions.get('walk');
    idle?.play();
    if (idle) idle.time = (appearance.seed % 997) / 997 * Math.max(.001, idle.getClip().duration);
    if (walk) walk.time = ((appearance.seed >>> 8) % 991) / 991 * Math.max(.001, walk.getClip().duration);

    const inventoryProps = new ResidentInventoryProps(visual, model, this.propResources);
    inventoryProps.setTargetVerified(this.cargoTargetVerified(resident.presentation));
    inventoryProps.setInventory(resident.civilization?.inventory, resident.presentation);
    const actor: ResidentActor = {
      root,
      visual,
      model,
      appearanceFacts: resident,
      appearanceSignature: this.materialAppearanceSignature(appearance),
      procedural: new ResidentProceduralMotion(root, model), motionFacts: resident, animationElapsed: 0,
      lifeShape, lifeStageVisual: deriveResidentLifeVisualState(resident).stage, parentingTargetId: '',
      inventoryProps,
      mixer,
      actions,
      uniqueActions,
      sleepMotion,
      active: idle ? 'idle' : '',
      activityLabel: resident.activityLabel ?? 'Idle',
      activityTargetId: resident.activityTargetId ?? '',
      presentation: resident.presentation ?? null,
      actionCue: null,
      current: new THREE.Vector3(),
      target: new THREE.Vector3(),
      targetYaw: 0,
      targetTravelSpeedWorldUnitsPerSecond: 0,
      smoothedTravelSpeedWorldUnitsPerSecond: 0,
      displayedTravelSpeedWorldUnitsPerSecond: 0,
      walkGraceRemainingSeconds: 0,
      gaitRateBias: appearance.gaitRateBias,
      sleepSupportHeightWorldUnits: 0,
      initialized: false,
    };

    // Allocate the expensive canvas/texture only when the resident is selected.
    actor.procedural.setFacts(resident);
    this.actors.set(resident.id, actor);
    this.group.add(root);
    return actor;
  }

  private updateActionCue(
    actor: ResidentActor,
    resident: Resident,
    residents: Resident[],
    visuallyMoving: boolean,
  ): void {
    const cue = residentActionCue(
      resident,
      residents,
      visuallyMoving,
      this.physicalTargets.sanitationSite(resident.presentation?.sanitationSiteId),
    );
    if (resident.id !== this.selectedResidentId || !cue) {
      if (actor.actionCue) actor.actionCue.sprite.visible = false;
      return;
    }
    if (!actor.actionCue) {
      actor.actionCue = createActionCueSprite();
      if (actor.actionCue) this.group.add(actor.actionCue.sprite);
    }
    if (!actor.actionCue) return;
    actor.actionCue.sprite.position.set(
      actor.current.x,
      actor.current.y + actor.root.scale.y * 1.16,
      actor.current.z,
    );
    paintActionCue(actor.actionCue, cue.text, cue.phase);
    actor.actionCue.sprite.visible = true;
  }

  private huntPrey(actor: ResidentActor) {
    const wildlife = this.pendingTerrain?.wildlife;
    if (!wildlife?.available) return;
    const { gridCellsPerChunk: cells, worldUnitsPerChunk: size } = WORLD_GRID_CONTRACT;
    return residentHuntPrey(actor.motionFacts, wildlife.animals,
      (actor.current.x / size + this.pendingCenterX + .5) * cells,
      (actor.current.z / size + this.pendingCenterY + .5) * cells);
  }

  private interactionTargetYaw(actor: ResidentActor): number | null {
    const presentation = actor.presentation;
    if (
      !presentation?.active
      || presentation.phase !== 'Interacting'
    ) {
      return null;
    }

    const hunting = presentation.kind === 'Civilization' && presentation.civilizationIntent === 'Hunt';
    const prey = hunting ? this.huntPrey(actor) : undefined;
    if (hunting && !prey) return null;
    if (!hunting && presentation.kind === 'Civilization'
      && !this.productionTargets.interacting(presentation, actor.current.x, actor.current.z, this.pendingCenterX, this.pendingCenterY)) return null;

    let targetX: number | null = null;
    let targetZ: number | null = null;
    const targetResidentId = presentation.targetResidentId ?? '';
    const targetActor = targetResidentId && targetResidentId !== '0'
      ? this.actors.get(targetResidentId)
      : undefined;

    if (targetActor?.root.visible && targetActor.initialized) {
      targetX = targetActor.current.x;
      targetZ = targetActor.current.z;
    } else if (
      presentation.hasTargetGrid
      && typeof presentation.targetGridX === 'number'
      && typeof presentation.targetGridY === 'number'
    ) {
      // A Gather destination can be an access cell outside the visible patch.
      // Face the exact Core node center, keeping the resident on its accessGrid.
      const site = presentation.kind === 'Civilization' ? (
        this.interactionSites.get(`resource:${presentation.civilizationResourceNode}`)
        ?? this.interactionSites.get(`facility:${presentation.facilityId}`)
        ?? this.interactionSites.get(`storage:${presentation.civilizationStorage}`)
      ) : undefined;
      const facingX = prey?.gridX ?? site?.gridX ?? presentation.targetGridX;
      const facingY = prey?.gridY ?? site?.gridY ?? presentation.targetGridY;
      const gridCellsPerChunk = WORLD_GRID_CONTRACT.gridCellsPerChunk;
      const chunkWorldSize = WORLD_GRID_CONTRACT.worldUnitsPerChunk;
      const chunkX = Math.floor(
        facingX / gridCellsPerChunk,
      );
      const chunkY = Math.floor(
        facingY / gridCellsPerChunk,
      );
      const localX = (
        facingX - (chunkX * gridCellsPerChunk)
      ) / gridCellsPerChunk;
      const localY = (
        facingY - (chunkY * gridCellsPerChunk)
      ) / gridCellsPerChunk;
      targetX = (
        chunkX - this.pendingCenterX + localX - 0.5
      ) * chunkWorldSize;
      targetZ = (
        chunkY - this.pendingCenterY + localY - 0.5
      ) * chunkWorldSize;
    }

    if (targetX === null || targetZ === null) return null;
    const dx = targetX - actor.current.x;
    const dz = targetZ - actor.current.z;
    if (
      (dx * dx) + (dz * dz)
      <= RESIDENT_PRESENTATION_CONTRACT.movementEpsilonWorldUnits ** 2
    ) {
      return null;
    }

    return (
      Math.atan2(dx, dz)
      + RESIDENT_PRESENTATION_CONTRACT.modelForwardYawOffsetRadians
    );
  }

  private sleepSupportHeightWorldUnits(
    actor: ResidentActor,
    resident: Resident,
    terrain: TerrainWindow,
    sampleElevation: ReturnType<typeof createTerrainElevationSampler>,
    position: THREE.Vector3,
    centerX: number,
    centerY: number,
  ): number {
    if (
      !residentSleepPostureActive(actor.presentation, false)
      || resident.gridX === undefined
      || resident.gridY === undefined
    ) {
      return 0;
    }

    const sleepingPlace = (terrain.humanTraces?.entries ?? []).find(
      (trace) => (
        trace.kind === 'Facility'
        && trace.facilityKind === 'SleepingPlace'
        && trace.state === 'Operational'
        && trace.gridX === resident.gridX
        && trace.gridY === resident.gridY
      ),
    );
    const beddingSupport = sleepingPlace
      ? RESIDENT_PRESENTATION_CONTRACT.sleepPoseSleepingPlaceSurfaceHeightWorldUnits
      : 0;

    // Outdoor/shelter sleep needs slope-aware support. The authoritative root
    // remains on Core's exact grid cell; only the visual body is lifted enough
    // to clear the highest terrain point beneath its horizontal footprint.
    const span = WORLD_GRID_CONTRACT.gridCellsPerChunk;
    const chunkWorldSize = WORLD_GRID_CONTRACT.worldUnitsPerChunk;
    const elevationScale = WORLD_GRID_CONTRACT.elevationScale;
    const halfLength = Math.max(
      0.1,
      actor.root.scale.y
        * RESIDENT_PRESENTATION_CONTRACT.sleepPoseBodyHalfLengthHeightRatio,
    );
    const sampleWorldHeight = (
      localWorldX: number,
      localWorldZ: number,
    ): number => {
      const gridX = (
        localWorldX / chunkWorldSize
        + centerX
        + 0.5
      ) * span;
      const gridY = (
        localWorldZ / chunkWorldSize
        + centerY
        + 0.5
      ) * span;
      const chunkX = Math.floor(gridX / span);
      const chunkY = Math.floor(gridY / span);
      const localX01 = gridX / span - chunkX;
      const localY01 = gridY / span - chunkY;
      return sampleElevation(
        chunkX,
        chunkY,
        localX01,
        localY01,
      ) * elevationScale;
    };

    const baseHeight = position.y;
    // Cover the whole lying footprint, independent of heading changes during
    // arrival. Snapshot-time terrain sampling only, not per-frame mesh queries.
    let highest = baseHeight;
    for (const x of [-halfLength, 0, halfLength]) {
      for (const z of [-halfLength, 0, halfLength]) {
        highest = Math.max(highest, sampleWorldHeight(position.x + x, position.z + z));
      }
    }
    return Math.max(beddingSupport, highest - baseHeight);
  }

  private interactionHandTarget(actor: ResidentActor): THREE.Vector3 | null {
    const p = actor.presentation;
    if (!p?.active || p.phase !== 'Interacting') return null;
    if(p.kind==='Physical' && (p.physicalGoal==='Eat' || p.physicalGoal==='Drink')) {
      const head=actor.procedural.rig.joints.get('head');if(!head)return null;
      head.getWorldPosition(this.handTarget);
      this.handTarget.x+=Math.sin(actor.root.rotation.y)*actor.root.scale.y*.08;
      this.handTarget.z+=Math.cos(actor.root.rotation.y)*actor.root.scale.y*.08;
      this.handTarget.y-=actor.root.scale.y*.02;return this.handTarget;
    }
    if(p.kind !== 'Civilization')return null;
    const site = this.productionTargets.resolve(p);
    if (!site || site.kind === 'site') return null;
    const {gridCellsPerChunk:span,worldUnitsPerChunk:size}=WORLD_GRID_CONTRACT;
    const x=(site.gridX/span-this.pendingCenterX-.5)*size, z=(site.gridY/span-this.pendingCenterY-.5)*size;
    const ground=this.ground.height(x,z);if(ground===null)return null;
    // Heights describe existing rendered affordances, never a generated object.
    const height=site.kind==='facility' && p.facilityKind==='WorkSurface' ? .7
      : site.kind==='storage' ? .35 : p.civilizationMaterial==='Wood' ? .75 : .08;
    // This always remains the real Core-backed site center for eye tracking.
    this.workGazeTarget.set(x, ground + height, z);
    if (site.kind !== 'resource') return this.handTarget.copy(this.workGazeTarget);
    const shoulder = actor.procedural.rig.joints.get('rightArm');
    if (!shoulder) return null;
    actor.root.updateWorldMatrix(true, true);
    shoulder.getWorldPosition(this.reachShoulder);
    // A resource may be further from its Core access cell than the avatar's
    // anatomical reach. Aim the hand toward it without stretching bones or
    // claiming that the resident is touching/picking up the distant node.
    return boundedVisualWorkReach(
      this.reachShoulder, this.workGazeTarget, actor.root.scale.y, this.handTarget,
    );
  }

  private syncWalkPlaybackRate(
    actor: ResidentActor,
    motionTimeScale: number,
  ): void {
    const walk = actor.actions.get('walk'), carry = actor.actions.get('carry');
    if (!walk && !carry) return;

    const referenceSpeed = Math.max(
      0.001,
      RESIDENT_PRESENTATION_CONTRACT.walkReferenceSpeedWorldUnitsPerSecond,
    );
    // The mixer already advances by dt * motionTimeScale (4x at the
    // canonical 1x observer speed). Divide the measured world-space gait
    // rate by that same scale; otherwise feet cycle several times per
    // physical stride. Keep walk/carry phase identical across Core speeds.
    const worldGaitRate =
      actor.displayedTravelSpeedWorldUnitsPerSecond
      / referenceSpeed * actor.gaitRateBias;
    const minWorldRate =
      RESIDENT_PRESENTATION_CONTRACT.walkMinTimeScale * this.simulationSpeed;
    const maxWorldRate = Math.min(
      RESIDENT_PRESENTATION_CONTRACT.walkMaxTimeScale * this.simulationSpeed,
      RESIDENT_PRESENTATION_CONTRACT.maxMotionTimeScale,
    );
    const timeScale = motionTimeScale > 0
      && actor.displayedTravelSpeedWorldUnitsPerSecond >
        RESIDENT_PRESENTATION_CONTRACT.movementEpsilonWorldUnits
      ? THREE.MathUtils.clamp(worldGaitRate, minWorldRate, maxWorldRate)
        / motionTimeScale
      : 0;
    walk?.setEffectiveTimeScale(timeScale);
    carry?.setEffectiveTimeScale(timeScale);
  }

  private actionFor(
    actor: ResidentActor,
    motion: MotionName,
  ): THREE.AnimationAction | undefined {
    return actor.actions.get(motion);
  }

  private restMotion(actor: ResidentActor): MotionName {
    const presentation = actor.presentation;
    // The semantic resolver correctly maps a live Core travel directive to
    // walking, but only the actual interpolated displacement can authorize
    // locomotion here. A delayed Moving DTO must not keep feet cycling.
    if (presentation?.phase === 'Moving') return 'idle';
    if (!this.physicalTargets.permitsDesignatedCarePose(actor.motionFacts, presentation)) return 'idle';
    const targetResidentId = presentation?.targetResidentId ?? '';
    const targetActor = targetResidentId && targetResidentId !== '0'
      ? this.actors.get(targetResidentId)
      : undefined;
    const nearbyResident = Boolean(
      targetActor?.root.visible
      && targetActor.initialized
      && actor.current.distanceTo(targetActor.current) <= 3,
    );

    const hunting = presentation?.kind === 'Civilization' && presentation.civilizationIntent === 'Hunt';
    if (presentation?.kind === 'Civilization' && presentation.civilizationIntent === 'Experiment'
      && presentation.civilizationExperiment === 'RepairArtifact') {
      return residentPortableRepair(actor.motionFacts, presentation) && this.actionFor(actor, 'repair')
        ? 'repair'
        : 'idle';
    }
    if (!hunting && presentation?.kind === 'Civilization' && !residentLocalCraft(presentation)
      && !this.productionTargets.interacting(presentation, actor.current.x, actor.current.z, this.pendingCenterX, this.pendingCenterY)) return 'idle';

    if (presentation?.kind === 'Physical' && !this.physicalTargets.allows(actor.motionFacts, presentation, actor.current.x, actor.current.z, this.pendingCenterX, this.pendingCenterY)) return 'idle';

    const resolved = resolveResidentSemanticMotion(
      presentation,
      {
        moving: false,
        nearbyResident,
        nearbyHuntPrey: hunting && this.huntPrey(actor) !== undefined,
        hasWaterContainer: actor.inventoryProps.hasWaterContainer,
      },
    );

    // Missing vendor clips fail closed to neutral Idle. Core intent remains
    // visible through the action cue, but Presentation never substitutes a
    // semantically unrelated pose just to avoid standing still.
    return this.actionFor(actor, resolved)
      ? resolved
      : 'idle';
  }

  private setAction(actor: ResidentActor, moving: boolean): void {
    let desired: MotionName = moving && actor.actions.has('walk')
      ? resolveResidentSemanticMotion(
        actor.presentation,
        {
          moving: true,
          nearbyResident: false,
          hasCarriedLoad: actor.inventoryProps.hasCarriedLoad,
        },
      )
      : this.restMotion(actor);

    if (actor.lifeStageVisual === 'Baby' && (desired === 'walk' || desired === 'carry')) desired = 'idle';
    if (!this.actionFor(actor, desired)) {
      desired = moving && actor.actions.has('walk') ? 'walk' : 'idle';
    }
    if (actor.active === desired) return;

    const previous = actor.active
      ? this.actionFor(actor, actor.active)
      : undefined;
    const next = this.actionFor(actor, desired) ?? actor.actions.get('idle');
    if (!next) return;

    const blendSeconds =
      RESIDENT_PRESENTATION_CONTRACT.animationCrossFadeSeconds;
    if (previous !== next) previous?.fadeOut(blendSeconds);
    next.enabled = true;
    if (desired !== 'walk' && desired !== 'carry') next.setEffectiveTimeScale(residentGestureRate(desired));
    // Keep locomotion phase across brief stops; restart discrete interactions.
    if (desired !== 'walk' && desired !== 'carry' && desired !== 'idle' && !next.isRunning()) next.reset();
    if (previous === next) next.play();
    else next.play().fadeIn(blendSeconds);
    actor.active = desired;
  }
}







