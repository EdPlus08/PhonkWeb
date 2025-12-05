const API_BASE = ''; // mismo origin

const uploadForm = document.getElementById('uploadForm');
const uploadButton = document.getElementById('uploadButton');
const uploadStatus = document.getElementById('uploadStatus');
const trackList = document.getElementById('trackList');
const trackCount = document.getElementById('trackCount');
const searchInput = document.getElementById('searchInput'); // barra de búsqueda

const uploadSection = document.getElementById('uploadSection');
const listSection = document.getElementById('listSection');
const mainLayout = document.querySelector('.main');
const loginBtn = document.getElementById('loginBtn');
const logoutBtn = document.getElementById('logoutBtn');

// lista en memoria (todos los temas)
let currentTracks = [];

// ================== AUTH ==================

function getToken() {
  return localStorage.getItem('token');
}

// ✅ AHORA: comprueba que el token exista, que sea un JWT válido y que NO esté expirado
function isLoggedIn() {
  const token = getToken();
  if (!token) return false;

  try {
    const payloadBase64 = token.split('.')[1];
    if (!payloadBase64) {
      localStorage.removeItem('token');
      return false;
    }

    const payloadJson = atob(payloadBase64);
    const payload = JSON.parse(payloadJson);

    // exp viene en segundos desde Epoch
    if (payload.exp && payload.exp * 1000 < Date.now()) {
      // token caducado
      localStorage.removeItem('token');
      return false;
    }

    // token válido
    return true;
  } catch (e) {
    // token corrupto / no JWT
    localStorage.removeItem('token');
    return false;
  }
}

function applyLayoutByAuth() {
  // La sección de subida SIEMPRE visible
  if (uploadSection) {
    uploadSection.classList.remove('hidden');
  }

  if (isLoggedIn()) {
    // layout admin
    if (mainLayout) {
      mainLayout.classList.remove('fullwidth-list');
    }
    if (loginBtn) {
      loginBtn.style.display = 'none';
    }
    if (logoutBtn) {
      logoutBtn.style.display = 'inline-flex';
    }
  } else {
    // layout usuario normal
    if (mainLayout) {
      mainLayout.classList.add('fullwidth-list');
    }
    if (loginBtn) {
      loginBtn.style.display = 'inline-flex';
    }
    if (logoutBtn) {
      logoutBtn.style.display = 'none';
    }
  }

  // refrescar lista para que aparezcan / desaparezcan botones de borrar
  renderTracks(getFilteredTracks());
}

// ================== UTILIDADES ==================

