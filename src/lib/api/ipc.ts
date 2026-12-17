import { invoke } from '@tauri-apps/api/core';
import type { ErrorCode } from './bindings/ErrorCode';
import type { ErrorInfo } from './bindings/ErrorInfo';

/** Error raised by any backend call. `code` is stable and translated by the UI. */
export class AppError extends Error {
  readonly code: ErrorCode;

  constructor(info: ErrorInfo) {
    super(info.message);
    this.name = 'AppError';
    this.code = info.code;
  }
}

function isErrorInfo(value: unknown): value is ErrorInfo {
  return typeof value === 'object' && value !== null && 'code' in value && 'message' in value;
}

export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (isErrorInfo(err)) return new AppError(err);
  return new AppError({ code: 'other', message: err instanceof Error ? err.message : String(err) });
}

/** Typed wrapper around `invoke` that always rejects with an {@link AppError}. */
export async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (err) {
    throw toAppError(err);
  }
}
