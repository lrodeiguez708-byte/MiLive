import { getApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import { getDatabase, ref, get, update, onValue } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-database.js';

const auth = getAuth(getApp());
const db = getDatabase(getApp());
const $ = selector => document.querySelector(selector);
const fields = ['editPhoto', 'editCover', 'editInstagram', 'editTikTok'];
let currentUser;
let profile = {};
let activeTargetUid;

function validHttpsUrl(value, allowedHosts) {
  if (!value) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    if (allowedHosts && !allowedHosts.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`))) return null;
    return url.href;
  } catch {
    return null;
  }
}

function updatePreviews() {
  const photo = validHttpsUrl($('#editPhoto').value.trim());
  const cover = validHttpsUrl($('#editCover').value.trim());
  $('#editPhotoPreview').style.backgroundImage = photo ? `url("${photo.replaceAll('"', '%22')}")` : '';
  $('#editCoverPreview').style.backgroundImage = cover ? `url("${cover.replaceAll('"', '%22')}")` : '';
  const values = [$('#editName').value.trim(), $('#editBio').value.trim(), $('#editCountry').value.trim(), photo, cover];
  const completed = values.filter(Boolean).length;
  const percent = Math.round(completed / values.length * 100);
  $('#completionText').textContent = `Perfil completado: ${percent}%`;
  $('#completionBar').style.width = `${percent}%`;
}

function renderPublicProfile() {
  if (profile.Name) $('#name').textContent = profile.Name;
  const photo = validHttpsUrl(profile.PhotoURL || '');
  const cover = validHttpsUrl(profile.CoverURL || '');
  $('#avatar').classList.toggle('avatar-image', Boolean(photo));
  $('#avatar').style.backgroundImage = photo ? `url("${photo.replaceAll('"', '%22')}")` : '';
  $('#avatar').textContent = photo ? '' : ($('#name').textContent.trim()[0] || 'M').toUpperCase();
  $('#cover').style.backgroundImage = cover ? `url("${cover.replaceAll('"', '%22')}")` : '';

  const links = $('#socialLinks');
  links.replaceChildren();
  [['Instagram', profile.Instagram, ['instagram.com']], ['TikTok', profile.TikTok, ['tiktok.com']]].forEach(([label, value, hosts]) => {
    const href = validHttpsUrl(value || '', hosts);
    if (!href) return;
    const link = document.createElement('a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'btn secondary';
    link.style.cssText = 'display:inline-block;text-decoration:none;margin:4px 6px 0 0';
    link.textContent = label;
    links.append(link);
  });
}

$('#follow').addEventListener('click', async event => {
  event.preventDefault();
  event.stopImmediatePropagation();
  if (!currentUser || !activeTargetUid) return;
  const following = $('#follow').textContent.startsWith('Dejar');
  if (!window.confirm(`¿Quieres ${following ? 'dejar de seguir' : 'seguir'} a ${$('#name').textContent}?`)) return;
  $('#follow').disabled = true;
  try {
    const value = following ? null : true;
    await update(ref(db), {
      [`following/${currentUser.uid}/${activeTargetUid}`]: value,
      [`followers/${activeTargetUid}/${currentUser.uid}`]: value
    });
    $('#notice').textContent = following ? 'Dejaste de seguir este perfil.' : 'Ahora sigues este perfil.';
  } catch (error) {
    $('#notice').textContent = error.message || 'No se pudo actualizar el seguimiento.';
  } finally {
    $('#follow').disabled = false;
  }
}, true);

$('#save').addEventListener('click', async event => {
  event.preventDefault();
  event.stopImmediatePropagation();
  if (!currentUser) return;
  const name = $('#editName').value.trim();
  const bio = $('#editBio').value.trim();
  const country = $('#editCountry').value.trim();
  const photo = validHttpsUrl($('#editPhoto').value.trim());
  const cover = validHttpsUrl($('#editCover').value.trim());
  const instagram = validHttpsUrl($('#editInstagram').value.trim(), ['instagram.com']);
  const tikTok = validHttpsUrl($('#editTikTok').value.trim(), ['tiktok.com']);
  if (!name) return $('#notice').textContent = 'Escribe un nombre público.';
  if ([photo, cover, instagram, tikTok].includes(null)) {
    return $('#notice').textContent = 'Usa enlaces HTTPS válidos; Instagram y TikTok deben ser de sus dominios oficiales.';
  }
  $('#save').disabled = true;
  try {
    const publicFields = { Name: name, Bio: bio, Country: country, PhotoURL: photo, CoverURL: cover, Instagram: instagram, TikTok: tikTok };
    const updates = {
      [`users/${currentUser.uid}/Name`]: name,
      [`users/${currentUser.uid}/Bio`]: bio,
      [`users/${currentUser.uid}/Country`]: country
    };
    Object.entries(publicFields).forEach(([key, value]) => {
      updates[`publicProfiles/${currentUser.uid}/${key}`] = value || null;
    });
    await update(ref(db), updates);
    profile = publicFields;
    $('#name').textContent = name;
    $('#bio').textContent = bio;
    $('#country').textContent = country || 'País no indicado';
    renderPublicProfile();
    $('#notice').textContent = 'Perfil guardado.';
  } catch (error) {
    $('#notice').textContent = error.message || 'No se pudo guardar el perfil.';
  } finally {
    $('#save').disabled = false;
  }
}, true);

fields.forEach(id => {
  $(`#${id}`).addEventListener('input', updatePreviews);
});
['editName', 'editBio', 'editCountry'].forEach(id => $(`#${id}`).addEventListener('input', updatePreviews));

onAuthStateChanged(auth, async user => {
  currentUser = user;
  if (!user) return;
  const targetUid = new URLSearchParams(location.search).get('uid') || user.uid;
  activeTargetUid = targetUid;
  const ownProfile = targetUid === user.uid;
  try {
    const snapshot = await get(ref(db, `publicProfiles/${targetUid}`));
    profile = snapshot.val() || {};
    if (profile.Name) $('#name').textContent = profile.Name;
    renderPublicProfile();
    if (ownProfile) {
      $('#editPhoto').value = profile.PhotoURL || '';
      $('#editCover').value = profile.CoverURL || '';
      $('#editInstagram').value = profile.Instagram || '';
      $('#editTikTok').value = profile.TikTok || '';
      updatePreviews();
    } else {
      onValue(ref(db, `liveSessions/${targetUid}`), liveSnapshot => {
        const live = liveSnapshot.val();
        const watch = $('#watchLive');
        watch.classList.toggle('hidden', !live?.active);
        if (live?.active) watch.href = `live.html?room=${encodeURIComponent(targetUid)}`;
      });
    }

    $('#follow').onclick = async () => {
      if (!currentUser) return;
      const following = $('#follow').textContent.startsWith('Dejar');
      const action = following ? 'dejar de seguir' : 'seguir';
      if (!window.confirm(`¿Quieres ${action} a ${$('#name').textContent}?`)) return;
      $('#follow').disabled = true;
      try {
        const value = following ? null : true;
        await update(ref(db), {
          [`following/${currentUser.uid}/${targetUid}`]: value,
          [`followers/${targetUid}/${currentUser.uid}`]: value
        });
        $('#notice').textContent = following ? 'Dejaste de seguir este perfil.' : 'Ahora sigues este perfil.';
      } catch (error) {
        $('#notice').textContent = error.message || 'No se pudo actualizar el seguimiento.';
      } finally {
        $('#follow').disabled = false;
      }
    };

    if (ownProfile) {
      $('#save').onclick = async () => {
        const name = $('#editName').value.trim();
        const bio = $('#editBio').value.trim();
        const country = $('#editCountry').value.trim();
        const photo = validHttpsUrl($('#editPhoto').value.trim());
        const cover = validHttpsUrl($('#editCover').value.trim());
        const instagram = validHttpsUrl($('#editInstagram').value.trim(), ['instagram.com']);
        const tikTok = validHttpsUrl($('#editTikTok').value.trim(), ['tiktok.com']);
        if (!name) return $('#notice').textContent = 'Escribe un nombre público.';
        if ([photo, cover, instagram, tikTok].includes(null)) {
          return $('#notice').textContent = 'Usa enlaces HTTPS válidos; Instagram y TikTok deben ser de sus dominios oficiales.';
        }
        $('#save').disabled = true;
        try {
          const publicFields = { Name: name, Bio: bio, Country: country, PhotoURL: photo, CoverURL: cover, Instagram: instagram, TikTok: tikTok };
          const updates = {
            [`users/${currentUser.uid}/Name`]: name,
            [`users/${currentUser.uid}/Bio`]: bio,
            [`users/${currentUser.uid}/Country`]: country
          };
          Object.entries(publicFields).forEach(([key, value]) => {
            updates[`publicProfiles/${currentUser.uid}/${key}`] = value || null;
          });
          await update(ref(db), updates);
          profile = publicFields;
          $('#name').textContent = name;
          $('#bio').textContent = bio;
          $('#country').textContent = country || 'País no indicado';
          renderPublicProfile();
          $('#notice').textContent = 'Perfil guardado.';
        } catch (error) {
          $('#notice').textContent = error.message || 'No se pudo guardar el perfil.';
        } finally {
          $('#save').disabled = false;
        }
      };
    }
  } catch (error) {
    $('#notice').textContent = error.message || 'No se pudo cargar el perfil.';
  }
});
