/**
 * The API layer: the only code that talks to the Tauri backend.
 * Stores and commands use these functions; components never do.
 */
export * as fs from './fs';
export * as connections from './connections';
export * as transfers from './transfers';
export * as system from './system';
export * as preview from './preview';
export { AppError, toAppError } from './ipc';

export type { ConflictPolicy } from './bindings/ConflictPolicy';
export type { EntryKind } from './bindings/EntryKind';
export type { ErrorCode } from './bindings/ErrorCode';
export type { FileEntry } from './bindings/FileEntry';
export type { Location } from './bindings/Location';
export type { Place } from './bindings/Place';
export type { PlaceKind } from './bindings/PlaceKind';
export type { S3ConnectionConfig } from './bindings/S3ConnectionConfig';
export type { S3ConnectionInput } from './bindings/S3ConnectionInput';
export type { S3Provider } from './bindings/S3Provider';
export type { SourceRef } from './bindings/SourceRef';
export type { TransferInfo } from './bindings/TransferInfo';
export type { TransferKind } from './bindings/TransferKind';
export type { TransferState } from './bindings/TransferState';
