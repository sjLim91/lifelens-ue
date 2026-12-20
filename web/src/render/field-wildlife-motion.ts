import type { WildlifeAnimalObservation, WildlifeSpecies } from '../runtime/core-types';
import { wildlifeRigClip, wildlifeVisualStepContinuous, wildlifeVisualTravelMultiplier, type WildlifeRigClip } from './wildlife-motion';

export const FIELD_WILDLIFE_ATLAS = { cell: 80, deerCell: 112, directions: 8, frames: 4, anchor: .74, fishAnchor: .5 } as const;
export const FIELD_WILDLIFE_CLIPS = ['idle', 'walk', 'run', 'hunt', 'forage', 'drink', 'rest'] as const;
export const FIELD_WILDLIFE_FISH_CLIPS = ['idle', 'swim'] as const;

const sizes: Record<WildlifeSpecies, number> = {
  Hare: .48, Deer: 1.65, Wolf: 1.22, Tiger: 1.58, FreshwaterFish: .47,
};

const maturityDays: Record<WildlifeSpecies, number> = {
  Hare: 35, Deer: 420, Wolf: 600, Tiger: 900, FreshwaterFish: 75,
};

export function fieldWildlifeSize(animal: WildlifeAnimalObservation): number {
  const maturity = Number.isFinite(animal.ageDays)
    ? Math.max(0, Math.min(1, animal.ageDays / maturityDays[animal.species])) : 1;
  return sizes[animal.species] * (.45 + .55 * maturity);
}

export interface FieldWildlifeFrame {
  gridX: number;
  gridY: number;
  direction: number;
  clip: WildlifeRigClip;
  phase: number;
}

interface Track {
  species: WildlifeSpecies;
  behavior: WildlifeAnimalObservation['behavior'];
  travelBehavior: WildlifeAnimalObservation['behavior'];
  fromX: number;
  fromY: number;
  targetX: number;
  targetY: number;
  started: number;
  duration: number;
  direction: number;
  phaseOffset: number;
}

function fieldWildlifePosition(track: Track, time: number) {
  const progress = track.duration > 0 ? Math.min(1, Math.max(0, (time - track.started) / track.duration)) : 1;
  return {
    gridX: track.fromX + (track.targetX - track.fromX) * progress,
    gridY: track.fromY + (track.targetY - track.fromY) * progress,
    moving: progress < 1,
  };
}

/** Field animation follows each observed animal ID and never extrapolates. */
export class FieldWildlifeMotion {
  private readonly tracks = new Map<string, Track>();

  retain(animals: readonly WildlifeAnimalObservation[]): void {
    const observed = new Set(animals.map(animal => animal.id));
    for (const id of this.tracks.keys()) if (!observed.has(id)) this.tracks.delete(id);
  }

  reset(): void { this.tracks.clear(); }

  frame(animal: WildlifeAnimalObservation, time: number, snapToObservation = false): FieldWildlifeFrame {
    const { id, species, gridX, gridY } = animal;
    let track = this.tracks.get(id);
    const restingAtLastObservation = track?.species === species
      && track.behavior !== 'Rest' && animal.behavior === 'Rest'
      && track.targetX === gridX && track.targetY === gridY;
    if (!track || track.species !== species) {
      let hash = 0;
      for (const char of id) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
      track = {
        species, behavior: animal.behavior, travelBehavior: animal.behavior,
        fromX: gridX, fromY: gridY, targetX: gridX, targetY: gridY,
        started: time, duration: 0, direction: hash % 8, phaseOffset: (hash % 97) / 97,
      };
      this.tracks.set(id, track);
    } else if (track.targetX !== gridX || track.targetY !== gridY) {
      const current = fieldWildlifePosition(track, time);
      const dx = gridX - current.gridX, dy = gridY - current.gridY;
      const distance = Math.hypot(dx, dy);
      // Discontinuities, including jumps after a hidden tab or fast forward,
      // rebase instead of inventing a trip across the terrain.
      const continuous = wildlifeVisualStepContinuous(gridX - track.targetX, gridY - track.targetY, 1, species)
        && wildlifeVisualStepContinuous(dx, dy, 1, species);
      track.fromX = continuous ? current.gridX : gridX;
      track.fromY = continuous ? current.gridY : gridY;
      track.targetX = gridX;
      track.targetY = gridY;
      track.started = time;
      track.travelBehavior = animal.behavior;
      track.duration = continuous && distance > .001 ? 400 / wildlifeVisualTravelMultiplier(animal.behavior) : 0;
      if (continuous && distance > .001) {
        // Atlas rotations are clockwise as viewed from above.
        track.direction = (Math.round(Math.atan2(-dx, dy) * 4 / Math.PI) + 8) % 8;
      }
    }
    track.behavior = animal.behavior;
    if (snapToObservation || restingAtLastObservation) {
      // Pause or a newly observed rest at the same Core destination ends the
      // display-only travel tail. A new position during Rest is still real.
      track.fromX = track.targetX = gridX;
      track.fromY = track.targetY = gridY;
      track.started = time;
      track.duration = 0;
    }
    const { gridX: x, gridY: y, moving } = fieldWildlifePosition(track, time);
    // A behavior-only observation cannot relabel an existing travel segment.
    // Missing labels keep the legacy generic travel fallback.
    const clipBehavior = moving && animal.behavior !== undefined ? track.travelBehavior : animal.behavior;
    const clip = wildlifeRigClip(species, clipBehavior, moving ? 1 : 0, 1);
    const period = clip === 'run' || clip === 'hunt' ? 480
      : clip === 'walk' || clip === 'swim' ? 820 : 2200;
    return { gridX: x, gridY: y, direction: track.direction, clip, phase: (time / period + track.phaseOffset) % 1 };
  }
}
