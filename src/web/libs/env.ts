/// <reference types="vite/client" />
// Web 側の環境変数（vite.config.ts の define 経由）
// Jest 環境では moduleNameMapper により src/__mocks__/web/libs/env.ts に差し替えられる
//
// BUG FIX: 以前は new Function('return import.meta.env') で読み込んでいたが、
// new Function で生成した関数はグローバルスコープで実行され import.meta が SyntaxError になるため、
// 常にデフォルト値 'wasm' が使われていた。解決策として import.meta.env を直接参照する。

import type { Flavor } from '../stores/flavorAtom';

let applicationFlavorOverride: Flavor | null = null;

/** テスト等でアプリケーション実行フレーバーを設定する */
export function setApplicationFlavor(value: Flavor): void {
  applicationFlavorOverride = value;
}

/** アプリケーション実行フレーバー。未指定・不正な値は 'wasm' */
export function getApplicationFlavor(): Flavor {
  if (applicationFlavorOverride !== null) return applicationFlavorOverride;
  const value = import.meta.env.VITE_APPLICATION_FLAVOR;
  return value === 'websocket' || value === 'wasm' ? value : 'wasm';
}

/** nospace コンパイラのバージョン (semver) */
export function getNospaceVersion(): string | undefined {
  return import.meta.env.VITE_NOSPACE_VERSION;
}

/** nospace-webui のバージョン (日付形式) */
export function getWebuiVersion(): string | undefined {
  return import.meta.env.VITE_WEBUI_VERSION;
}
