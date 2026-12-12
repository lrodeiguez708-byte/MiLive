import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  getDatabase, ref, get, set, remove, onValue, onDisconnect, push, query, limitToLast
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-database.js';
import { Room, RoomEvent, Track } from 'https://esm.sh/livekit-client@2.15.3';
import { API_BASE_URL } from './api-config.js';

const firebaseConfig = {
  apiKey: 'AIzaSyCqxldUuKnaEanWmoZp-qfQOixf85gKyKM',
  authDomain: 'milive-1d50a.firebaseapp.com',
  databaseURL: 'https://milive-1d50a-default-rtdb.firebaseio.com',
  projectId: 'milive-1d50a',
  storageBucket: 'milive-1d50a.firebasestorage.app',
  messagingSenderId: '771789005726',
  appId: '1:771789005726:web:388b8ef29624564bcfac8f'
};
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const $ = selector => document.querySelector(selector);
const roomInput = $('#room');
const nameInput = $('#displayName');
const videos = $('#videos');
const liveChat = $('#liveChat');
const params = new URLSearchParams(location.search);
let currentUser;
let room;
let activeRoomId;
let hostMode = true;
let isJoined = false;
let disconnectSession;
let disconnectViewer;
const listeners = [];

function status(text) {
  $('#status').textContent = text;
}

function setLiveState(text, active = false) {
  $('#liveState').textContent = `${active ? '● EN VIVO' : '●'} ${text}`;
}

function platformUrl(raw, allowedHosts) {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && allowedHosts.some(host =>
      url.hostname === host || url.hostname.endsWith(`.${host}`)
    ) ? url.href : null;
  } catch {
    return null;
  }
}

function restoreSocialSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(`milive-social-${currentUser.uid}`) || '{}');
    $('#facebookUrl').value = saved.facebook || '';
    $('#tiktokUrl').value = saved.tiktok || '';
  } catch (error) {
    console.error('No se pudieron leer los enlaces sociales guardados.', error);
    socialStatus('No se pudieron cargar los enlaces guardados.');
  }
}

function socialStatus(text) {
  $('#socialStatus').textContent = text;
}

