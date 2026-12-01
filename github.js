// Saves edits straight to the GitHub repo using the GitHub API.
// The token is stored only in this browser (localStorage).
window.GH = (() => {
  const FILE = "places.js";
  const TOKEN_KEY = "ourmap.ghToken";

  function repo() {
    const cfg = window.STORY || {};
    if (cfg.repo) return cfg.repo;
    const m = location.hostname.match(/^([^.]+)\.github\.io$/i);
    if (!m) return null;
    const first = location.pathname.split("/").filter(Boolean)[0];
    return first ? `${m[1]}/${first}` : `${m[1]}/${m[1]}.github.io`;
  }

  function token() {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  }
  function setToken(t) {
    try { localStorage.setItem(TOKEN_KEY, t); } catch { /* private mode */ }
    memToken = t;
  }
  function clearToken() {
    try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
    memToken = null;
  }
  let memToken = null;
  const currentToken = () => token() || memToken;

  async function api(path, opts = {}) {
    const res = await fetch(`https://api.github.com/repos/${repo()}/contents/${path}`, {
      ...opts,
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${currentToken()}`,
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
      },
    });
    if (!res.ok) {
      let msg = `GitHub said ${res.status}`;
      try { msg = (await res.json()).message || msg; } catch { /* no body */ }
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  // UTF-8 safe base64
  function bytesToB64(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const textToB64 = (str) => bytesToB64(new TextEncoder().encode(str));
  const b64ToText = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

  function parse(text) {
    const w = {};
    new Function("window", text)(w);
    return { story: w.STORY || {}, categories: w.CATEGORIES || {}, places: w.PLACES || [] };
  }

  function serialize({ story, categories, places }) {
    const j = (v) =>
      JSON.stringify(v, null, 2).replace(/\[\s+(-?[\d.e-]+),\s+(-?[\d.e-]+)\s+\]/g, "[$1, $2]");
    return `// Written by the map's edit mode. You can still edit this file by hand.
// coords are [longitude, latitude]. date is "YYYY-MM-DD" or "YYYY-MM".

window.STORY = ${j(story)};

window.CATEGORIES = ${j(categories)};

window.PLACES = ${j(places)};
`;
  }

  async function load() {
    const f = await api(FILE);
    return { sha: f.sha, data: parse(b64ToText(f.content)) };
  }

  // Loads the latest file, applies `change` to it, and writes it back.
  // Re-applying to the latest version means two people editing at once
  // don't wipe out each other's changes.
  async function save(change, message) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const { sha, data } = await load();
      change(data);
      try {
        await api(FILE, { method: "PUT", body: JSON.stringify({ message, sha, content: textToB64(serialize(data)) }) });
        return data;
      } catch (err) {
        if (err.status !== 409) throw err; // 409 = someone saved in between; try again
      }
    }
    throw new Error("Couldn't save because the file kept changing. Try again.");
  }

  async function uploadFile(path, blob, message) {
    const content = bytesToB64(new Uint8Array(await blob.arrayBuffer()));
    await api(path, { method: "PUT", body: JSON.stringify({ message, content }) });
    return path;
  }

  return { repo, token: currentToken, setToken, clearToken, load, save, uploadFile };
})();
