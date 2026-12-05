import { atom } from 'jotai';
import type {
  ExecutionStatus,
  OutputEntry,
} from '../../interfaces/NospaceTypes';
import { flavorAtom, type Flavor } from './flavorAtom';
import {
  BACKEND_CAPABILITIES,
  DEFAULT_COMPILE_OPTION_CHOICES,
  type CompileOptionChoices,
} from '../services/backendCapabilities';

/** 現在の実行状態 */
export const executionStatusAtom = atom<ExecutionStatus>('idle');
/** 現在実行中のセッション ID */
export const currentSessionIdAtom = atom<string | null>(null);
/** 出力パネルに表示するエントリの一覧 */
export const outputEntriesAtom = atom<OutputEntry[]>([]);
/** 最後の実行の終了コード */
export const exitCodeAtom = atom<number | null>(null);

/**
 * 実行バックエンドの状態。Run / Compile の有効条件は `kind === 'ready'` で判断する。
 * - initializing: WASM のロード中 / サーバへの接続中
 * - ready: 実行可能
 * - disconnected: サーバとの接続が切れ、自動再接続中
 * - error: 初期化に失敗した、またはサーバから切断された（Retry で再生成できる）
 */
export type BackendState =
  | { kind: 'initializing' }
  | { kind: 'ready' }
  | { kind: 'disconnected' }
  | { kind: 'error'; message: string };

/** 実行バックエンドの状態 */
export const backendStateAtom = atom<BackendState>({ kind: 'initializing' });

/** 現在の flavor の backend が対応する機能（flavor から静的に決まる） */
export const backendCapabilitiesAtom = atom(
  (get) => BACKEND_CAPABILITIES[get(flavorAtom)]
);

/** backend から取得したコンパイルオプションの選択肢と、その取得元の flavor。取得前は null */
export const backendCompileChoicesAtom = atom<{
  flavor: Flavor;
  choices: CompileOptionChoices;
} | null>(null);

/**
 * UI に表示するコンパイルオプションの選択肢（現在の flavor の取得結果がなければ既定値）。
 * 取得元の flavor を比べ、flavor を切り替えた直後に旧 flavor の選択肢が見えないようにする。
 */
export const compileOptionChoicesAtom = atom((get) => {
  const flavor = get(flavorAtom);
  const fetched = get(backendCompileChoicesAtom);
  return fetched?.flavor === flavor
    ? fetched.choices
    : DEFAULT_COMPILE_OPTION_CHOICES[flavor];
});

/**
 * Run タブのバッチ入力。タブを切り替えても保持する（永続化はしない）。
 * タブのコンテナはアンマウントされるため、コンテナの state ではなく atom に置く
 */
export const batchInputAtom = atom('');
