import { useCallback, useEffect, useRef, useState } from 'react';
import type { AssetPart, AssetCategory, RemotePlayer, SpawnedProp, WorldEventLog } from '../lib/types';

interface UseMultiplayerVoiceOptions {
  roomId: string;
  playerId: string;
  displayName: string;
  onMarketBroadcast?: (event: { type: string; title: string; actorName: string; priceCredits: number }) => void;
}

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export function useMultiplayerVoice({
  roomId,
  playerId,
  displayName,
  onMarketBroadcast,
}: UseMultiplayerVoiceOptions) {
  const [connected, setConnected] = useState(false);
  const [players, setPlayers] = useState<RemotePlayer[]>([]);
  const [props, setProps] = useState<SpawnedProp[]>([]);
  const [events, setEvents] = useState<WorldEventLog[]>([]);
  const [voiceJoined, setVoiceJoined] = useState(false);
  const [muted, setMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const vadTimerRef = useRef<number | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteAudioRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const localPosRef = useRef<[number, number, number]>([0, 0, 12]);
  const mutedRef = useRef(false);
  const voiceJoinedRef = useRef(false);
  const onMarketRef = useRef(onMarketBroadcast);
  const remotePlayersPosRef = useRef<Map<string, [number, number, number]>>(new Map());
  const lastMoveSentRef = useRef(0);

  useEffect(() => {
    onMarketRef.current = onMarketBroadcast;
  }, [onMarketBroadcast]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    voiceJoinedRef.current = voiceJoined;
  }, [voiceJoined]);

  const pushEvent = useCallback((text: string, kind: WorldEventLog['kind'] = 'multiplayer') => {
    setEvents((prev) => [
      { id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text, kind, timestamp: Date.now() },
      ...prev.slice(0, 14),
    ]);
  }, []);

  const sendJson = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const closePeer = useCallback((remoteId: string) => {
    const pc = peersRef.current.get(remoteId);
    if (pc) {
      pc.close();
      peersRef.current.delete(remoteId);
    }
    const audioEl = remoteAudioRef.current.get(remoteId);
    if (audioEl) {
      audioEl.srcObject = null;
      audioEl.remove();
      remoteAudioRef.current.delete(remoteId);
    }
  }, []);

  const createPeerConnection = useCallback((remoteId: string, initiator: boolean) => {
    closePeer(remoteId);
    const pc = new RTCPeerConnection(ICE_CONFIG);
    peersRef.current.set(remoteId, pc);

    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        pc.addTrack(track, localStreamRef.current);
      }
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        sendJson({ type: 'rtc:ice', targetId: remoteId, payload: e.candidate });
      }
    };

    pc.ontrack = (e) => {
      const [stream] = e.streams;
      if (!stream) return;
      let audio = remoteAudioRef.current.get(remoteId);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        audio.style.display = 'none';
        document.body.appendChild(audio);
        remoteAudioRef.current.set(remoteId, audio);
      }
      audio.srcObject = stream;
      audio.volume = 0.85;
    };

    if (initiator) {
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer).then(() => offer))
        .then((offer) => {
          sendJson({ type: 'rtc:offer', targetId: remoteId, payload: offer });
        })
        .catch(() => {
          // ignore transient peer negotiation errors
        });
    }

    return pc;
  }, [closePeer, sendJson]);

  // Connect WebSocket for real-time multiplayer & WebRTC signaling
  useEffect(() => {
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = socket;

      socket.onopen = () => {
        if (disposed) return;
        setConnected(true);
        socket.send(JSON.stringify({
          type: 'join',
          roomId,
          playerId,
          displayName,
          position: localPosRef.current,
          rotationY: Math.PI,
          voiceJoined: voiceJoinedRef.current,
        }));
      };

      socket.onmessage = async (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        const type = String(msg.type || '');

        if (type === 'room:init') {
          const initialPlayers = Array.isArray(msg.players) ? (msg.players as RemotePlayer[]) : [];
          const others = initialPlayers.filter((p) => p.id !== playerId);
          setPlayers(others);
          remotePlayersPosRef.current.clear();
          others.forEach((p) => remotePlayersPosRef.current.set(p.id, p.position));
          setProps(Array.isArray(msg.props) ? (msg.props as SpawnedProp[]) : []);
          return;
        }

        if (type === 'player:joined') {
          const p = msg.player as RemotePlayer;
          if (!p || p.id === playerId) return;
          setPlayers((prev) => (prev.some((x) => x.id === p.id) ? prev : [...prev, p]));
          remotePlayersPosRef.current.set(p.id, p.position);
          pushEvent(`${p.displayName} entered the realm`, 'multiplayer');
          if (voiceJoinedRef.current && localStreamRef.current) {
            createPeerConnection(p.id, true);
          }
          return;
        }

        if (type === 'player:left') {
          const id = String(msg.playerId || '');
          closePeer(id);
          remotePlayersPosRef.current.delete(id);
          setPlayers((prev) => prev.filter((p) => p.id !== id));
          pushEvent(`${String(msg.displayName || 'Player')} left the realm`, 'multiplayer');
          return;
        }

        if (type === 'player:moved') {
          const id = String(msg.playerId || '');
          const pos = msg.position as [number, number, number];
          const rotY = Number(msg.rotationY) || 0;
          remotePlayersPosRef.current.set(id, pos);
          setPlayers((prev) =>
            prev.map((p) => (p.id === id ? { ...p, position: pos, rotationY: rotY } : p)),
          );
          // Distance-based spatial voice attenuation
          const audioEl = remoteAudioRef.current.get(id);
          if (audioEl && pos) {
            const dx = pos[0] - localPosRef.current[0];
            const dy = pos[1] - localPosRef.current[1];
            const dz = pos[2] - localPosRef.current[2];
            const d = Math.hypot(dx, dy, dz);
            audioEl.volume = Math.max(0.05, Math.min(1, 1 - d / 55));
          }
          return;
        }

        if (type === 'player:voice') {
          const id = String(msg.playerId || '');
          setPlayers((prev) =>
            prev.map((p) =>
              p.id === id
                ? { ...p, speaking: Boolean(msg.speaking), voiceJoined: Boolean(msg.voiceJoined) }
                : p,
            ),
          );
          return;
        }

        if (type === 'prop:spawned') {
          const prop = msg.prop as SpawnedProp;
          if (!prop?.id) return;
          setProps((prev) => (prev.some((x) => x.id === prop.id) ? prev : [...prev, prop]));
          pushEvent(`${prop.ownerName} deployed ${prop.name}`, 'multiplayer');
          return;
        }

        if (type === 'prop:removed') {
          const id = String(msg.propId || '');
          setProps((prev) => prev.filter((p) => p.id !== id));
          return;
        }

        if (type === 'world:event') {
          pushEvent(String(msg.text || ''), (msg.kind as WorldEventLog['kind']) || 'multiplayer');
          return;
        }

        if (type === 'market:listed' || type === 'market:sold') {
          const label =
            type === 'market:sold'
              ? `${String(msg.actorName)} purchased ${String(msg.title)} (${Number(msg.priceCredits) || 0} CR)`
              : `${String(msg.actorName)} listed ${String(msg.title)} (${Number(msg.priceCredits) || 0} CR)`;
          pushEvent(label, 'market');
          onMarketRef.current?.({
            type,
            title: String(msg.title || ''),
            actorName: String(msg.actorName || ''),
            priceCredits: Number(msg.priceCredits) || 0,
          });
          return;
        }

        // WebRTC signaling
        if (type === 'rtc:offer') {
          const fromId = String(msg.fromId || '');
          if (!fromId || !voiceJoinedRef.current) return;
          const pc = createPeerConnection(fromId, false);
          await pc.setRemoteDescription(new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendJson({ type: 'rtc:answer', targetId: fromId, payload: answer });
          return;
        }

        if (type === 'rtc:answer') {
          const fromId = String(msg.fromId || '');
          const pc = peersRef.current.get(fromId);
          if (pc && pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit));
          }
          return;
        }

        if (type === 'rtc:ice') {
          const fromId = String(msg.fromId || '');
          const pc = peersRef.current.get(fromId);
          if (pc && msg.payload) {
            await pc.addIceCandidate(new RTCIceCandidate(msg.payload as RTCIceCandidateInit));
          }
        }
      };

      socket.onclose = () => {
        setConnected(false);
        if (!disposed) {
          reconnectTimerRef.current = window.setTimeout(connect, 2200);
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      for (const id of Array.from(peersRef.current.keys())) {
        closePeer(id);
      }
    };
  }, [roomId, playerId, displayName, createPeerConnection, closePeer, pushEvent, sendJson]);

  const leaveVoice = useCallback(() => {
    if (vadTimerRef.current) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
      analyserRef.current = null;
    }
    for (const id of Array.from(peersRef.current.keys())) {
      closePeer(id);
    }
    setVoiceJoined(false);
    setMuted(false);
    setIsSpeaking(false);
    sendJson({ type: 'voice:state', speaking: false, voiceJoined: false });
  }, [closePeer, sendJson]);

  const joinVoice = useCallback(async () => {
    setVoiceError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Microphone capture is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      localStreamRef.current = stream;
      setVoiceJoined(true);
      setMuted(false);

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      let prevSpeaking = false;
      vadTimerRef.current = window.setInterval(() => {
        if (!analyserRef.current || mutedRef.current) {
          if (prevSpeaking) {
            prevSpeaking = false;
            setIsSpeaking(false);
            sendJson({ type: 'voice:state', speaking: false, voiceJoined: true });
          }
          return;
        }
        analyserRef.current.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        const avg = sum / dataArray.length;
        const speakingNow = avg > 22;
        if (speakingNow !== prevSpeaking) {
          prevSpeaking = speakingNow;
          setIsSpeaking(speakingNow);
          sendJson({ type: 'voice:state', speaking: speakingNow, voiceJoined: true });
        }
      }, 180);

      sendJson({ type: 'voice:state', speaking: false, voiceJoined: true });
      players.forEach((p) => {
        createPeerConnection(p.id, true);
      });
      pushEvent('Joined spatial voice channel', 'multiplayer');
    } catch {
      setVoiceError('Microphone access was denied. Enable mic permission to talk with players.');
    }
  }, [createPeerConnection, players, pushEvent, sendJson]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = !next;
        });
      }
      if (next) {
        setIsSpeaking(false);
        sendJson({ type: 'voice:state', speaking: false, voiceJoined: true });
      }
      return next;
    });
  }, [sendJson]);

  const sendMove = useCallback((position: [number, number, number], rotationY: number) => {
    localPosRef.current = position;
    const now = performance.now();
    if (now - lastMoveSentRef.current < 90) return;
    lastMoveSentRef.current = now;
    sendJson({ type: 'move', position, rotationY });
  }, [sendJson]);

  const spawnProp = useCallback((input: {
    name: string;
    category: AssetCategory;
    parts: AssetPart[];
    position?: [number, number, number];
    scale?: number;
  }) => {
    const pos = input.position || [
      localPosRef.current[0] + (Math.random() - 0.5) * 6,
      0,
      Math.max(-24, localPosRef.current[2] - 6),
    ];
    const prop: SpawnedProp = {
      id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: input.name,
      category: input.category,
      ownerId: playerId,
      ownerName: displayName,
      position: pos,
      rotationY: Math.random() * Math.PI * 2,
      scale: input.scale || 1.25,
      parts: input.parts,
    };
    sendJson({ type: 'prop:spawn', prop });
    // Optimistically display immediately if offline
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setProps((prev) => (prev.some((x) => x.id === prop.id) ? prev : [...prev, prop]));
    }
  }, [displayName, playerId, sendJson]);

  const broadcastMarketEvent = useCallback((
    type: 'market:listed' | 'market:sold',
    title: string,
    listingId: string,
    priceCredits: number,
  ) => {
    sendJson({ type, title, listingId, actorName: displayName, priceCredits });
  }, [displayName, sendJson]);

  const broadcastWorldEvent = useCallback((text: string, kind: WorldEventLog['kind'] = 'npc') => {
    sendJson({ type: 'world:event', text, kind });
    pushEvent(text, kind);
  }, [pushEvent, sendJson]);

  useEffect(() => {
    return () => {
      if (vadTimerRef.current) clearInterval(vadTimerRef.current);
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  return {
    connected,
    players,
    props,
    events,
    voiceJoined,
    muted,
    isSpeaking,
    voiceError,
    joinVoice,
    leaveVoice,
    toggleMute,
    sendMove,
    spawnProp,
    broadcastMarketEvent,
    broadcastWorldEvent,
    pushEvent,
  };
}
