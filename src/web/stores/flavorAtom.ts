import { atom } from 'jotai';
import { getApplicationFlavor } from '../libs/env';

/** 実行バックエンドの種別 */
export type Flavor = 'wasm' | 'websocket';

/** 選択可能な flavor。テストで env を設定できるよう、初回アクセス時に求める */
export const availableFlavorsAtom = atom<readonly Flavor[]>(() =>
  getApplicationFlavor() === 'websocket' ? ['wasm', 'websocket'] : ['wasm']
);

/** 選択中の flavor。既定値は VITE_APPLICATION_FLAVOR（未設定なら 'wasm'） */
export const flavorAtom = atom<Flavor>(getApplicationFlavor());
