/*
 * Copyright (c) 2026 Deivis Cortez (Necio).
 * Polar. Todos los derechos reservados. / All rights reserved.
 * Queda prohibida la copia, modificación, distribución o reutilización
 * del código, el diseño, el nombre «Polar» o los recursos sin autorización escrita.
 * Ver LICENSE.
 *
 * Aviso de actualización: compara la copia en uso con la publicada.
 * No recarga sola: espera el toque en Actualizar.
 */
(function () {
  const ARCHIVOS_HUELLA = [
    './index.html',
    './app.js',
    './styles.css',
    './sw.js',
    './polar-update.js',
    './manifest.json'
  ];
  const INTERVALO_MS = 90000;
  const CLAVE_TAP = 'polar_update_tap';

  let huellaEnUso = '';
  let avisoVisible = false;
  let buscando = false;
  let aplicando = false;
  let recargaPedida = false;
  let intervaloId = 0;

  function avisoEl() {
    return document.getElementById('polar-aviso-update');
  }

  function btnEl() {
    return document.getElementById('polar-btn-actualizar');
  }

  function enLinea() {
    return typeof navigator.onLine !== 'boolean' || navigator.onLine;
  }

  function hexDeBuffer(buffer) {
    return Array.from(new Uint8Array(buffer)).map(function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
  }

  async function sha256Hex(buffer) {
    if (window.crypto && crypto.subtle && crypto.subtle.digest) {
      const hash = await crypto.subtle.digest('SHA-256', buffer);
      return hexDeBuffer(hash);
    }
    const bytes = new Uint8Array(buffer);
    let h = 2166136261;
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16) + ':' + bytes.length;
  }

  async function huellaDeBuffers(buffers) {
    const partes = [];
    for (let i = 0; i < ARCHIVOS_HUELLA.length; i++) {
      partes.push(ARCHIVOS_HUELLA[i] + ':' + await sha256Hex(buffers[i]));
    }
    return partes.join('|');
  }

  async function buffersDesdeRed() {
    const buffers = [];
    for (let i = 0; i < ARCHIVOS_HUELLA.length; i++) {
      const res = await fetch(ARCHIVOS_HUELLA[i], {
        cache: 'no-store',
        credentials: 'same-origin'
      });
      if (!res || !res.ok) throw new Error('red');
      buffers.push(await res.arrayBuffer());
    }
    return buffers;
  }

  async function cachePolar() {
    if (!window.caches || !caches.keys) return null;
    const names = await caches.keys();
    const nombre = names.find(function (n) {
      return String(n).indexOf('polar-elite-cache-') === 0;
    });
    if (!nombre) return null;
    return caches.open(nombre);
  }

  async function bufferDesdeCache(cache, ruta) {
    const abs = new URL(ruta, location.href);
    const intentos = [ruta, abs.href, ruta.replace(/^\.\//, '')];
    if (ruta === './index.html') intentos.push('./', abs.origin + abs.pathname.replace(/index\.html$/i, ''));
    for (let i = 0; i < intentos.length; i++) {
      const res = await cache.match(intentos[i]);
      if (res) return res.arrayBuffer();
    }
    const keys = await cache.keys();
    const nombre = abs.pathname.split('/').pop();
    for (let i = 0; i < keys.length; i++) {
      try {
        const u = new URL(keys[i].url);
        if (u.origin === abs.origin && u.pathname.split('/').pop() === nombre) {
          const res = await cache.match(keys[i]);
          if (res) return res.arrayBuffer();
        }
      } catch (e) {}
    }
    return null;
  }

  async function huellaDesdeCache() {
    const cache = await cachePolar();
    if (!cache) return '';
    const buffers = [];
    for (let i = 0; i < ARCHIVOS_HUELLA.length; i++) {
      const buf = await bufferDesdeCache(cache, ARCHIVOS_HUELLA[i]);
      if (!buf) return '';
      buffers.push(buf);
    }
    return huellaDeBuffers(buffers);
  }

  async function huellaDesdeRed() {
    return huellaDeBuffers(await buffersDesdeRed());
  }

  function mostrarAviso() {
    const box = avisoEl();
    if (!box) return;
    if (!enLinea()) return;
    box.hidden = false;
    avisoVisible = true;
  }

  function ocultarAviso() {
    const box = avisoEl();
    if (box) box.hidden = true;
    avisoVisible = false;
  }

  async function registrarSW() {
    if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http') || window.POLAR_NO_SW) {
      return null;
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) return reg;
      return await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    } catch (e) {
      return null;
    }
  }

  async function pedirUpdateSW(reg) {
    if (!reg || typeof reg.update !== 'function') return;
    try { await reg.update(); } catch (e) {}
  }

  function hayWorkerEsperando(reg) {
    return !!(reg && reg.waiting && navigator.serviceWorker.controller);
  }

  async function fijarHuellaInicial() {
    if (enLinea()) {
      try {
        huellaEnUso = await huellaDesdeRed();
        return;
      } catch (e) {}
    }
    try {
      huellaEnUso = await huellaDesdeCache();
    } catch (e) {
      huellaEnUso = '';
    }
  }

  async function buscarActualizacion() {
    if (aplicando || buscando) return;
    if (!enLinea()) {
      ocultarAviso();
      return;
    }
    buscando = true;
    try {
      const reg = await registrarSW();
      await pedirUpdateSW(reg);

      let huellaPublicada = '';
      try {
        huellaPublicada = await huellaDesdeRed();
      } catch (e) {
        if (!enLinea()) ocultarAviso();
        return;
      }

      if (!huellaEnUso) {
        huellaEnUso = huellaPublicada;
        return;
      }

      const distinta = huellaPublicada !== huellaEnUso;
      const espera = hayWorkerEsperando(reg);
      if (distinta || espera) mostrarAviso();
      else if (!aplicando) ocultarAviso();
    } finally {
      buscando = false;
    }
  }

  function recargarApp() {
    if (recargaPedida) return;
    recargaPedida = true;
    try { sessionStorage.setItem(CLAVE_TAP, String(Date.now())); } catch (e) {}
    window.location.reload();
  }

  async function aplicarActualizacion() {
    if (aplicando) return;
    aplicando = true;
    const btn = btnEl();
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Actualizando…';
    }
    try {
      const reg = await registrarSW();
      if (reg) {
        await pedirUpdateSW(reg);
        const worker = reg.waiting || reg.installing;
        if (worker) {
          try { worker.postMessage({ type: 'POLAR_SKIP_WAITING' }); } catch (e) {}
        }
        if (reg.waiting) {
          await new Promise(function (resolve) {
            const t = setTimeout(resolve, 2500);
            navigator.serviceWorker.addEventListener('controllerchange', function () {
              clearTimeout(t);
              resolve();
            }, { once: true });
            try { reg.waiting.postMessage({ type: 'POLAR_SKIP_WAITING' }); } catch (e) {}
          });
        }
      }
    } catch (e) {}
    recargarApp();
  }

  function alMensajeSW(event) {
    const data = event && event.data;
    if (!data || data.type !== 'POLAR_ACTUALIZACION_LISTA') return;
    buscarActualizacion();
  }

  function alVisible() {
    if (document.visibilityState === 'visible') buscarActualizacion();
  }

  function iniciarIntervalo() {
    if (intervaloId) return;
    intervaloId = window.setInterval(function () {
      if (document.visibilityState === 'hidden') return;
      buscarActualizacion();
    }, INTERVALO_MS);
  }

  async function iniciar() {
    const btn = btnEl();
    if (btn) btn.addEventListener('click', function (e) {
      if (e) e.preventDefault();
      aplicarActualizacion();
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', alMensajeSW);
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (aplicando) recargarApp();
      });
    }

    await fijarHuellaInicial();
    await buscarActualizacion();
    iniciarIntervalo();
  }

  window.polarBuscarActualizacion = buscarActualizacion;
  window.polarAplicarActualizacion = aplicarActualizacion;

  window.addEventListener('online', function () { buscarActualizacion(); });
  window.addEventListener('offline', function () { ocultarAviso(); });
  document.addEventListener('visibilitychange', alVisible);
  window.addEventListener('pageshow', function () { buscarActualizacion(); });
  window.addEventListener('focus', function () { buscarActualizacion(); });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { iniciar(); });
  } else {
    iniciar();
  }
})();
