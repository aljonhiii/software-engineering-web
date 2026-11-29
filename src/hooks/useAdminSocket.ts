import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

interface AdminSocketHandlers {
  onMachineStatus?: (payload: any) => void;
  onTransaction?: (payload: any) => void;
}

/** Same host rules as getApiBaseUrl(): go through the Vite proxy in dev, else the backend on :3000. */
function resolveSocketUrl(): string {
  const envUrl = (import.meta.env.VITE_SOCKET_URL || '').trim();
  if (envUrl && envUrl !== '/' && !envUrl.includes('localhost') && !envUrl.includes('127.0.0.1')) {
    return envUrl;
  }
  if (typeof window === 'undefined') return 'http://localhost:3000';
  const { protocol, hostname, port, origin } = window.location;
  if (port === '5173') return origin;
  return `${protocol}//${hostname}:3000`;
}

/** Live machine:status and transaction events from the shared backend. */
export function useAdminSocket(handlers: AdminSocketHandlers) {
  const handlersRef = useRef(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    const socket = io(resolveSocketUrl(), {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      reconnectionDelayMax: 5000,
    });
    const onStatus = (payload: any) => handlersRef.current.onMachineStatus?.(payload);
    const onTx = (payload: any) => handlersRef.current.onTransaction?.(payload);
    socket.on('machine:status', onStatus);
    socket.on('transaction:new', onTx);
    socket.on('transaction:updated', onTx);
    return () => {
      socket.off('machine:status', onStatus);
      socket.off('transaction:new', onTx);
      socket.off('transaction:updated', onTx);
      socket.disconnect();
    };
  }, []);
}

/** Admin shell events: the header refresh button and search box broadcast these. */
export const ADMIN_REFRESH_EVENT = 'admin:refresh';
export const ADMIN_SEARCH_EVENT = 'admin:search';
