import type { ObservationEvent } from './observation-feed';

export interface ObserverActionHandlers {
  createWorld: (seed: string) => void;
  replayCurrentSeed: (seed: string) => Promise<boolean>;
  navigateAfterViewCheckpoint: (navigate: () => void) => Promise<void>;
  createEarthWorld: (latitude: number, longitude: number) => boolean;
  setSimulationSpeed: (speed: number) => void;
  fastForwardDays: (days: number) => Promise<void>;
  clearFastForwardResult: () => void;
  moveObserver: (dx: number, dy: number) => void;
  recenterObserver: () => void;
  recoverRendering: () => void;
  setWorldViewOccluded?: (occluded: boolean) => void;
  selectResident: (residentId: string | null) => void;
  selectHumanTrace: (id: string | null, focus?: boolean) => void;
  selectSettlement: (id: string | null, focus?: boolean) => void;
  focusObservation: (event: ObservationEvent) => void;
  clearObservationFocus: () => void;
}

class ObserverActions {
  private handlers: ObserverActionHandlers | null = null;

  bind(handlers: ObserverActionHandlers): () => void {
    this.handlers = handlers;

    return () => {
      if (this.handlers === handlers) this.handlers = null;
    };
  }

  createWorld(seed: string): void {
    this.handlers?.createWorld(seed);
  }

  async replayCurrentSeed(seed: string): Promise<boolean> {
    return await this.handlers?.replayCurrentSeed(seed) ?? false;
  }

  async navigateAfterViewCheckpoint(navigate: () => void): Promise<void> {
    await this.handlers?.navigateAfterViewCheckpoint(navigate);
  }

  createEarthWorld(latitude: number, longitude: number): boolean {
    return this.handlers?.createEarthWorld(latitude, longitude) ?? false;
  }

  setSimulationSpeed(speed: number): void {
    this.handlers?.setSimulationSpeed(speed);
  }

  async fastForwardDays(days: number): Promise<void> {
    await this.handlers?.fastForwardDays(days);
  }

  clearFastForwardResult(): void {
    this.handlers?.clearFastForwardResult();
  }

  moveObserver(dx: number, dy: number): void {
    this.handlers?.moveObserver(dx, dy);
  }

  recenterObserver(): void {
    this.handlers?.recenterObserver();
  }

  recoverRendering(): void {
    this.handlers?.recoverRendering();
  }

  setWorldViewOccluded(occluded: boolean): void {
    this.handlers?.setWorldViewOccluded?.(occluded);
  }

  selectResident(residentId: string | null): void {
    this.handlers?.selectResident(residentId);
  }

  selectHumanTrace(id: string | null, focus = false): void {
    this.handlers?.selectHumanTrace(id, focus);
  }

  selectSettlement(id: string | null, focus = false): void {
    this.handlers?.selectSettlement(id, focus);
  }

  focusObservation(event: ObservationEvent): void {
    this.handlers?.focusObservation(event);
  }

  clearObservationFocus(): void {
    this.handlers?.clearObservationFocus();
  }

  get ready(): boolean {
    return this.handlers !== null;
  }
}

export const observerActions = new ObserverActions();
