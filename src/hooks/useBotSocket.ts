import { useState, useEffect, useRef, useCallback } from 'react';
import { TelemetryEvent } from '../types';

export type SocketStatus = 'CONNECTING' | 'CONNECTED' | 'DISCONNECTED';

interface UseBotSocketOptions {
  url?: string;
  maxEvents?: number;
  autoConnect?: boolean;
}

export function useBotSocket(options: UseBotSocketOptions = {}) {
  const {
    url = (import.meta as any).env?.VITE_WS_FEED_URL || 'ws://localhost:8000/ws/live-feed',
    maxEvents = 250,
    autoConnect = true,
  } = options;

  const [status, setStatus] = useState<SocketStatus>('CONNECTING');
  const [events, setEvents] = useState<TelemetryEvent[]>([]);
  const [isPausedStream, setIsPausedStream] = useState(false);

  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const pingIntervalRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const mountedRef = useRef(true);

  // Initial welcome event if socket is connecting
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const addEvent = useCallback((event: TelemetryEvent) => {
    if (!mountedRef.current) return;
    setEvents((prev) => {
      const next = [event, ...prev];
      if (next.length > maxEvents) {
        return next.slice(0, maxEvents);
      }
      return next;
    });
  }, [maxEvents]);

  const clearLogs = useCallback(() => {
    setEvents([]);
  }, []);

  const connect = useCallback(() => {
    if (socketRef.current && (socketRef.current.readyState === WebSocket.OPEN || socketRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      setStatus('CONNECTING');
      const ws = new WebSocket(url);
      socketRef.current = ws;

      ws.onopen = () => {
        if (!mountedRef.current) return;
        setStatus('CONNECTED');
        reconnectAttemptsRef.current = 0;

        addEvent({
          id: Date.now(),
          eventType: 'WS_CONNECTED',
          stage: 'POLLER',
          status: 'success',
          message: `WebSocket connected to live telemetry stream: ${url}`,
          timestamp: new Date().toISOString(),
        });

        // Start ping heartbeat
        if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'PING' }));
          }
        }, 15000);
      };

      ws.onmessage = (event) => {
        if (!mountedRef.current || isPausedStream) return;
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'PONG') return;

          const telemetry: TelemetryEvent = {
            id: payload.id || Date.now(),
            eventType: payload.eventType || 'LOG',
            stage: payload.stage || 'POLLER',
            status: payload.status || 'info',
            message: payload.message || 'Event received',
            data: payload.data,
            timestamp: payload.timestamp || new Date().toISOString(),
          };
          addEvent(telemetry);
        } catch {
          // Non-JSON message fallback
          addEvent({
            id: Date.now(),
            eventType: 'RAW_LOG',
            stage: 'POLLER',
            status: 'info',
            message: String(event.data),
            timestamp: new Date().toISOString(),
          });
        }
      };

      ws.onerror = () => {
        // Silently handle error; onclose will handle reconnect
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;
        setStatus('DISCONNECTED');
        if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);

        // Schedule reconnect with backoff
        const attempt = reconnectAttemptsRef.current;
        const delay = Math.min(1000 * Math.pow(1.5, attempt), 10000);
        reconnectAttemptsRef.current += 1;

        if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = window.setTimeout(() => {
          if (mountedRef.current) {
            connect();
          }
        }, delay);
      };
    } catch {
      setStatus('DISCONNECTED');
    }
  }, [url, addEvent, isPausedStream]);

  useEffect(() => {
    if (autoConnect) {
      connect();
    }
    return () => {
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      if (socketRef.current) {
        socketRef.current.close();
      }
    };
  }, [autoConnect, connect]);

  return {
    status,
    events,
    clearLogs,
    injectEvent: addEvent,
    isPausedStream,
    setIsPausedStream,
    reconnect: connect,
  };
}
