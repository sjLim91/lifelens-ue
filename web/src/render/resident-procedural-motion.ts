import * as THREE from 'three';
import type { Resident } from '../runtime/core-types';
import { ResidentRig, ResidentTwoBoneIK, type ResidentJoint } from './resident-rig';
import type { ResidentGroundSurface } from './resident-grounding';

const unit = (n: number | undefined): number => Number.isFinite(n) ? THREE.MathUtils.clamp(n!,0,1) : 0;
export interface ResidentMotionStyle { fatigue: number; injury: number; fear: number; gesture: number; }
export function residentMotionStyle(resident: Resident): ResidentMotionStyle {
  return { fatigue: unit(resident.needs?.sleep), injury: unit(resident.health?.injurySeverity),
    fear: unit(resident.emotion?.fear), gesture: 1+.2*unit(resident.emotion?.joy)-.25*unit(resident.personality?.introversion) };
}
export interface ResidentMotionFrame {
  dt: number; moving: boolean; sleeping: boolean; detailed: boolean;
  ground: ResidentGroundSurface; handTarget: THREE.Vector3 | null; gazeTarget: THREE.Vector3 | null;
}

/** Post-mixer overlays, restored before the next mixer sample. No Core writes,
 * randomness, per-frame vectors, mesh raycasts or unbounded IK iteration. */
