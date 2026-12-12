import { useSyncExternalStore } from 'react';
import { observerStore, type ObserverSnapshot } from './observer-store';

export function useObserverSnapshot(): ObserverSnapshot {
  return useSyncExternalStore(
    observerStore.subscribe,
    observerStore.getSnapshot,
    observerStore.getSnapshot,
  );
}

export function useObserverPresentationSnapshot(): ObserverSnapshot {
  return useSyncExternalStore(
    observerStore.subscribe,
    observerStore.getPresentationSnapshot,
    observerStore.getPresentationSnapshot,
  );
}

export function useFastForwardSnapshot() {
  return useSyncExternalStore(
    observerStore.subscribe,
    observerStore.getFastForwardSnapshot,
    observerStore.getFastForwardSnapshot,
  );
}
