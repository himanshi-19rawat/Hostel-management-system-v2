import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const SocketContext = createContext({ socket: null, connected: false, lastEvent: null });

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem('tqm_token');
    if (!user || !token) {
      setSocket(null);
      setConnected(false);
      return;
    }

    const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const s = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling']
    });

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));

    s.on('sos:new', (payload) => {
      setLastEvent({ type: 'sos:new', payload, ts: Date.now() });
      if (['admin', 'warden', 'security', 'parent'].includes(user.role)) {
        showToast(`EMERGENCY SOS: ${payload.triggered_by_name} at ${payload.location} — ${payload.message}`, 'error');
      }
    });

    s.on('sos:update', (payload) => {
      setLastEvent({ type: 'sos:update', payload, ts: Date.now() });
    });

    s.on('notice:new', (payload) => {
      setLastEvent({ type: 'notice:new', payload, ts: Date.now() });
      showToast(`New Notice: ${payload.title}`);
    });

    s.on('visitor:update', (payload) => {
      setLastEvent({ type: 'visitor:update', payload, ts: Date.now() });
    });

    s.on('gate:update', (payload) => {
      setLastEvent({ type: 'gate:update', payload, ts: Date.now() });
    });

    s.on('complaint:update', (payload) => {
      setLastEvent({ type: 'complaint:update', payload, ts: Date.now() });
      if (payload?.message) showToast(payload.message);
    });

    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, [user?.id]);

  return (
    <SocketContext.Provider value={{ socket, connected, lastEvent }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);
