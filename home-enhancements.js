import { getApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import { getDatabase, ref, onValue } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-database.js';

const auth = getAuth(getApp());
const db = getDatabase(getApp());
const storiesRoot = document.getElementById('homeStories');
const livesRoot = document.getElementById('homeLives');

function storyTile(story, id) {
  const link = document.createElement('a');
  link.className = 'story-tile';
  link.href = `stories.html#${encodeURIComponent(id)}`;
  link.textContent = story.autor || 'Historia';
  link.title = (story.text || '').slice(0, 100);
  return link;
}

function liveTile(live, uid) {
  const link = document.createElement('a');
  link.className = 'live-tile';
  link.href = `live.html?room=${encodeURIComponent(uid)}`;
  const badge = document.createElement('strong');
  badge.className = 'status blocked';
  badge.textContent = '● EN VIVO';
  const title = document.createElement('span');
  title.textContent = live.title || 'Transmisión en vivo';
  const host = document.createElement('span');
  host.className = 'muted';
  host.textContent = live.hostName || 'MiLive';
  link.append(badge, title, host);
  return link;
}

onAuthStateChanged(auth, user => {
  if (!user) return;
  onValue(ref(db, 'stories'), snapshot => {
    storiesRoot.replaceChildren();
    const stories = [];
    snapshot.forEach(child => {
      const story = child.val() || {};
      if (story.expiresAt > Date.now()) stories.push({ ...story, key: child.key });
    });
    stories.sort((a, b) => b.createdAt - a.createdAt);
    stories.slice(0, 12).forEach(story => storiesRoot.append(storyTile(story, story.key)));
    if (!stories.length) {
      const empty = document.createElement('span');
      empty.className = 'muted';
      empty.textContent = 'Todavía no hay historias activas.';
      storiesRoot.append(empty);
    }
  }, error => {
    storiesRoot.textContent = `No se pudieron cargar las historias: ${error.message}`;
  });

  onValue(ref(db, 'liveSessions'), snapshot => {
    livesRoot.replaceChildren();
    let count = 0;
    snapshot.forEach(child => {
      const live = child.val() || {};
      if (!live.active) return;
      livesRoot.append(liveTile(live, child.key));
      count++;
    });
    if (!count) {
      const empty = document.createElement('span');
      empty.className = 'muted';
      empty.textContent = 'No hay transmisiones activas. ¡Anímate a iniciar una!';
      livesRoot.append(empty);
    }
  }, error => {
    livesRoot.textContent = `No se pudieron cargar los directos: ${error.message}`;
  });
});
