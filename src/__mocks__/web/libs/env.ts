// Mock for Jest environment

import type { Flavor } from '../../../web/stores/flavorAtom';

let applicationFlavorOverride: Flavor | null = null;

export function setApplicationFlavor(value: Flavor): void {
  applicationFlavorOverride = value;
}

export function getApplicationFlavor(): Flavor {
  return applicationFlavorOverride ?? 'wasm';
}

export function getNospaceVersion(): string | undefined {
  return '1.0.0';
}

export function getWebuiVersion(): string | undefined {
  return '2026.03.08';
}