async function tokenFor(roomId, displayName, host) {
  const idToken = await currentUser.getIdToken();
  if (API_BASE_URL.includes('YOUR_ACCOUNT_SUBDOMAIN')) {
    throw new Error('Configura la URL de Cloudflare Workers en api-config.js.');
  }
  const response = await fetch(`${API_BASE_URL}/api/livekit-token`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${idToken}`
    },
    body: JSON.stringify({ roomName: roomId, displayName, host })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'No se pudo obtener acceso al Live.');
  return data;
}

function attachTrack(track) {
  const element = track.attach();
  if (track.kind === Track.Kind.Video) {
    element.className = 'video';
    element.playsInline = true;
  } else {
    element.autoplay = true;
  }
  videos.append(element);
}

function addChatLine(message) {
  const line = document.createElement('p');
  line.className = 'muted';
  line.textContent = message.kind === 'heart'
    ? `${message.name || 'Usuario'} envió ❤️`
    : `${message.name || 'Usuario'}: ${message.text || ''}`;
  liveChat.append(line);
  while (liveChat.children.length > 40) liveChat.firstElementChild.remove();
  liveChat.scrollTop = liveChat.scrollHeight;
}

function showReaction() {
  const heart = document.createElement('span');
  heart.textContent = '❤️';
  heart.setAttribute('aria-hidden', 'true');
  heart.style.cssText = `position:absolute;right:${15 + Math.random() * 65}%;bottom:8px;font-size:30px;pointer-events:none;animation:ml-float 1.5s ease-out forwards`;
  videos.append(heart);
  setTimeout(() => heart.remove(), 1600);
}

async function sendChat(kind = 'text') {
  const text = $('#chatText').value.trim();
  if (!currentUser || !activeRoomId || !isJoined || (kind === 'text' && !text)) return;
  $('#sendChat').disabled = true;
  try {
    const messages = ref(db, `liveChat/${activeRoomId}`);
    await push(messages, {
      uid: currentUser.uid,
      name: currentUser.displayName || currentUser.email || 'Usuario',
      kind,
      text: kind === 'heart' ? '' : text,
      createdAt: Date.now()
    });
    if (kind === 'text') $('#chatText').value = '';
    else showReaction();
  } catch (error) {
    status(`No se pudo enviar al chat: ${error.message}`);
  } finally {
    $('#sendChat').disabled = false;
  }
}

function observeSession(roomId) {
  listeners.push(onValue(ref(db, `liveSessions/${roomId}`), snapshot => {
    const session = snapshot.val();
    if (!session?.active) {
      setLiveState('Sin transmisión');
      $('#start').disabled = true;
      if (isJoined && !hostMode) leave(false).catch(error => status(error.message));
      return;
    }
    if (!hostMode) {
      roomInput.value = session.title || 'Transmisión en vivo';
      setLiveState('En vivo', true);
      $('#start').disabled = false;
    }
  }, error => status(`No se pudo comprobar la transmisión: ${error.message}`)));
}

async function startOrJoin() {
  if (!currentUser) return status('Inicia sesión para continuar.');
  if (isJoined) return;
  const roomId = hostMode ? currentUser.uid : params.get('room');
  const displayName = nameInput.value.trim();
  if (!roomId || !displayName) return status('Escribe tu nombre para mostrar.');
  activeRoomId = roomId;
  $('#start').disabled = true;
  status(hostMode ? 'Preparando la transmisión…' : 'Conectando con la transmisión…');
  try {
    let sessionRef;
    if (hostMode) {
      sessionRef = ref(db, `liveSessions/${roomId}`);
      await set(sessionRef, {
        hostUid: currentUser.uid,
        hostName: displayName,
        title: roomInput.value.trim() || 'MiLive en vivo',
        active: true,
        startedAt: Date.now()
      });
      disconnectSession = onDisconnect(sessionRef);
      await disconnectSession.remove();
    } else {
      const session = (await get(ref(db, `liveSessions/${roomId}`))).val();
      if (!session?.active) throw new Error('Esta transmisión ya terminó o no está disponible.');
      const viewerRef = ref(db, `liveViewers/${roomId}/${currentUser.uid}`);
      await set(viewerRef, true);
      disconnectViewer = onDisconnect(viewerRef);
      await disconnectViewer.remove();
    }

    const credentials = await tokenFor(roomId, displayName, hostMode);
    room = new Room({ adaptiveStream: true, dynacast: true });
    room.on(RoomEvent.TrackSubscribed, track => attachTrack(track));
    room.on(RoomEvent.TrackUnsubscribed, track => track.detach().forEach(element => element.remove()));
    room.on(RoomEvent.Disconnected, () => {
      if (isJoined) status('La conexión terminó. Puedes volver a intentarlo.');
      isJoined = false;
    });
    if (RoomEvent.Reconnecting) room.on(RoomEvent.Reconnecting, () => {
      setLiveState('Reconectando…');
      status('Conexión inestable; intentando reconectar…');
    });
    if (RoomEvent.Reconnected) room.on(RoomEvent.Reconnected, () => {
      setLiveState('En vivo', true);
      status('Conexión restablecida.');
    });
    room.on(RoomEvent.LocalTrackPublished, publication => {
      if (hostMode && publication.track) attachTrack(publication.track);
    });
    await room.connect(credentials.url, credentials.token);
    if (hostMode) await room.localParticipant.enableCameraAndMicrophone();
    isJoined = true;
    $('#start').textContent = hostMode ? 'Transmisión activa' : 'Conectado';
    $('#stop').disabled = false;
    $('#sendChat').disabled = false;
    $('#react').disabled = false;
    setLiveState('En vivo', true);
    status(hostMode ? 'Estás transmitiendo en vivo.' : 'Conectado a la transmisión.');
    listeners.push(onValue(ref(db, `liveViewers/${roomId}`), snapshot => {
      const count = snapshot.numChildren();
      $('#viewerCount').textContent = `${count} ${count === 1 ? 'espectador' : 'espectadores'}`;
    }, error => status(`No se pudo cargar el contador: ${error.message}`)));
    listeners.push(onValue(query(ref(db, `liveChat/${roomId}`), limitToLast(40)), snapshot => {
      liveChat.replaceChildren();
      snapshot.forEach(child => addChatLine(child.val() || {}));
    }, error => status(`No se pudo cargar el chat: ${error.message}`)));
  } catch (error) {
    if (hostMode && activeRoomId) await remove(ref(db, `liveSessions/${activeRoomId}`)).catch(() => {});
    if (!hostMode && activeRoomId) await remove(ref(db, `liveViewers/${activeRoomId}/${currentUser.uid}`)).catch(() => {});
    status(`No se pudo conectar: ${error.message}`);
    setLiveState('Sin transmisión');
    $('#start').disabled = false;
  }
}

async function leave(updateStatus = true) {
  const roomId = activeRoomId;
  if (room) {
    await room.disconnect();
    room = null;
  }
  if (hostMode && roomId && currentUser) {
    await remove(ref(db, `liveSessions/${roomId}`));
  } else if (roomId && currentUser) {
    await remove(ref(db, `liveViewers/${roomId}/${currentUser.uid}`));
  }
  listeners.splice(0).forEach(stop => stop());
  activeRoomId = null;
  isJoined = false;
  videos.replaceChildren();
  liveChat.replaceChildren();
  $('#start').disabled = false;
  $('#stop').disabled = true;
  $('#sendChat').disabled = true;
  $('#react').disabled = true;
  $('#viewerCount').textContent = '0 espectadores';
  setLiveState('Sin transmisión');
  if (updateStatus) status(hostMode ? 'Transmisión finalizada.' : 'Saliste de la transmisión.');
}

$('#saveSocial').addEventListener('click', () => {
  if (!currentUser) return socialStatus('Inicia sesión primero.');
  const facebook = $('#facebookUrl').value.trim();
  const tikTok = $('#tiktokUrl').value.trim();
  if (facebook && !platformUrl(facebook, ['facebook.com', 'fb.watch'])) return socialStatus('Introduce un enlace HTTPS válido de Facebook.');
  if (tikTok && !platformUrl(tikTok, ['tiktok.com'])) return socialStatus('Introduce un enlace HTTPS válido de TikTok.');
  localStorage.setItem(`milive-social-${currentUser.uid}`, JSON.stringify({ facebook, tiktok }));
  socialStatus('Configuración social guardada en este dispositivo.');
});

function openSocial(value, hosts) {
  const url = platformUrl(value, hosts);
  if (!url) return socialStatus('Primero guarda un enlace válido.');
  window.open(url, '_blank', 'noopener,noreferrer');
}
$('#openFacebook').addEventListener('click', () => openSocial($('#facebookUrl').value, ['facebook.com', 'fb.watch']));
$('#openTikTok').addEventListener('click', () => openSocial($('#tiktokUrl').value, ['tiktok.com']));
$('#start').addEventListener('click', startOrJoin);
$('#stop').addEventListener('click', () => leave());
$('#sendChat').addEventListener('click', () => sendChat());
$('#chatText').addEventListener('keydown', event => {
  if (event.key === 'Enter') sendChat();
});
$('#react').addEventListener('click', () => sendChat('heart'));
$('#fullscreen').addEventListener('click', async () => {
  try {
    if (videos.requestFullscreen) await videos.requestFullscreen();
  } catch (error) {
    status(`No se pudo abrir pantalla completa: ${error.message}`);
  }
});
$('#back').addEventListener('click', () => {
  if (isJoined) leave().finally(() => history.length > 1 ? history.back() : location.assign('./'));
  else history.length > 1 ? history.back() : location.assign('./');
});

onAuthStateChanged(auth, user => {
  currentUser = user;
  if (!user) {
    status('Debes iniciar sesión para iniciar o ver un Live.');
    $('#start').disabled = true;
    return;
  }
  nameInput.value = user.displayName || user.email || '';
  const requestedRoom = params.get('room');
  hostMode = !requestedRoom || requestedRoom === user.uid;
  $('#socialSettings').classList.toggle('hidden', !hostMode);
  $('#roomLabel').textContent = hostMode ? 'Título de la transmisión' : 'Transmisión';
  $('#room').readOnly = !hostMode;
  $('#start').textContent = hostMode ? 'Iniciar transmisión' : 'Ver Live';
  $('#stop').disabled = true;
  $('#sendChat').disabled = true;
  $('#react').disabled = true;
  if (hostMode) {
    status('Sesión verificada. Prepara tu transmisión.');
    setLiveState('Listo para transmitir');
    restoreSocialSettings();
  } else {
    activeRoomId = requestedRoom;
    status('Buscando la transmisión…');
    observeSession(requestedRoom);
  }
  $('#start').disabled = false;
});

const liveStyles = document.createElement('style');
liveStyles.textContent = '@keyframes ml-float{to{transform:translateY(-150px) scale(1.35);opacity:0}}';
document.head.append(liveStyles);
