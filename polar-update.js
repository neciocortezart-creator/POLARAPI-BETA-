/*
 * Copyright (c) 2026 Deivis Cortez (Necio).
 * Polar. Todos los derechos reservados. / All rights reserved.
 * Queda prohibida la copia, modificación, distribución o reutilización
 * del código, el diseño, el nombre «Polar» o los recursos sin autorización escrita.
 * Ver LICENSE.
 *
 * Aviso de actualización. Consulta solo polar-version.json.
 * La copia en uso no cambia hasta el toque en Actualizar.
 */
(function () {
  const CLAVE_ACEPTADA = 'polar_version_aceptada';
  const INTERVALO_MS = 5 * 60 * 1000;
  const VERSION_URL = './polar-version.json';

  let buscando = false;
  let aplicando = false;
  let recargaPedida = false;
  let intervaloId = 0;
  let versionPublicada = '';

  function avisoEl() { return document.getElementById('polar-aviso-update'); }
  function btnEl() { return document.getElementById('polar-btn-actualizar'); }

  function enLinea() {
    return typeof navigator.onLine !== 'boolean' || navigator.onLine;
  }

  function leerAceptada() {
    try { return localStorage.getItem(CLAVE_ACEPTADA) || ''; } catch (e) { return ''; }
  }

  function guardarAceptada(id) {
    try { localStorage.setItem(CLAVE_ACEPTADA, String(id || '')); } catch (e) {}
  }

  function usoPrevioDePolar() {
    try {
      if (localStorage.getItem('polar_session_activa') === 'true') return true;
      if (localStorage.getItem('polar_user_id')) return true;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        if (k.indexOf('historial_polar') === 0 || k.indexOf('polar_config_') === 0) return true;
      }
    } catch (e) {}
    return false;
  }

  function pareceHtml(texto) {
    const t = String(texto || '').trim().slice(0, 80).toLowerCase();
    return t.indexOf('<!doctype') === 0 || t.indexOf('<html') === 0 || t.indexOf('<head') === 0;
  }

  async function leerVersionPublicada() {
    if (window.POLAR_PRUEBA && typeof window.polarPruebaVersionPublicada === 'function') {
      const simulada = window.polarPruebaVersionPublicada();
      if (simulada) return String(simulada);
    }
    const res = await fetch(VERSION_URL, { cache: 'no-store', credentials: 'same-origin' });
    if (!res || !res.ok) throw new Error('sin-version');
    const tipo = String(res.headers.get('content-type') || '').toLowerCase();
    const texto = await res.text();
    if (pareceHtml(texto)) throw new Error('version-invalida');
    if (tipo && tipo.indexOf('json') < 0 && tipo.indexOf('text/plain') < 0 && tipo.indexOf('javascript') < 0) {
      throw new Error('version-tipo');
    }
    let data;
    try { data = JSON.parse(texto); } catch (e) { throw new Error('version-json'); }
    const id = data && (data.id || data.version);
    if (!id || typeof id !== 'string' || id.length > 120) throw new Error('version-id');
    return id;
  }

  function mostrarAviso() {
    const box = avisoEl();
    if (!box || !enLinea()) return;
    box.hidden = false;
  }

  function ocultarAviso() {
    const box = avisoEl();
    if (box) box.hidden = true;
  }

  async function registroSW() {
    if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http') || window.POLAR_NO_SW) return null;
    try {
      const actual = await navigator.serviceWorker.getRegistration();
      if (actual) return actual;
      return await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    } catch (e) {
      return null;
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
      const reg = await registroSW();
      if (reg && typeof reg.update === 'function') {
        try { await reg.update(); } catch (e) {}
      }

      let publicada = '';
      try {
        publicada = await leerVersionPublicada();
      } catch (e) {
        return;
      }
      versionPublicada = publicada;

      const aceptada = leerAceptada();
      if (!aceptada) {
        if (!usoPrevioDePolar() && !(reg && reg.waiting)) {
          guardarAceptada(publicada);
          ocultarAviso();
          return;
        }
        mostrarAviso();
        return;
      }

      if (publicada !== aceptada || (reg && reg.waiting && navigator.serviceWorker.controller)) mostrarAviso();
      else ocultarAviso();
    } finally {
      buscando = false;
    }
  }

  function recargarApp() {
    if (recargaPedida) return;
    recargaPedida = true;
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
      if (window.POLAR_PRUEBA && typeof window.polarPruebaAplicarVersion === 'function') {
        window.polarPruebaAplicarVersion();
      }
      const publicada = versionPublicada || await leerVersionPublicada().catch(() => '');
      const reg = await registroSW();
      if (reg) {
        try { await reg.update(); } catch (e) {}
        const worker = reg.waiting || reg.installing;
        if (worker) {
          try { worker.postMessage({ type: 'POLAR_SKIP_WAITING' }); } catch (e) {}
        }
        if (reg.waiting) {
          await new Promise(function (resolve) {
            const t = setTimeout(resolve, 3000);
            navigator.serviceWorker.addEventListener('controllerchange', function () {
              clearTimeout(t);
              resolve();
            }, { once: true });
            try { reg.waiting.postMessage({ type: 'POLAR_SKIP_WAITING' }); } catch (e) {}
          });
        }
      }
      if (publicada) guardarAceptada(publicada);
    } catch (e) {}
    recargarApp();
  }

  function alVisible() {
    if (document.visibilityState === 'visible') buscarActualizacion();
  }

  async function iniciar() {
    const btn = btnEl();
    if (btn) btn.addEventListener('click', function (e) {
      if (e) e.preventDefault();
      aplicarActualizacion();
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', function (event) {
        const data = event && event.data;
        if (data && data.type === 'POLAR_ACTUALIZACION_LISTA') buscarActualizacion();
      });
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (aplicando) recargarApp();
      });
      if (!navigator.serviceWorker.controller) {
        const reg = await registroSW();
        if (reg && reg.waiting) {
          try { reg.waiting.postMessage({ type: 'POLAR_SKIP_WAITING' }); } catch (e) {}
        } else if (reg && reg.installing) {
          reg.installing.addEventListener('statechange', function () {
            if (reg.waiting && !navigator.serviceWorker.controller) {
              try { reg.waiting.postMessage({ type: 'POLAR_SKIP_WAITING' }); } catch (e) {}
            }
          });
        }
      }
    }

    await buscarActualizacion();
    if (!intervaloId) {
      intervaloId = window.setInterval(function () {
        if (document.visibilityState === 'hidden') return;
        buscarActualizacion();
      }, INTERVALO_MS);
    }
  }

  window.polarBuscarActualizacion = buscarActualizacion;
  window.polarAplicarActualizacion = aplicarActualizacion;

  window.addEventListener('online', function () { buscarActualizacion(); });
  window.addEventListener('offline', function () { ocultarAviso(); });
  document.addEventListener('visibilitychange', alVisible);
  window.addEventListener('pageshow', function () { buscarActualizacion(); });
  window.addEventListener('focus', function () { buscarActualizacion(); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { iniciar(); });
  else iniciar();
})();
