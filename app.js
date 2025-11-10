// DiveGuide — Molasses Reef Editor
// Static, offline-first, localStorage-backed MVP with image overlay + drawing.

(function () {
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const els = {
    guideName: $('#guideName'),
    saveProfileBtn: $('#saveProfileBtn'),
    profileSelect: $('#profileSelect'),
    loadProfileBtn: $('#loadProfileBtn'),
    deleteProfileBtn: $('#deleteProfileBtn'),

    routeTitle: $('#routeTitle'),
    routeDesc: $('#routeDesc'),
    routeVisibility: $('#routeVisibility'),
    routeDifficulty: $('#routeDifficulty'),
    routeTime: $('#routeTime'),
    routeMaxDepth: $('#routeMaxDepth'),

    newRouteBtn: $('#newRouteBtn'),
    saveRouteBtn: $('#saveRouteBtn'),
    saveAsBtn: $('#saveAsBtn'),
    exportJsonBtn: $('#exportJsonBtn'),
    importJsonInput: $('#importJsonInput'),
    loadRouteSelect: $('#loadRouteSelect'),
    loadRouteBtn: $('#loadRouteBtn'),
    downloadViewerBtn: $('#downloadViewerBtn'),
    printBriefBtn: $('#printBriefBtn'),

    selectTool: $('#selectTool'),
    addWaypointTool: $('#addWaypointTool'),
    addPhotoTool: $('#addPhotoTool'),
    addPoiTool: $('#addPoiTool'),
    deleteTool: $('#deleteTool'),
    modeHint: $('#modeHint'),

    selectionPanel: $('#selectionPanel'),
    selectionNone: $('#selectionNone'),
    selectionFields: $('#selectionFields'),
    selType: $('#selType'),
    selName: $('#selName'),
    selDepth: $('#selDepth'),
    selEstMin: $('#selEstMin'),
    selBearing: $('#selBearing'),
    selDistance: $('#selDistance'),
    selNotes: $('#selNotes'),
    selPhotoPreview: $('#selPhotoPreview'),
    selPhotoInput: $('#selPhotoInput'),
    photoField: $('#photoField'),
    applyDetailsBtn: $('#applyDetailsBtn'),

    waypointList: $('#waypointList'),
  };

  // State
  const state = {
    map: null,
    image: { src: 'molassesReef.JPG', width: 0, height: 0 },
    overlay: null,
    bounds: null,
    mode: 'select', // 'select' | 'addWaypoint' | 'addPhoto' | 'addPoi' | 'delete'
    route: null,
    markers: new Map(), // id -> L.Marker
    polyline: null,
    selectedId: null, // id of selected point (waypoint/marker)
    activeProfileId: null,
  };

  const STORAGE = {
    PROFILE: 'DG:profile',
    PROFILE_INDEX: 'DG:profileIndex',
    PROFILE_PREFIX: 'DG:profile:',
    LAST_PROFILE_ID: 'DG:lastProfileId',
    ROUTE_INDEX: 'DG:routesIndex',
    ROUTE_PREFIX: 'DG:route:',
  };

  function uid(prefix = 'id') {
    return `${prefix}_${Math.random().toString(36).slice(2, 8)}_${Date.now().toString(36)}`;
  }

  function nowISO() {
    return new Date().toISOString();
  }

  function toast(msg) {
    console.log('[DG]', msg);
  }

  // Map init with CRS.Simple image overlay
  async function init() {
    await loadImageMeta();
    initMap();
    bindUI();
    refreshLoadSelect(); // routes
    loadProfile(); // profiles
    newRoute();
    registerServiceWorker();
  }

  function loadImageMeta() {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        state.image.width = img.naturalWidth;
        state.image.height = img.naturalHeight;
        resolve();
      };
      img.onerror = reject;
      img.src = state.image.src;
    });
  }

  function initMap() {
    const w = state.image.width;
    const h = state.image.height;
    const bounds = [[0, 0], [h, w]]; // y,x
    state.bounds = bounds;
    state.map = L.map('map', {
      crs: L.CRS.Simple,
      minZoom: -2,
      maxZoom: 2,
      zoomSnap: 0.25,
      zoomControl: true,
      attributionControl: false,
    });
    const overlay = L.imageOverlay(state.image.src, bounds);
    overlay.addTo(state.map);
    state.overlay = overlay;
    state.map.fitBounds(bounds);

    // Click handling per mode
    state.map.on('click', onMapClick);
  }

  function bindUI() {
    // Profile
    els.saveProfileBtn.addEventListener('click', saveProfile);
    els.loadProfileBtn.addEventListener('click', () => {
      const id = els.profileSelect.value;
      if (id) loadProfileById(id);
    });
    els.deleteProfileBtn.addEventListener('click', deleteActiveProfile);

    // Route props
    els.routeTitle.addEventListener('input', () => applyRouteProps());
    els.routeDesc.addEventListener('input', () => applyRouteProps());
    els.routeVisibility.addEventListener('change', () => applyRouteProps());
    els.routeDifficulty.addEventListener('change', () => applyRouteProps());
    els.routeTime.addEventListener('input', () => applyRouteProps());
    els.routeMaxDepth.addEventListener('input', () => applyRouteProps());

    // Route actions
    els.newRouteBtn.addEventListener('click', newRoute);
    els.saveRouteBtn.addEventListener('click', saveRoute);
    els.saveAsBtn.addEventListener('click', saveAsRoute);
    els.exportJsonBtn.addEventListener('click', exportJSON);
    els.importJsonInput.addEventListener('change', importJSON);
    els.loadRouteBtn.addEventListener('click', () => {
      const id = els.loadRouteSelect.value;
      if (id) loadRouteById(id);
    });
    els.downloadViewerBtn.addEventListener('click', downloadViewerHTML);
    els.printBriefBtn.addEventListener('click', () => window.print());

    // Tools
    const toolButtons = [
      ['select', els.selectTool, 'Select/Move'],
      ['addWaypoint', els.addWaypointTool, 'Add Waypoint'],
      ['addPhoto', els.addPhotoTool, 'Add Photo Pin'],
      ['addPoi', els.addPoiTool, 'Add POI/Hazard'],
      ['delete', els.deleteTool, 'Delete Selected'],
    ];
    for (const [mode, btn, label] of toolButtons) {
      btn.addEventListener('click', () => {
        state.mode = mode;
        updateToolUI();
        els.modeHint.textContent = `Mode: ${label}`;
      });
    }

    // Selection details
    els.applyDetailsBtn.addEventListener('click', applySelectionDetails);
    els.selPhotoInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file || !state.selectedId) return;
      const dataUrl = await imageFileToDataURL(file, 1400, 1400, 0.82);
      const item = findItemById(state.selectedId);
      if (item && (item.kind === 'marker' || item.kind === 'photo')) {
        item.data.imgData = dataUrl;
        updateSelectionPanel();
        redraw();
        toast('Photo added.');
      }
      // Allow re-uploading the same file to trigger change
      e.target.value = '';
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('service-worker.js')
        .catch((e) => console.debug('SW registration failed', e));
    }
  }

  // Profile
  function loadProfile() {
    // Migration from single-profile storage, if needed
    try {
      const idx = JSON.parse(localStorage.getItem(STORAGE.PROFILE_INDEX) || '{}');
      const hasIndex = Object.keys(idx).length > 0;
      const legacy = JSON.parse(localStorage.getItem(STORAGE.PROFILE) || 'null');
      if (!hasIndex && legacy && legacy.name) {
        const id = uid('prof');
        const prof = { id, name: legacy.name, updatedAt: nowISO() };
        const newIdx = { [id]: { id, name: prof.name, updatedAt: prof.updatedAt } };
        localStorage.setItem(STORAGE.PROFILE_INDEX, JSON.stringify(newIdx));
        localStorage.setItem(STORAGE.PROFILE_PREFIX + id, JSON.stringify(prof));
        localStorage.setItem(STORAGE.LAST_PROFILE_ID, id);
      }
    } catch {}

    // Load last profile or first in index
    refreshProfileSelect();
    const lastId = localStorage.getItem(STORAGE.LAST_PROFILE_ID) || '';
    const idx = JSON.parse(localStorage.getItem(STORAGE.PROFILE_INDEX) || '{}');
    const useId = lastId || Object.keys(idx)[0] || '';
    if (useId) loadProfileById(useId);
  }

  function refreshProfileSelect() {
    const sel = els.profileSelect; if (!sel) return;
    const idx = JSON.parse(localStorage.getItem(STORAGE.PROFILE_INDEX) || '{}');
    const entries = Object.values(idx).sort((a,b)=> (b.updatedAt||'').localeCompare(a.updatedAt||''));
    sel.innerHTML = '';
    const opt0 = document.createElement('option'); opt0.value=''; opt0.textContent='— Saved profiles —'; sel.appendChild(opt0);
    for (const p of entries) {
      const o = document.createElement('option');
      o.value = p.id; o.textContent = p.name || '(Unnamed)';
      sel.appendChild(o);
    }
    // Select current active id if present
    if (state.activeProfileId) sel.value = state.activeProfileId;
  }

  function loadProfileById(id) {
    try {
      const raw = localStorage.getItem(STORAGE.PROFILE_PREFIX + id);
      if (!raw) { alert('Profile not found'); return; }
      const prof = JSON.parse(raw);
      state.activeProfileId = prof.id;
      els.guideName.value = prof.name || '';
      localStorage.setItem(STORAGE.LAST_PROFILE_ID, prof.id);
      refreshProfileSelect();
      toast('Profile loaded');
    } catch {}
  }

  function saveProfile() {
    const name = (els.guideName.value || '').trim();
    if (!name) { alert('Please enter a profile name'); return; }
    const idx = JSON.parse(localStorage.getItem(STORAGE.PROFILE_INDEX) || '{}');
    let id = state.activeProfileId;
    // If no active profile, reuse existing with same name if any
    if (!id) {
      const existing = Object.values(idx).find(p => (p.name||'') === name);
      if (existing) id = existing.id;
    }
    if (!id) id = uid('prof');
    const prof = { id, name, updatedAt: nowISO() };
    idx[id] = { id, name: prof.name, updatedAt: prof.updatedAt };
    localStorage.setItem(STORAGE.PROFILE_INDEX, JSON.stringify(idx));
    localStorage.setItem(STORAGE.PROFILE_PREFIX + id, JSON.stringify(prof));
    localStorage.setItem(STORAGE.LAST_PROFILE_ID, id);
    state.activeProfileId = id;
    refreshProfileSelect();
    toast('Profile saved');
  }

  function deleteActiveProfile() {
    const id = state.activeProfileId;
    if (!id) { alert('No active profile to delete'); return; }
    if (!confirm('Delete this profile?')) return;
    const idx = JSON.parse(localStorage.getItem(STORAGE.PROFILE_INDEX) || '{}');
    try { localStorage.removeItem(STORAGE.PROFILE_PREFIX + id); } catch {}
    delete idx[id];
    localStorage.setItem(STORAGE.PROFILE_INDEX, JSON.stringify(idx));
    // Pick next available profile, if any
    const nextId = Object.keys(idx)[0] || '';
    state.activeProfileId = null;
    localStorage.removeItem(STORAGE.LAST_PROFILE_ID);
    refreshProfileSelect();
    if (nextId) loadProfileById(nextId); else { els.guideName.value = ''; }
    toast('Profile deleted');
  }

  // Route lifecycle
  function newRoute() {
    const id = uid('route');
    state.route = {
      id,
      title: '',
      description: '',
      visibility: 'private',
      difficulty: 'easy',
      estTimeMin: 0,
      maxDepthM: 0,
      reef: { name: 'Molasses Reef', imageSrc: state.image.src, width: state.image.width, height: state.image.height },
      waypoints: [], // {id, name, x, y, depthM, estMin, bearing, distanceM, notes}
      markers: [], // {id, type: 'photo'|'poi'|'hazard'|'landmark', x, y, title, caption, depthM, imgData?}
      createdAt: nowISO(),
      updatedAt: nowISO(),
      author: readProfileName(),
    };
    updateRouteFields();
    clearMapLayers();
    redraw();
  }

  function readProfileName() { return (els.guideName.value || '').trim(); }

  function applyRouteProps() {
    if (!state.route) return;
    state.route.title = els.routeTitle.value;
    state.route.description = els.routeDesc.value;
    state.route.visibility = els.routeVisibility.value;
    state.route.difficulty = els.routeDifficulty.value;
    state.route.estTimeMin = Number(els.routeTime.value || 0);
    state.route.maxDepthM = Number(els.routeMaxDepth.value || 0);
    state.route.updatedAt = nowISO();
    saveRouteIndexMeta(state.route, { silent: true });
  }

  function updateRouteFields() {
    const r = state.route;
    els.routeTitle.value = r.title || '';
    els.routeDesc.value = r.description || '';
    els.routeVisibility.value = r.visibility || 'private';
    els.routeDifficulty.value = r.difficulty || 'easy';
    els.routeTime.value = r.estTimeMin || '';
    els.routeMaxDepth.value = r.maxDepthM || '';
  }

  function saveRoute() {
    if (!state.route) return;
    state.route.author = readProfileName();
    state.route.updatedAt = nowISO();
    localStorage.setItem(STORAGE.ROUTE_PREFIX + state.route.id, JSON.stringify(state.route));
    saveRouteIndexMeta(state.route);
    toast('Route saved');
    refreshLoadSelect();
  }

  function saveAsRoute() {
    if (!state.route) return;
    const copy = JSON.parse(JSON.stringify(state.route));
    copy.id = uid('route');
    copy.createdAt = nowISO();
    copy.updatedAt = nowISO();
    localStorage.setItem(STORAGE.ROUTE_PREFIX + copy.id, JSON.stringify(copy));
    saveRouteIndexMeta(copy);
    state.route = copy;
    updateRouteFields();
    redraw();
    toast('Saved as new route');
    refreshLoadSelect();
  }

  function saveRouteIndexMeta(route, opts = {}) {
    const idx = JSON.parse(localStorage.getItem(STORAGE.ROUTE_INDEX) || '{}');
    idx[route.id] = {
      id: route.id,
      title: route.title || '(Untitled Route)',
      author: route.author || '',
      updatedAt: route.updatedAt || nowISO(),
      difficulty: route.difficulty || 'easy',
      visibility: route.visibility || 'private',
    };
    localStorage.setItem(STORAGE.ROUTE_INDEX, JSON.stringify(idx));
    if (!opts.silent) toast('Route index updated');
  }

  function refreshLoadSelect() {
    const sel = els.loadRouteSelect; if (!sel) return;
    const idx = JSON.parse(localStorage.getItem(STORAGE.ROUTE_INDEX) || '{}');
    const entries = Object.values(idx).sort((a,b)=> (b.updatedAt||'').localeCompare(a.updatedAt||''));
    sel.innerHTML = '';
    const opt0 = document.createElement('option'); opt0.value=''; opt0.textContent='— Saved routes —'; sel.appendChild(opt0);
    for (const r of entries) {
      const o = document.createElement('option');
      o.value = r.id; o.textContent = `${r.title} (${r.difficulty}, ${r.visibility})`;
      sel.appendChild(o);
    }
  }

  function loadRouteById(id) {
    const raw = localStorage.getItem(STORAGE.ROUTE_PREFIX + id);
    if (!raw) { alert('Route not found'); return; }
    try {
      const obj = JSON.parse(raw);
      state.route = migrateRoute(obj);
      updateRouteFields();
      clearMapLayers();
      redraw();
      toast('Route loaded');
    } catch { alert('Invalid route data'); }
  }

  // Export / Import
  function exportJSON() {
    if (!state.route) return;
    const data = JSON.stringify(state.route, null, 2);
    downloadText(`${safeName(state.route.title) || 'route'}.json`, data);
  }

  function importJSON(ev) {
    const file = ev.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const obj = JSON.parse(reader.result);
        state.route = migrateRoute(obj);
        updateRouteFields();
        clearMapLayers();
        redraw();
        toast('Route imported');
      } catch (e) {
        alert('Invalid JSON');
      }
    };
    reader.readAsText(file);
    ev.target.value = '';
  }

  function migrateRoute(obj) {
    // Simple migration placeholder—ensures fields exist
    const r = Object.assign({
      id: uid('route'),
      reef: { name: 'Molasses Reef', imageSrc: state.image.src, width: state.image.width, height: state.image.height },
      waypoints: [],
      markers: [],
      author: readProfileName(),
      createdAt: nowISO(),
      updatedAt: nowISO(),
    }, obj);
    return r;
  }

  // Viewer HTML
  async function downloadViewerHTML() {
    if (!state.route) return;
    const route = JSON.parse(JSON.stringify(state.route));
    const reefDataUrl = await imageUrlToDataURL(state.image.src, 'image/jpeg', 0.85);
    const html = buildViewerHTML(route, reefDataUrl);
    downloadText(`${safeName(route.title) || 'route'}-viewer.html`, html);
  }

  // Drawing/selection
  function onMapClick(e) {
    const { lat, lng } = e.latlng; // CRS.Simple: lat=y, lng=x
    const x = lng;
    const y = lat;
    switch (state.mode) {
      case 'addWaypoint':
        addWaypoint({ x, y });
        break;
      case 'addPhoto':
        addMarker({ x, y, type: 'photo' });
        break;
      case 'addPoi':
        addMarker({ x, y, type: 'poi' });
        break;
      case 'delete':
        // no-op on empty; deletion happens on selected
        break;
      default:
        // select nearest? keep simple: do nothing
        break;
    }
  }

  function addWaypoint({ x, y }) {
    const id = uid('wp');
    const wp = { id, name: `WP ${state.route.waypoints.length + 1}`, x, y, depthM: 0, estMin: 0, bearing: 0, distanceM: 0, notes: '' };
    state.route.waypoints.push(wp);
    state.route.updatedAt = nowISO();
    renderWaypoint(wp);
    redrawPolyline();
    updateWaypointList();
    selectItem(wp.id);
  }

  function addMarker({ x, y, type }) {
    const id = uid(type);
    const m = { id, type, x, y, title: type === 'photo' ? 'Photo' : 'POI', caption: '', depthM: 0 };
    state.route.markers.push(m);
    state.route.updatedAt = nowISO();
    renderMarker(m);
    selectItem(m.id);
  }

  function renderWaypoint(wp) {
    const icon = L.divIcon({
      className: 'dg-waypoint',
      html: `<div class="bubble"><span>${getWaypointIndex(wp.id) + 1}</span></div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });
    const marker = L.marker([wp.y, wp.x], { draggable: true, icon });
    marker.on('drag', () => {
      const ll = marker.getLatLng();
      wp.x = ll.lng; wp.y = ll.lat;
      redrawPolyline();
    });
    marker.on('click', () => {
      if (state.mode === 'delete') { deleteById(wp.id); return; }
      selectItem(wp.id);
    });
    marker.addTo(state.map);
    state.markers.set(wp.id, marker);
  }

  function renderMarker(m) {
    const icon = L.divIcon({
      className: `dg-marker ${m.type}`,
      html: markerInnerHTML(m),
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
    const marker = L.marker([m.y, m.x], { draggable: true, icon });
    marker.on('drag', () => {
      const ll = marker.getLatLng();
      m.x = ll.lng; m.y = ll.lat;
    });
    marker.on('click', () => {
      if (state.mode === 'delete') { deleteById(m.id); return; }
      selectItem(m.id);
    });
    marker.addTo(state.map);
    state.markers.set(m.id, marker);
  }

  function markerInnerHTML(m) {
    if (m.type === 'photo') {
      return `<div class="pin cam">📷</div>`;
    }
    return `<div class="pin poi">⚑</div>`;
  }

  function redraw() {
    // Reconcile markers
    // Remove missing
    for (const [id, layer] of state.markers.entries()) {
      if (!findItemById(id)) {
        state.map.removeLayer(layer);
        state.markers.delete(id);
      }
    }
    // Ensure all waypoints exist
    for (const wp of state.route.waypoints) {
      if (!state.markers.has(wp.id)) renderWaypoint(wp);
      else updateWaypointIcon(wp.id);
    }
    // Ensure all markers exist
    for (const m of state.route.markers) {
      if (!state.markers.has(m.id)) renderMarker(m);
      else updateGenericMarkerIcon(m.id);
    }
    redrawPolyline();
    updateWaypointList();
    updateSelectionPanel();
  }

  function redrawPolyline() {
    const pts = state.route.waypoints.map((w) => [w.y, w.x]);
    if (!state.polyline) {
      state.polyline = L.polyline(pts, { color: '#00c2a8', weight: 3, opacity: 0.9 });
      state.polyline.addTo(state.map);
    } else {
      state.polyline.setLatLngs(pts);
    }
  }

  function updateWaypointIcon(id) {
    const marker = state.markers.get(id);
    if (!marker) return;
    const idx = getWaypointIndex(id);
    const icon = L.divIcon({
      className: 'dg-waypoint',
      html: `<div class="bubble"><span>${idx + 1}</span></div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });
    marker.setIcon(icon);
  }

  function updateGenericMarkerIcon(id) {
    const item = findItemById(id);
    const marker = state.markers.get(id);
    if (!item || !marker) return;
    const icon = L.divIcon({
      className: `dg-marker ${item.data.type}`,
      html: markerInnerHTML(item.data),
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
    marker.setIcon(icon);
  }

  function getWaypointIndex(id) {
    return state.route.waypoints.findIndex((w) => w.id === id);
  }

  function clearMapLayers() {
    for (const [_, m] of state.markers) state.map.removeLayer(m);
    state.markers.clear();
    if (state.polyline) {
      state.map.removeLayer(state.polyline);
      state.polyline = null;
    }
    state.selectedId = null;
  }

  function updateToolUI() {
    $$('.tool').forEach((b) => b.classList.remove('active'));
    switch (state.mode) {
      case 'select': els.selectTool.classList.add('active'); break;
      case 'addWaypoint': els.addWaypointTool.classList.add('active'); break;
      case 'addPhoto': els.addPhotoTool.classList.add('active'); break;
      case 'addPoi': els.addPoiTool.classList.add('active'); break;
      case 'delete': els.deleteTool.classList.add('active'); break;
    }
  }

  function selectItem(id) {
    state.selectedId = id;
    updateSelectionPanel();
    // Style highlight
    for (const [mid, layer] of state.markers) {
      const el = layer.getElement();
      if (!el) continue;
      if (mid === id) el.classList.add('selected'); else el.classList.remove('selected');
    }
  }

  function findItemById(id) {
    const wp = state.route.waypoints.find((w) => w.id === id);
    if (wp) return { kind: 'waypoint', data: wp };
    const m = state.route.markers.find((m) => m.id === id);
    if (m) return { kind: 'marker', data: m };
    return null;
  }

  function applySelectionDetails() {
    if (!state.selectedId) return;
    const item = findItemById(state.selectedId);
    if (!item) return;
    const d = item.data;
    d.name !== undefined && (d.name = els.selName.value);
    if (item.kind === 'marker') d.title = els.selName.value;
    if ('depthM' in d) d.depthM = numberOrZero(els.selDepth.value);
    if ('estMin' in d) d.estMin = numberOrZero(els.selEstMin.value);
    if ('bearing' in d) d.bearing = numberOrZero(els.selBearing.value);
    if ('distanceM' in d) d.distanceM = numberOrZero(els.selDistance.value);
    if ('notes' in d) d.notes = els.selNotes.value;
    if (item.kind === 'marker') d.caption = els.selNotes.value;
    state.route.updatedAt = nowISO();
    updateWaypointList();
    redraw();
  }

  function numberOrZero(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function updateSelectionPanel() {
    const id = state.selectedId;
    els.selectionPanel.hidden = false;
    if (!id) {
      els.selectionNone.hidden = false;
      els.selectionFields.hidden = true;
      return;
    }
    const item = findItemById(id);
    if (!item) {
      els.selectionNone.hidden = false;
      els.selectionFields.hidden = true;
      return;
    }
    els.selectionNone.hidden = true;
    els.selectionFields.hidden = false;
    const d = item.data;
    const isWaypoint = item.kind === 'waypoint';
    els.selType.value = isWaypoint ? 'Waypoint' : (d.type === 'photo' ? 'Photo' : 'POI/Hazard');
    els.selName.value = (isWaypoint ? d.name : d.title) || '';
    els.selDepth.value = 'depthM' in d ? d.depthM || '' : '';
    els.selEstMin.value = 'estMin' in d ? d.estMin || '' : '';
    els.selBearing.value = 'bearing' in d ? d.bearing || '' : '';
    els.selDistance.value = 'distanceM' in d ? d.distanceM || '' : '';
    els.selNotes.value = 'notes' in d ? d.notes || '' : (d.caption || '');
    if (!isWaypoint && d.type === 'photo') {
      els.photoField.hidden = false;
      els.selPhotoPreview.src = d.imgData || '';
      els.selPhotoPreview.style.display = d.imgData ? 'block' : 'none';
    } else {
      els.photoField.hidden = true;
    }
  }

  function updateWaypointList() {
    const list = els.waypointList;
    list.innerHTML = '';
    state.route.waypoints.forEach((wp, i) => {
      const row = document.createElement('div');
      row.className = 'list-item';
      const left = document.createElement('div');
      left.className = 'name';
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = i + 1;
      const name = document.createElement('span');
      name.textContent = wp.name || `WP ${i + 1}`;
      left.appendChild(badge);
      left.appendChild(name);
      const right = document.createElement('div');
      const up = document.createElement('button'); up.textContent = '↑';
      const down = document.createElement('button'); down.textContent = '↓';
      const center = document.createElement('button'); center.textContent = 'Center';
      const del = document.createElement('button'); del.textContent = 'Delete'; del.style.color = 'var(--danger)';
      up.addEventListener('click', () => moveWaypoint(i, -1));
      down.addEventListener('click', () => moveWaypoint(i, +1));
      center.addEventListener('click', () => state.map.panTo([wp.y, wp.x]));
      del.addEventListener('click', () => deleteWaypoint(i));
      right.appendChild(up); right.appendChild(down); right.appendChild(center); right.appendChild(del);
      row.appendChild(left); row.appendChild(right);
      row.addEventListener('click', () => selectItem(wp.id));
      list.appendChild(row);
    });
  }

  function moveWaypoint(i, delta) {
    const j = i + delta;
    if (j < 0 || j >= state.route.waypoints.length) return;
    const arr = state.route.waypoints;
    const [it] = arr.splice(i, 1);
    arr.splice(j, 0, it);
    redraw();
  }

  function deleteWaypoint(i) {
    const wp = state.route.waypoints[i];
    state.route.waypoints.splice(i, 1);
    const m = state.markers.get(wp.id);
    if (m) { state.map.removeLayer(m); state.markers.delete(wp.id); }
    if (state.selectedId === wp.id) state.selectedId = null;
    redraw();
  }

  function deleteById(id) {
    const wi = state.route.waypoints.findIndex(w => w.id === id);
    if (wi >= 0) { deleteWaypoint(wi); return; }
    const mi = state.route.markers.findIndex(m => m.id === id);
    if (mi >= 0) {
      const mk = state.markers.get(id);
      if (mk) { state.map.removeLayer(mk); state.markers.delete(id); }
      state.route.markers.splice(mi, 1);
      if (state.selectedId === id) state.selectedId = null;
      redraw();
      return;
    }
  }

  // Utilities
  function downloadText(filename, text) {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }

  function safeName(name) {
    return (name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 64);
  }

  function imageFileToDataURL(file, maxW, maxH, quality = 0.85) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const { canvas, ctx } = makeCanvasScaled(img, maxW, maxH);
          canvas.toBlob((blob) => {
            if (!blob) {
              try { return resolve(canvas.toDataURL('image/jpeg', quality)); } catch (e) { return reject(e); }
            }
            const r2 = new FileReader();
            r2.onload = () => resolve(r2.result);
            r2.onerror = reject;
            r2.readAsDataURL(blob);
          }, 'image/jpeg', quality);
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function imageUrlToDataURL(url, mime = 'image/jpeg', quality = 0.85) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const { canvas } = makeCanvasScaled(img, img.naturalWidth, img.naturalHeight);
        try {
          resolve(canvas.toDataURL(mime, quality));
        } catch (e) {
          // fallback raw
          resolve(url);
        }
      };
      img.onerror = () => resolve(url);
      img.src = url;
    });
  }

  function makeCanvasScaled(img, maxW, maxH) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    let w = img.naturalWidth, h = img.naturalHeight;
    const scale = Math.min(1, maxW / w, maxH / h);
    w = Math.round(w * scale); h = Math.round(h * scale);
    canvas.width = w; canvas.height = h;
    ctx.drawImage(img, 0, 0, w, h);
    return { canvas, ctx };
  }

  function buildViewerHTML(route, reefDataUrl) {
    const routeJson = JSON.stringify(route);
    const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(route.title || 'Dive Route')}</title>
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="" />
    <style>
      html, body { height: 100%; margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif; }
      #map { position: absolute; inset: 0; }
      .panel { position: absolute; top: 10px; left: 10px; z-index: 1000; background: rgba(255,255,255,0.95); padding: 10px; border-radius: 8px; max-width: 360px; box-shadow: 0 4px 16px rgba(0,0,0,0.15); }
      .title { font-weight: 700; margin-bottom: 4px; }
      .meta { color: #334; font-size: 12px; margin-bottom: 8px; }
      .wp { font-size: 13px; margin: 2px 0; }
      .dg-waypoint .bubble { width: 24px; height: 24px; border-radius: 50%; background: #0d9488; color: white; display: grid; place-items: center; font-weight: 700; border: 2px solid white; }
      .dg-marker.photo .pin { font-size: 18px; }
      .dg-marker.poi .pin { font-size: 18px; }
    </style>
  </head>
  <body>
    <div class="panel">
      <div class="title">${escapeHtml(route.title || 'Route')}</div>
      <div class="meta">By ${escapeHtml(route.author || 'Guide')} — ${escapeHtml(route.reef?.name || 'Reef')}</div>
      <div class="meta">Difficulty: ${escapeHtml(route.difficulty || 'easy')} • Est: ${route.estTimeMin || 0} min • Max depth: ${route.maxDepthM || 0} m</div>
      <div class="desc">${escapeHtml(route.description || '')}</div>
      <hr />
      <div class="wplist">
        ${(route.waypoints||[]).map((w,i)=>`<div class="wp"><strong>${i+1}. ${escapeHtml(w.name||('WP '+(i+1)))}</strong> — Depth ${w.depthM||0} m${w.estMin?(' • '+w.estMin+' min'):''}${w.bearing?(' • '+w.bearing+'°'):''}${w.distanceM?(' • '+w.distanceM+' m'):''}</div>`).join('')}
      </div>
    </div>
    <div id="map"></div>
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>
    <script>
      const ROUTE = ${routeJson};
      const REEF_IMG = ${JSON.stringify(reefDataUrl)};
      const map = L.map('map', { crs: L.CRS.Simple, minZoom: -2, maxZoom: 2, zoomSnap: 0.25, attributionControl: false });
      const w = ROUTE.reef?.width || 1000; const h = ROUTE.reef?.height || 1000; const bounds = [[0,0],[h,w]];
      L.imageOverlay(REEF_IMG, bounds).addTo(map); map.fitBounds(bounds);
      const pts = ROUTE.waypoints.map(w=>[w.y,w.x]);
      if (pts.length) L.polyline(pts,{color:'#0d9488',weight:3,opacity:0.95}).addTo(map);
      const wpIcon = (i)=> L.divIcon({className:'dg-waypoint',html:'<div class="bubble"><span>'+(i+1)+'</span></div>',iconSize:[26,26],iconAnchor:[13,13]});
      ROUTE.waypoints.forEach((w,i)=> L.marker([w.y,w.x],{icon:wpIcon(i)}).addTo(map));
      ROUTE.markers.forEach(m=>{
        const icon=L.divIcon({className:'dg-marker '+m.type,html: m.type==='photo'?'<div class="pin cam">📷</div>':'<div class=\'pin poi\'>⚑</div>',iconSize:[24,24],iconAnchor:[12,12]});
        const mk=L.marker([m.y,m.x],{icon}).addTo(map);
        let html='';
        if(m.type==='photo' && m.imgData) html+='<div><img src="'+m.imgData+'" style="max-width:240px;border-radius:6px;"/></div>';
        html+='<div style="margin-top:4px"><strong>'+(m.title||'')+'</strong><div>'+(m.caption||'')+'</div></div>';
        if(html) mk.bindPopup(html);
      });
    </script>
  </body>
</html>`;
    return html;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Start
  window.addEventListener('DOMContentLoaded', init);

})();
