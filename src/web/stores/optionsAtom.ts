import { atom } from 'jotai';
import {
  DEFAULT_MAX_MEMORY_CELLS,
  DEFAULT_MAX_TOTAL_STEPS,
  DEFAULT_STEP_BUDGET,
} from '../libs/executionLimits';
import type {
  CompileOptions,
  ExecutionOptions,
} from '../../interfaces/NospaceTypes';

/** コンパイルオプション */
export const compileOptionsAtom = atom<CompileOptions>({
  language: 'standard',
  target: 'ws',
  stdExtensions: ['alloc'],
  optPasses: ['all'],
});

/** 実行オプション */
export const executionOptionsAtom = atom<ExecutionOptions>({
  debug: false,
  strictHeap: false,
  randomizeHeap: false,
  maxMemoryCells: DEFAULT_MAX_MEMORY_CELLS,
  inputMode: 'batch',
  stepBudget: DEFAULT_STEP_BUDGET,
  maxTotalSteps: DEFAULT_MAX_TOTAL_STEPS,
  optPasses: [],
});
