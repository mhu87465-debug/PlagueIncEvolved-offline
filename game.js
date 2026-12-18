/*
 * Plague Inc Evolved - universal loader.
 *
 * Works from three places with NO changes:
 *   1. jsDelivr   (paste google-sites-embed.html into a Google Sites "Embed" box)
 *   2. a local folder served over http (run serve.py / index.html)
 *   3. fully offline (service worker caches everything after the first load)
 *
 * All asset URLs are resolved relative to THIS file, so wherever game.js lives
 * is where the Build/ and StreamingAssets/ folders are expected to be.
 */
(function () {
  "use strict";

  var script = document.currentScript;
  var BASE = new URL(".", script.src).href; // folder that contains game.js
  var BUILD = BASE + "Build/";

  var FILES = [
    { name: "6b69ec426bff8a6bd4e760a1d5f507b9.wasm", parts: 2 },
    { name: "3719aa6c33bf126ed64864ee5fc2fafc.data", parts: 15 }
  ];
  var LOADER = "bb0d9ecdb05db3e84da20bd14a4f84dc.loader.js";
  var FRAMEWORK = "b4b58f3ff6d98fbfb83482e25e0e9a5c.framework.js";
  var VIDEO = "StreamingAssets/PLAGUE_Intro_720_Q7_Q3.webm";
  var TOTAL_GUESS = 317 * 1024 * 1024;
  var MAX_RETRIES = 3;
  var RETRY_DELAY_MS = 1000;

  // jsDelivr mirrors, tried in order if one is blocked / down.
  var JSD_HOSTS = ["cdn.jsdelivr.net", "fastly.jsdelivr.net", "gcore.jsdelivr.net", "testingcf.jsdelivr.net"];

  /* ---------- UI (injected, so the Google Sites embed is one line) ---------- */
  var style = document.createElement("style");
  style.textContent =
    "html,body{width:100%;height:100%;margin:0;overflow:hidden;background:#000}" +
    "#unity-canvas{width:100vw;height:100vh;display:block}" +
    "#pi-loader{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#0b0b0b;color:#fff;font-family:sans-serif;text-align:center}" +
    "#pi-bar{width:60%;height:12px;background:#333}#pi-fill{height:100%;width:0%;background:#4caf50}";
  document.head.appendChild(style);
  document.title = "Plague Inc";

  var loaderEl = document.createElement("div");
  loaderEl.id = "pi-loader";
  loaderEl.innerHTML = '<div id="pi-text">Starting...</div><div id="pi-bar"><div id="pi-fill"></div></div><div id="pi-sub"></div>';
  var canvas = document.createElement("canvas");
  canvas.id = "unity-canvas";
  document.body.appendChild(loaderEl);
  document.body.appendChild(canvas);
  var textEl = loaderEl.querySelector("#pi-text");
  var fillEl = loaderEl.querySelector("#pi-fill");
  var subEl = loaderEl.querySelector("#pi-sub");

  /* ---------- helpers ---------- */
  var partProgress = new Map();
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function updateUI() {
    var loaded = 0;
    partProgress.forEach(function (v) { loaded += v; });
    textEl.textContent = (loaded / 1048576).toFixed(1) + " MB / " + (TOTAL_GUESS / 1048576).toFixed(0) + " MB";
    fillEl.style.width = Math.min(100, (loaded / TOTAL_GUESS) * 100) + "%";
  }

  // Same file on every jsDelivr mirror (no-op for non-jsDelivr bases).
  function candidates(url) {
    var u = new URL(url);
    if (JSD_HOSTS.indexOf(u.host) === -1) return [url];
    return JSD_HOSTS.map(function (h) { var c = new URL(url); c.host = h; return c.href; });
  }

  async function fetchOnce(url, key) {
    var res = await fetch(url);
    if (!res.ok) throw new Error("HTTP " + res.status);
    var reader = res.body.getReader();
    var chunks = [], received = 0;
    for (;;) {
      var r = await reader.read();
      if (r.done) break;
      chunks.push(r.value);
      received += r.value.byteLength;
      partProgress.set(key, received);
      updateUI();
    }
    var out = new Uint8Array(received), off = 0;
    for (var i = 0; i < chunks.length; i++) { out.set(chunks[i], off); off += chunks[i].byteLength; }
    return out;
  }

  async function fetchPart(url) {
    var urls = candidates(url);
    var lastErr;
    for (var attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      var u = urls[attempt % urls.length];
      try {
        partProgress.set(url, 0);
        return await fetchOnce(u, url);
      } catch (e) {
        lastErr = e;
        console.warn("Retry " + (attempt + 1) + "/" + MAX_RETRIES + " for " + u + ": " + e.message);
        await sleep(RETRY_DELAY_MS * (attempt + 1));
      }
    }
    throw new Error("Failed to download " + url + " (" + (lastErr && lastErr.message) + ")");
  }

  async function loadFile(file) {
    var parts = [];
    for (var i = 0; i < file.parts; i++) parts.push(BUILD + file.name + ".part" + String(i).padStart(2, "0"));
    var bufs = await Promise.all(parts.map(fetchPart));
    var size = 0; bufs.forEach(function (b) { size += b.byteLength; });
    var out = new Uint8Array(size), off = 0;
    bufs.forEach(function (b) { out.set(b, off); off += b.byteLength; });
    return out;
  }

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = function () { rej(new Error("Cannot load " + src)); };
      document.head.appendChild(s);
    });
  }

  /* ---------- offline support (service worker) ---------- */
  // Service workers need http(s) + a real origin: they work for the local /
  // hosted copy, but NOT inside a Google Sites embed (sandboxed srcdoc iframe).
  async function setupOffline() {
    var isJsd = JSD_HOSTS.indexOf(location.host) !== -1;
    if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol) || isJsd) return false;
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
      await navigator.serviceWorker.register(new URL("sw.js", BASE).href, { scope: BASE });
      await navigator.serviceWorker.ready;
      return true;
    } catch (e) {
      console.warn("Offline cache unavailable:", e.message);
      return false;
    }
  }

  /* ---------- main ---------- */
  async function start() {
    var offline = await setupOffline();
    await loadScript(BUILD + LOADER);

    var res = await Promise.all([loadFile(FILES[0]), loadFile(FILES[1])]);
    var wasmUrl = URL.createObjectURL(new Blob([res[0]], { type: "application/wasm" }));
    var dataUrl = URL.createObjectURL(new Blob([res[1]]));
    loaderEl.style.display = "none";

    await createUnityInstance(canvas, {
      dataUrl: dataUrl,
      frameworkUrl: BUILD + FRAMEWORK,
      codeUrl: wasmUrl,
      streamingAssetsUrl: BASE + "StreamingAssets",
      companyName: "Ndemic Creations",
      productName: "Plague Inc",
      productVersion: "1.18.3.2"
    });

    // warm the cache with the intro video so a fully-offline run has it too
    if (offline) fetch(BASE + VIDEO).then(function (r) { return r.arrayBuffer(); }).catch(function () {});
  }

  start().catch(function (err) {
    textEl.textContent = "Error: " + err.message;
    subEl.textContent = "Check your connection and reload the page.";
    console.error(err);
  });
})();
