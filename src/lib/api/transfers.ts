import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type { ConflictPolicy } from './bindings/ConflictPolicy';
import type { TransferInfo } from './bindings/TransferInfo';
import type { TransferRequest } from './bindings/TransferRequest';
import { call } from './ipc';

const TRANSFER_EVENT = 'transfer://update';

export const enqueueTransfer = (request: TransferRequest) =>
  call<TransferInfo>('enqueue_transfer', { request });

export const cancelTransfer = (id: string) => call<void>('cancel_transfer', { id });

export const resolveTransfer = (id: string, policy: ConflictPolicy) =>
  call<void>('resolve_transfer', { id, policy });

export const listTransfers = () => call<TransferInfo[]>('list_transfers');

export const clearFinishedTransfers = () => call<void>('clear_finished_transfers');

export function onTransferUpdate(handler: (info: TransferInfo) => void): Promise<UnlistenFn> {
  return listen<TransferInfo>(TRANSFER_EVENT, (event) => handler(event.payload));
}
