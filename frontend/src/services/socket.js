import { io } from 'socket.io-client';

let socketInstance = null;

function resolveSocketBaseUrl() {
  const apiUrl = import.meta.env.VITE_API_URL;
  if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
    try {
      return new URL(apiUrl).origin;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function getChatSocket() {
  if (!socketInstance) {
    socketInstance = io(resolveSocketBaseUrl(), {
      path: '/socket.io',
      withCredentials: true,
      autoConnect: false,
      transports: ['websocket', 'polling'],
    });
  }
  return socketInstance;
}

export function connectChatSocket() {
  const sock = getChatSocket();
  if (!sock.connected) {
    sock.connect();
  }
  return sock;
}

export function disconnectChatSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
