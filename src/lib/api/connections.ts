import type { S3ConnectionConfig } from './bindings/S3ConnectionConfig';
import type { S3ConnectionInput } from './bindings/S3ConnectionInput';
import { call } from './ipc';

export const listConnections = () => call<S3ConnectionConfig[]>('list_connections');

export const addConnection = (input: S3ConnectionInput) =>
  call<S3ConnectionConfig>('add_connection', { input });

export const updateConnection = (id: string, input: S3ConnectionInput) =>
  call<S3ConnectionConfig>('update_connection', { id, input });

export const removeConnection = (id: string) => call<void>('remove_connection', { id });

/** Checks credentials and bucket access without saving. `id` reuses a stored secret. */
export const testConnection = (input: S3ConnectionInput, id?: string) =>
  call<void>('test_connection', { input, id: id ?? null });