export class ResidentProceduralMotion {
  readonly rig: ResidentRig;
  private readonly saved = new Map<THREE.Object3D, THREE.Quaternion>();
  private readonly ik = new ResidentTwoBoneIK(); private readonly point = new THREE.Vector3();
  private readonly target = new THREE.Vector3(); private readonly local = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion(); private readonly axis = new THREE.Vector3(1,0,0);
  private style: ResidentMotionStyle = {fatigue:0,injury:0,fear:0,gesture:1};
  private time = 0; private handWeight = 0; private gazeWeight = 0;
  private wasApplied = false;
  private readonly lastHand = new THREE.Vector3();
  private hasLastHand = false;
  private gazeYaw = 0; private gazePitch = 0;
  private readonly worldRotation = new THREE.Quaternion();
  private readonly rootRotation = new THREE.Quaternion();
  private readonly footPlant = {
    left: {anchor:new THREE.Vector3(), planted:false, weight:0},
    right: {anchor:new THREE.Vector3(), planted:false, weight:0},
  };
  private readonly pelvisPosition = new THREE.Vector3();
  private readonly pelvisWorld = new THREE.Vector3();
  private readonly thighPoint = new THREE.Vector3();
  private readonly kneePoint = new THREE.Vector3();
  private readonly anklePoint = new THREE.Vector3();
  private pelvisDrop=0;
  private readonly footSole = { left: .035, right: .035 };
  private nativeBody: THREE.SkinnedMesh | null = null;
  private readonly nativeSoleVertices = { left: [] as number[], right: [] as number[] };
  private readonly solePoint = new THREE.Vector3();
  constructor(private readonly root: THREE.Object3D, model: THREE.Object3D) {
    this.rig = new ResidentRig(model);
    for (const object of this.rig.joints.values()) this.saved.set(object,object.quaternion.clone());
    this.setAnatomicalBody(model.getObjectByName('LifeLensAuthoredAnatomicalBody'));
  }
  /** Bind the current authored anatomy after growth or phenotype changes.
   * The skin mesh's real bare sole offsets replace the old fixed shoe clearance.
   */
  setAnatomicalBody(object: THREE.Object3D | null | undefined): void {
    this.resetFootPlants();
    this.nativeBody = object instanceof THREE.SkinnedMesh && object.geometry.userData.anatomyVersion === 'MakeHuman-native-v1' ? object : null;
    for (const side of ['left', 'right'] as const) {
      this.nativeSoleVertices[side] = [];
      if (!this.nativeBody) continue;
      const mesh = this.nativeBody, p = mesh.geometry.getAttribute('position');
      const j = mesh.geometry.getAttribute('skinIndex'), w = mesh.geometry.getAttribute('skinWeight');
      const suffix = side === 'left' ? '_l' : '_r';
      const candidates: number[] = [];
      for (let v = 0; v < p.count; v++) {
        let influence = 0;
        for (let k = 0; k < 4; k++) if (['foot' + suffix, 'ball' + suffix, 'ball_leaf' + suffix].includes(mesh.skeleton.bones[j.getComponent(v, k)]?.name)) influence += w.getComponent(v, k);
        if (influence >= .25) candidates.push(v);
      }
      candidates.sort((a, b) => p.getY(a) - p.getY(b));
      const low = candidates.length ? p.getY(candidates[0]) : 0;
      const unique = new Map<string, number>();
      for (const v of candidates) if (p.getY(v) <= low + .12) unique.set(`${p.getX(v).toFixed(6)}/${p.getY(v).toFixed(6)}/${p.getZ(v).toFixed(6)}`, v);
      const sole = [...unique.values()];
      sole.sort((a, b) => p.getY(a) - p.getY(b));
      const selected = new Set(sole.slice(0, 16));
      const groups = new Map<number, number[]>();
      for (const v of sole) {
        let dominant = 0;
        for (let k = 1; k < 4; k++) if (w.getComponent(v, k) > w.getComponent(v, dominant)) dominant = k;
        const bone = j.getComponent(v, dominant), group = groups.get(bone) ?? [];
        group.push(v); groups.set(bone, group);
      }
      // UV duplicates must not consume the contact budget. Keep directional
      // extrema separately for heel/foot/toe skin groups, including vertices
      // blended with the calf that can become the lowest point when bending.
      for (const group of groups.values()) for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
        if (!(x || y || z)) continue;
        let best = group[0], score = Infinity;
        for (const v of group) {
          const value = x * p.getX(v) + y * p.getY(v) + z * p.getZ(v);
          if (value < score) { score = value; best = v; }
        }
        selected.add(best);
      }
      this.nativeSoleVertices[side] = [...selected].slice(0, 128);
    }
    const soles = object instanceof THREE.SkinnedMesh
      ? object.geometry.userData.residentFootSole as { left?: number; right?: number } | undefined
      : undefined;
    for (const side of ['left', 'right'] as const) {
      const value = soles?.[side];
      this.footSole[side] = Number.isFinite(value)
        ? THREE.MathUtils.clamp(value!, .014, .095) : .035;
    }
  }
  setFacts(resident: Resident): void { this.style = residentMotionStyle(resident); }
  resetFootPlants(): void {
    this.pelvisDrop=0;
    for(const foot of Object.values(this.footPlant)){
      foot.planted=false;
      foot.weight=0;
    }
  }

  beforeMotion(): void {
    if(!this.wasApplied)return;
    for(const [object,q] of this.saved)object.quaternion.copy(q);
    this.rig.joints.get('pelvis')?.position.copy(this.pelvisPosition);
    this.wasApplied=false;
  }
  afterMotion(frame: ResidentMotionFrame): void {
    if(frame.sleeping || !frame.detailed){this.resetFootPlants();this.handWeight=0;this.gazeWeight=0;this.hasLastHand=false;this.gazeYaw=0;this.gazePitch=0;return;}
    for(const [object,q] of this.saved)q.copy(object.quaternion);
    const pelvis=this.rig.joints.get('pelvis');
    if(pelvis)this.pelvisPosition.copy(pelvis.position);
    this.wasApplied=true;
    const dt=Math.max(0,frame.dt);this.time+=dt;
    if(!frame.moving)this.resetFootPlants();
    const blend=1-Math.exp(-dt*8);
    if(frame.handTarget){this.lastHand.copy(frame.handTarget);this.hasLastHand=true;}
    this.handWeight+=((frame.handTarget && !frame.moving ? .9 : 0)-this.handWeight)*blend;
    this.gazeWeight+=((frame.gazeTarget ? 1 : 0)-this.gazeWeight)*blend;
    this.root.updateWorldMatrix(true,true);
    this.rotate('spine',(.06*this.style.fatigue+.04*this.style.fear)*(1-Math.exp(-this.time*3)),0,0);
    if(frame.moving && this.style.injury>0){this.rotate('leftThigh',-.08*this.style.injury*Math.sin(this.time*5),0,0);}
    // Small ordinary gestures vary only from observed emotion/personality.
    if(!frame.moving && !frame.handTarget)this.rotate('rightArm',.012*Math.sin(this.time*1.4)*this.style.gesture,0,0);
    if(frame.gazeTarget){
      this.local.copy(frame.gazeTarget);this.root.worldToLocal(this.local);
      const yaw=THREE.MathUtils.clamp(Math.atan2(this.local.x,this.local.z),-.6,.6);
      const pitch=THREE.MathUtils.clamp(Math.atan2(this.local.y-.85,Math.hypot(this.local.x,this.local.z)),-.25,.25);
      this.gazeYaw+=(yaw-this.gazeYaw)*blend;this.gazePitch+=(-pitch-this.gazePitch)*blend;
      this.rotate('head',this.gazePitch*this.gazeWeight,this.gazeYaw*this.gazeWeight,0);
    }else{this.gazeYaw*=1-blend;this.gazePitch*=1-blend;this.rotate('head',this.gazePitch*this.gazeWeight,this.gazeYaw*this.gazeWeight+.15*this.style.fear*Math.sin(this.time*.8),0);}
    this.root.updateWorldMatrix(true,true);
    const drop=frame.moving&&pelvis?this.lowerPelvis(pelvis,frame,dt):0;
    for(const side of ['left','right'] as const){
      const upper=this.rig.joints.get(`${side}Thigh`),lower=this.rig.joints.get(`${side}Calf`),foot=this.rig.joints.get(`${side}Foot`);
      if(!upper || !lower || !foot)continue;
      foot.getWorldPosition(this.point);const h=frame.ground.height(this.point.x,this.point.z);
      const height=Math.max(.01,this.root.scale.y),sole=this.footSole[side]*height;
      // Swing feet keep authored clearance. Only a near-ground stance is solved.
      const plant=this.footPlant[side];
      const clearance=h===null?Infinity:this.point.y+drop-sole-h;
      const horizontalDrift=Math.hypot(this.point.x-plant.anchor.x,this.point.z-plant.anchor.z);
      if(h===null || clearance>.14*height || h-this.point.y>.22*height){
        plant.planted=false;plant.weight=0;
        continue;
      }
      if(frame.moving){
        // Use the uncorrected clip's foot lift as the swing signal. The wider
        // release threshold avoids relatching on tiny changes in terrain.
        if(plant.planted && (clearance>.065*height || horizontalDrift>.18*height)){
          plant.planted=false;
        }else if(!plant.planted && plant.weight<.05 && clearance<.025*height){
          plant.anchor.set(this.point.x,h,this.point.z);
          plant.planted=true;
        }
        plant.weight+=((plant.planted?1:0)-plant.weight)*(1-Math.exp(-dt*22));
        if(!plant.planted && horizontalDrift>.18*height)plant.weight=0;
      }
      if(frame.moving && !plant.planted && plant.weight<.01 && clearance>.025*height)continue;
      this.target.copy(this.point);this.target.y=h+sole;
      if(plant.weight>.001){
        const anchorHeight=frame.ground.height(plant.anchor.x,plant.anchor.z);
        if(anchorHeight===null){plant.planted=false;plant.weight=0;}
        else{
          this.target.x+=(plant.anchor.x-this.target.x)*plant.weight;
          this.target.y+=(anchorHeight+sole-this.target.y)*plant.weight;
          this.target.z+=(plant.anchor.z-this.target.z)*plant.weight;
        }
      }
      this.ik.solve(upper,lower,foot,this.target,.8+.2*plant.weight);
      const front=frame.ground.height(this.point.x+Math.sin(this.root.rotation.y)*.08,this.point.z+Math.cos(this.root.rotation.y)*.08);
      if(front!==null)this.rotate(`${side}Foot`,THREE.MathUtils.clamp(Math.atan2(front-h,.08),-.3,.3)*.6,0,0);
      // Source-derived feet have real toes/heels, not the old donor's shoe.
      // Correct only actual penetration using a bounded set of real skinned
      // sole vertices. Swing clearance and the Core actor root are preserved.
      if (this.nativeBody) for (let pass = 0; pass < 3; pass++) {
        this.root.updateWorldMatrix(true, true); this.nativeBody.updateMatrixWorld(true); this.nativeBody.skeleton.update();
        let lift = 0;
        for (const vertex of this.nativeSoleVertices[side]) {
          this.nativeBody.getVertexPosition(vertex, this.solePoint).applyMatrix4(this.nativeBody.matrixWorld);
          const support = frame.ground.height(this.solePoint.x, this.solePoint.z);
          if (support !== null) lift = Math.max(lift, support + .004 - this.solePoint.y);
        }
        if (lift < .0005) break;
        foot.getWorldPosition(this.target); this.target.y += Math.min(lift, height * .12);
        this.ik.solve(upper, lower, foot, this.target, 1);
      }
    }
    if(this.hasLastHand && this.handWeight>.001){
      const upper=this.rig.joints.get('rightArm'),lower=this.rig.joints.get('rightForearm'),hand=this.rig.joints.get('rightHand');
      if(upper && lower && hand){upper.getWorldPosition(this.point);
        // Outside reach retains the clip; never relocate the actor or target.
        if(this.point.distanceTo(this.lastHand)<this.root.scale.y*.65)this.ik.solve(upper,lower,hand,this.lastHand,this.handWeight);}
    }
  }
  private lowerPelvis(pelvis:THREE.Object3D,frame:ResidentMotionFrame,dt:number):number {
    const parent=pelvis.parent;
    if(!parent)return 0;
    const height=Math.max(.01,this.root.scale.y);
    let needed=0;
    for(const side of ['left','right'] as const){
      const plant=this.footPlant[side];
      if(!plant.planted||plant.weight<.05)continue;
      const thigh=this.rig.joints.get(`${side}Thigh`);
      const knee=this.rig.joints.get(`${side}Calf`);
      const ankle=this.rig.joints.get(`${side}Foot`);
      const ground=frame.ground.height(plant.anchor.x,plant.anchor.z);
      if(!thigh||!knee||!ankle||ground===null)continue;
      thigh.getWorldPosition(this.thighPoint);
      knee.getWorldPosition(this.kneePoint);
      ankle.getWorldPosition(this.anklePoint);
      const horizontal=Math.hypot(this.thighPoint.x-plant.anchor.x,this.thighPoint.z-plant.anchor.z);
      // Drop only if the existing solver's reach budget cannot accommodate
      // the anchored foot. A small bend reserve avoids straight knees.
      const reach=(this.thighPoint.distanceTo(this.kneePoint)+this.kneePoint.distanceTo(this.anklePoint))*.985;
      const vertical=Math.sqrt(Math.max(0,reach*reach-horizontal*horizontal));
      needed=Math.max(needed,(this.thighPoint.y-ground-this.footSole[side]*height-vertical)*plant.weight);
    }
    this.pelvisDrop+=(Math.min(needed,height*.075)-this.pelvisDrop)*(1-Math.exp(-dt*16));
    pelvis.getWorldPosition(this.pelvisWorld);
    this.pelvisWorld.y-=this.pelvisDrop;
    pelvis.position.copy(parent.worldToLocal(this.pelvisWorld));
    pelvis.updateWorldMatrix(false,true);
    return this.pelvisDrop;
  }

  private rotate(joint: ResidentJoint,x:number,y:number,z:number):void {
    const object=this.rig.joints.get(joint);if(!object)return;
    // Express axes in the resident heading frame, even for differently oriented rigs.
    object.getWorldQuaternion(this.worldRotation).invert();
    this.root.getWorldQuaternion(this.rootRotation);
    this.axis.set(1,0,0).applyQuaternion(this.rootRotation).applyQuaternion(this.worldRotation);this.rotation.setFromAxisAngle(this.axis,x);object.quaternion.multiply(this.rotation);
    this.axis.set(0,1,0).applyQuaternion(this.rootRotation).applyQuaternion(this.worldRotation);this.rotation.setFromAxisAngle(this.axis,y);object.quaternion.multiply(this.rotation);
    this.axis.set(0,0,1).applyQuaternion(this.rootRotation).applyQuaternion(this.worldRotation);this.rotation.setFromAxisAngle(this.axis,z);object.quaternion.multiply(this.rotation);
  }
}

