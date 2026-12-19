import {
  CheckResultType,
  CheckResultSchema,
  SuccessIOSingleSchema,
  SuccessIOMultiSchema,
  CompileErrorSchema,
  ParseErrorSchema,
  ParsedCheckResult,
} from '../../interfaces/CheckResultSchema';

/** JSON 文字列から check.json スキーマを解析する。パース失敗時は null */
export function parseCheckResult(json: string): ParsedCheckResult | null {
  try {
    const obj = JSON.parse(json);
    const resultType = detectCheckResultType(obj);
    return {
      resultType,
      schema: resultType === 'unknown' ? null : (obj as CheckResultSchema),
      rawJson: json,
    };
  } catch {
    return null;
  }
}

/**
 * オブジェクトから check.json の型を自動判定
 *
 * 判定の優先順位:
 * 1. trace_hit_counts フィールドの有無（最優先）
 * 2. type フィールドの値
 * 3. 追加のフィールド（cases, stdin, stdout, contains, phase）
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function detectCheckResultType(obj: any): CheckResultType {
  if (!obj || typeof obj !== 'object') {
    return 'unknown';
  }

  if (Array.isArray(obj.trace_hit_counts)) {
    return 'success_trace';
  }

  if (obj.type === 'success_io') {
    if (Array.isArray(obj.cases)) {
      return 'success_io_multi';
    }
    if ('stdin' in obj && 'stdout' in obj) {
      return 'success_io_single';
    }
    return 'unknown';
  }

  if (obj.type === 'compile_error' && Array.isArray(obj.contains)) {
    return 'compile_error';
  }

  if (obj.type === 'parse_error' && typeof obj.phase === 'string') {
    return 'parse_error';
  }

  return 'unknown';
}

/** check.json スキーマを整形した JSON 文字列に変換する */
export function serializeCheckResult(schema: CheckResultSchema): string {
  return JSON.stringify(schema, null, 2);
}

/** check.json スキーマを検証し、エラーメッセージ配列を返す（問題なければ空配列） */
export function validateCheckResult(schema: CheckResultSchema): string[] {
  const errors: string[] = [];

  // SuccessTraceSchema
  if ('trace_hit_counts' in schema) {
    const counts = schema.trace_hit_counts;
    if (!Array.isArray(counts) || counts.length === 0) {
      errors.push('trace_hit_counts must be a non-empty array');
    } else {
      counts.forEach((count, index) => {
        if (!Number.isInteger(count) || count < 0) {
          errors.push(
            `trace_hit_counts[${index}] must be a non-negative integer`
          );
        }
      });
    }
  }

  // SuccessIOSingleSchema（cases がない場合）
  if ('stdin' in schema && !('cases' in schema)) {
    const s = schema as SuccessIOSingleSchema;
    if (typeof s.stdin !== 'string') {
      errors.push('stdin must be a string');
    }
    if (typeof s.stdout !== 'string') {
      errors.push('stdout must be a string');
    }
  }

  // SuccessIOMultiSchema
  if ('cases' in schema) {
    const s = schema as SuccessIOMultiSchema;
    if (!Array.isArray(s.cases) || s.cases.length === 0) {
      errors.push('cases must be a non-empty array');
    } else {
      s.cases.forEach((testCase, index) => {
        if (!testCase.name || typeof testCase.name !== 'string') {
          errors.push(`cases[${index}].name must be a non-empty string`);
        }
        if (typeof testCase.stdin !== 'string') {
          errors.push(`cases[${index}].stdin must be a string`);
        }
        if (typeof testCase.stdout !== 'string') {
          errors.push(`cases[${index}].stdout must be a string`);
        }
      });
    }
  }

  // CompileErrorSchema
  if (schema.type === 'compile_error') {
    const s = schema as CompileErrorSchema;
    if (!Array.isArray(s.contains) || s.contains.length === 0) {
      errors.push('contains must be a non-empty array');
    } else {
      s.contains.forEach((str, index) => {
        if (typeof str !== 'string') {
          errors.push(`contains[${index}] must be a string`);
        }
      });
    }
  }

  // ParseErrorSchema
  if (schema.type === 'parse_error') {
    const s = schema as ParseErrorSchema;
    if (s.phase !== 'tree' && s.phase !== 'tokenize') {
      errors.push('phase must be "tree" or "tokenize"');
    }
    if (s.contains !== undefined) {
      if (!Array.isArray(s.contains)) {
        errors.push('contains must be an array');
      } else {
        s.contains.forEach((str, index) => {
          if (typeof str !== 'string') {
            errors.push(`contains[${index}] must be a string`);
          }
        });
      }
    }
  }

  return errors;
}

/** 新規作成時のデフォルトのスキーマ（unknown の場合は null） */
export function createEmptySchema(
  type: CheckResultType
): CheckResultSchema | null {
  switch (type) {
    case 'success_trace':
      return { trace_hit_counts: [1] };
    case 'success_io_single':
      return { type: 'success_io', stdin: '', stdout: '' };
    case 'success_io_multi':
      return {
        type: 'success_io',
        cases: [{ name: 'case1', stdin: '', stdout: '' }],
      };
    case 'compile_error':
      return { type: 'compile_error', contains: [''] };
    case 'parse_error':
      return { type: 'parse_error', phase: 'tree' };
    default:
      return null;
  }
}