function formatSize(bytes) {
  if (bytes === undefined || bytes === null) return '';
  const kb = bytes / 1024;
  if (kb < 1024) return kb.toFixed(1) + ' KB';
  const mb = kb / 1024;
  return mb.toFixed(1) + ' MB';
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function setStatus(message, type) {
  if (!uploadStatus) return;
  uploadStatus.textContent = message;
  uploadStatus.className = 'status';
  if (type) {
    uploadStatus.classList.add(type);
  }
}

// ================== BÚSQUEDA ==================

function getFilteredTracks() {
  if (!searchInput) return currentTracks;

  const query = searchInput.value.trim().toLowerCase();
  if (query === '') return currentTracks;

  return currentTracks.filter(track => {
    const title = (track.title || '').toLowerCase();
    const artist = (track.artist || '').toLowerCase();
    return title.includes(query) || artist.includes(query);
  });
}

function applySearchFilter() {
  const filtered = getFilteredTracks();
  renderTracks(filtered);
}

// ================== API ==================

async function fetchTracks() {
  try {
    const res = await fetch(API_BASE + '/api/tracks');
    if (!res.ok) throw new Error('Error al obtener los temas.');
    const data = await res.json();
    currentTracks = data || [];

    // Si hay algo escrito en la búsqueda, aplicar filtro
    if (searchInput && searchInput.value.trim() !== '') {
      applySearchFilter();
    } else {
      renderTracks(currentTracks);
    }
  } catch (err) {
    console.error(err);
    if (trackList) {
      trackList.innerHTML =
        '<p style="font-size:12px;color:#f97373;">No se pudieron cargar los temas.</p>';
    }
  }
}

// ================== RENDER ==================

function renderTracks(tracks) {
  if (!trackList) return;

  trackList.innerHTML = '';

  if (!tracks || tracks.length === 0) {
    trackList.innerHTML =
      '<p style="font-size:12px;color:#9ca3af;">Todavía no hay temas subidos. Sube el primero.</p>';
    if (trackCount) {
      trackCount.textContent = '0 temas';
    }
    return;
  }

  if (trackCount) {
    const total = currentTracks.length; // contador siempre del total, no del filtrado
    trackCount.textContent = total === 1 ? '1 tema' : `${total} temas`;
  }

  tracks.forEach(track => {
    const card = document.createElement('div');
    card.className = 'track-card';

    const main = document.createElement('div');
    main.className = 'track-main';

    const info = document.createElement('div');
    info.className = 'track-info';

    const title = document.createElement('div');
    title.className = 'track-title';
    title.textContent = track.title || 'Sin título';

    const artist = document.createElement('div');
    artist.className = 'track-artist';
    artist.textContent = track.artist || '';

    const meta = document.createElement('div');
    meta.className = 'track-meta';
    meta.textContent =
      `${formatSize(track.size)} · ${formatDate(track.createdAt)}`;

    info.appendChild(title);
    info.appendChild(artist);
    info.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'track-actions';

    const downloadLink = document.createElement('a');
    downloadLink.href = track.url;
    downloadLink.download = track.title || 'track';
    downloadLink.textContent = 'Descargar';
    actions.appendChild(downloadLink);

    // Botón borrar SOLO si hay sesión (token válido)
    if (isLoggedIn()) {
      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'track-delete';
      deleteBtn.textContent = 'Borrar';
      deleteBtn.addEventListener('click', () => {
        handleDelete(track.id);
      });
      actions.appendChild(deleteBtn);
    }

    main.appendChild(info);
    main.appendChild(actions);

    const audio = document.createElement('audio');
    audio.controls = true;
    audio.src = track.url;

    card.appendChild(main);
    card.appendChild(audio);

    trackList.appendChild(card);
  });
}

// ================== ACCIONES ==================

async function handleDelete(id) {
  // 🔒 Doble check en el front
  if (!isLoggedIn()) {
    alert('Solo el admin puede borrar. Inicia sesión primero.');
    return;
  }

  const token = getToken();
  if (!token) {
    alert('Tu sesión ha expirado. Inicia sesión de nuevo.');
    applyLayoutByAuth();
    return;
  }

  if (!confirm('¿Seguro que quieres borrar este tema?')) return;

  try {
    const res = await fetch(API_BASE + '/api/tracks/' + id, {
      method: 'DELETE',
      headers: {
        Authorization: 'Bearer ' + token
      }
    });

    if (res.status === 401) {
      alert('No autorizado. Vuelve a iniciar sesión como admin.');
      localStorage.removeItem('token');
      applyLayoutByAuth();
      return;
    }

    if (!res.ok) throw new Error('Error al borrar el tema.');

    // quitar de la lista en memoria
    currentTracks = currentTracks.filter(t => t.id !== id);

    // volver a pintar (respetando filtro de búsqueda)
    applySearchFilter();
  } catch (err) {
    alert('No se pudo borrar el tema.');
    console.error(err);
  }
}

async function handleUpload(e) {
  e.preventDefault();

  const trackInput = document.getElementById('track');
  const trackFile =
    trackInput && trackInput.files && trackInput.files[0]
      ? trackInput.files[0]
      : null;

  if (!trackFile) {
    setStatus('Selecciona un archivo de audio.', 'error');
    return;
  }

  const formData = new FormData(uploadForm);

  if (uploadButton) uploadButton.disabled = true;
  setStatus('Subiendo tema...', '');

  try {
    const res = await fetch(API_BASE + '/api/upload', {
      method: 'POST',
      // subida libre: sin Authorization
      body: formData
    });

    if (!res.ok) {
      let msg = 'Error al subir el tema. Inténtalo de nuevo.';
      try {
        const errData = await res.json();
        if (errData && errData.error) msg = errData.error;
      } catch (e) {}
      throw new Error(msg);
    }

    await fetchTracks();
    setStatus('Tema subido correctamente ✔', 'success');
    uploadForm.reset();
  } catch (err) {
    console.error(err);
    setStatus(err.message || 'Error al subir el tema.', 'error');
  } finally {
    if (uploadButton) uploadButton.disabled = false;
  }
}

// ================== BOTONES LOGIN/LOGOUT ==================

function setupAuthButtons() {
  if (loginBtn) {
    loginBtn.addEventListener('click', () => {
      window.location.href = '/login.html';
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      localStorage.removeItem('token');
      applyLayoutByAuth();
      fetchTracks(); // recargar lista
    });
  }
}

// ================== INIT ==================

function init() {
  applyLayoutByAuth();
  fetchTracks();

  if (uploadForm) {
    uploadForm.addEventListener('submit', handleUpload);
  }

  setupAuthButtons();

  if (searchInput) {
    searchInput.addEventListener('input', applySearchFilter);
  }
}

document.addEventListener('DOMContentLoaded', init);






