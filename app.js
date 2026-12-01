(() => {
  const STYLES = {
    Soft: "https://tiles.openfreemap.org/styles/positron",
    Colorful: "https://tiles.openfreemap.org/styles/liberty",
    Bright: "https://tiles.openfreemap.org/styles/bright",
  };
  const HEART =
    "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z";
  const NEW_CAT_COLORS = ["#8e5bd6", "#2f9e9a", "#c2627e", "#5c7cfa", "#b08944", "#3f8f5a"];

  const $ = (id) => document.getElementById(id);
  const panel = $("panel");
  const placeForm = $("placeForm");
  const settingsForm = $("settingsForm");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = () => matchMedia("(max-width: 760px)").matches;

  // ── Helpers ───────────────────────────────────────────────
  const slug = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const byDate = (a, b) => String(a.date || "").localeCompare(String(b.date || ""));
  const round = (n) => Math.round(n * 1e5) / 1e5;
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  function fmtDate(d) {
    if (!d) return "";
    const [y, m, day] = String(d).split("-").map(Number);
    const opts = { year: "numeric", month: "long" };
    if (day) opts.day = "numeric";
    return new Date(y, (m || 1) - 1, day || 1).toLocaleDateString(undefined, opts);
  }
  function store(key, val) {
    try {
      if (val === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, val);
    } catch { return null; }
  }
  let toastTimer;
  function toast(msg, ms = 3500) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    if (ms) toastTimer = setTimeout(() => t.classList.remove("show"), ms);
  }

  // ── State ─────────────────────────────────────────────────
  let story = window.STORY || {};
  let CATS = window.CATEGORIES || {};
  let places = [];
  let filter = "all";
  let activeId = null;
  let popup = null;
  let editing = false;
  let busy = false;
  let form = null; // the place being edited: { place, isNew, marker, coords, photoFile, removePhoto }
  const markers = {};
  const previews = {}; // photo path -> local preview, until GitHub Pages has the file

  const cat = (key) => CATS[key] || { label: key || "Other", color: "#9b7bb8" };
  const visible = () => places.filter((p) => filter === "all" || p.category === filter);
  const findPlace = (id) => places.find((p) => p.id === id);

  function normalize(list) {
    const seen = new Set();
    return (list || [])
      .filter((p) => p && Array.isArray(p.coords) && p.coords.length === 2)
      .map((p, i) => {
        const base = p.id || slug(p.title) || `place-${i + 1}`;
        let id = base;
        for (let n = 2; seen.has(id); n++) id = `${base}-${n}`;
        seen.add(id);
        return { ...p, id };
      })
      .sort(byDate);
  }

  // Keeps a place's fields in a tidy order and drops empty ones.
  function clean(p) {
    const order = ["id", "title", "date", "category", "city", "coords", "note", "photo", "zoom"];
    const out = {};
    for (const k of [...order, ...Object.keys(p)]) {
      if (k in out || k.startsWith("_")) continue;
      const v = p[k];
      if (v === undefined || v === null || v === "") continue;
      out[k] = v;
    }
    return out;
  }

  function setData(d) {
    story = d.story || {};
    CATS = d.categories || {};
    places = normalize(d.places);
    if (filter !== "all" && !places.some((p) => p.category === filter)) filter = "all";
    renderHeader();
    rebuildMarkers();
    renderChips();
    renderList();
    updateRoute();
  }

  // ── Header ────────────────────────────────────────────────
  function renderHeader() {
    const title = story.title || "Our Map";
    document.title = title;
    $("title").textContent = title;
    $("names").textContent = story.names || "";
    const stats = [`<b>${places.length}</b> ${places.length === 1 ? "place" : "places"}`];
    const cities = new Set(places.map((p) => p.city).filter(Boolean));
    if (cities.size > 1) stats.push(`<b>${cities.size}</b> cities`);
    if (story.since) {
      const days = Math.floor((Date.now() - new Date(story.since + "T00:00:00")) / 864e5);
      if (days >= 0) stats.push(`<b>${days.toLocaleString()}</b> days together`);
    }
    $("stats").innerHTML = stats.join('<span class="sep">·</span>');
  }

  // ── Map ───────────────────────────────────────────────────
  let styleName = store("mapStyle") || story.mapStyle || "Soft";
  if (!STYLES[styleName]) styleName = "Soft";
  const initial = normalize(window.PLACES);

  const map = new maplibregl.Map({
    container: "map",
    style: STYLES[styleName],
    center: initial[0] ? initial[0].coords : [0, 20],
    zoom: initial[0] ? 11 : 1.5,
    attributionControl: { compact: true },
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

  function padding() {
    if (isMobile()) {
      const top = panel.getBoundingClientRect().top;
      return { top: 60, right: 40, left: 40, bottom: Math.max(60, window.innerHeight - top + 30) };
    }
    return { top: 80, bottom: 80, right: 80, left: panel.offsetWidth + 70 };
  }

  function fitAll(animate) {
    const vis = visible();
    if (!vis.length) return;
    const opts = { padding: padding(), maxZoom: 14, duration: animate && !reduceMotion ? 1200 : 0 };
    if (vis.length === 1) return map.easeTo({ center: vis[0].coords, zoom: 13, ...opts });
    const b = new maplibregl.LngLatBounds();
    vis.forEach((p) => b.extend(p.coords));
    map.fitBounds(b, opts);
  }

  // ── Markers ───────────────────────────────────────────────
  function heartEl(color, label) {
    const el = document.createElement("div");
    el.className = "pin-wrap";
    el.innerHTML = `<button type="button" class="pin" style="--c:${esc(color)}" aria-label="${esc(label)}">
      <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="${HEART}"/></svg></button>`;
    return el;
  }

  function rebuildMarkers() {
    for (const k in markers) {
      markers[k].marker.remove();
      delete markers[k];
    }
    for (const p of places) {
      const el = heartEl(cat(p.category).color, p.title);
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        if (form || settingsForm.hidden === false) return;
        stopStory();
        select(p.id);
      });
      const marker = new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat(p.coords).addTo(map);
      markers[p.id] = { marker, el, pin: el.firstElementChild };
    }
    applyVisibility();
    if (activeId) markers[activeId]?.pin.classList.add("active");
  }

  function applyVisibility() {
    const show = new Set(visible().map((p) => p.id));
    for (const id in markers) markers[id].el.style.display = show.has(id) ? "" : "none";
  }

  // ── Filters ───────────────────────────────────────────────
  function renderChips() {
    const used = [...new Set(places.map((p) => p.category))];
    $("chips").hidden = used.length < 2;
    if (used.length < 2) return;
    const chips = [["all", "All", null], ...used.map((k) => [k, cat(k).label, cat(k).color])];
    $("chips").innerHTML = chips
      .map(([k, label, color]) =>
        `<button type="button" class="chip" data-k="${esc(k)}" aria-pressed="${k === filter}"${color ? ` style="--c:${esc(color)}"` : ""}>${color ? '<span class="dot"></span>' : ""}${esc(label)}</button>`)
      .join("");
  }
  $("chips").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    filter = b.dataset.k;
    stopStory();
    renderChips();
    applyVisibility();
    if (activeId && !visible().some((p) => p.id === activeId)) closePopup();
    renderList();
    updateRoute();
    fitAll(true);
  });

  // ── Timeline list ─────────────────────────────────────────
  function renderList() {
    const list = $("timeline");
    const vis = visible();
    if (!vis.length) {
      list.innerHTML = `<li class="empty">No places yet. Tap <b>Edit</b>, then <b>+ Add place</b>.</li>`;
      return;
    }
    let lastYear = null;
    list.innerHTML = vis
      .map((p) => {
        const year = String(p.date || "").slice(0, 4);
        const head = year && year !== lastYear ? `<li class="year">${esc(year)}</li>` : "";
        lastYear = year || lastYear;
        return `${head}<li><button type="button" class="card${p.id === activeId ? " active" : ""}" data-id="${esc(p.id)}" style="--c:${esc(cat(p.category).color)}">
          <span class="dot"></span>
          <span class="card-text">
            <span class="card-title">${esc(p.title)}</span>
            <span class="card-meta">${esc(fmtDate(p.date))}${p.city ? ` · ${esc(p.city)}` : ""}</span>
          </span></button></li>`;
      })
      .join("");
  }
  $("timeline").addEventListener("click", (e) => {
    const b = e.target.closest(".card");
    if (!b) return;
    stopStory();
    select(b.dataset.id);
  });

  // ── Selecting a place ─────────────────────────────────────
  function setActive(id) {
    activeId = id;
    for (const k in markers) markers[k].pin.classList.toggle("active", k === id);
    document.querySelectorAll(".card").forEach((c) => c.classList.toggle("active", c.dataset.id === id));
    if (id) {
      document.querySelector(`.card[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
      history.replaceState(null, "", "#" + encodeURIComponent(id));
    } else {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  function popupHTML(p) {
    const c = cat(p.category);
    const src = previews[p.photo] || p.photo;
    return `${src ? `<img class="pop-img" src="${esc(src)}" alt="${esc(p.title)}" loading="lazy">` : ""}
      <div class="pop-body">
        <span class="pop-cat" style="--c:${esc(c.color)}"><span class="dot"></span>${esc(c.label)}</span>
        <h3>${esc(p.title)}</h3>
        <p class="pop-date">${esc(fmtDate(p.date))}${p.city ? ` · ${esc(p.city)}` : ""}</p>
        ${p.note ? `<p class="pop-note">${esc(p.note)}</p>` : ""}
        ${editing ? `<button type="button" class="btn btn-outline btn-sm pop-edit" data-id="${esc(p.id)}">Edit this place</button>` : ""}
      </div>`;
  }

  function removePopup() {
    if (!popup) return;
    const old = popup;
    popup = null;
    old.remove();
  }
  function closePopup() {
    removePopup();
    setActive(null);
  }
  function refreshPopup() {
    const p = popup && findPlace(activeId);
    if (p) popup.setHTML(popupHTML(p));
  }

  function select(id, { duration = 1800, fly = true } = {}) {
    const p = findPlace(id);
    if (!p) return;
    removePopup();
    const mine = new maplibregl.Popup({ offset: [0, -32], maxWidth: "300px", closeOnClick: false, focusAfterOpen: false })
      .setLngLat(p.coords)
      .setHTML(popupHTML(p))
      .addTo(map);
    mine.on("close", () => {
      if (popup === mine) { popup = null; setActive(null); }
    });
    popup = mine;
    setActive(p.id);
    if (fly) map.flyTo({ center: p.coords, zoom: p.zoom || 14.5, padding: padding(), duration, animate: !reduceMotion, essential: true });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest(".pop-edit");
    if (b) openPlaceForm(findPlace(b.dataset.id));
  });

  map.on("click", (e) => {
    if (e.originalEvent.target.closest?.(".pin-wrap, .maplibregl-popup")) return;
    if (form) return movePin(e.lngLat);
    closePopup();
  });

  // ── Path between places (in date order) ───────────────────
  let showPath = store("showPath") !== "0";
  $("pathToggle").checked = showPath;

  function routeData() {
    const coords = visible().map((p) => p.coords);
    return coords.length < 2
      ? { type: "FeatureCollection", features: [] }
      : { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } };
  }
  function addRoute() {
    if (map.getSource("route")) return;
    map.addSource("route", { type: "geojson", data: routeData() });
    map.addLayer({
      id: "route",
      type: "line",
      source: "route",
      layout: { "line-cap": "round", "line-join": "round", visibility: showPath ? "visible" : "none" },
      paint: { "line-color": "#d6455d", "line-width": 2.5, "line-opacity": 0.65, "line-dasharray": [0.1, 2.2] },
    });
  }
  function updateRoute() {
    map.getSource("route")?.setData(routeData());
  }
  map.on("style.load", addRoute);

  $("pathToggle").addEventListener("change", (e) => {
    showPath = e.target.checked;
    store("showPath", showPath ? "1" : "0");
    if (map.getLayer("route")) map.setLayoutProperty("route", "visibility", showPath ? "visible" : "none");
  });

  // ── Map style switch ──────────────────────────────────────
  function renderStyleSwitch() {
    $("styleSwitch").innerHTML = Object.keys(STYLES)
      .map((k) => `<button type="button" data-s="${k}" aria-pressed="${k === styleName}">${k}</button>`)
      .join("");
  }
  $("styleSwitch").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.dataset.s === styleName) return;
    styleName = b.dataset.s;
    store("mapStyle", styleName);
    renderStyleSwitch();
    map.setStyle(STYLES[styleName], { diff: false });
  });

  // ── Play our story ────────────────────────────────────────
  let playing = false;
  let timer = null;
  const playBtn = $("playBtn");

  function playStory() {
    const queue = visible();
    if (!queue.length) return;
    playing = true;
    playBtn.classList.add("playing");
    playBtn.querySelector("span").textContent = "Stop";
    const FLY = reduceMotion ? 0 : 2600;
    const DWELL = 3800;
    const step = (i) => {
      if (!playing) return;
      if (i >= queue.length) { stopStory(); fitAll(true); return; }
      select(queue[i].id, { duration: FLY });
      timer = setTimeout(() => step(i + 1), FLY + DWELL);
    };
    step(0);
  }
  function stopStory() {
    if (!playing) return;
    playing = false;
    clearTimeout(timer);
    playBtn.classList.remove("playing");
    playBtn.querySelector("span").textContent = "Play our story";
  }
  playBtn.addEventListener("click", () => (playing ? stopStory() : playStory()));
  map.on("dragstart", stopStory);

  // ══ Edit mode ═════════════════════════════════════════════
  function handleError(err) {
    console.error(err);
    if (err.status === 401) {
      GH.clearToken();
      openConnect("That token isn't working anymore. Paste a new one.");
    } else if (err.status === 403 || err.status === 404) {
      toast(`Your token can't edit ${GH.repo()}. Check it has Contents: Read and write for this repo.`, 7000);
    } else {
      toast(err.message || "Something went wrong. Try again.", 6000);
    }
  }

  function setBusy(on, msg) {
    busy = on;
    document.body.classList.toggle("busy", on);
    panel.querySelectorAll(".editor-foot button, .foot-edit button").forEach((b) => (b.disabled = on));
    if (on && msg) toast(msg, 0);
  }

  async function startEditing() {
    if (!GH.repo()) {
      toast('Add repo: "your-name/your-repo" to STORY in places.js first.', 7000);
      return;
    }
    if (!GH.token()) return openConnect();
    setBusy(true, "Loading the latest version…");
    try {
      const { data } = await GH.load();
      setData(data);
      editing = true;
      panel.classList.add("editing");
      refreshPopup();
      toast("Edit mode on. Tap a place to change it, or add a new one.");
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  }

  function stopEditing() {
    closeForm();
    closeSettings();
    editing = false;
    panel.classList.remove("editing");
    refreshPopup();
  }

  $("editBtn").addEventListener("click", startEditing);
  $("doneBtn").addEventListener("click", stopEditing);

  // ── Connect dialog ────────────────────────────────────────
  const connectDialog = $("connectDialog");
  function openConnect(error) {
    $("repoName").textContent = GH.repo();
    $("tokenInput").value = "";
    $("connectError").hidden = !error;
    $("connectError").textContent = error || "";
    connectDialog.showModal();
  }
  $("connectCancel").addEventListener("click", () => connectDialog.close());
  $("connectForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const t = $("tokenInput").value.trim();
    if (!t) return $("tokenInput").focus();
    GH.setToken(t);
    const btn = e.submitter || $("connectForm").querySelector("[type=submit]");
    btn.disabled = true;
    btn.textContent = "Checking…";
    try {
      await GH.load();
      connectDialog.close();
      startEditing();
    } catch (err) {
      GH.clearToken();
      $("connectError").hidden = false;
      $("connectError").textContent =
        err.status === 401 ? "GitHub didn't accept that token. Check you copied all of it."
        : err.status === 403 || err.status === 404 ? `That token can't see ${GH.repo()}. Make sure you picked this repo when creating it.`
        : err.message;
    } finally {
      btn.disabled = false;
      btn.textContent = "Connect";
    }
  });

  // ── Place form ────────────────────────────────────────────
  function showEditor(el) {
    panel.classList.add("form-open");
    panel.classList.remove("collapsed");
    el.hidden = false;
    el.querySelector(".editor-body").scrollTop = 0;
  }
  function hideEditors() {
    placeForm.hidden = true;
    settingsForm.hidden = true;
    panel.classList.remove("form-open");
  }

  function fillCategorySelect(selected) {
    const sel = placeForm.elements.category;
    sel.innerHTML = Object.entries(CATS)
      .map(([k, c]) => `<option value="${esc(k)}"${k === selected ? " selected" : ""}>${esc(c.label)}</option>`)
      .join("");
    if (selected && !CATS[selected]) sel.insertAdjacentHTML("beforeend", `<option value="${esc(selected)}" selected>${esc(selected)}</option>`);
  }

  function showPhoto(src) {
    const img = $("photoPreview");
    img.hidden = !src;
    if (src) img.src = src;
    $("photoRemove").hidden = !src;
    $("photoPick").textContent = src ? "Change photo" : "Choose photo";
  }

  function onDrag() {
    const ll = form.marker.getLngLat();
    form.coords = [round(ll.lng), round(ll.lat)];
  }
  function movePin(ll) {
    form.coords = [round(ll.lng), round(ll.lat)];
    form.marker.setLngLat(form.coords);
  }

  function openPlaceForm(p) {
    if (!editing) return;
    closeForm();
    closeSettings();
    stopStory();
    removePopup();

    const isNew = !p;
    const firstCat = Object.keys(CATS)[0] || "date";
    const coords = p ? [...p.coords] : map.getCenter().toArray().map(round);
    let marker;
    if (p) {
      marker = markers[p.id].marker;
      setActive(p.id);
    } else {
      setActive(null);
      const el = heartEl(cat(firstCat).color, "New place");
      el.classList.add("is-new");
      marker = new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat(coords).addTo(map);
    }
    marker.setDraggable(true);
    marker.getElement().classList.add("draggable");
    marker.on("dragend", onDrag);
    form = { place: p, isNew, marker, coords, photoFile: null, removePhoto: false };

    const f = placeForm.elements;
    $("placeFormTitle").textContent = isNew ? "Add a place" : "Edit place";
    f.title.value = p?.title || "";
    const d = p ? String(p.date || "") : today();
    f.date.value = d.length === 7 ? d + "-01" : d;
    f.monthOnly.checked = d.length === 7;
    fillCategorySelect(p?.category || firstCat);
    f.city.value = p?.city || "";
    f.note.value = p?.note || "";
    $("photoInput").value = "";
    showPhoto(p?.photo ? previews[p.photo] || p.photo : null);
    $("placeDelete").hidden = isNew;

    showEditor(placeForm);
    map.easeTo({ center: coords, zoom: Math.max(map.getZoom(), isNew ? map.getZoom() : 14), padding: padding(), duration: reduceMotion ? 0 : 800 });
    if (!isMobile()) f.title.focus();
    if (isNew) toast("Drag the heart, or tap the map, to put it where it happened.", 5000);
  }

  function closeForm() {
    if (!form) return;
    form.marker.off("dragend", onDrag);
    if (form.isNew) form.marker.remove();
    form = null;
    hideEditors();
    rebuildMarkers(); // puts an edited-but-cancelled pin back where it was
  }

  $("addBtn").addEventListener("click", () => openPlaceForm(null));
  $("placeCancel").addEventListener("click", () => { closeForm(); setActive(null); });

  placeForm.elements.category.addEventListener("change", (e) => {
    form?.marker.getElement().firstElementChild.style.setProperty("--c", cat(e.target.value).color);
  });

  $("photoPick").addEventListener("click", () => $("photoInput").click());
  $("photoInput").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file || !form) return;
    form.photoFile = file;
    form.removePhoto = false;
    showPhoto(URL.createObjectURL(file));
  });
  $("photoRemove").addEventListener("click", () => {
    if (!form) return;
    form.photoFile = null;
    form.removePhoto = true;
    $("photoInput").value = "";
    showPhoto(null);
  });

  async function resizeImage(file, max = 1600) {
    let src;
    try {
      src = await createImageBitmap(file);
    } catch {
      src = await new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = () => rej(new Error("Couldn't read that image. Try a JPG or PNG."));
        img.src = URL.createObjectURL(file);
      });
    }
    const w = src.naturalWidth || src.width;
    const h = src.naturalHeight || src.height;
    const s = Math.min(1, max / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * s);
    canvas.height = Math.round(h * s);
    canvas.getContext("2d").drawImage(src, 0, 0, canvas.width, canvas.height);
    return new Promise((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't process that image."))), "image/jpeg", 0.85));
  }

  placeForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy || !form) return;
    const f = placeForm.elements;
    const title = f.title.value.trim();
    if (!title) {
      f.title.focus();
      return toast("Give it a title first.");
    }
    let date = f.date.value;
    if (date && f.monthOnly.checked) date = date.slice(0, 7);

    const base = form.place || {};
    let id = base.id;
    if (!id) {
      const root = slug(title) || "place";
      id = root;
      for (let n = 2; places.some((p) => p.id === id); n++) id = `${root}-${n}`;
    }
    const entry = {
      id, title, date,
      category: f.category.value,
      city: f.city.value.trim(),
      coords: form.coords,
      note: f.note.value.trim(),
      photo: form.removePhoto ? "" : base.photo,
    };

    setBusy(true, form.photoFile ? "Uploading photo…" : "Saving…");
    try {
      if (form.photoFile) {
        const blob = await resizeImage(form.photoFile);
        const path = `photos/${id}-${Date.now().toString(36)}.jpg`;
        await GH.uploadFile(path, blob, `Add photo for ${title}`);
        previews[path] = URL.createObjectURL(blob);
        entry.photo = path;
        toast("Saving…", 0);
      }
      const data = await GH.save((d) => {
        d.places = normalize(d.places);
        const i = d.places.findIndex((x) => x.id === id);
        if (i >= 0) d.places[i] = clean({ ...d.places[i], ...entry });
        else d.places.push(clean(entry));
        d.places.sort(byDate);
      }, `${form.isNew ? "Add" : "Update"} "${title}"`);
      closeForm();
      setData(data);
      select(id, { fly: false });
      toast("Saved. The live site updates in about a minute.");
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  });

  $("placeDelete").addEventListener("click", async () => {
    const p = form?.place;
    if (!p || busy || !confirm(`Delete "${p.title}" from the map?`)) return;
    setBusy(true, "Deleting…");
    try {
      const data = await GH.save((d) => {
        d.places = normalize(d.places).filter((x) => x.id !== p.id);
      }, `Remove "${p.title}"`);
      closeForm();
      closePopup();
      setData(data);
      toast("Deleted.");
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  });

  // ── Settings ──────────────────────────────────────────────
  function catRow(key, label, color) {
    const used = key ? places.filter((p) => p.category === key).length : 0;
    const li = document.createElement("li");
    li.className = "cat-row";
    if (key) li.dataset.key = key;
    li.innerHTML = `<input type="color" value="${esc(color)}" aria-label="Color">
      <input type="text" value="${esc(label)}" maxlength="40" aria-label="Category name">
      <button type="button" class="icon-btn cat-del" aria-label="Remove category" ${used ? `disabled title="Used by ${used} ${used === 1 ? "place" : "places"}"` : ""}>×</button>`;
    return li;
  }

  function openSettings() {
    if (!editing) return;
    closeForm();
    stopStory();
    closePopup();
    const f = settingsForm.elements;
    f.title.value = story.title || "";
    f.names.value = story.names || "";
    f.since.value = story.since || "";
    const list = $("catList");
    list.innerHTML = "";
    for (const [k, c] of Object.entries(CATS)) list.append(catRow(k, c.label, c.color));
    showEditor(settingsForm);
  }
  function closeSettings() {
    if (settingsForm.hidden) return;
    hideEditors();
  }

  $("settingsBtn").addEventListener("click", openSettings);
  $("settingsCancel").addEventListener("click", closeSettings);
  $("catAdd").addEventListener("click", () => {
    const n = $("catList").children.length;
    const row = catRow(null, "", NEW_CAT_COLORS[n % NEW_CAT_COLORS.length]);
    $("catList").append(row);
    row.querySelector("input[type=text]").focus();
  });
  $("catList").addEventListener("click", (e) => {
    const b = e.target.closest(".cat-del");
    if (b && !b.disabled) b.closest(".cat-row").remove();
  });
  $("disconnectBtn").addEventListener("click", () => {
    if (!confirm("Remove the GitHub token from this device? You'll need to paste it again to edit.")) return;
    GH.clearToken();
    stopEditing();
    toast("Disconnected.");
  });

  settingsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const f = settingsForm.elements;
    const categories = {};
    for (const row of $("catList").querySelectorAll(".cat-row")) {
      const label = row.querySelector("input[type=text]").value.trim();
      const color = row.querySelector("input[type=color]").value;
      let key = row.dataset.key;
      if (!key) {
        if (!label) continue;
        const root = slug(label) || "category";
        key = root;
        for (let n = 2; categories[key] || CATS[key]; n++) key = `${root}-${n}`;
      }
      categories[key] = { label: label || key, color };
    }
    const changes = { title: f.title.value.trim(), names: f.names.value.trim(), since: f.since.value };

    setBusy(true, "Saving…");
    try {
      const data = await GH.save((d) => {
        const s = { ...d.story, ...changes };
        for (const k of Object.keys(changes)) if (!s[k]) delete s[k];
        d.story = s;
        d.categories = categories;
      }, "Update settings");
      closeSettings();
      setData(data);
      toast("Saved. The live site updates in about a minute.");
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  });

  // ── Mobile bottom sheet ───────────────────────────────────
  $("panelHandle").addEventListener("click", () => {
    const collapsed = panel.classList.toggle("collapsed");
    $("panelHandle").setAttribute("aria-expanded", String(!collapsed));
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || connectDialog.open) return;
    if (form) { closeForm(); setActive(null); }
    else if (!settingsForm.hidden) closeSettings();
    else { stopStory(); closePopup(); }
  });

  // ── Start ─────────────────────────────────────────────────
  setData({ story, categories: CATS, places: window.PLACES });
  renderStyleSwitch();
  map.once("load", () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (findPlace(id)) select(id, { duration: 0 });
    else fitAll(false);
  });
})();
