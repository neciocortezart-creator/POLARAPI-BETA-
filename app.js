/*
 * Copyright (c) 2026 Deivis Cortez (Necio).
 * Polar. Todos los derechos reservados. / All rights reserved.
 * Queda prohibida la copia, modificación, distribución o reutilización
 * del código, el diseño, el nombre «Polar» o los recursos sin autorización escrita.
 * Ver LICENSE.
 */
const POLAR_AUTH_REDIRECT = 'https://neciocortezart-creator.github.io/POLARAPI-BETA-/';
const AVISO_MEDICO = 'Polar es una herramienta de apoyo. No reemplaza las indicaciones de tu médico.';
// mam sigue siendo Once. mpm se muestra como Colación. Las claves no se reescriben.
const ORDEN_COMIDAS = ['desayuno', 'mpm', 'almuerzo', 'mam', 'cena'];
const NOMBRES_COMIDA = {
  desayuno: 'Desayuno',
  mpm: 'Colación',
  almuerzo: 'Almuerzo',
  mam: 'Once',
  cena: 'Cena',
  corroborar: 'Revisión',
  'post-comida': '2H Post'
};
const COMIDAS_RATIO = ORDEN_COMIDAS;
const APOYO_POLAR_MS = 120000;
const UMBRAL_CARBOS_ALTOS = 150;
const UMBRAL_GLUCOSA_EXTREMA = 400;
const UMBRAL_GLUCOSA_MUY_BAJA = 40;
const UMBRAL_DOSIS_ALTA = 20;
let apoyoPolarTimer = null;
let ultimaDosisCalculada = null;
let ultimaConfirmacionExtrema = '';

function escapeHtml(valor) {
  return String(valor == null ? '' : valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function leerEntradaNumerica(raw) {
  const texto = String(raw == null ? '' : raw).trim();
  if (texto === '') return { vacio: true, valor: 0 };
  const normalizado = texto.replace(',', '.');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(normalizado)) return { invalido: true };
  const n = Number(normalizado);
  if (!Number.isFinite(n)) return { invalido: true };
  if (n < 0) return { negativo: true, valor: n };
  return { valor: n };
}

function elementosApoyoPolar() {
  return document.querySelectorAll('.apoyo-polar');
}
function ocultarApoyoPolar() {
  elementosApoyoPolar().forEach((el) => el.classList.remove('apoyo-polar-visible'));
  if (apoyoPolarTimer) {
    clearTimeout(apoyoPolarTimer);
    apoyoPolarTimer = null;
  }
}
function mostrarApoyoPolar() {
  elementosApoyoPolar().forEach((el) => el.classList.add('apoyo-polar-visible'));
  if (apoyoPolarTimer) clearTimeout(apoyoPolarTimer);
  apoyoPolarTimer = setTimeout(ocultarApoyoPolar, APOYO_POLAR_MS);
}

function avisoCalculo(msg) {
  const aviso = document.getElementById('aviso-config-faltante');
  if (aviso) {
    aviso.style.display = 'block';
    aviso.textContent = msg;
  }
  alert(msg);
}

function textoValoresExtremos(glucosa, carbos, dosis) {
  const avisos = [];
  if (carbos >= UMBRAL_CARBOS_ALTOS) avisos.push('los carbohidratos (' + carbos + ' g) son muy altos');
  if (glucosa >= UMBRAL_GLUCOSA_EXTREMA) avisos.push('la glucosa (' + glucosa + ' mg/dL) es extrema');
  if (glucosa > 0 && glucosa <= UMBRAL_GLUCOSA_MUY_BAJA) avisos.push('la glucosa (' + glucosa + ' mg/dL) es muy baja');
  if (dosis >= UMBRAL_DOSIS_ALTA) avisos.push('la dosis resultante (' + dosis + ' U) es inusualmente alta');
  if (!avisos.length) return '';
  return 'Revisa estos valores antes de continuar: ' + avisos.join('; ') + '. Un error de tipeo, como 300 g en vez de 30 g, puede cambiar mucho la dosis. ¿Quieres continuar?';
}

function confirmarValoresExtremos(glucosa, carbos, dosis, clave) {
  const msg = textoValoresExtremos(glucosa, carbos, dosis);
  if (!msg) {
    ultimaConfirmacionExtrema = '';
    return true;
  }
  if (clave && ultimaConfirmacionExtrema === clave) return true;
  const ok = confirm(msg);
  if (ok && clave) ultimaConfirmacionExtrema = clave;
  return ok;
}

function leerParametrosAuth() {
  try {
    const hash = new URLSearchParams((location.hash || '').replace(/^#/, ''));
    const query = new URLSearchParams(location.search || '');
    const leer = (k) => hash.get(k) || query.get(k) || '';
    return {
      type: (leer('type') || '').toLowerCase(),
      error: leer('error_description') || leer('error') || '',
      tieneToken: !!(leer('access_token') || leer('code') || leer('token_hash'))
    };
  } catch (e) {
    return { type: '', error: '', tieneToken: false };
  }
}
const parametrosAuthIniciales = leerParametrosAuth();

const createClient = window.supabase && window.supabase.createClient;
const supabaseUrl = 'https://rgwawwdldqodzmsizean.supabase.co'; 
const supabaseKey = 'sb_publishable_-4Q07zNvB5Ep9fLwIZW6Yw_axmOPTM7';
const polarDb = createClient ? createClient(supabaseUrl, supabaseKey) : null;

let recuperacionPendiente = parametrosAuthIniciales.type === 'recovery';
try {
  if (localStorage.getItem('polar_recuperacion_pendiente') === '1') recuperacionPendiente = true;
} catch (e) {}

function claveUsuario(base, id) {
  const uid = id || localStorage.getItem('polar_user_id') || '';
  if (!uid) return null;
  return base + '_' + uid;
}
function leerTextoUsuario(base, fallback) {
  const c = claveUsuario(base);
  if (!c) return fallback;
  const v = localStorage.getItem(c);
  return v === null ? fallback : v;
}
function guardarTextoUsuario(base, valor) {
  const c = claveUsuario(base);
  if (!c) return;
  localStorage.setItem(c, String(valor));
}
function leerJsonUsuario(base, fallback) {
  try {
    const raw = leerTextoUsuario(base, null);
    if (raw === null || raw === undefined) return fallback;
    return JSON.parse(raw);
  } catch (e) {
    return fallback;
  }
}
function guardarJsonUsuario(base, valor) {
  guardarTextoUsuario(base, JSON.stringify(valor));
}
function leerHistorial() { return leerJsonUsuario('historial_polar', []); }
function guardarHistorial(v) { guardarJsonUsuario('historial_polar', v); }
function leerCitas() { return leerJsonUsuario('citas_polar', []); }
function guardarCitas(v) { guardarJsonUsuario('citas_polar', v); }
function leerCola() { return leerJsonUsuario('polar_cola_sync', []); }
function guardarCola(v) { guardarJsonUsuario('polar_cola_sync', v); }
function guardarConfigLocal() {
  const c = claveUsuario('polar_config');
  if (!c) return;
  localStorage.setItem(c, JSON.stringify(config));
}
function borrarClaveUsuario(base, id) {
  const c = claveUsuario(base, id);
  if (c) localStorage.removeItem(c);
}
function migrarGlobalSiFalta(base, uid) {
  const dest = base + '_' + uid;
  if (localStorage.getItem(dest) !== null) return;
  const g = localStorage.getItem(base);
  if (g === null) return;
  localStorage.setItem(dest, g);
  localStorage.removeItem(base);
}
function borrarDatosLocalesDe(uid) {
  if (uid) {
    ['polar_config', 'polar_cola_sync', 'polar_config_pendiente', 'citas_polar', 'historial_polar', 'polar_redondeo_activo', 'polar_favoritos'].forEach((base) => {
      localStorage.removeItem(base + '_' + uid);
    });
    localStorage.removeItem('polar_nombre_lider_' + uid);
  }
  ['polar_session_activa', 'polar_rol', 'polar_user_id', 'historial_polar', 'citas_polar', 'polar_cola_sync', 'polar_redondeo_activo', 'polar_recuperacion_pendiente'].forEach((k) => {
    localStorage.removeItem(k);
  });
  const sobras = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k) continue;
    if (k.indexOf('notif_cita_') === 0) sobras.push(k);
    else if (uid && k.indexOf(uid) !== -1 && k.indexOf('polar_') === 0) sobras.push(k);
  }
  sobras.forEach((k) => localStorage.removeItem(k));
}

if (polarDb && polarDb.auth && typeof polarDb.auth.onAuthStateChange === 'function') {
  polarDb.auth.onAuthStateChange(function (event) {
    if (event === 'PASSWORD_RECOVERY') {
      recuperacionPendiente = true;
      try { localStorage.setItem('polar_recuperacion_pendiente', '1'); } catch (e) {}
      if (window.__polarIniciada && typeof mostrarRecuperacion === 'function') mostrarRecuperacion();
    }
  });
}

function claveComida(tipo) {
  if (tipo == null) return '';
  const t = String(tipo).trim().toLowerCase();
  if (!t) return '';
  if (Object.prototype.hasOwnProperty.call(NOMBRES_COMIDA, t)) return t;
  if (t === 'merienda' || t === 'merienda tarde' || t === 'merienda pm' || t === 'merienda-tarde' || t === 'colación' || t === 'colacion') return 'mpm';
  if (t === 'once') return 'mam';
  return t;
}

function etiquetaComida(tipo, variantes) {
  if (!tipo && tipo !== 0) return 'Manual';
  const clave = claveComida(tipo);
  if (variantes && Object.prototype.hasOwnProperty.call(variantes, clave)) return variantes[clave];
  if (Object.prototype.hasOwnProperty.call(NOMBRES_COMIDA, clave)) return NOMBRES_COMIDA[clave];
  return 'Manual';
}

function switchTab(tabId) {
  const panelMenu = document.getElementById('panel-menu');
  const overlay = document.getElementById('panel-overlay');
  if (panelMenu && panelMenu.classList.contains('open')) {
      panelMenu.classList.remove('open');
      if (overlay) overlay.classList.remove('active');
  }

  let isAlreadyActive = false;
  const navBtn = document.getElementById('nav-' + tabId);
  if (navBtn && navBtn.classList.contains('active') && tabId !== 'home') {
      isAlreadyActive = true;
  }

  if (isAlreadyActive) {
      tabId = 'home';
  }

  document.getElementById('main-calculator').style.display = 'none';
  document.getElementById('view-setup').style.display = 'none';
  document.getElementById('view-graficas').style.display = 'none';
  document.getElementById('view-historial').style.display = 'none';
  document.getElementById('view-citas').style.display = 'none';
  document.getElementById('view-config').style.display = 'none';
  document.getElementById('view-avatars').style.display = 'none';
  document.getElementById('view-usuario').style.display = 'none';
  const vistaGuia = document.getElementById('view-guia');
  if (vistaGuia) vistaGuia.style.display = 'none';

  const radar = document.getElementById('radar-precision');
  if (radar) radar.style.display = 'none';
  const donarInicio = document.querySelector('.donar-card-inicio');
  if (donarInicio) {
    if (tabId === 'home') donarInicio.style.removeProperty('display');
    else donarInicio.style.display = 'none';
  }

  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));

  if (tabId === 'home') {
    document.getElementById('main-calculator').style.display = 'grid';
    document.getElementById('nav-home').classList.add('active');
    if (typeof actualizarAvisoCalculo === 'function') actualizarAvisoCalculo();
    
    if(document.getElementById('glucosa').value !== '' || document.getElementById('carbos').value !== '') {
       calcular(true);
    }
  } 
  else if (tabId === 'graficas') {
    document.getElementById('view-graficas').style.display = 'block';
    document.getElementById('nav-graficas').classList.add('active');
    renderGraficoPicos();
  } 
  else if (tabId === 'historial') {
    document.getElementById('view-historial').style.display = 'block';
    if (radar) radar.style.display = 'block';
    document.getElementById('nav-historial').classList.add('active');
    actualizarVistaHistorial();
  } 
  else if (tabId === 'citas') {
    document.getElementById('view-citas').style.display = 'block';
    renderCitas();
  } 
  else if (tabId === 'setup') {
    document.getElementById('view-setup').style.display = 'block';
    if (typeof pintarSetupDesdeConfig === 'function') pintarSetupDesdeConfig();
  }
  else if (tabId === 'config') {
    if (typeof config !== 'undefined' && config && !config.setupCompleto) {
      switchTab('setup');
      return;
    }
    document.getElementById('view-config').style.display = 'block';
    document.getElementById('nav-config').classList.add('active');
  }
  else if (tabId === 'avatars') {
    document.getElementById('view-avatars').style.display = 'block';
    renderAvatarPanel();
  }
  else if (tabId === 'usuario') {
    document.getElementById('view-usuario').style.display = 'block';
  }
  else if (tabId === 'guia') {
    if (vistaGuia) vistaGuia.style.display = 'block';
    window.scrollTo(0, 0);
  }
  if (typeof actualizarTipGuia === 'function') actualizarTipGuia(tabId);
}

function actualizarRadar() {
  const historial = leerHistorial();
  const listaRadar = document.getElementById('lista-radar');
  if (!listaRadar) return;
  
  const ultimosTres = historial.slice(-3).reverse();
  if (ultimosTres.length === 0) {
      listaRadar.innerHTML = '<p style="font-size: 13px; font-weight: 700; opacity: 0.6; text-align: center;">Sin registros recientes.</p>';
      return;
  }

  listaRadar.innerHTML = ultimosTres.map(reg => {
      const nombreComida = etiquetaComida(reg.tipoComida);
      const hora = reg.fecha.split(', ')[1] || reg.fecha;
      let colorGlucosa = 'var(--text-primary)';
      if(reg.glucosa < 70) colorGlucosa = '#FF3B30';
      else if(reg.glucosa > 180) colorGlucosa = '#FF9F0A';
      else colorGlucosa = '#4CAF50';

      return `
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; background: var(--bg-polar); border-radius: 12px; border: 1px solid var(--input-border);">
          <div style="display: flex; flex-direction: column;">
              <span style="font-size: 14px; font-weight: 900; color: var(--turquoise-strong); text-transform: uppercase;">${escapeHtml(nombreComida)}</span>
              <span style="font-size: 11px; font-weight: 800; color: var(--text-primary); opacity: 0.7;">${escapeHtml(hora)}</span>
          </div>
          <div style="text-align: right; display: flex; align-items: center; gap: 15px;">
              <div style="display: flex; flex-direction: column; align-items: flex-end;">
                  <span style="font-size: 10px; font-weight: 800; text-transform: uppercase; opacity: 0.6;">Glucosa</span>
                  <span style="font-size: 16px; font-weight: 900; color: ${colorGlucosa};">${escapeHtml(reg.glucosa)}</span>
              </div>
              <div style="display: flex; flex-direction: column; align-items: flex-end;">
                  <span style="font-size: 10px; font-weight: 800; text-transform: uppercase; opacity: 0.6;">Dosis</span>
                  <span style="font-size: 18px; font-weight: 900; color: var(--text-primary); line-height: 1;">${escapeHtml(reg.dosis)}U</span>
              </div>
          </div>
      </div>`;
  }).join('');
}

async function sincronizarDatosNube() {
  const userId = localStorage.getItem('polar_user_id');
  if (!userId) return;

  await procesarColaOffline();

  const { data, error } = await polarDb
    .from('historial_polar')
    .select('*')
    .eq('paciente_id', userId)
    .order('created_at', { ascending: true }); 

  if (error) {
    console.error("Fallo en la sincronización:", error.message);
    return;
  }

  if (data && data.length > 0) {
    const historialDescargado = data.map(dbItem => {
      const d = new Date(dbItem.created_at);
      return {
        fecha: d.toLocaleString('es-CL'),
        iso: d.toISOString().split('T')[0],
        dosis: dbItem.dosis,
        glucosa: dbItem.glucosa,
        carbos: dbItem.carbos,
        tipoComida: dbItem.tipo_comida,
        timestamp: d.getTime()
      };
    });

    guardarHistorial(historialDescargado);

    if (typeof renderGraficoPicos === 'function') renderGraficoPicos();
    if (document.getElementById('view-historial').style.display === 'block') {
      if (typeof actualizarVistaHistorial === 'function') actualizarVistaHistorial();
    }
    actualizarRadar();
    if (typeof renderUltimaDosis === 'function') renderUltimaDosis();
    if (typeof revisarAvatares === 'function') revisarAvatares(true);
  }
}

async function procesarColaOffline() {
  if(!navigator.onLine) return;
  let cola = leerCola();
  if(cola.length === 0) return;
  
  const { error } = await polarDb.from('historial_polar').insert(cola);
  if(!error) {
     borrarClaveUsuario('polar_cola_sync');
  }
}
window.addEventListener('online', procesarColaOffline);

function activarSuscripcionTiempoReal() {
  const userId = localStorage.getItem('polar_user_id');
  if (!userId) return;

  polarDb.removeAllChannels();

  polarDb.channel('radar-familiar-elite')
    .on(
      'postgres_changes',
      {
        event: '*', 
        schema: 'public', 
        table: 'historial_polar',
        filter: `paciente_id=eq.${userId}`
      },
      (payload) => {
        sincronizarDatosNube();
      }
    )
    .subscribe();
}

function verificarSesion() {
  const session = localStorage.getItem('polar_session_activa'); 
  const login = document.getElementById('login-screen');
  const main = document.getElementById('main-app');
  if (session === 'true' && !recuperacionPendiente) {
    if (login) login.style.display = 'none';
    if (main) main.style.display = 'block';
    const navBottom = document.querySelector('.bottom-nav');
    if (navBottom) navBottom.classList.add('show');
  } else {
    if (login) login.style.display = 'flex';
    if (main) main.style.display = 'none';
  }
}

function mostrarErrorLogin(msg) {
  const el = document.getElementById('login-error');
  if (el) { el.textContent = msg || ''; el.style.display = msg ? 'block' : 'none'; }
  else if (msg) alert(msg);
}

function mostrarOkLogin(msg) {
  const el = document.getElementById('login-ok');
  if (el) { el.textContent = msg || ''; el.style.display = msg ? 'block' : 'none'; }
}

function traducirErrorAuth(error) {
  const msg = ((error && (error.message || error.error_description || error.msg)) || '').toLowerCase();
  const status = error && (error.status || error.statusCode);
  if (typeof navigator !== 'undefined' && navigator && navigator.onLine === false) return 'Sin internet. Conéctate e intenta de nuevo.';
  if (msg.includes('invalid login') || msg.includes('invalid credentials')) return 'Correo o contraseña incorrectos.';
  if (msg.includes('email not confirmed')) return 'Confirma tu correo antes de entrar. Revisa tu bandeja.';
  if (msg.includes('already registered') || msg.includes('already been registered') || msg.includes('user already')) return 'Ese correo ya tiene una cuenta. Entra o recupera tu contraseña.';
  if (msg.includes('weak') || msg.includes('pwned') || msg.includes('password should') || msg.includes('at least')) return 'La contraseña es muy débil. Usa al menos 8 caracteres.';
  if (status === 429 || msg.includes('rate limit') || msg.includes('too many') || msg.includes('over_request') || msg.includes('email rate')) return 'Demasiados intentos. Espera un momento y vuelve a probar.';
  if (msg.includes('expired') || msg.includes('invalid') && msg.includes('link') || msg.includes('otp')) return 'El enlace venció o no es válido. Pide otro correo.';
  if ((error && error.name === 'AuthRetryableFetchError') || msg.includes('failed to fetch') || msg.includes('load failed') || msg.includes('network') || status === 0 || status >= 500)
    return 'No se pudo conectar. Revisa tu internet e intenta de nuevo.';
  return 'No se pudo completar. Intenta de nuevo.';
}
function traducirErrorLogin(error) { return traducirErrorAuth(error); }

function traducirErrorUrl(texto) {
  const m = (texto || '').toLowerCase();
  if (!m) return '';
  if (m.includes('expired') || m.includes('invalid') || m.includes('venc')) return 'El enlace venció o no es válido. Pide otro correo.';
  return 'No se pudo abrir el enlace. Pide otro correo.';
}

function limpiarUrlAuth() {
  try {
    const tieneHash = !!(location.hash && location.hash.length > 1);
    const busca = location.search || '';
    if (!tieneHash && !/[?&](code|type|error|token_hash)=/.test(busca)) return;
    const url = new URL(location.href);
    ['code', 'token_hash', 'type', 'error', 'error_code', 'error_description'].forEach((k) => url.searchParams.delete(k));
    const search = url.searchParams.toString();
    history.replaceState(null, '', url.pathname + (search ? '?' + search : ''));
  } catch (e) {}
}

function mostrarAuth(vista) {
  ['entrar', 'crear', 'olvide', 'nueva'].forEach((v) => {
    const el = document.getElementById('auth-' + v);
    if (el) el.style.display = (v === vista) ? 'block' : 'none';
  });
  mostrarErrorLogin('');
  if (vista !== 'entrar') mostrarOkLogin('');
}

function mostrarRecuperacion() {
  recuperacionPendiente = true;
  try { localStorage.setItem('polar_recuperacion_pendiente', '1'); } catch (e) {}
  const login = document.getElementById('login-screen');
  const main = document.getElementById('main-app');
  if (login) login.style.display = 'flex';
  if (main) main.style.display = 'none';
  mostrarAuth('nueva');
  mostrarOkLogin('Elige una contraseña nueva para tu cuenta.');
}

function correoValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function toggleVerCodigo() {
  const i = document.getElementById('login-pass');
  const b = document.getElementById('btn-ver-codigo');
  if (!i || !b) return;
  const ver = i.type === 'password';
  i.type = ver ? 'text' : 'password';
  b.textContent = ver ? 'Ocultar' : 'Mostrar';
}

async function validarAcceso() {
  const btn = document.getElementById('btn-acceder');
  const user = document.getElementById('login-user').value.trim().toLowerCase();
  const pass = document.getElementById('login-pass').value;

  mostrarErrorLogin('');
  mostrarOkLogin('');
  if (!user || !pass) { mostrarErrorLogin('Escribe tu correo y tu contraseña.'); return; }
  if (!correoValido(user)) { mostrarErrorLogin('Escribe un correo válido.'); return; }
  if (!polarDb) { mostrarErrorLogin('No se pudo conectar. Revisa tu internet e intenta de nuevo.'); return; }

  if (btn) { btn.disabled = true; btn.dataset.txt = btn.innerText; btn.innerText = 'Entrando...'; }
  try {
    const { data, error } = await polarDb.auth.signInWithPassword({ email: user, password: pass });
    if (error || !data || !data.user) {
      mostrarErrorLogin(traducirErrorAuth(error || { message: 'invalid login credentials' }));
      document.getElementById('login-pass').value = '';
      return;
    }
    await activarSesion(data.user);
  } catch (e) {
    mostrarErrorLogin(traducirErrorAuth(e));
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = btn.dataset.txt || 'Acceder'; }
  }
}

async function crearCuenta() {
  const btn = document.getElementById('btn-crear-cuenta');
  const email = document.getElementById('signup-email').value.trim().toLowerCase();
  const pass = document.getElementById('signup-pass').value;
  const pass2 = document.getElementById('signup-pass2').value;
  mostrarErrorLogin('');
  mostrarOkLogin('');
  if (!correoValido(email)) { mostrarErrorLogin('Escribe un correo válido.'); return; }
  if (!pass || pass.length < 8) { mostrarErrorLogin('La contraseña debe tener al menos 8 caracteres.'); return; }
  if (pass !== pass2) { mostrarErrorLogin('Las contraseñas no coinciden.'); return; }
  if (!polarDb) { mostrarErrorLogin('No se pudo conectar. Revisa tu internet e intenta de nuevo.'); return; }
  if (btn) { btn.disabled = true; btn.dataset.txt = btn.innerText; btn.innerText = 'Creando...'; }
  try {
    const { data, error } = await polarDb.auth.signUp({
      email: email,
      password: pass,
      options: { emailRedirectTo: POLAR_AUTH_REDIRECT }
    });
    if (error) { mostrarErrorLogin(traducirErrorAuth(error)); return; }
    if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      mostrarErrorLogin('Ese correo ya tiene una cuenta. Entra o recupera tu contraseña.');
      return;
    }
    if (data && data.session) {
      try { await polarDb.auth.signOut(); } catch (e) {}
    }
    document.getElementById('signup-pass').value = '';
    document.getElementById('signup-pass2').value = '';
    mostrarAuth('entrar');
    const loginUser = document.getElementById('login-user');
    if (loginUser) loginUser.value = email;
    mostrarOkLogin('Te enviamos un correo. Confírmalo y después entra.');
  } catch (e) {
    mostrarErrorLogin(traducirErrorAuth(e));
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = btn.dataset.txt || 'Crear cuenta'; }
  }
}

async function enviarRecuperacion() {
  const btn = document.getElementById('btn-enviar-reset');
  const email = document.getElementById('reset-email').value.trim().toLowerCase();
  mostrarErrorLogin('');
  mostrarOkLogin('');
  if (!correoValido(email)) { mostrarErrorLogin('Escribe un correo válido.'); return; }
  if (!polarDb) { mostrarErrorLogin('No se pudo conectar. Revisa tu internet e intenta de nuevo.'); return; }
  if (btn) { btn.disabled = true; btn.innerText = 'Enviando...'; }
  try {
    const { error } = await polarDb.auth.resetPasswordForEmail(email, { redirectTo: POLAR_AUTH_REDIRECT });
    if (error) { mostrarErrorLogin(traducirErrorAuth(error)); return; }
    mostrarOkLogin('Si el correo está registrado, te enviamos un enlace para elegir una contraseña nueva.');
  } catch (e) {
    mostrarErrorLogin(traducirErrorAuth(e));
  } finally {
    if (btn) btn.innerText = 'Enviar enlace';
  }
}

async function guardarNuevaContrasena() {
  const btn = document.getElementById('btn-guardar-pass');
  const pass = document.getElementById('new-pass').value;
  const pass2 = document.getElementById('new-pass2').value;
  mostrarErrorLogin('');
  if (!pass || pass.length < 8) { mostrarErrorLogin('La contraseña debe tener al menos 8 caracteres.'); return; }
  if (pass !== pass2) { mostrarErrorLogin('Las contraseñas no coinciden.'); return; }
  if (!polarDb) { mostrarErrorLogin('No se pudo conectar. Revisa tu internet e intenta de nuevo.'); return; }
  if (btn) { btn.disabled = true; btn.innerText = 'Guardando...'; }
  try {
    const { data, error } = await polarDb.auth.updateUser({ password: pass });
    if (error) { mostrarErrorLogin(traducirErrorAuth(error)); return; }
    recuperacionPendiente = false;
    try { localStorage.removeItem('polar_recuperacion_pendiente'); } catch (e) {}
    let user = data && data.user;
    try {
      const ses = await polarDb.auth.getSession();
      if (ses && ses.data && ses.data.session && ses.data.session.user) user = ses.data.session.user;
    } catch (e) {}
    if (user && user.id) await activarSesion(user);
    else {
      mostrarAuth('entrar');
      mostrarOkLogin('Contraseña actualizada. Ya puedes entrar.');
    }
  } catch (e) {
    mostrarErrorLogin(traducirErrorAuth(e));
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Guardar contraseña'; }
  }
}

async function cerrarSesion() {
  const uid = localStorage.getItem('polar_user_id');
  const pendiente = uid && localStorage.getItem('polar_config_pendiente_' + uid) === '1';
  if (pendiente || (config && config.setupCompleto)) {
    try { await sincronizarConfigNube(); } catch (e) {}
  }
  try { await procesarColaOffline(); } catch (e) {}
  try { if (polarDb && polarDb.auth) await polarDb.auth.signOut(); } catch (e) {}
  recuperacionPendiente = false;
  borrarDatosLocalesDe(uid);
  config = configVacia();
  const lu = document.getElementById('login-user');
  const lp = document.getElementById('login-pass');
  if (lu) lu.value = '';
  if (lp) lp.value = '';
  const lista = document.getElementById('lista-historial');
  if (lista) lista.innerHTML = '';
  const btnNom = document.getElementById('btn-usuario-nombre');
  if (btnNom) btnNom.innerText = 'Perfil';
  mostrarAuth('entrar');
  mostrarErrorLogin('');
  mostrarOkLogin('');
  const panel = document.getElementById('panel-menu');
  if (panel && panel.classList.contains('open')) toggleMenuPanel();
  switchTab('home');
  if (typeof pintarTodo === 'function') pintarTodo();
  verificarSesion();
  ocultarApoyoPolar();
}

async function guardarNombreUsuario() {
  const nuevoNombre = document.getElementById('input-nuevo-nombre').value.trim();
  const userId = localStorage.getItem('polar_user_id') || '';
  if (nuevoNombre && userId) {
    localStorage.setItem('polar_nombre_lider_' + userId, nuevoNombre);
    const btnNombre = document.getElementById('btn-usuario-nombre');
    if (btnNombre) btnNombre.innerText = nuevoNombre;
    if (polarDb && polarDb.auth) {
      try { await polarDb.auth.updateUser({ data: { nombre_lider: nuevoNombre } }); } catch (e) {}
    }
    switchTab('home');
  }
}

function cargarNombreUsuario() {
  const userId = localStorage.getItem('polar_user_id') || '';
  const nombreGuardado = (userId && localStorage.getItem('polar_nombre_lider_' + userId)) || 'Perfil';
  const btn = document.getElementById('btn-usuario-nombre');
  if (btn) btn.innerText = nombreGuardado;
}

let backupData = null; 
let toastTimeout;

function activarDeshacer(tipo, datosViejos) { 
    backupData = { tipo: tipo, datos: datosViejos }; 
    const toast = document.getElementById('toast-undo'); 
    toast.classList.add('show'); 
    clearTimeout(toastTimeout); 
    toastTimeout = setTimeout(() => { toast.classList.remove('show'); backupData = null; }, 5000); 
}

function deshacerBorrado() {
  if (!backupData) return;
  if (backupData.tipo === 'citas') { 
      guardarCitas(backupData.datos);
      sincronizarCitasNube();
      renderCitas(); 
  } 
  else if (backupData.tipo === 'historial') { 
      guardarHistorial(backupData.datos); 
      actualizarVistaHistorial(); 
      renderGraficoPicos(); 
      actualizarRadar();
  }
  document.getElementById('toast-undo').classList.remove('show'); 
  backupData = null;
}

const temasVisuales = {
  elite: { '--bg-polar': '#FAF8F5', '--white': '#FFFFFF', '--blue-ice-light': '#5B9BD5', '--blue-ice-mid': '#F3C623', '--turquoise-soft': '#088387', '--turquoise-strong': '#088387', '--text-primary': '#2C3A40', '--text-inverse': '#FFFFFF', '--text-dark': '#2C3A40', '--btn-text': '#FFFFFF', '--accent-btn': '#F05A4A', '--accent-btn-text': '#FFFFFF', '--card-bg': '#FFFFFF', '--card-text': '#2C3A40', '--input-bg': '#FFFFFF', '--input-text': '#1A1A1A', '--input-border': 'rgba(44, 58, 64, 0.20)', '--label-color': '#2C3A40', '--calendar-invert': '0', '--bg-card-glucose': '#088387', '--text-card-glucose': '#FFFFFF', '--bg-card-carbs': '#2C3A40', '--text-card-carbs': '#FFFFFF' },
  oscuro: { '--bg-polar': '#121212', '--white': '#1E1E1E', '--blue-ice-light': '#2C2C2C', '--blue-ice-mid': '#3A3A3A', '--turquoise-soft': '#66B2B4', '--turquoise-strong': '#4A8C8E', '--text-primary': '#F0F0F0', '--text-inverse': '#121212', '--text-dark': '#F0F0F0', '--btn-text': '#FFFFFF', '--accent-btn': '#bdff6f', '--accent-btn-text': '#121212', '--card-bg': '#1E1E1E', '--card-text': '#F0F0F0', '--input-bg': '#2A2A2A', '--input-text': '#F0F0F0', '--input-border': 'rgba(255, 255, 255, 0.4)', '--label-color': '#F0F0F0', '--calendar-invert': '1', '--bg-card-glucose': '#2C2C2C', '--text-card-glucose': '#F0F0F0', '--bg-card-carbs': '#3A3A3A', '--text-card-carbs': '#F0F0F0' },
  blanco: { '--bg-polar': '#F8F9FA', '--white': '#FFFFFF', '--blue-ice-light': '#E9ECEF', '--blue-ice-mid': '#CED4DA', '--turquoise-soft': '#495057', '--turquoise-strong': '#212529', '--text-primary': '#1A1A1A', '--text-inverse': '#FFFFFF', '--text-dark': '#1A1A1A', '--btn-text': '#FFFFFF', '--accent-btn': '#0D6EFD', '--accent-btn-text': '#FFFFFF', '--card-bg': '#E9ECEF', '--card-text': '#1A1A1A', '--input-bg': '#FFFFFF', '--input-text': '#1A1A1A', '--input-border': '#ADB5BD', '--label-color': '#1A1A1A', '--calendar-invert': '0', '--bg-card-glucose': '#E9ECEF', '--text-card-glucose': '#1A1A1A', '--bg-card-carbs': '#CED4DA', '--text-card-carbs': '#1A1A1A' },
};

const TEMAS_VISIBLES = ['elite', 'oscuro', 'blanco'];

function temaVisible(nombre) {
  return TEMAS_VISIBLES.indexOf(nombre) >= 0 ? nombre : 'elite';
}

function cambiarTema() { 
  const temaElegido = temaVisible(document.getElementById('cfg-tema').value); 
  config.tema = temaElegido; 
  guardarConfigLocal(); 
  aplicarTemaReal(temaElegido); 
  cargarAvatar(); 
}

function aplicarTemaReal(temaNombre) { 
  const paleta = temasVisuales[temaVisible(temaNombre)] || temasVisuales['elite']; 
  const root = document.documentElement; 
  for (const [key, value] of Object.entries(paleta)) { root.style.setProperty(key, value); } 
}

let usoRedondeoElite = true;
let diasFiltroBarras = 7;

function cambiarFiltroBarras(dias) {
    diasFiltroBarras = dias;
    renderBarrasPorcentaje();
}

function renderBarrasPorcentaje() {
    const historialCompleto = leerHistorial();
    const ahora = new Date().getTime();
    const tiempoLimite = ahora - (diasFiltroBarras * 24 * 60 * 60 * 1000);

    const parseItemTime = (item) => {
        if (item.timestamp) return item.timestamp;
        if(!item.iso) return 0;
        return new Date(item.iso + 'T00:00:00').getTime();
    };

    const historialFiltrado = historialCompleto.filter(item => parseItemTime(item) >= tiempoLimite);

    let n70 = 0, n180 = 0, n240 = 0, nMas240 = 0, total = 0;
    historialFiltrado.forEach(d => {
        let v = parseFloat(d.glucosa);
        if(isNaN(v)) return;
        total++;
        if (v <= 70) n70++;
        else if (v <= 180) n180++;
        else if (v <= 239) n240++;
        else nMas240++;
    });

    let p70 = total ? Math.round((n70/total)*100) : 0;
    let p180 = total ? Math.round((n180/total)*100) : 0;
    let p240 = total ? Math.round((n240/total)*100) : 0;
    let pMas240 = total ? Math.round((nMas240/total)*100) : 0;

    const isDarkBg = ['oscuro', 'halloween'].includes(config.tema);
    const textCol = isDarkBg ? '#FFFFFF' : '#000000';

    const divBarras = document.getElementById('barras-mensuales');
    if(!divBarras) return;

    const circuloStyle = (dias) => `
        width: 52px; height: 52px; border-radius: 50%;
        background: ${diasFiltroBarras === dias ? 'var(--turquoise-strong)' : 'transparent'};
        color: ${diasFiltroBarras === dias ? 'var(--white)' : 'var(--text-primary)'};
        border: 2px solid var(--turquoise-strong);
        display: flex; flex-direction: column; justify-content: center; align-items: center;
        font-weight: 900; font-size: 14px; cursor: pointer;
        transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275); line-height: 1.1;
    `;

    divBarras.innerHTML = `
        <h4 style="font-size: 15px; color: var(--turquoise-strong); margin-bottom: 8px; font-weight: 900;">mg/dl</h4>

        <div style="display:flex; justify-content:space-between; font-size: 13px; font-weight: 900; color: ${textCol}; margin-bottom: 2px;">
          <span>240 de azúcar en adelante</span><span>${pMas240}%</span>
        </div>
        <div style="width: 100%; background: rgba(0,0,0,0.06); border-radius: 12px; height: 10px; margin-bottom: 8px; overflow:hidden;">
          <div style="height: 100%; background: #FF9F0A; width: ${pMas240}%; transition: width 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275);"></div>
        </div>

        <div style="display:flex; justify-content:space-between; font-size: 13px; font-weight: 900; color: ${textCol}; margin-bottom: 2px;">
          <span>de 181 a 240</span><span>${p240}%</span>
        </div>
        <div style="width: 100%; background: rgba(0,0,0,0.06); border-radius: 12px; height: 10px; margin-bottom: 8px; overflow:hidden;">
          <div style="height: 100%; background: #F3C623; width: ${p240}%; transition: width 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275);"></div>
        </div>

        <div style="display:flex; justify-content:space-between; font-size: 13px; font-weight: 900; color: ${textCol}; margin-bottom: 2px;">
          <span>de 70 a 180</span><span>${p180}%</span>
        </div>
        <div style="width: 100%; background: rgba(0,0,0,0.06); border-radius: 12px; height: 10px; margin-bottom: 8px; overflow:hidden;">
          <div style="height: 100%; background: #4CAF50; width: ${p180}%; transition: width 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275);"></div>
        </div>

        <div style="display:flex; justify-content:space-between; font-size: 13px; font-weight: 900; color: ${textCol}; margin-bottom: 2px;">
          <span>en 70</span><span>${p70}%</span>
        </div>
        <div style="width: 100%; background: rgba(0,0,0,0.06); border-radius: 12px; height: 10px; margin-bottom: 16px; overflow:hidden;">
          <div style="height: 100%; background: #FF3B30; width: ${p70}%; transition: width 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275);"></div>
        </div>

        <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; margin-top: 10px;">
            <div style="${circuloStyle(7)}" onclick="cambiarFiltroBarras(7)">7<br><span style="font-size:11px;font-weight:700;">días</span></div>
            <div style="${circuloStyle(10)}" onclick="cambiarFiltroBarras(10)">10<br><span style="font-size:11px;font-weight:700;">días</span></div>
            <div style="${circuloStyle(14)}" onclick="cambiarFiltroBarras(14)">14<br><span style="font-size:11px;font-weight:700;">días</span></div>
            <div style="${circuloStyle(30)}" onclick="cambiarFiltroBarras(30)">30<br><span style="font-size:11px;font-weight:700;">días</span></div>
            <div style="${circuloStyle(90)}" onclick="cambiarFiltroBarras(90)">90<br><span style="font-size:11px;font-weight:700;">días</span></div>
        </div>
    `;

    renderDesgloseComidas(historialFiltrado, textCol);
}

function renderDesgloseComidas(historialFiltrado, textCol) {
    const divComidas = document.getElementById('panel-comidas-stats');
    if(!divComidas) return;

    let stats = {};
    ORDEN_COMIDAS.forEach(k => { stats[k] = { sum: 0, count: 0 }; });
    let totalValidos = 0;

    historialFiltrado.forEach(d => {
        let val = parseFloat(d.glucosa);
        const clave = claveComida(d.tipoComida);
        if (!isNaN(val) && Object.prototype.hasOwnProperty.call(stats, clave)) {
            stats[clave].sum += val;
            stats[clave].count++;
            totalValidos++;
        }
    });

    if (totalValidos === 0) {
        divComidas.innerHTML = '<p style="font-size: 13px; font-weight: 700; opacity: 0.6; text-align: center;">Sin registros de glucosa en este periodo.</p>';
        return;
    }

    const nombres = NOMBRES_COMIDA;
    const colores = { desayuno: '#FCA311', mam: '#D84B79', almuerzo: '#4CAF50', mpm: '#5B9BD5', cena: '#A35496' };

    let html = `<h4 style="font-size: 15px; color: var(--turquoise-strong); margin-bottom: 12px; font-weight: 900;">Promedio de glucosa por comida</h4>`;

    for (let key in stats) {
        if(stats[key].count > 0) {
            let promedio = Math.round(stats[key].sum / stats[key].count);
            let colorBarra = colores[key];
            let nombre = nombres[key];
            
            let colorAlerta = 'var(--text-primary)';
            if (promedio < 70) colorAlerta = '#FF3B30';
            else if (promedio > 180) colorAlerta = '#FF9F0A';
            else colorAlerta = '#4CAF50'; 

            let fillPercent = Math.min((promedio / 250) * 100, 100);

            html += `
            <div style="display:flex; justify-content:space-between; align-items: flex-end; font-size: 13px; font-weight: 900; color: ${textCol}; margin-bottom: 2px;">
                <span>${nombre} <span style="opacity: 0.5; font-size: 11px;">(${stats[key].count} reg.)</span></span>
                <span style="font-size: 15px; color: ${colorAlerta};">${promedio} <span style="font-size: 10px; color: ${textCol}; opacity: 0.7;">mg/dL</span></span>
            </div>
            <div style="width: 100%; background: rgba(0,0,0,0.06); border-radius: 12px; height: 8px; margin-bottom: 12px; overflow:hidden;">
                <div style="height: 100%; background: ${colorBarra}; width: ${fillPercent}%; transition: width 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275);"></div>
            </div>`;
        }
    }

    divComidas.innerHTML = html;
}

function buscarDiaEspecifico() {
    const fechaInput = document.getElementById('buscador-fecha');
    const contenedorResultados = document.getElementById('resultado-buscador');
    if (!fechaInput || !contenedorResultados) return;
    const fechaSeleccionada = fechaInput.value;

    if (!fechaSeleccionada) {
        contenedorResultados.style.display = 'none';
        return;
    }

    const historialCompleto = leerHistorial();
    const registrosDelDia = historialCompleto.filter(item => item.iso === fechaSeleccionada);

    contenedorResultados.style.display = 'block';
    contenedorResultados.style.animation = 'popIn 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)';

    if (registrosDelDia.length === 0) {
        contenedorResultados.innerHTML = '<p style="text-align: center; font-weight: 800; color: var(--text-primary); margin: 0; opacity: 0.6;">Sin registros de escudo en esta fecha.</p>';
        return;
    }

    const dictColores = { 'desayuno': '#FCA311', 'mam': '#D84B79', 'almuerzo': '#4CAF50', 'mpm': '#5B9BD5', 'cena': '#A35496', 'corroborar': '#2C3A40', 'post-comida': '#088387' };

    const partesFecha = fechaSeleccionada.split('-');
    const fechaLimpia = `${partesFecha[2]}/${partesFecha[1]}/${partesFecha[0]}`;

    let html = `<h4 style="font-size: 15px; font-weight: 900; color: var(--text-primary); margin-bottom: 12px; text-align: center; border-bottom: 1px dashed rgba(0,0,0,0.1); padding-bottom: 8px;">Auditoría del ${escapeHtml(fechaLimpia)}</h4>`;

    registrosDelDia.sort((a, b) => a.timestamp - b.timestamp);

    registrosDelDia.forEach(reg => {
        const clave = claveComida(reg.tipoComida);
        const nombreComida = etiquetaComida(reg.tipoComida);
        const colorEtiqueta = dictColores[clave] || '#2C3A40';
        
        let colorGlucosa = 'var(--text-primary)';
        if(reg.glucosa < 70) colorGlucosa = '#FF3B30';
        else if(reg.glucosa > 180) colorGlucosa = '#FF9F0A';
        else colorGlucosa = '#4CAF50';

        const horaRegistro = reg.fecha.split(', ')[1] || '-';

        html += `
        <div style="background: var(--white); border-radius: 12px; padding: 14px; margin-bottom: 10px; box-shadow: 0 4px 15px rgba(0,0,0,0.02); border-left: 5px solid ${colorEtiqueta};">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                <span style="font-size: 15px; font-weight: 900; color: ${colorEtiqueta}; text-transform: uppercase;">${escapeHtml(nombreComida)}</span>
                <span style="font-size: 12px; font-weight: 900; background: rgba(0,0,0,0.05); padding: 2px 8px; border-radius: 10px; color: var(--text-primary);">${escapeHtml(horaRegistro)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center;">
                <div style="font-size: 14px; font-weight: 700; line-height: 1.4;">
                    Nivel: <span style="font-size: 16px; font-weight: 900; color: ${colorGlucosa};">${escapeHtml(reg.glucosa || '-')}</span> <br>
                    Carga: <strong style="color: var(--text-primary);">${escapeHtml(reg.carbos || 0)}g CHO</strong>
                </div>
                <div style="text-align: right;">
                    <div style="font-size: 11px; font-weight: 800; color: var(--text-primary); opacity: 0.6; text-transform: uppercase;">Dosis</div>
                    <div style="font-size: 22px; font-weight: 900; color: var(--turquoise-strong); line-height: 1;">${escapeHtml(reg.dosis)}U</div>
                </div>
            </div>
        </div>
        `;
    });

    contenedorResultados.innerHTML = html;
}

function toggleRedondeo() {
    usoRedondeoElite = !usoRedondeoElite;
    actualizarBotonRedondeoUI();
    guardarTextoUsuario('polar_redondeo_activo', usoRedondeoElite ? 'true' : 'false');
    if (document.getElementById('resultado').style.display === 'block') {
      calcular(true);
    }
}

function actualizarBotonRedondeoUI() {
    const btn = document.getElementById('btn-toggle-redondeo');
    if (!btn) return;
    if (usoRedondeoElite) {
        btn.innerText = "redondeo activado";
        btn.style.background = "var(--turquoise-strong)";
    } else {
        btn.innerText = "redondeo apagado";
        btn.style.background = "#FF3B30";
    }
}

// REGLA EXACTA DE REDONDEO:
// Si la parte decimal es >= 0.5 (ej: 8.5, 8.6, etc.) -> redondea hacia arriba (ej: 9)
// Si la parte decimal es <= 0.499... (ej: 8.4 hacia abajo, 8.1, 8.0) -> se queda en el entero (ej: 8)
function redondeoElite(valor) {
  if (!usoRedondeoElite) return Math.round(valor * 10) / 10;
  const valorLimpio = Math.round(valor * 100) / 100;
  const entero = Math.floor(valorLimpio);
  const decimal = Math.round((valorLimpio - entero) * 100) / 100;
  if (decimal >= 0.5) {
    return entero + 1;
  }
  return entero;
}

let deferredPrompt; 
let calFechaActual = new Date();
let estadoEjercicio = 0; 
let calcHistoria = []; 
let calcPosicion = -1;
let tooltipListenerAdded = false;

function configVacia() {
  return {
    peso: null,
    toujeo: null,
    fc: { desayuno: null, mam: null, almuerzo: null, mpm: null, cena: null, corroborar: null },
    telEmergencia: '',
    contactoNombre: '',
    contactoTelefono: '',
    avatar: 0,
    tema: 'elite',
    ratios: { desayuno: null, mam: null, almuerzo: null, mpm: null, cena: null, corroborar: 0 },
    metas: { antes: null, correccion: null },
    factorGrasas: null,
    setupCompleto: false,
    aceptoAviso: false
  };
}
function numeroONull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
function numeroPresente(v) { return numeroONull(v) !== null; }
function configTieneEsquema(c) {
  if (!c || !c.ratios || !c.fc || !c.metas) return false;
  for (let i = 0; i < COMIDAS_RATIO.length; i++) {
    const k = COMIDAS_RATIO[i];
    if (!numeroPresente(c.ratios[k]) || numeroONull(c.ratios[k]) < 0) return false;
    if (!numeroPresente(c.fc[k]) || numeroONull(c.fc[k]) <= 0) return false;
  }
  if (!numeroPresente(c.metas.antes) || numeroONull(c.metas.antes) <= 0) return false;
  if (!numeroPresente(c.metas.correccion) || numeroONull(c.metas.correccion) <= 0) return false;
  return true;
}
function normalizarConfig(c, esExistente) {
  const base = configVacia();
  if (!c || typeof c !== 'object') return base;
  const out = Object.assign({}, base, c);
  out.ratios = Object.assign({}, base.ratios, c.ratios || {});
  out.metas = Object.assign({}, base.metas, c.metas || {});
  if (typeof c.fc === 'number' || typeof c.fc === 'string') {
    const v = numeroONull(c.fc);
    out.fc = { desayuno: v, mam: v, almuerzo: v, mpm: v, cena: v, corroborar: v };
  } else {
    out.fc = Object.assign({}, base.fc, (c.fc && typeof c.fc === 'object') ? c.fc : {});
  }
  COMIDAS_RATIO.concat(['corroborar']).forEach((k) => {
    out.ratios[k] = k === 'corroborar' ? 0 : numeroONull(out.ratios[k]);
    out.fc[k] = numeroONull(out.fc[k]);
  });
  if (out.fc.corroborar === null && numeroPresente(out.fc.desayuno)) out.fc.corroborar = out.fc.desayuno;
  out.metas.antes = numeroONull(out.metas.antes);
  out.metas.correccion = numeroONull(out.metas.correccion);
  out.toujeo = numeroONull(c.toujeo);
  out.peso = numeroONull(c.peso);
  out.factorGrasas = numeroONull(c.factorGrasas);
  if (out.factorGrasas === null && esExistente && configTieneEsquema(out)) out.factorGrasas = 30;
  out.telEmergencia = String(c.telEmergencia || '').trim();
  out.contactoTelefono = String(c.contactoTelefono || c.telPapa || '').trim();
  out.contactoNombre = String(c.contactoNombre || '').trim();
  delete out.telPapa;
  out.tema = c.tema || 'elite';
  out.avatar = numeroONull(c.avatar) === null ? 0 : numeroONull(c.avatar);
  out.aceptoAviso = !!c.aceptoAviso || !!esExistente;
  out.setupCompleto = configTieneEsquema(out);
  return out;
}
let config = configVacia();

// ===== NUEVO: COMIDA CON GRASAS =====
const RATIO_INPUT_IDS = { desayuno: 'cfg-r-desayuno', mam: 'cfg-r-mam', almuerzo: 'cfg-r-alm', mpm: 'cfg-r-mpm', cena: 'cfg-r-cena' };
function obtenerFactorGrasas() {
  const el = document.getElementById('cfg-factor-grasas');
  if (el && el.value !== '') {
    const n = parseFloat(String(el.value).replace(',', '.'));
    if (isFinite(n) && n >= 0) return n;
  }
  const guardado = parseFloat(config.factorGrasas);
  if (isFinite(guardado) && guardado >= 0) return guardado;
  return 0;
}
function calcularCarbosConGrasas(carbosBase, conGrasas, pct) {
  const extra = conGrasas ? Math.round(carbosBase * pct) / 100 : 0;
  return { base: carbosBase, extra: extra, total: Math.round((carbosBase + extra) * 100) / 100, pct: pct, conGrasas: !!conGrasas };
}
function fmtG(n) { return (Math.round(n * 10) / 10).toString().replace('.', ','); }
function actualizarDesgloseCarbos() {
  const t = document.getElementById('grasas-toggle');
  const box = document.getElementById('carbos-desglose');
  const lbl = document.getElementById('grasas-pct-label');
  const pct = obtenerFactorGrasas();
  if (lbl) lbl.textContent = '+' + fmtG(pct) + '%';
  if (!t || !box) return;
  const base = parseFloat(document.getElementById('carbos').value) || 0;
  const card = document.querySelector('.card-carbs:not(.card-grasas)') ; const cardG = t.closest('.card'); if (cardG) cardG.classList.toggle('con-grasas', t.checked);
  if (card) card.classList.toggle('con-grasas', t.checked);
  if (!t.checked || base <= 0) { box.classList.remove('visible'); box.innerHTML = ''; return; }
  const c = calcularCarbosConGrasas(base, true, pct);
  box.innerHTML = `<span>Base <b>${fmtG(c.base)} g</b></span><span>+${fmtG(pct)}% grasas <b>+${fmtG(c.extra)} g</b></span><span class="total">Total <b>${fmtG(c.total)} g</b></span>`;
  box.classList.add('visible');
}
window.actualizarDesgloseCarbos = actualizarDesgloseCarbos;
window.calcularCarbosConGrasas = calcularCarbosConGrasas;

const svgOso = `<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><circle cx="28" cy="40" r="16" fill="#FFFFFF"/><circle cx="72" cy="40" r="16" fill="#FFFFFF"/><path d="M 10 95 A 40 40 0 0 1 90 95 Z" fill="#FFFFFF"/><circle cx="38" cy="70" r="4.5" fill="#2C3A40"/><circle cx="62" cy="70" r="4.5" fill="#2C3A40"/><ellipse cx="50" cy="82" rx="7" ry="4" fill="#2C3A40"/></svg>`;
const svgZorro = `<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><polygon points="15,50 35,20 45,50" fill="#E67E22"/><polygon points="85,50 65,20 55,50" fill="#E67E22"/><path d="M 10 95 A 40 40 0 0 1 90 95 Z" fill="#D35400"/><circle cx="38" cy="70" r="4.5" fill="#2C3A40"/><circle cx="62" cy="70" r="4.5" fill="#2C3A40"/><ellipse cx="50" cy="82" rx="5" ry="3" fill="#2C3A40"/></svg>`;
const svgPinguino = `<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><path d="M 5 95 A 45 45 0 0 1 95 95 Z" fill="#2C3A40"/><path d="M 20 95 A 30 40 0 0 1 80 95 Z" fill="#FFFFFF"/><polygon points="45,65 55,65 50,75" fill="#F3C623"/><circle cx="40" cy="55" r="4" fill="#2C3A40"/><circle cx="60" cy="55" r="4" fill="#2C3A40"/></svg>`;
const svgFoca = `<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><path d="M 10 95 A 40 30 0 0 1 90 95 Z" fill="#95A5A6"/><circle cx="35" cy="70" r="5" fill="#2C3A40"/><circle cx="65" cy="70" r="5" fill="#2C3A40"/><ellipse cx="50" cy="80" rx="6" ry="3" fill="#2C3A40"/></svg>`;
const svgBuho = `<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><polygon points="20,40 35,15 50,40" fill="#8E44AD"/><polygon points="80,40 65,15 50,40" fill="#8E44AD"/><path d="M 10 95 A 40 40 0 0 1 90 95 Z" fill="#C39BD3"/><circle cx="35" cy="65" r="15" fill="#FFFFFF"/><circle cx="65" cy="65" r="15" fill="#FFFFFF"/><circle cx="35" cy="65" r="4" fill="#2C3A40"/><circle cx="65" cy="65" r="4" fill="#2C3A40"/><polygon points="47,72 53,72 50,82" fill="#F3C623"/></svg>`;
const svgLobo = `<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><polygon points="20,45 35,15 45,45" fill="#7F8C8D"/><polygon points="80,45 65,15 55,45" fill="#7F8C8D"/><path d="M 10 95 A 40 40 0 0 1 90 95 Z" fill="#BDC3C7"/><circle cx="35" cy="65" r="4" fill="#2C3A40"/><circle cx="65" cy="65" r="4" fill="#2C3A40"/><ellipse cx="50" cy="80" rx="6" ry="4" fill="#2C3A40"/></svg>`;
const svgTigre = `<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><circle cx="25" cy="45" r="12" fill="#F39C12"/><circle cx="75" cy="45" r="12" fill="#F39C12"/><path d="M 10 95 A 40 40 0 0 1 90 95 Z" fill="#E67E22"/><path d="M 30 55 Q 50 65 70 55" stroke="#2C3A40" stroke-width="3" fill="none"/><path d="M 25 65 Q 50 75 75 65" stroke="#2C3A40" stroke-width="3" fill="none"/><circle cx="38" cy="75" r="4" fill="#2C3A40"/><circle cx="62" cy="75" r="4" fill="#2C3A40"/><ellipse cx="50" cy="85" rx="5" ry="3" fill="#C0392B"/></svg>`;
const svgPanda = `<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><circle cx="28" cy="40" r="14" fill="#2C3A40"/><circle cx="72" cy="40" r="14" fill="#2C3A40"/><path d="M 10 95 A 40 40 0 0 1 90 95 Z" fill="#FFFFFF"/><ellipse cx="35" cy="70" rx="10" ry="14" fill="#2C3A40"/><ellipse cx="65" cy="70" rx="10" ry="14" fill="#2C3A40"/><circle cx="35" cy="68" r="3" fill="#FFFFFF"/><circle cx="65" cy="68" r="3" fill="#FFFFFF"/><ellipse cx="50" cy="85" rx="6" ry="3" fill="#2C3A40"/></svg>`;
const svgUnicornio = `<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><polygon points="40,45 50,10 60,45" fill="#F3C623"/><path d="M 20 95 Q 10 60 30 45" stroke="#5B9BD5" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M 80 95 Q 90 60 70 45" stroke="#F05A4A" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M 15 95 A 35 35 0 0 1 85 95 Z" fill="#FDFEFE"/><circle cx="38" cy="70" r="4" fill="#2C3A40"/><circle cx="62" cy="70" r="4.5" fill="#2C3A40"/><ellipse cx="50" cy="82" rx="5" ry="3" fill="#F05A4A"/></svg>`;
const svgDragon = `<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><polygon points="30,45 50,20 70,45" fill="#F05A4A"/><polygon points="10,60 25,35 40,60" fill="#F05A4A"/><polygon points="90,60 75,35 60,60" fill="#F05A4A"/><path d="M 10 95 A 40 40 0 0 1 90 95 Z" fill="#27AE60"/><circle cx="35" cy="70" r="5" fill="#F1C40F"/><circle cx="65" cy="70" r="5" fill="#F1C40F"/><circle cx="35" cy="70" r="2" fill="#2C3A40"/><circle cx="65" cy="70" r="2" fill="#2C3A40"/><rect x="42" y="85" width="4" height="4" fill="#2C3A40"/><rect x="54" y="85" width="4" height="4" fill="#2C3A40"/></svg>`;

const avatares = [
  { icon: svgOso, name: 'Oso Polar' },
  { icon: svgZorro, name: 'Zorro Ártico' },
  { icon: svgPinguino, name: 'Pingüino Emperador' },
  { icon: svgFoca, name: 'Foca Valiente' },
  { icon: svgBuho, name: 'Búho Nival' },
  { icon: svgLobo, name: 'Lobo Alfa' },
  { icon: svgTigre, name: 'Tigre Blanco' },
  { icon: svgPanda, name: 'Panda Zen' },
  { icon: svgUnicornio, name: 'Unicornio Místico' },
  { icon: svgDragon, name: 'Dragón Legendario' }
];
const UMBRALES_REGISTROS = [5, 15, 30, 60, 100, 150, 200, 300];
const RACHA_FINAL = 7;

const avataresBgColors = ['#197B79', '#E55938', '#73A5D4', '#7BA68D', '#2B3C46', '#1A7A78', '#EFBA34', '#799E7A', '#FA65ED', '#213B41'];

function rangoMetaUsuario() {
  const antes = numeroONull(config.metas && config.metas.antes);
  const correccion = numeroONull(config.metas && config.metas.correccion);
  if (antes === null && correccion === null) return null;
  const lo = Math.min(antes === null ? correccion : antes, correccion === null ? antes : correccion);
  const hi = Math.max(antes === null ? correccion : antes, correccion === null ? antes : correccion);
  return { lo: lo, hi: hi };
}
function glucosaEnMeta(valor) {
  const g = parseFloat(valor);
  const rango = rangoMetaUsuario();
  if (!rango || !isFinite(g)) return false;
  return g >= rango.lo && g <= rango.hi;
}
function diasEntreISO(a, b) {
  const da = new Date(a + 'T00:00:00');
  const db = new Date(b + 'T00:00:00');
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}
function metaDeAvatar(index) {
  if (index <= 0) return { tipo: 'libre', n: 0 };
  if (index === avatares.length - 1) return { tipo: 'racha', n: RACHA_FINAL };
  const slot = index - 1;
  const base = UMBRALES_REGISTROS[slot];
  const n = base != null ? base : UMBRALES_REGISTROS[UMBRALES_REGISTROS.length - 1] + (slot - UMBRALES_REGISTROS.length + 1) * 50;
  return { tipo: 'registros', n: n };
}
function progresoAvatares() {
  const historial = leerHistorial();
  let enMeta = 0;
  const porDia = {};
  historial.forEach((reg) => {
    const g = parseFloat(reg.glucosa);
    if (!isFinite(g)) return;
    if (glucosaEnMeta(g)) enMeta += 1;
    if (!reg.iso) return;
    if (!porDia[reg.iso]) porDia[reg.iso] = [];
    porDia[reg.iso].push(g);
  });
  const diasOk = Object.keys(porDia).filter((dia) => {
    const vals = porDia[dia];
    const promedio = vals.reduce((a, b) => a + b, 0) / vals.length;
    return glucosaEnMeta(promedio);
  }).sort();
  let mejor = 0;
  let seguida = 0;
  let previo = null;
  diasOk.forEach((dia) => {
    if (previo && diasEntreISO(previo, dia) === 1) seguida += 1;
    else seguida = 1;
    previo = dia;
    if (seguida > mejor) mejor = seguida;
  });
  const desbloqueados = [];
  avatares.forEach((av, index) => {
    const meta = metaDeAvatar(index);
    if (meta.tipo === 'libre') desbloqueados.push(index);
    else if (meta.tipo === 'registros' && enMeta >= meta.n) desbloqueados.push(index);
    else if (meta.tipo === 'racha' && mejor >= meta.n) desbloqueados.push(index);
  });
  return { enMeta: enMeta, racha: mejor, desbloqueados: desbloqueados };
}
function revisarAvatares(avisar) {
  const prog = progresoAvatares();
  const clave = claveUsuario('polar_avatares_vistos');
  let previos = null;
  if (clave && localStorage.getItem(clave) !== null) {
    try { previos = JSON.parse(localStorage.getItem(clave)); } catch (e) { previos = []; }
  }
  if (clave) localStorage.setItem(clave, JSON.stringify(prog.desbloqueados));
  if (avisar && Array.isArray(previos)) {
    const nuevos = prog.desbloqueados.filter((i) => i > 0 && previos.indexOf(i) === -1);
    if (nuevos.length) celebrarAvatares(nuevos);
  }
  if (prog.desbloqueados.indexOf(config.avatar) === -1) {
    config.avatar = 0;
    guardarConfigLocal();
    if (typeof cargarAvatar === 'function') cargarAvatar();
  }
  return prog;
}
let toastAvatarTimer;
function celebrarAvatares(indices) {
  const nombres = indices.map((i) => avatares[i] ? avatares[i].name : '').filter(Boolean);
  if (!nombres.length) return;
  const texto = nombres.length === 1
    ? '¡Nuevo compañero! Ya puedes usar ' + nombres[0] + '.'
    : '¡Qué bien! Desbloqueaste ' + nombres.join(', ') + '.';
  const el = document.getElementById('toast-avatar');
  if (!el) return;
  el.textContent = texto;
  el.classList.add('show');
  clearTimeout(toastAvatarTimer);
  toastAvatarTimer = setTimeout(() => el.classList.remove('show'), 4200);
}
function textoProgresoAvatar(index, prog) {
  const meta = metaDeAvatar(index);
  if (meta.tipo === 'libre') return 'Contigo desde el inicio.';
  if (meta.tipo === 'racha') return Math.min(prog.racha, meta.n) + '/' + meta.n + ' días en meta';
  return Math.min(prog.enMeta, meta.n) + '/' + meta.n + ' en meta';
}
function textoCandadoAvatar(index) {
  const meta = metaDeAvatar(index);
  if (meta.tipo === 'racha') return 'Se desbloquea con ' + meta.n + ' días seguidos en meta';
  return 'Se desbloquea con ' + meta.n + ' registros en meta';
}

function renderAvatarPanel() {
  const prog = progresoAvatares();
  const gridContainer = document.getElementById('avatars-grid-container');
  const resumen = document.getElementById('avatar-resumen');
  if (resumen) {
    resumen.textContent = prog.enMeta === 0
      ? 'Tus registros en meta irán sumando compañeros.'
      : 'Llevas ' + prog.enMeta + ' registros en meta. Cada uno cuenta.';
  }
  if (!gridContainer) return;

  const candado = '<span class="avatar-lock" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><rect x="5" y="11" width="14" height="9" rx="2" fill="#2C3A40"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="#2C3A40" stroke-width="2"/></svg></span>';
  let gridHTML = '';
  avatares.forEach((av, index) => {
    const desbloqueado = prog.desbloqueados.indexOf(index) !== -1;
    const isActive = config.avatar === index;
    const bg = avataresBgColors[index] || '#2C3A40';
    const nombreCorto = av.name.replace(' Emperador', '').replace(' Legendario', ' Leyenda');
    const detalle = desbloqueado ? textoProgresoAvatar(index, prog) : textoCandadoAvatar(index);
    const avance = desbloqueado ? '' : '<p class="avatar-avance">' + textoProgresoAvatar(index, prog) + '</p>';
    gridHTML += `
      <div class="avatar-card ${desbloqueado ? '' : 'locked'} ${isActive ? 'active' : ''}" ${desbloqueado ? 'onclick="seleccionarAvatarDirecto(' + index + ')"' : ''}>
        <div class="avatar-bg" style="background-color: ${bg};">
          <span class="avatar-dibujo">${av.icon}</span>
          ${desbloqueado ? '' : candado}
        </div>
        <h4>${nombreCorto}</h4>
        <p class="avatar-hint">${detalle}</p>
        ${avance}
      </div>
    `;
  });
  gridContainer.innerHTML = gridHTML;
}

function seleccionarAvatarDirecto(index) {
  const prog = progresoAvatares();
  if (prog.desbloqueados.indexOf(index) === -1) return;
  config.avatar = index;
  guardarConfigLocal();
  cargarAvatar();
  renderAvatarPanel();
  celebrarAvatares([]);
  const el = document.getElementById('toast-avatar');
  if (el) {
    el.textContent = avatares[index].name + ' te acompaña ahora.';
    el.classList.add('show');
    clearTimeout(toastAvatarTimer);
    toastAvatarTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }
}

function cargarAvatar() { 
  document.getElementById('main-bear-icon').innerHTML = avatares[config.avatar || 0].icon; 
}

function obtenerFechaLocalISO() { 
  const ahora = new Date(); 
  const tzOffset = ahora.getTimezoneOffset() * 60000; 
  return new Date(ahora.getTime() - tzOffset).toISOString().split('T')[0]; 
}

const FC_INPUT_IDS = {
  desayuno: 'cfg-fc-desayuno',
  mam: 'cfg-fc-mam',
  almuerzo: 'cfg-fc-alm',
  mpm: 'cfg-fc-mpm',
  cena: 'cfg-fc-cena',
  corroborar: 'cfg-fc-corroborar'
};
function obtenerFcComida(comidaKey) {
  const inputEl = document.getElementById(FC_INPUT_IDS[comidaKey]);
  if (inputEl && inputEl.value !== '') {
    const n = parseFloat(String(inputEl.value).replace(',', '.'));
    if (Number.isFinite(n)) return n;
  }
  if (config.fc && typeof config.fc === 'object' && config.fc[comidaKey] != null && config.fc[comidaKey] !== '') {
    const n = parseFloat(config.fc[comidaKey]);
    if (Number.isFinite(n)) return n;
  }
  if (typeof config.fc === 'number' && Number.isFinite(config.fc)) return config.fc;
  return NaN;
}
function leerRatioComida(comidaKey) {
  if (comidaKey === 'corroborar') return 0;
  const inputRatio = document.getElementById(RATIO_INPUT_IDS[comidaKey] || ('cfg-r-' + comidaKey));
  if (inputRatio && inputRatio.value !== '') {
    const n = parseFloat(String(inputRatio.value).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  return numeroONull(config.ratios && config.ratios[comidaKey]);
}
function leerFactorComida(comidaKey) {
  const n = obtenerFcComida(comidaKey);
  return Number.isFinite(n) ? n : null;
}
function motivoBloqueo(comidaKey) {
  if (!config.setupCompleto) return 'setup';
  const ratio = leerRatioComida(comidaKey);
  const fc = leerFactorComida(comidaKey);
  if (comidaKey !== 'corroborar' && ratio === null) return 'ratio';
  if (fc === null || fc <= 0) return 'factor';
  return '';
}
function textoBloqueo(comidaKey, motivo) {
  const nombre = NOMBRES_COMIDA[comidaKey] || 'esta comida';
  if (motivo === 'setup') return 'Antes de calcular, completa tu configuración.';
  if (motivo === 'ratio') return 'Falta el ratio de ' + nombre + '.';
  if (motivo === 'factor') return 'Falta el factor de sensibilidad de ' + nombre + '.';
  return 'Falta un dato de ' + nombre + '.';
}
function actualizarAvisoCalculo() {
  const aviso = document.getElementById('aviso-config-faltante');
  if (!aviso) return;
  const comida = document.getElementById('comida');
  const key = comida ? comida.value : 'desayuno';
  const falta = motivoBloqueo(key);
  if (!falta) { aviso.style.display = 'none'; aviso.innerHTML = ''; return; }
  aviso.style.display = 'block';
  aviso.innerHTML = textoBloqueo(key, falta) + ' <button type="button" class="btn-link" onclick="irAConfiguracion()">Ir a Configuración</button>';
}
function mostrarBloqueoCalculo(comidaKey, motivo) {
  const resDiv = document.getElementById('resultado');
  if (resDiv) { resDiv.style.display = 'none'; resDiv.innerHTML = ''; }
  const aviso = document.getElementById('aviso-config-faltante');
  if (!aviso) return;
  aviso.style.display = 'block';
  aviso.innerHTML = '<strong>Falta configuración.</strong> ' + textoBloqueo(comidaKey, motivo)
    + ' <button type="button" class="btn-link" onclick="irAConfiguracion()">Ir a Configuración</button>';
}
function irAConfiguracion() {
  const res = document.getElementById('resultado');
  if (res) res.style.display = 'none';
  if (!config.setupCompleto) switchTab('setup');
  else switchTab('config');
}

function valorInput(v) {
  const n = numeroONull(v);
  return n === null ? '' : String(n);
}
function ponerValor(id, valor) {
  const el = document.getElementById(id);
  if (el) el.value = valor == null ? '' : valor;
}
function actualizarContactosUI() {
  const amb = document.getElementById('btn-llamar-emergencia');
  const cont = document.getElementById('btn-llamar-contacto');
  const telA = String(config.telEmergencia || '').trim();
  const telC = String(config.contactoTelefono || '').trim();
  const nom = String(config.contactoNombre || '').trim();
  if (amb) {
    if (telA) { amb.href = 'tel:' + telA; amb.style.display = ''; }
    else { amb.style.display = 'none'; amb.removeAttribute('href'); }
  }
  if (cont) {
    if (nom || telC) {
      cont.style.display = '';
      if (telC) cont.href = 'tel:' + telC;
      else cont.removeAttribute('href');
      cont.textContent = nom ? ('Llamar a ' + nom) : 'Llamar al contacto';
    } else {
      cont.style.display = 'none';
    }
  }
  const aviso = document.getElementById('txt-aviso-emergencia');
  if (aviso) aviso.textContent = nom ? ('Llamar a ' + nom + '.') : 'Llamar a emergencias.';
}
function pintarSetupDesdeConfig() {
  ponerValor('setup-r-desayuno', valorInput(config.ratios.desayuno));
  ponerValor('setup-r-colacion', valorInput(config.ratios.mpm));
  ponerValor('setup-r-almuerzo', valorInput(config.ratios.almuerzo));
  ponerValor('setup-r-once', valorInput(config.ratios.mam));
  ponerValor('setup-r-cena', valorInput(config.ratios.cena));
  const fc = numeroONull(config.fc && config.fc.desayuno);
  ponerValor('setup-fc', valorInput(fc));
  ponerValor('setup-meta-antes', valorInput(config.metas.antes));
  ponerValor('setup-meta-cor', valorInput(config.metas.correccion));
  ponerValor('setup-toujeo', valorInput(config.toujeo));
  ponerValor('setup-contacto-nombre', config.contactoNombre || '');
  ponerValor('setup-contacto-tel', config.contactoTelefono || '');
  const chk = document.getElementById('setup-acepto');
  if (chk) chk.checked = !!config.aceptoAviso;
}
function pintarTodo() {
  const estadoRedondeoGuardado = leerTextoUsuario('polar_redondeo_activo', null);
  if (estadoRedondeoGuardado !== null) usoRedondeoElite = (estadoRedondeoGuardado === 'true');
  ponerValor('cfg-tema', config.tema || 'elite');
  aplicarTemaReal(config.tema || 'elite');
  ponerValor('cfg-peso', valorInput(config.peso));
  ponerValor('cfg-toujeo', valorInput(config.toujeo));
  ponerValor('cfg-fc-desayuno', valorInput(config.fc.desayuno));
  ponerValor('cfg-fc-mam', valorInput(config.fc.mam));
  ponerValor('cfg-fc-alm', valorInput(config.fc.almuerzo));
  ponerValor('cfg-fc-mpm', valorInput(config.fc.mpm));
  ponerValor('cfg-fc-cena', valorInput(config.fc.cena));
  ponerValor('cfg-fc-corroborar', valorInput(config.fc.corroborar));
  ponerValor('cfg-tel-emergencia', config.telEmergencia || '');
  ponerValor('cfg-contacto-nombre', config.contactoNombre || '');
  ponerValor('cfg-tel-contacto', config.contactoTelefono || '');
  ponerValor('cfg-meta-antes', valorInput(config.metas.antes));
  ponerValor('cfg-meta-cor', valorInput(config.metas.correccion));
  ponerValor('cfg-r-desayuno', valorInput(config.ratios.desayuno));
  ponerValor('cfg-r-mam', valorInput(config.ratios.mam));
  ponerValor('cfg-r-alm', valorInput(config.ratios.almuerzo));
  ponerValor('cfg-r-mpm', valorInput(config.ratios.mpm));
  ponerValor('cfg-r-cena', valorInput(config.ratios.cena));
  ponerValor('cfg-factor-grasas', valorInput(config.factorGrasas));
  pintarSetupDesdeConfig();
  actualizarDesgloseCarbos();
  actualizarDropdownMetas();
  actualizarRecordatoriosUI();
  actualizarTextosComida();
  actualizarContactosUI();
  renderCitas();
  renderFavoritos();
  renderUltimaDosis();
  renderGraficoPicos();
  verificarCitasProximas();
  cargarAvatar();
  actualizarBotonRedondeoUI();
  autoSeleccionarComida();
  cargarNombreUsuario();
  actualizarRadar();
  actualizarAvisoCalculo();
  if (typeof revisarAvatares === 'function') revisarAvatares(false);
}
function adoptarConfigDeUsuario(user) {
  const meta = (user && user.user_metadata) || {};
  const uid = user.id;
  const tieneElite = !!(meta.config_elite && typeof meta.config_elite === 'object');
  const claveCfg = 'polar_config_' + uid;
  const pendiente = localStorage.getItem('polar_config_pendiente_' + uid) === '1';
  const localCfg = localStorage.getItem(claveCfg);
  if (meta.nombre_lider) localStorage.setItem('polar_nombre_lider_' + uid, meta.nombre_lider);
  if (pendiente && localCfg) {
    try { config = normalizarConfig(JSON.parse(localCfg), false); } catch (e) { config = configVacia(); }
  } else if (tieneElite) {
    config = normalizarConfig(meta.config_elite, true);
    localStorage.setItem(claveCfg, JSON.stringify(config));
  } else if (localCfg) {
    try { config = normalizarConfig(JSON.parse(localCfg), false); } catch (e) { config = configVacia(); }
  } else {
    const globalCfg = localStorage.getItem('polar_config');
    if (globalCfg) {
      try { config = normalizarConfig(JSON.parse(globalCfg), true); } catch (e) { config = configVacia(); }
      localStorage.setItem(claveCfg, JSON.stringify(config));
      localStorage.removeItem('polar_config');
    } else {
      config = configVacia();
    }
  }
  migrarGlobalSiFalta('historial_polar', uid);
  migrarGlobalSiFalta('citas_polar', uid);
  migrarGlobalSiFalta('polar_cola_sync', uid);
  migrarGlobalSiFalta('polar_redondeo_activo', uid);
  migrarGlobalSiFalta('polar_favoritos', uid);
}
async function activarSesion(user, opts) {
  opts = opts || {};
  if (!user || !user.id) { verificarSesion(); return; }
  localStorage.setItem('polar_session_activa', 'true');
  localStorage.setItem('polar_user_id', user.id);
  if (user.email) localStorage.setItem('polar_rol', user.email);
  adoptarConfigDeUsuario(user);
  verificarSesion();
  pintarTodo();
  if (!opts.offline && polarDb) {
    try { await sincronizarDatosNube(); } catch (e) { console.error(e); }
    try { activarSuscripcionTiempoReal(); } catch (e) { console.error(e); }
    try { await sincronizarExtrasNube(user); } catch (e) { console.error(e); }
    if (localStorage.getItem('polar_config_pendiente_' + user.id) === '1') {
      const ok = await sincronizarConfigNube();
      mostrarEstadoConfig(ok ? '' : 'No se pudo subir tu configuración. Reintenta.', !ok);
    }
  }
  if (!config.setupCompleto) switchTab('setup');
  else switchTab('home');
}
async function obtenerSesionInicial() {
  if (!polarDb || !polarDb.auth) return { session: null, offline: true };
  try {
    const res = await Promise.race([
      polarDb.auth.getSession(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout getSession')), 6000))
    ]);
    return { session: res && res.data ? res.data.session : null, offline: false };
  } catch (e) {
    console.warn('Sin conexión', e);
    return { session: null, offline: true };
  }
}
window.addEventListener('DOMContentLoaded', async () => {
  window.__polarIniciada = true;
  setTimeout(() => {
    const splash = document.getElementById('splash-screen');
    if (splash) splash.classList.add('splash-oculto');
  }, 1500);

  const sesionLocal = localStorage.getItem('polar_session_activa') === 'true';
  const { session, offline } = await obtenerSesionInicial();

  if (parametrosAuthIniciales.error) mostrarErrorLogin(traducirErrorUrl(parametrosAuthIniciales.error));

  if (recuperacionPendiente && (session || sesionLocal || parametrosAuthIniciales.type === 'recovery')) {
    if (!(session || sesionLocal) && parametrosAuthIniciales.type !== 'recovery') {
      recuperacionPendiente = false;
      localStorage.removeItem('polar_recuperacion_pendiente');
    } else if (!session && !sesionLocal) {
      recuperacionPendiente = false;
      localStorage.removeItem('polar_recuperacion_pendiente');
      mostrarAuth('entrar');
      mostrarErrorLogin('El enlace venció o no es válido. Pide otro correo.');
      pintarTodo();
      verificarSesion();
      limpiarUrlAuth();
    } else {
      mostrarRecuperacion();
      limpiarUrlAuth();
    }
  } else if (session && session.user) {
    await activarSesion(session.user);
    limpiarUrlAuth();
  } else if (sesionLocal && offline) {
    await activarSesion({
      id: localStorage.getItem('polar_user_id'),
      email: localStorage.getItem('polar_rol'),
      user_metadata: {}
    }, { offline: true });
  } else if (sesionLocal) {
    await cerrarSesion();
    limpiarUrlAuth();
  } else {
    if (recuperacionPendiente && parametrosAuthIniciales.type !== 'recovery') {
      recuperacionPendiente = false;
      localStorage.removeItem('polar_recuperacion_pendiente');
    }
    config = configVacia();
    pintarTodo();
    verificarSesion();
    limpiarUrlAuth();
  }

  const btnInstall = document.getElementById('btn-install');
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
  if (btnInstall && !isStandalone && isIOS) btnInstall.style.display = 'flex';
});
window.addEventListener('online', function () {
  if (localStorage.getItem('polar_config_pendiente_' + (localStorage.getItem('polar_user_id') || '')) === '1') {
    reintentarGuardarConfig();
  }
});

window.addEventListener('beforeinstallprompt', (e) => { 
  e.preventDefault(); 
  deferredPrompt = e; 
  document.getElementById('btn-install').style.display = 'flex'; 
});

function instalarApp() { 
  if (deferredPrompt) { 
    deferredPrompt.prompt(); 
    deferredPrompt.userChoice.then((choiceResult) => { 
      if (choiceResult.outcome === 'accepted') document.getElementById('btn-install').style.display = 'none'; 
      deferredPrompt = null; 
    }); 
  } else { 
    alert("Instala desde las opciones de tu navegador agregando a pantalla de inicio."); 
  } 
}

function toggleMenuPanel() {
  const panel = document.getElementById('panel-menu'); 
  const overlay = document.getElementById('panel-overlay'); 
  if (panel.classList.contains('open')) { 
    panel.classList.remove('open'); 
    overlay.classList.remove('active'); 
  } else { 
    panel.classList.add('open'); 
    overlay.classList.add('active'); 
  }
}

function cerrarOverlays() { 
  document.getElementById('panel-menu').classList.remove('open'); 
  document.getElementById('panel-overlay').classList.remove('active'); 
}

function agregarCita() {
  const f = document.getElementById('cita-fecha').value; 
  const h = document.getElementById('cita-hora').value; 
  const e = document.getElementById('cita-especialista').value.trim();
  if (!f || !h || !e) { alert("Llena todo para agendar con excelencia."); return; }
  
  let citas = leerCitas(); 
  citas.push({ id: Date.now(), fecha: f, hora: h, specialist: e }); 
  citas.sort((a, b) => new Date(a.fecha) - new Date(b.fecha));
  
  guardarCitas(citas);
  sincronizarCitasNube();
  document.getElementById('cita-fecha').value = ''; 
  document.getElementById('cita-hora').value = ''; 
  document.getElementById('cita-especialista').value = ''; 
  renderCitas(); 
  verificarCitasProximas();
  agregarAlCalendario(e, f, h);
}

function borrarCita(id) { 
    let citas = leerCitas(); 
    const cv = citas; 
    citas = citas.filter(c => c.id !== id); 
    guardarCitas(citas);
    sincronizarCitasNube();
    renderCitas(); 
    activarDeshacer('citas', cv);
}

function agregarAlCalendario(especialista, fecha, hora) {
  const start = fecha.replace(/-/g, '') + 'T' + hora.replace(':', '') + '00';
  let horaFin = String(parseInt(hora.split(':')[0]) + 1).padStart(2, '0');
  if (horaFin === '24') horaFin = '00';
  const end = fecha.replace(/-/g, '') + 'T' + horaFin + hora.split(':')[1] + '00';
  const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=Cita+Médica:+${encodeURIComponent(especialista)}&dates=${start}/${end}&details=Cita+agendada+desde+Polar`;
  window.open(url, '_blank');
}

function renderCitas() {
  const lista = document.getElementById('lista-citas');
  if (!lista) return;
  const citas = leerCitas();
  lista.replaceChildren();
  if (citas.length === 0) {
    const vacio = document.createElement('p');
    vacio.style.cssText = 'text-align: center; color: var(--text-primary); font-weight: 700; font-size: 14px;';
    vacio.textContent = 'No hay citas pendientes.';
    lista.appendChild(vacio);
    return;
  }
  citas.forEach((cita) => {
    const pF = String(cita.fecha || '').split('-');
    const fechaLimpia = pF.length === 3 ? (pF[2] + '/' + pF[1] + '/' + pF[0]) : String(cita.fecha || '');
    const card = document.createElement('div');
    card.className = 'cita-card';
    const info = document.createElement('div');
    const titulo = document.createElement('div');
    titulo.className = 'cita-titulo';
    titulo.textContent = cita.specialist || cita.especialista || '';
    const fecha = document.createElement('div');
    fecha.className = 'cita-fecha';
    fecha.textContent = fechaLimpia + ' | ' + (cita.hora || '');
    info.appendChild(titulo);
    info.appendChild(fecha);
    const acciones = document.createElement('div');
    acciones.style.cssText = 'display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end;';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-borrar-cita';
    btn.textContent = 'Borrar';
    btn.addEventListener('click', function () { borrarCita(cita.id); });
    acciones.appendChild(btn);
    card.appendChild(info);
    card.appendChild(acciones);
    lista.appendChild(card);
  });
}

function verificarCitasProximas() {
  const citas = leerCitas();
  if (citas.length === 0) return;
  
  const isoHoy = obtenerFechaLocalISO();
  
  citas.forEach(cita => {
    if (cita.fecha === isoHoy) {
      const keyNotif = 'notif_cita_' + (localStorage.getItem('polar_user_id') || 'local') + '_' + cita.fecha + '_' + cita.hora;
      if (!localStorage.getItem(keyNotif)) {
        avisarCitaHoy(cita);
        localStorage.setItem(keyNotif, 'enviada');
      }
    }
  });
}

function actualizarRecordatoriosUI() { 
    const txtToujeo = document.getElementById('txt-toujeo');
    if (txtToujeo) txtToujeo.innerText = numeroONull(config.toujeo) === null ? '—' : String(config.toujeo);
}

const MESES_PDF = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

function instanteRegistroPdf(item) {
  if (!item || typeof item !== 'object') return null;
  const ts = Number(item.timestamp);
  if (Number.isFinite(ts) && ts > 0) return ts;

  const iso = String(item.iso || '');
  const mIso = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (mIso) {
    const tIso = new Date(Number(mIso[1]), Number(mIso[2]) - 1, Number(mIso[3])).getTime();
    if (Number.isFinite(tIso)) return tIso;
  }

  const fecha = String(item.fecha || '').trim();
  if (!fecha) return null;

  let m = fecha.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
  if (m) {
    const tYmd = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
    if (Number.isFinite(tYmd)) return tYmd;
  }

  m = fecha.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
  if (m) {
    let year = Number(m[3]);
    if (year < 100) year += 2000;
    const dia = Number(m[1]);
    const mes = Number(m[2]);
    if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31) {
      const tDmy = new Date(year, mes - 1, dia).getTime();
      if (Number.isFinite(tDmy)) return tDmy;
    }
  }

  const parsed = Date.parse(fecha);
  return Number.isFinite(parsed) ? parsed : null;
}

function agruparHistorialPorMesPdf(historial) {
  const grupos = new Map();
  const sinFecha = [];
  (Array.isArray(historial) ? historial : []).forEach((item, indice) => {
    const instante = instanteRegistroPdf(item);
    if (instante === null) {
      sinFecha.push({ item: item, instante: 0, indice: indice });
      return;
    }
    const d = new Date(instante);
    const clave = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    if (!grupos.has(clave)) {
      grupos.set(clave, {
        clave: clave,
        anio: d.getFullYear(),
        mes: d.getMonth(),
        titulo: MESES_PDF[d.getMonth()] + ' ' + d.getFullYear(),
        items: []
      });
    }
    grupos.get(clave).items.push({ item: item, instante: instante, indice: indice });
  });

  const ordenados = Array.from(grupos.values()).sort((a, b) => (a.anio - b.anio) || (a.mes - b.mes));
  ordenados.forEach((grupo) => {
    grupo.items.sort((a, b) => (a.instante - b.instante) || (a.indice - b.indice));
  });
  if (sinFecha.length) {
    sinFecha.sort((a, b) => a.indice - b.indice);
    ordenados.push({
      clave: 'sin-fecha',
      anio: 0,
      mes: 0,
      titulo: 'Sin fecha',
      items: sinFecha
    });
  }
  return ordenados;
}

function resumenMesPdf(items) {
  const n = items.length;
  let texto = n === 1 ? '1 registro' : (n + ' registros');
  const glucosas = items
    .map((entrada) => parseFloat(entrada.item && entrada.item.glucosa))
    .filter((v) => Number.isFinite(v));
  if (glucosas.length) {
    const promedio = Math.round(glucosas.reduce((suma, v) => suma + v, 0) / glucosas.length);
    texto += ' · Glucosa promedio ' + promedio + ' mg/dL';
  }
  const rango = rangoMetaUsuario();
  if (rango && glucosas.length) {
    let enRango = 0;
    let altas = 0;
    let bajas = 0;
    glucosas.forEach((g) => {
      if (g < rango.lo) bajas++;
      else if (g > rango.hi) altas++;
      else enRango++;
    });
    texto += ' · En rango ' + enRango + ' · Altas ' + altas + ' · Bajas ' + bajas;
  }
  return texto;
}

function htmlFilaPdf(item, index) {
  const bgRow = index % 2 === 0 ? '#FFFFFF' : '#F9F9F9';
  const evento = item.tipoComida ? etiquetaComida(item.tipoComida) : 'Manual';
  let colorGlucosa = '#2C3A40';
  let pesoGlucosa = '700';
  if (item.glucosa < 70) { colorGlucosa = '#FF3B30'; pesoGlucosa = '900'; }
  else if (item.glucosa > 180) { colorGlucosa = '#FF9F0A'; pesoGlucosa = '900'; }

  return `<tr class="pdf-fila-registro" style="background-color: ${bgRow}; border-bottom: 1px solid #EAEAEA; page-break-inside: avoid; break-inside: avoid;">
          <td style="padding: 12px; font-weight: 700;">${escapeHtml(item.fecha)}</td>
          <td style="padding: 12px; font-weight: 700;">${escapeHtml(evento)}</td>
          <td style="padding: 12px; font-weight: ${pesoGlucosa}; color: ${colorGlucosa};">${escapeHtml(item.glucosa || '-')}</td>
          <td style="padding: 12px; font-weight: 700;">${escapeHtml(item.carbos || 0)}g</td>
          <td style="padding: 12px; font-weight: 900; color: #088387;">${escapeHtml(item.dosis)} U</td>
        </tr>`;
}

function htmlTablaMesPdf(items, indiceInicial) {
  const inicio = indiceInicial || 0;
  let html = `<table class="pdf-tabla-mes" style="width: 100%; border-collapse: collapse; font-size: 13px; text-align: left;">
        <thead>
          <tr style="background-color: #088387; color: white; page-break-inside: avoid; break-inside: avoid;">
            <th style="padding: 12px; border-radius: 8px 0 0 0;">Fecha / Hora</th>
            <th style="padding: 12px;">Comida</th>
            <th style="padding: 12px;">Glucosa</th>
            <th style="padding: 12px;">CHO</th>
            <th style="padding: 12px; border-radius: 0 8px 0 0;">Dosis</th>
          </tr>
        </thead>
        <tbody>`;
  items.forEach((entrada, index) => {
    html += htmlFilaPdf(entrada.item || {}, inicio + index);
  });
  html += `</tbody></table>`;
  return html;
}

function pxPorMmPdf(mm) {
  return mm * 96 / 25.4;
}

function nombrePacientePdf() {
  const uid = localStorage.getItem('polar_user_id') || '';
  const nombre = (uid && localStorage.getItem('polar_nombre_lider_' + uid)) || '';
  if (nombre && nombre !== 'Perfil') return nombre;
  return localStorage.getItem('polar_rol') || 'Paciente';
}

function htmlEncabezadoReportePdf() {
  let html = `<h1 style="color: #088387; text-align: center; font-size: 26px; margin-bottom: 5px; font-weight: 900; text-transform: uppercase;">Reporte Clínico Polar</h1>`;
  html += `<p style="text-align: center; font-size: 15px; margin-bottom: 4px; color: #2C3A40; font-weight: 800;">Paciente: ${escapeHtml(nombrePacientePdf())}</p>`;
  html += `<p style="text-align: center; font-size: 13px; margin-bottom: 25px; color: #555;">Generado el: ${escapeHtml(new Date().toLocaleDateString())}</p>`;
  html += `<div style="background: #F0F6F7; padding: 16px; border-radius: 12px; margin-bottom: 25px; border-left: 6px solid #088387;">
      <h3 style="color: #088387; margin-bottom: 12px; font-size: 18px; margin-top:0; font-weight: 900;">Esquema Médico Actual</h3>
      <ul style="font-size: 14px; line-height: 1.6; list-style: none; padding: 0; margin: 0; font-weight: 700;">
        <li><strong>Basal (Toujeo):</strong> ${escapeHtml(numeroONull(config.toujeo) === null ? '—' : config.toujeo)} U</li>
        <li><strong>Factor de sensibilidad:</strong> Des: ${escapeHtml(config.fc.desayuno ?? '—')} | Colación: ${escapeHtml(config.fc.mpm ?? '—')} | Alm: ${escapeHtml(config.fc.almuerzo ?? '—')} | Once: ${escapeHtml(config.fc.mam ?? '—')} | Cena: ${escapeHtml(config.fc.cena ?? '—')} | Rev: ${escapeHtml(config.fc.corroborar ?? '—')}</li>
        <li><strong>Ratios:</strong> Desayuno R${escapeHtml(config.ratios.desayuno ?? '—')} | Colación R${escapeHtml(config.ratios.mpm ?? '—')} | Almuerzo R${escapeHtml(config.ratios.almuerzo ?? '—')} | Once R${escapeHtml(config.ratios.mam ?? '—')} | Cena R${escapeHtml(config.ratios.cena ?? '—')}</li>
      </ul>
    </div>`;
  html += `<h3 style="color: #088387; border-bottom: 2px solid #088387; padding-bottom: 6px; margin-bottom: 15px; font-size: 18px; font-weight: 900;">Registro Diario de Mediciones</h3>`;
  return html;
}

function htmlBloqueMesPdf(grupo, items, indiceInicial, continuacion, nuevaHoja) {
  const claseMes = nuevaHoja ? 'pdf-bloque-mes pdf-mes-nueva-hoja' : 'pdf-bloque-mes';
  const estiloSalto = nuevaHoja ? 'page-break-before: always; break-before: page;' : '';
  const titulo = continuacion ? (grupo.titulo + ' · continuación') : grupo.titulo;
  return `<section class="${claseMes}" style="${estiloSalto} page-break-inside: auto;">
          <div class="pdf-mes-encabezado" style="background: #F0F6F7; border-left: 6px solid #088387; border-radius: 12px; padding: 12px 16px; margin: 0 0 14px; page-break-inside: avoid; break-inside: avoid; page-break-after: avoid; break-after: avoid;">
            <h2 style="color: #088387; margin: 0; font-size: 20px; font-weight: 900;">${escapeHtml(titulo)}</h2>
            <p style="margin: 4px 0 0; font-size: 13px; font-weight: 700; color: #555;">${escapeHtml(resumenMesPdf(grupo.items))}</p>
          </div>
          ${htmlTablaMesPdf(items, indiceInicial)}
        </section>`;
}

function medirAltoHtmlPdf(medidor, html) {
  medidor.innerHTML = html;
  return medidor.offsetHeight;
}

function generarPDFElite() {
    const historial = leerHistorial();
    
    const opt = {
      margin:       15,
      filename:     'Reporte_Clinico_Polar.pdf',
      image:        { type: 'jpeg', quality: 1 },
      html2canvas:  { scale: 2, useCORS: true },
      jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak:    { mode: ['css', 'legacy'], before: ['.pdf-mes-nueva-hoja'], avoid: ['tr', '.pdf-fila-registro', '.pdf-mes-encabezado', '.pdf-tabla-mes thead'] }
    };

    const divPDF = document.createElement('div');
    divPDF.style.padding = '10px';
    divPDF.style.fontFamily = 'Nunito, sans-serif';
    divPDF.style.color = '#2C3A40';

    const altoHoja = Math.floor(pxPorMmPdf(297 - 30));
    const anchoHoja = Math.floor(pxPorMmPdf(210 - 30));
    const margenSeguridad = 18;
    const medidor = document.createElement('div');
    medidor.setAttribute('aria-hidden', 'true');
    medidor.style.cssText = 'position:absolute;left:-12000px;top:0;width:' + anchoHoja + 'px;padding:10px;font-family:Nunito,sans-serif;color:#2C3A40;background:#fff;';
    document.body.appendChild(medidor);

    let html = htmlEncabezadoReportePdf();
    try {
      const grupos = agruparHistorialPorMesPdf(historial);
      if (!grupos.length) {
        html += "<p style='font-size: 14px; text-align:center; font-weight: 700;'>Sin registros en la bóveda.</p>";
      } else {
        let usado = medirAltoHtmlPdf(medidor, html);
        let abrirHoja = false;
        grupos.forEach((grupo) => {
          let restantes = grupo.items.slice();
          let indiceInicial = 0;
          let continuacion = false;

          while (restantes.length) {
            const disponible = Math.max(0, altoHoja - usado - margenSeguridad);
            let n = restantes.length;
            let altoTrozo = 0;
            let cabe = false;
            while (n > 0) {
              const htmlTrozo = htmlBloqueMesPdf(grupo, restantes.slice(0, n), indiceInicial, continuacion, false);
              altoTrozo = medirAltoHtmlPdf(medidor, htmlTrozo);
              if (altoTrozo <= disponible) { cabe = true; break; }
              n--;
            }

            if (!cabe) {
              if (usado > 0) {
                usado = 0;
                abrirHoja = true;
                continue;
              }
              n = 1;
              altoTrozo = medirAltoHtmlPdf(medidor, htmlBloqueMesPdf(grupo, restantes.slice(0, 1), indiceInicial, continuacion, false));
            }

            html += htmlBloqueMesPdf(grupo, restantes.slice(0, n), indiceInicial, continuacion, abrirHoja);
            restantes = restantes.slice(n);
            indiceInicial += n;
            usado += altoTrozo;
            continuacion = true;
            abrirHoja = false;
            if (restantes.length) {
              usado = 0;
              abrirHoja = true;
            }
          }

          usado = 0;
          abrirHoja = true;
        });
      }
    } finally {
      if (medidor.parentNode) medidor.parentNode.removeChild(medidor);
    }

    divPDF.innerHTML = html;
    return html2pdf().set(opt).from(divPDF).save();
}

function mostrarEstadoConfig(msg, esError) {
  const el = document.getElementById('config-sync-msg');
  const btn = document.getElementById('btn-reintentar-config');
  if (el) {
    el.style.display = msg ? 'block' : 'none';
    el.textContent = msg || '';
    el.style.background = esError ? 'rgba(255,59,48,0.1)' : 'rgba(8,131,135,0.12)';
    el.style.color = esError ? '#C62828' : '#086466';
  }
  if (btn) btn.style.display = esError ? 'block' : 'none';
}
async function sincronizarConfigNube() {
  const uid = localStorage.getItem('polar_user_id');
  if (!uid) return false;
  guardarConfigLocal();
  if (!polarDb || !polarDb.auth) {
    localStorage.setItem('polar_config_pendiente_' + uid, '1');
    return false;
  }
  try {
    const { error } = await polarDb.auth.updateUser({ data: { config_elite: config } });
    if (error) {
      localStorage.setItem('polar_config_pendiente_' + uid, '1');
      return false;
    }
    localStorage.removeItem('polar_config_pendiente_' + uid);
    return true;
  } catch (e) {
    localStorage.setItem('polar_config_pendiente_' + uid, '1');
    return false;
  }
}
async function reintentarGuardarConfig() {
  const ok = await sincronizarConfigNube();
  mostrarEstadoConfig(ok ? 'Configuración subida a tu cuenta.' : 'Sigue sin poder subirse. Revisa tu internet y reintenta.', !ok);
  return ok;
}
function leerCampoNumero(id) {
  const el = document.getElementById(id);
  if (!el) return null;
  return numeroONull(el.value);
}
function aplicarEsquemaEnMemoria() {
  config.peso = leerCampoNumero('cfg-peso');
  config.toujeo = leerCampoNumero('cfg-toujeo');
  config.telEmergencia = (document.getElementById('cfg-tel-emergencia').value || '').trim();
  config.contactoNombre = (document.getElementById('cfg-contacto-nombre').value || '').trim();
  config.contactoTelefono = (document.getElementById('cfg-tel-contacto').value || '').trim();
  if (!config.fc || typeof config.fc !== 'object') config.fc = {};
  config.fc.desayuno = leerCampoNumero('cfg-fc-desayuno');
  config.fc.mam = leerCampoNumero('cfg-fc-mam');
  config.fc.almuerzo = leerCampoNumero('cfg-fc-alm');
  config.fc.mpm = leerCampoNumero('cfg-fc-mpm');
  config.fc.cena = leerCampoNumero('cfg-fc-cena');
  config.fc.corroborar = leerCampoNumero('cfg-fc-corroborar');
  if (config.fc.corroborar === null && numeroPresente(config.fc.desayuno)) config.fc.corroborar = config.fc.desayuno;
  if (!config.metas) config.metas = {};
  config.metas.antes = leerCampoNumero('cfg-meta-antes');
  config.metas.correccion = leerCampoNumero('cfg-meta-cor');
  if (!config.ratios) config.ratios = {};
  config.ratios.desayuno = leerCampoNumero('cfg-r-desayuno');
  config.ratios.mam = leerCampoNumero('cfg-r-mam');
  config.ratios.almuerzo = leerCampoNumero('cfg-r-alm');
  config.ratios.mpm = leerCampoNumero('cfg-r-mpm');
  config.ratios.cena = leerCampoNumero('cfg-r-cena');
  config.ratios.corroborar = 0;
  config.factorGrasas = leerCampoNumero('cfg-factor-grasas');
  config.setupCompleto = configTieneEsquema(config);
  delete config.telPapa;
}
function validarRatiosGuardado() {
  const pares = [
    ['Desayuno', 'cfg-r-desayuno'],
    ['Colación', 'cfg-r-mpm'],
    ['Almuerzo', 'cfg-r-alm'],
    ['Once', 'cfg-r-mam'],
    ['Cena', 'cfg-r-cena']
  ];
  for (let i = 0; i < pares.length; i++) {
    const el = document.getElementById(pares[i][1]);
    if (!el) continue;
    const raw = String(el.value || '').trim();
    if (raw === '') continue;
    const n = numeroONull(raw);
    if (n === null || n <= 0) {
      const msg = 'El ratio de ' + pares[i][0] + ' debe ser un número mayor que 0.';
      mostrarEstadoConfig(msg, true);
      alert(msg);
      return false;
    }
  }
  return true;
}
async function guardarConfig() {
  if (!validarRatiosGuardado()) return;
  aplicarEsquemaEnMemoria();
  guardarConfigLocal();
  pintarTodo();
  const ok = await sincronizarConfigNube();
  if (!ok) {
    mostrarEstadoConfig('Se guardó en este teléfono, pero no pudimos subirlo a tu cuenta. Reintenta.', true);
    alert('Se guardó en este teléfono, pero no pudimos subirlo a tu cuenta. Reintenta.');
    if (!config.setupCompleto) switchTab('setup');
    else switchTab('config');
    return;
  }
  mostrarEstadoConfig('', false);
  switchTab(config.setupCompleto ? 'home' : 'setup');
  alert('Configuración guardada.');
}
function guiaOfrecida() {
  return leerTextoUsuario('polar_guia_ofrecida', '') === '1';
}
function guiaTipCerrada() {
  return leerTextoUsuario('polar_guia_tip', '') === '1';
}
function actualizarTipGuia(tabId) {
  const tip = document.getElementById('tip-primeros-pasos');
  if (!tip) return;
  tip.hidden = !(tabId === 'home' && guiaOfrecida() && !guiaTipCerrada());
}
function cerrarTipGuia() {
  guardarTextoUsuario('polar_guia_tip', '1');
  const tip = document.getElementById('tip-primeros-pasos');
  if (tip) tip.hidden = true;
}
function abrirGuiaDesdeTip() {
  cerrarTipGuia();
  switchTab('guia');
}

async function guardarPrimeraConfig() {
  const err = document.getElementById('setup-error');
  const mostrar = (m) => { if (err) { err.style.display = 'block'; err.textContent = m; } };
  if (err) err.style.display = 'none';
  const campos = [
    ['desayuno', 'setup-r-desayuno'],
    ['mpm', 'setup-r-colacion'],
    ['almuerzo', 'setup-r-almuerzo'],
    ['mam', 'setup-r-once'],
    ['cena', 'setup-r-cena']
  ];
  const ratios = {};
  for (let i = 0; i < campos.length; i++) {
    const n = leerCampoNumero(campos[i][1]);
    if (n === null || n <= 0) { mostrar('El ratio de ' + NOMBRES_COMIDA[campos[i][0]] + ' debe ser mayor que 0.'); return; }
    ratios[campos[i][0]] = n;
  }
  const fc = leerCampoNumero('setup-fc');
  if (fc === null || fc <= 0) { mostrar('Escribe el factor de sensibilidad, mayor que 0.'); return; }
  const antes = leerCampoNumero('setup-meta-antes');
  const cor = leerCampoNumero('setup-meta-cor');
  if (antes === null || antes <= 0 || cor === null || cor <= 0) { mostrar('Escribe tus metas de glucosa.'); return; }
  const acepto = document.getElementById('setup-acepto');
  if (!acepto || !acepto.checked) { mostrar('Acepta el aviso para continuar.'); return; }
  config.ratios.desayuno = ratios.desayuno;
  config.ratios.mam = ratios.mam;
  config.ratios.almuerzo = ratios.almuerzo;
  config.ratios.mpm = ratios.mpm;
  config.ratios.cena = ratios.cena;
  config.ratios.corroborar = 0;
  ['desayuno', 'mam', 'almuerzo', 'mpm', 'cena', 'corroborar'].forEach((k) => { config.fc[k] = fc; });
  config.metas.antes = antes;
  config.metas.correccion = cor;
  config.toujeo = leerCampoNumero('setup-toujeo');
  config.contactoNombre = (document.getElementById('setup-contacto-nombre').value || '').trim();
  config.contactoTelefono = (document.getElementById('setup-contacto-tel').value || '').trim();
  config.aceptoAviso = true;
  config.setupCompleto = configTieneEsquema(config);
  guardarConfigLocal();
  pintarTodo();
  guardarTextoUsuario('polar_guia_ofrecida', '1');
  const ok = await sincronizarConfigNube();
  switchTab('home');
  if (!ok) {
    mostrarEstadoConfig('Se guardó en este teléfono, pero no pudimos subirlo a tu cuenta. Reintenta.', true);
    alert('Se guardó en este teléfono, pero no pudimos subirlo a tu cuenta. Puedes reintentar en Configuración.');
  }
}

function actualizarDropdownMetas() {
  const select = document.getElementById('meta');
  if (!select) return;
  const antes = numeroONull(config.metas && config.metas.antes);
  const cor = numeroONull(config.metas && config.metas.correccion);
  if (antes === null || cor === null) {
    select.innerHTML = '<option value="">Configura tus metas</option>';
    return;
  }
  select.innerHTML = `
    <option value="${escapeHtml(antes)}">Antes de comer (${escapeHtml(antes)})</option>
    <option value="${escapeHtml(cor)}">Corrección (${escapeHtml(cor)})</option>
  `;
}

function determinarComidaAutomatica() {
  const historial = leerHistorial();
  const hoyIso = obtenerFechaLocalISO();
  const registrosHoy = historial.filter(r => r.iso === hoyIso);

  if (registrosHoy.length === 0) return 'desayuno';

  const principales = registrosHoy.filter(r => ORDEN_COMIDAS.includes(claveComida(r.tipoComida)));
  if (principales.length === 0) return 'desayuno';

  const ultimaPrincipal = principales[principales.length - 1];
  const timestampUltima = ultimaPrincipal.timestamp;

  const corroboracionesPost = registrosHoy.filter(r => (r.tipoComida === 'corroborar' || r.tipoComida === 'post-comida') && r.timestamp > timestampUltima);
  const yaCorroborado = corroboracionesPost.length > 0;

  const horasPasadas = (Date.now() - timestampUltima) / 3600000;
  const secuencia = ORDEN_COMIDAS;
  const idx = secuencia.indexOf(claveComida(ultimaPrincipal.tipoComida));
  const nextMeal = secuencia[(idx + 1) % secuencia.length];

  if (!yaCorroborado) {
      if (horasPasadas >= 1.98 && horasPasadas <= 3.5) {
          return 'corroborar';
      }
  }

  return nextMeal;
}

function autoSeleccionarComida() {
  const select = document.getElementById('comida');
  if (!select) return;
  
  if (select.dataset.manual === 'true') return;
  
  const sugerida = determinarComidaAutomatica();
  if (select.value !== sugerida) {
      select.value = sugerida;
      actualizarTextosComida();
  }
}

function actualizarTextosComida() {
  const s = document.getElementById('comida');
  if (!s) return;
  const ratioDes = document.getElementById('cfg-r-desayuno') ? document.getElementById('cfg-r-desayuno').value : config.ratios.desayuno;
  const ratioMam = document.getElementById('cfg-r-mam') ? document.getElementById('cfg-r-mam').value : config.ratios.mam;
  const ratioAlm = document.getElementById('cfg-r-alm') ? document.getElementById('cfg-r-alm').value : config.ratios.almuerzo;
  const ratioMpm = document.getElementById('cfg-r-mpm') ? document.getElementById('cfg-r-mpm').value : config.ratios.mpm;
  const ratioCena = document.getElementById('cfg-r-cena') ? document.getElementById('cfg-r-cena').value : config.ratios.cena;

  const etiqueta = (v) => (v === null || v === undefined || v === '') ? '—' : v;
  const textoOpcion = {
    desayuno: `DESAYUNO (R${etiqueta(ratioDes)})`,
    mpm: `COLACIÓN (R${etiqueta(ratioMpm)})`,
    almuerzo: `ALMUERZO (R${etiqueta(ratioAlm)})`,
    mam: `ONCE (R${etiqueta(ratioMam)})`,
    cena: `CENA (R${etiqueta(ratioCena)})`,
    corroborar: 'CORROBORAR (SOLO CORRECCIÓN)'
  };
  Array.from(s.options).forEach(opt => {
    if (textoOpcion[opt.value]) opt.text = textoOpcion[opt.value];
  });

  const meal = s.value;
  const inputActivo = document.getElementById(RATIO_INPUT_IDS[meal] || ('cfg-r-' + meal));
  const valActivo = inputActivo ? inputActivo.value : (config.ratios[meal] == null ? '' : config.ratios[meal]);
  const labelCarbos = document.getElementById('label-carbos');
  if (labelCarbos) { labelCarbos.innerHTML = meal === 'corroborar' ? 'Carbos (g)' : `Carbos (g) <span class="ratio-chip">R${escapeHtml(etiqueta(valActivo))}</span>`; }

  const selectMeta = document.getElementById('meta');
  if (selectMeta && config.metas) {
    const metaElegida = meal === 'corroborar' ? config.metas.correccion : config.metas.antes;
    if (numeroPresente(metaElegida)) selectMeta.value = String(metaElegida);
  }
  actualizarAvisoCalculo();
}

function despertarPolar() { 
  const b = document.getElementById('polar-bear'); 
  b.classList.remove('sleeping'); 
  b.classList.add('awake'); 
}

function dormirPolar() { 
  const b = document.getElementById('polar-bear'); 
  b.classList.remove('awake'); 
  b.classList.add('sleeping'); 
}

function setTendencia(val, fromNav = false) {
    const inputTrend = document.getElementById('tendencia');
    if(inputTrend) inputTrend.value = val;
    if(!fromNav && typeof calcular === 'function') calcular(false);
}

function guardarDosisAplicada(e, dosis, glucosa, carbos, tipoComida, carbosBase, pctGrasas) {
  if (e) {
    e.preventDefault(); 
    e.stopPropagation();
  }

  if (!confirmarValoresExtremos(glucosa, carbos, dosis, [glucosa, carbos, dosis, tipoComida].join('|'))) return;

  const userId = localStorage.getItem('polar_user_id');
  if (!userId) {
      alert("Error de seguridad: La sesión no es válida. Vuelve a iniciar sesión.");
      return;
  }

  const ahora = new Date(); 
  const fecha = ahora.toLocaleString('es-CL'); 
  const isoFecha = obtenerFechaLocalISO(); 

  let historial = leerHistorial(); 
  const regLocal = { fecha: fecha, iso: isoFecha, dosis: dosis, glucosa: glucosa, carbos: carbos, tipoComida: tipoComida, timestamp: ahora.getTime() };
  if (carbosBase !== null && carbosBase !== undefined) { regLocal.grasas = true; regLocal.carbosBase = carbosBase; regLocal.pctGrasas = pctGrasas; }
  historial.push(regLocal); 
  guardarHistorial(historial);
  if (typeof revisarAvatares === 'function') revisarAvatares(true);

  const encolar = () => {
      let colaSync = leerCola();
      colaSync.push({ paciente_id: userId, glucosa: glucosa, carbos: carbos, dosis: dosis, tipo_comida: tipoComida, created_at: new Date().toISOString() });
      guardarCola(colaSync);
  };
  if (!polarDb) { encolar(); } else
  polarDb.from('historial_polar').insert([
      { paciente_id: userId, glucosa: glucosa, carbos: carbos, dosis: dosis, tipo_comida: tipoComida }
  ]).then(({ error }) => {
      if (error) throw error;
  }).catch((err) => {
      let colaSync = leerCola();
      colaSync.push({ paciente_id: userId, glucosa: glucosa, carbos: carbos, dosis: dosis, tipo_comida: tipoComida, created_at: new Date().toISOString() });
      guardarCola(colaSync);
  });

  document.getElementById('glucosa').value = ''; 
  document.getElementById('carbos').value = ''; 
  if (document.getElementById('grasas-toggle')) { document.getElementById('grasas-toggle').checked = false; actualizarDesgloseCarbos(); }
  document.getElementById('resultado').style.display = 'none'; 
  delete document.getElementById('comida').dataset.manual; 
  dormirPolar(); 
  autoSeleccionarComida(); 
  setTendencia('estable', true); 

  actualizarRadar();
  renderUltimaDosis();
  switchTab('home');
}

function actualizarVistaHistorial() {
  const lista = document.getElementById('lista-historial'); 
  const filtroEl = document.getElementById('filtro-fecha-historial');
  const fechaFiltro = filtroEl ? filtroEl.value : '';
  let historial = leerHistorial();
  if (fechaFiltro) historial = historial.filter(item => item.iso === fechaFiltro);
  if (historial.length === 0) { 
    lista.innerHTML = fechaFiltro
      ? '<div class="estado-vacio"><strong>Sin registros en esta fecha</strong><span>Elige otra fecha o pulsa Todas.</span></div>'
      : '<div class="estado-vacio"><div class="estado-vacio-icono">🐻‍❄️</div><strong>Aún no hay registros</strong><span>Cuando guardes una dosis, aparecerá aquí.</span></div>'; 
    return; 
  }
  let html = ''; 
  let fechaAgrupada = ''; 
  const hOrd = historial.slice(); 
  
  hOrd.forEach(item => {
    const nom = item.tipoComida ? etiquetaComida(item.tipoComida, { corroborar: 'Corroboración', 'post-comida': '2 Horas Post-Comida' }) : 'Manual'; 
    const partes = item.fecha.split(', '); 
    const dS = partes[0]; 
    const hS = partes[1] || item.fecha;
    if (dS !== fechaAgrupada) { 
      fechaAgrupada = dS; 
      html += `<div class="historial-fecha-bloque">${escapeHtml(dS)}</div>`; 
    }
    let det = item.tipoComida === 'post-comida' ? `Medido: <span style="color: var(--turquoise-strong); font-weight:900;">${escapeHtml(item.glucosa)}</span>` : `Azúcar: ${escapeHtml(item.glucosa || 0)} | CHO: ${escapeHtml(item.carbos || 0)}g`;
    if (item.grasas) det += ` <span class="tag-grasas">${escapeHtml(item.carbosBase)}g +${escapeHtml(item.pctGrasas)}% grasas</span>`;
    let dos = (item.tipoComida === 'post-comida') ? (item.dosis > 0 ? `<div style="color: var(--turquoise-strong); font-weight: 900; font-size: 20px;">${escapeHtml(item.dosis)} U</div>` : `<div style="color: var(--turquoise-strong); font-weight: 900; font-size: 16px;">Revisión</div>`) : `<div style="color: var(--text-dark); font-weight: 900; font-size: 20px;">${escapeHtml(item.dosis)} U</div>`;

    html += `<div class="historial-registro">
      <div style="width: 100%; display: flex; justify-content: space-between; align-items: center;">
        <div>
          <div style="font-size: 12px; font-weight: 800; color: var(--text-primary);">${escapeHtml(hS)} - <span style="color: var(--turquoise-strong);">${escapeHtml(nom)}</span></div>
          <div style="font-size: 13px; font-weight: 800; color: var(--text-primary); margin-top: 2px;">${det}</div>
        </div>
        <div style="text-align: right;">${dos}</div>
      </div>
    </div>`;
  });
  lista.innerHTML = html + `<p style="font-size: 13px; text-align:center; color: var(--text-primary); font-weight: 800; margin-top: 18px;">Historial clínico protegido.</p>`;
}

async function borrarHistorialCompleto() {
  if (!confirm('¿Seguro que quieres borrar todo el historial?')) return;
  const confirmacion = prompt('Para confirmar, escribe la contraseña de tu cuenta:');
  if (confirmacion === null) return;
  const texto = confirmacion.trim();
  const email = localStorage.getItem('polar_rol');
  if (!email || !texto || !polarDb) {
    alert('No se pudo verificar la contraseña. No se borró nada.');
    return;
  }
  const { error: errorClave } = await polarDb.auth.signInWithPassword({ email: email, password: texto });
  if (errorClave) {
    alert('La contraseña no coincide. No se borró nada.');
    return;
  }

  const hV = leerHistorial();
  const userId = localStorage.getItem('polar_user_id');

  if (userId && polarDb) {
    const { error } = await polarDb
      .from('historial_polar')
      .delete()
      .eq('paciente_id', userId);

    if (error) {
      alert('No se pudo borrar en la cuenta. El historial sigue guardado.');
      return;
    }
  }

  borrarClaveUsuario('historial_polar');
  actualizarVistaHistorial();
  renderGraficoPicos();
  actualizarRadar();
  activarDeshacer('historial', hV);
  alert('Historial borrado.');
}

function verificarCicloSemanal() {
    return new Date().getTime() - (7 * 24 * 60 * 60 * 1000);
}

function renderGraficoPicos() {
  const canvas = document.getElementById('graficoPicos'); 
  if (!canvas) return; 
  
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.parentElement.clientWidth || 350;
  const height = 260;
  
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = width + 'px';
  canvas.style.height = height + 'px';
  
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, width, height);
  
  const historialCompleto = leerHistorial();
  let inicioSemana = verificarCicloSemanal();

  const isDarkBg = ['oscuro', 'halloween'].includes(config.tema);
  const textCol = isDarkBg ? '#FFFFFF' : '#000000';

  const paddingX = 40; 
  const paddingY = 30; 
  const gridW = width - paddingX * 2; 
  const gridH = height - paddingY * 2;

  ctx.strokeStyle = 'rgba(44, 58, 64, 0.15)'; 
  ctx.lineWidth = 1;
  for(let i=0; i<=4; i++) { ctx.beginPath(); let y = paddingY + (i * (gridH/4)); ctx.moveTo(paddingX, y); ctx.lineTo(width - paddingX, y); ctx.stroke(); }
  for(let i=0; i<=6; i++) { ctx.beginPath(); let x = paddingX + (i * (gridW/6)); ctx.moveTo(x, paddingY); ctx.lineTo(x, height - paddingY); ctx.stroke(); }

  ctx.fillStyle = 'var(--text-primary)'; 
  ctx.font = 'bold 12px Nunito'; 
  ctx.textAlign = 'right'; 
  ctx.textBaseline = 'middle';
  ctx.fillText('400', paddingX - 8, paddingY); 
  ctx.fillText('200', paddingX - 8, paddingY + (gridH/2)); 
  ctx.fillText('0', paddingX - 8, paddingY + gridH);

  renderBarrasPorcentaje();

  const parseItemTime = (item) => {
      if (item.timestamp) return item.timestamp;
      if(!item.iso) return 0;
      return new Date(item.iso + 'T00:00:00').getTime(); 
  };

  const historialSemana = historialCompleto.filter(item => parseItemTime(item) >= inicioSemana);

  if (historialSemana.length === 0) {
      ctx.fillStyle = textCol; 
      ctx.font = '800 15px Nunito'; 
      ctx.textAlign = 'center';
      ctx.fillText('Nueva semana iniciada. Registra para ver puntos.', width / 2, height / 2);
      return;
  }

  const puntos = historialSemana.slice(-15);
  const maxVal = 400; 
  const minVal = 0; 
  
  const minTimeVal = Math.min(...puntos.map(parseItemTime));
  const maxTimeVal = Math.max(...puntos.map(parseItemTime));
  const timeRange = maxTimeVal - minTimeVal || 1; 

  const coords = puntos.map((item) => {
      let val = parseFloat(item.glucosa) || 100;
      if (isNaN(val) || String(item.glucosa).toUpperCase() === 'HI') val = 600;
      
      let itemTime = parseItemTime(item);
      let pX = paddingX + ((itemTime - minTimeVal) / timeRange) * gridW;
      
      let pY = paddingY + gridH - ((val - minVal) / (maxVal - minVal)) * gridH;
      if (pY < paddingY) pY = paddingY; 
      return {x: pX, y: pY, val: val, originalStr: item.glucosa};
  });

  window.graficoCoordsGlobal = coords.map((c, i) => {
      const item = puntos[i];
      const timePart = item.fecha.split(', ')[1] || item.fecha; 
      return { x: c.x, y: c.y, val: c.val, time: timePart };
  });

  ctx.strokeStyle = (config.tema === 'oscuro' || config.tema === 'halloween') ? '#FFFFFF' : '#2C3A40';
  ctx.lineWidth = 3; 
  ctx.beginPath();
  coords.forEach((c, i) => { if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y); });
  ctx.stroke();

  coords.forEach((c) => {
      let colorNodo = '#4CAF50'; 
      if (c.val < 55) colorNodo = '#FF3B30';
      else if (c.val < 81) colorNodo = '#FF9F0A';
      else if (c.val < 181) colorNodo = '#4CAF50';
      else if (c.val < 301) colorNodo = '#1B5E20';
      else colorNodo = '#FF3B30';

      ctx.fillStyle = colorNodo; 
      ctx.beginPath(); 
      ctx.arc(c.x, c.y, 7, 0, Math.PI * 2); 
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF'; 
      ctx.lineWidth = 2; 
      ctx.stroke();
  });

  if(!tooltipListenerAdded) {
      const manejarToqueGrafico = (e) => {
          if (e.type === 'touchstart') e.preventDefault(); 

          const rect = canvas.getBoundingClientRect();
          let clientX, clientY;
          if (e.touches && e.touches.length > 0) {
              clientX = e.touches[0].clientX;
              clientY = e.touches[0].clientY;
          } else {
              clientX = e.clientX;
              clientY = e.clientY;
          }
          
          const x = clientX - rect.left;
          const y = clientY - rect.top;
          
          let closest = null; 
          let minDist = 15; 

          if (window.graficoCoordsGlobal) {
              window.graficoCoordsGlobal.forEach(c => {
                  const dist = Math.hypot(c.x - x, c.y - y);
                  if (dist <= minDist) { 
                      minDist = dist; 
                      closest = c; 
                  }
              });
          }

          const tooltip = document.getElementById('grafico-tooltip');
          if (closest) {
              tooltip.replaceChildren();
              const lineaG = document.createElement('div');
              lineaG.textContent = 'Glucosa: ' + closest.val + ' mg/dL';
              const lineaH = document.createElement('div');
              lineaH.textContent = 'Hora: ' + closest.time;
              tooltip.appendChild(lineaG);
              tooltip.appendChild(lineaH);
              tooltip.style.left = closest.x + 'px';
              tooltip.style.top = closest.y + 'px';
              tooltip.style.display = 'block';
              setTimeout(() => tooltip.style.display = 'none', 3500); 
          } else { 
              tooltip.style.display = 'none'; 
          }
      };

      canvas.addEventListener('touchstart', manejarToqueGrafico, {passive: false});
      canvas.addEventListener('mousedown', manejarToqueGrafico);
      tooltipListenerAdded = true;
  }
}

function autoFocoCarbos() {
  const glucosaInput = document.getElementById('glucosa');
  if (glucosaInput.value.length >= 3) {
    document.getElementById('carbos').focus();
  }
}

function ciclarEjercicio(desdeHistorial) {
  estadoEjercicio = (estadoEjercicio + 1) % 3; 
  const btn = document.getElementById('btn-ejercicio'); 
  const input = document.getElementById('ejercicio');
  
  if (estadoEjercicio === 0) { 
      btn.innerText = "Tranquilo"; 
      btn.style.setProperty('background', '#4CAF50', 'important'); 
      btn.style.setProperty('color', '#FFFFFF', 'important'); 
      input.value = "1"; 
  } 
  else if (estadoEjercicio === 1) { 
      btn.innerText = "Un poco"; 
      btn.style.setProperty('background', '#FF9F0A', 'important'); 
      btn.style.setProperty('color', '#FFFFFF', 'important'); 
      input.value = "0.66"; 
  } 
  else { 
      btn.innerText = "Mucho"; 
      btn.style.setProperty('background', '#FF3B30', 'important'); 
      btn.style.setProperty('color', '#FFFFFF', 'important'); 
      input.value = "0.5"; 
  }
  dormirPolar();
  // El botón de actividad solo cambia la selección. El cálculo espera a "Calcular Dosis".
  // Desde el historial sí se recalcula, para restaurar la dosis de ese paso.
  if (desdeHistorial === true) {
    calcular(false);
    return;
  }
  const res = document.getElementById('resultado');
  if (res) res.style.display = 'none';
}

function navegarCalculos(dir) {
  let nP = calcPosicion + dir;
  if (nP >= 0 && nP < calcHistoria.length) { 
      calcPosicion = nP; 
      let est = calcHistoria[calcPosicion]; 
      document.getElementById('glucosa').value = est.glucosa; 
      document.getElementById('carbos').value = est.carbos; 
      document.getElementById('comida').value = est.comida; 
      document.getElementById('meta').value = est.meta; 
      if (document.getElementById('grasas-toggle')) { document.getElementById('grasas-toggle').checked = !!est.grasas; actualizarDesgloseCarbos(); }
      estadoEjercicio = est.estadoEjercicio - 1; 
      ciclarEjercicio(true); 
      if(est.tendencia) { setTendencia(est.tendencia, true); } else { setTendencia('estable', true); }
  }
}

function calcular(esNav = false) {
  const glucosaInput = document.getElementById('glucosa').value; 
  const carbosInput = document.getElementById('carbos').value;
  const lecturaGlucosa = leerEntradaNumerica(glucosaInput);
  const lecturaCarbos = leerEntradaNumerica(carbosInput);
  const glucosa = lecturaGlucosa.valor || 0; 
  const carbosBase = lecturaCarbos.valor || 0;
  const grasasToggle = document.getElementById('grasas-toggle');
  const conGrasas = !!(grasasToggle && grasasToggle.checked);
  const desgloseCarbos = calcularCarbosConGrasas(carbosBase, conGrasas, obtenerFactorGrasas());
  const carbos = desgloseCarbos.total; // carbos que entran a la dosis (base + % grasas)
  const comidaKey = document.getElementById('comida').value; 
  const metaRestar = parseFloat(document.getElementById('meta').value);
  const tendenciaVal = document.getElementById('tendencia') ? document.getElementById('tendencia').value : 'estable';

  const motivoCfg = motivoBloqueo(comidaKey);
  if (motivoCfg) {
    const intento = !esNav && (window.__polarCalculoBoton || glucosaInput !== '' || carbosInput !== '');
    if (intento) mostrarBloqueoCalculo(comidaKey, motivoCfg);
    else {
      const resOculto = document.getElementById('resultado');
      if (resOculto) resOculto.style.display = 'none';
    }
    actualizarAvisoCalculo();
    return;
  }

  if (glucosaInput === '' && carbosInput === '') {
      document.getElementById('resultado').style.display = 'none';
      return;
  }

  if (document.activeElement === document.getElementById('glucosa') && carbosInput === '' && comidaKey !== 'corroborar') {
      document.getElementById('resultado').style.display = 'none';
      return;
  }

  const intentoUsuario = !esNav && (window.__polarCalculoBoton || glucosaInput !== '' || carbosInput !== '');
  if (lecturaGlucosa.invalido || lecturaGlucosa.negativo || lecturaCarbos.invalido || lecturaCarbos.negativo) {
      const resInvalido = document.getElementById('resultado');
      if (resInvalido) resInvalido.style.display = 'none';
      if (intentoUsuario) {
        if (lecturaGlucosa.negativo) avisoCalculo('La glucosa no puede ser un número negativo. Revisa el valor.');
        else if (lecturaGlucosa.invalido) avisoCalculo('Escribe la glucosa con un número válido.');
        else if (lecturaCarbos.negativo) avisoCalculo('Los carbohidratos no pueden ser un número negativo. Revisa el valor.');
        else avisoCalculo('Escribe los carbohidratos con un número válido.');
      }
      return;
  }

  if (!esNav) { 
    const estA = { glucosa: glucosaInput, carbos: carbosInput, comida: comidaKey, meta: metaRestar, estadoEjercicio: estadoEjercicio, tendencia: tendenciaVal, grasas: conGrasas }; 
    calcHistoria = calcHistoria.slice(0, calcPosicion + 1); 
    calcHistoria.push(estA); 
    calcPosicion++; 
  }

  const inputRatio = document.getElementById(RATIO_INPUT_IDS[comidaKey] || ('cfg-r-' + comidaKey));
  const ratio = inputRatio ? parseFloat(inputRatio.value) : (config.ratios[comidaKey] || 0);
  const factorEj = parseFloat(document.getElementById('ejercicio').value); 
  const fc = obtenerFcComida(comidaKey);
  const resDiv = document.getElementById('resultado');

  // 1. CÁLCULO EXACTO SIN REDONDEAR PREMATURAMENTE
  let dosisComidaExacta = (ratio === 0) ? 0 : (carbos / ratio);
  let dosisCorreccionExacta = (glucosa > metaRestar) ? (glucosa - metaRestar) / fc : 0; 

  // Suma exacta antes de factores externos
  let dosisTotalExacta = (dosisComidaExacta + dosisCorreccionExacta) * factorEj;

  let ajusteTendencia = "";
  if (tendenciaVal === 'bajando') {
      dosisTotalExacta = dosisTotalExacta * 0.8; 
      ajusteTendencia = "<br><span style='color:#FF3B30; font-weight:900;'>↓ Reducido 20% por caída rápida</span>";
  } else if (tendenciaVal === 'subiendo') {
      dosisTotalExacta = dosisTotalExacta * 1.1; 
      ajusteTendencia = "<br><span style='color:#FF9F0A; font-weight:900;'>↑ Aumentado 10% por subida rápida</span>";
  }

  if (glucosa <= 70 && glucosa > 54) { 
      dosisTotalExacta -= 2; 
  }
  if (dosisTotalExacta < 0) dosisTotalExacta = 0; 

  // 2. APLICACIÓN DE LA REGLA DE REDONDEO:
  // Si da 8.5 en adelante -> 9. Si da 8.4 hacia abajo (ej. 8.1) -> 8
  let dosisFinal = usoRedondeoElite ? redondeoElite(dosisTotalExacta) : Math.round(dosisTotalExacta * 10) / 10;
  let dosisComida = usoRedondeoElite ? redondeoElite(dosisComidaExacta) : Math.round(dosisComidaExacta * 10) / 10;
  let dosisCorreccion = usoRedondeoElite ? redondeoElite(dosisCorreccionExacta) : Math.round(dosisCorreccionExacta * 10) / 10;

  const claveExtrema = [glucosa, carbos, dosisFinal, comidaKey].join('|');
  if (!esNav && !confirmarValoresExtremos(glucosa, carbos, dosisFinal, claveExtrema)) {
    resDiv.style.display = 'none';
    return;
  }

  let protocoloClinicoHTML = "";
  let colorNumeroGemas = "var(--turquoise-strong)";

  if (glucosa > 0 && glucosa < 70) {
    colorNumeroGemas = "#FF3B30";
    protocoloClinicoHTML = `
      <div class="protocolo-box protocolo-alerta">
        <strong>• La glucosa está baja.</strong><br>
        <strong>Toma algo dulce YA:</strong> Bebe medio vaso de jugo o agua con 3 cucharaditas de azúcar.<br>
        <strong>Modo estatua:</strong> Siéntate y descansa. Cero correr o jugar.<br>
        <strong>Espera y revisa:</strong> Quédate tranquilo 15 minutos y vuelve a medirte.
      </div>`;
  } 
  else {
    if (glucosa >= 70 && glucosa <= 130) {
      protocoloClinicoHTML = `<div class="protocolo-box protocolo-normal">Estás en los valores recomendados.</div>`;
    }
    else if (glucosa >= 140 && glucosa <= 180) {
      protocoloClinicoHTML = `<div class="protocolo-box protocolo-normal">Un poquito alta. Bebe un vaso de agua.</div>`;
    }
    else if (glucosa >= 181 && glucosa <= 249) {
      protocoloClinicoHTML = `<div class="protocolo-box protocolo-normal">Aplica tu corrección. Toma agua pura.</div>`;
    }
    else if (glucosa >= 250 && glucosa < 400) {
      protocoloClinicoHTML = `<div class="protocolo-box protocolo-normal"><strong>• Actividad:</strong> Cero ejercicio.<br><strong>• Hidratación:</strong> Bebe medio litro de agua.</div>`;
    }
    else if (glucosa >= 400) {
      colorNumeroGemas = "#FF3B30";
      protocoloClinicoHTML = `<div class="protocolo-box protocolo-alerta"><strong>⚠️ Cifra crítica.</strong> Verifica tu catéter.</div>`;
    }
  }

  ultimaDosisCalculada = {
    dosis: dosisFinal,
    glucosa: glucosa,
    carbos: carbos,
    tipoComida: comidaKey,
    carbosBase: conGrasas ? carbosBase : null,
    pctGrasas: conGrasas ? desgloseCarbos.pct : 0
  };

  resDiv.className = "result-box";
  resDiv.innerHTML = `
    <button type="button" class="btn-close-modal" onclick="document.getElementById('resultado').style.display='none'">×</button>
    <h2>Dosis</h2>
    <div class="result-number" style="color: ${colorNumeroGemas} !important;">${escapeHtml(dosisFinal)}<span class="dosis-unidad"> U</span></div>
    
    <button type="button" id="btn-guardar-dosis" class="btn-save" style="background: var(--turquoise-strong); color: #FFFFFF; margin-top: 0px; margin-bottom: 8px; font-size: 14px; padding: 10px; border-radius: 12px; box-shadow: 0 6px 20px rgba(8,131,135,0.2);">Guardar Dosis</button>
    
    <div class="result-details" style="margin-top: 0px;">
      ${conGrasas ? `<div class="desglose-grasas"><span>Carbos base <b>${escapeHtml(fmtG(carbosBase))} g</b></span><span>+${escapeHtml(fmtG(desgloseCarbos.pct))}% grasas <b>+${escapeHtml(fmtG(desgloseCarbos.extra))} g</b></span><span class="total">Total <b>${escapeHtml(fmtG(carbos))} g</b></span></div>` : ''}
      Por Comida: <strong>${escapeHtml(dosisComida)} U</strong> (${escapeHtml(fmtG(carbos))} g ÷ R${escapeHtml(ratio)})<br>
      Corrección: <strong>${escapeHtml(dosisCorreccion)} U</strong> (Ideal: ${escapeHtml(metaRestar)} | FC: ${escapeHtml(fc)})
      ${ajusteTendencia}
      ${protocoloClinicoHTML}
    </div>
    <p class="aviso-dosis">${AVISO_MEDICO}</p>
    `;

  const btnGuardarDosis = document.getElementById('btn-guardar-dosis');
  if (btnGuardarDosis) {
    btnGuardarDosis.addEventListener('click', function (ev) {
      if (!ultimaDosisCalculada) return;
      guardarDosisAplicada(
        ev,
        ultimaDosisCalculada.dosis,
        ultimaDosisCalculada.glucosa,
        ultimaDosisCalculada.carbos,
        ultimaDosisCalculada.tipoComida,
        ultimaDosisCalculada.carbosBase,
        ultimaDosisCalculada.pctGrasas
      );
    });
  }
    
  resDiv.style.display = "block"; 
  despertarPolar();
  if (!esNav) mostrarApoyoPolar();
}

function leerFavoritos() { return leerJsonUsuario('polar_favoritos', []); }
function guardarFavoritosLocal(v) { guardarJsonUsuario('polar_favoritos', v); }

function renderFavoritos() {
  const fila = document.getElementById('favoritos-fila');
  if (!fila) return;
  const lista = leerFavoritos();
  fila.replaceChildren();
  lista.forEach((fav) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fav-chip';
    btn.textContent = fav.nombre + ' · ' + fav.carbos + ' g';
    btn.addEventListener('click', function () { cargarFavorito(fav.id); });
    fila.appendChild(btn);
  });
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'fav-chip fav-chip-add';
  add.textContent = lista.length ? 'Guardar' : 'Guardar comida';
  add.addEventListener('click', guardarFavoritoActual);
  fila.appendChild(add);
}

function cargarFavorito(id) {
  const fav = leerFavoritos().find((f) => String(f.id) === String(id));
  const input = document.getElementById('carbos');
  if (!fav || !input) return;
  input.value = String(fav.carbos);
  if (typeof actualizarDesgloseCarbos === 'function') actualizarDesgloseCarbos();
  input.focus();
}

function guardarFavoritoActual() {
  const input = document.getElementById('carbos');
  const lectura = leerEntradaNumerica(input ? input.value : '');
  if (!lectura || lectura.vacio || lectura.invalido || lectura.negativo || !(lectura.valor > 0)) {
    alert('Escribe los carbohidratos de esta comida para guardarla.');
    return;
  }
  const nombre = (prompt('Nombre de esta comida:') || '').trim();
  if (!nombre) return;
  const lista = leerFavoritos();
  if (lista.length >= 12) {
    alert('Puedes guardar hasta 12 comidas favoritas.');
    return;
  }
  lista.push({ id: Date.now(), nombre: nombre.slice(0, 40), carbos: lectura.valor });
  guardarFavoritosLocal(lista);
  renderFavoritos();
  sincronizarFavoritosNube();
}

function renderUltimaDosis() {
  const el = document.getElementById('ultima-dosis');
  if (!el) return;
  const historial = leerHistorial();
  if (!historial.length) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  const ultimo = historial[historial.length - 1];
  const cuando = ultimo.fecha || '';
  const dosis = ultimo.dosis;
  el.hidden = false;
  el.textContent = 'Última dosis guardada: ' + dosis + ' U · ' + cuando;
}

function avisarCitaHoy(cita) {
  try {
    if (!('Notification' in window) || typeof Notification === 'undefined') return;
    const pedir = Notification.permission !== 'granted' && typeof Notification.requestPermission === 'function'
      ? Notification.requestPermission()
      : Promise.resolve(Notification.permission);
    Promise.resolve(pedir).then(function (permiso) {
      if (permiso !== 'granted' && Notification.permission !== 'granted') return;
      if (!navigator.serviceWorker || !navigator.serviceWorker.ready) return;
      return navigator.serviceWorker.ready.then(function (registration) {
        if (!registration || typeof registration.showNotification !== 'function') return;
        return registration.showNotification('Cita hoy', {
          body: 'Hoy tienes cita con ' + (cita.specialist || cita.especialista) + ' a las ' + cita.hora + '.',
          icon: 'polar-logo.png',
          vibrate: [200, 100, 200, 100, 200]
        });
      });
    }).catch(function () {});
  } catch (e) {}
}

async function sincronizarCitasNube() {
  const uid = localStorage.getItem('polar_user_id');
  if (!uid || !polarDb || !polarDb.auth) return false;
  try {
    const { error } = await polarDb.auth.updateUser({ data: { citas_polar: leerCitas() } });
    return !error;
  } catch (e) {
    return false;
  }
}

async function sincronizarFavoritosNube() {
  const uid = localStorage.getItem('polar_user_id');
  if (!uid || !polarDb || !polarDb.auth) return false;
  try {
    const { error } = await polarDb.auth.updateUser({ data: { favoritos_polar: leerFavoritos() } });
    return !error;
  } catch (e) {
    return false;
  }
}

function fusionarPorId(locales, remotos) {
  const mapa = new Map();
  (Array.isArray(remotos) ? remotos : []).forEach((item) => {
    if (item && item.id != null) mapa.set(String(item.id), item);
  });
  (Array.isArray(locales) ? locales : []).forEach((item) => {
    if (item && item.id != null && !mapa.has(String(item.id))) mapa.set(String(item.id), item);
  });
  return Array.from(mapa.values());
}

async function sincronizarExtrasNube(user) {
  const meta = (user && user.user_metadata) || {};
  const citasLocal = leerCitas();
  const favLocal = leerFavoritos();
  const citas = fusionarPorId(citasLocal, meta.citas_polar);
  const favs = fusionarPorId(favLocal, meta.favoritos_polar);
  guardarCitas(citas);
  guardarFavoritosLocal(favs);
  renderCitas();
  renderFavoritos();
  if (citasLocal.length || (Array.isArray(meta.citas_polar) && meta.citas_polar.length)) await sincronizarCitasNube();
  if (favLocal.length || (Array.isArray(meta.favoritos_polar) && meta.favoritos_polar.length)) await sincronizarFavoritosNube();
}

async function borrarCuentaPolar() {
  const aviso = 'Esto borra tu cuenta de Polar y tus datos: historial, configuración, citas y favoritos. No se puede deshacer.';
  if (!confirm(aviso)) return;
  const clave = prompt('Para confirmar, escribe la contraseña de tu cuenta:');
  if (clave === null) return;
  const texto = String(clave).trim();
  const email = localStorage.getItem('polar_rol');
  const uid = localStorage.getItem('polar_user_id');
  if (!email || !texto || !polarDb || !uid) {
    alert('No se pudo verificar la contraseña. No se borró nada.');
    return;
  }
  const { error: errorClave } = await polarDb.auth.signInWithPassword({ email: email, password: texto });
  if (errorClave) {
    alert('La contraseña no coincide. No se borró nada.');
    return;
  }
  try {
    if (!polarDb.functions || typeof polarDb.functions.invoke !== 'function') {
      alert('El borrado de cuenta todavía no está disponible en el servidor. No se borró nada.');
      return;
    }
    const { data, error } = await polarDb.functions.invoke('delete-account', { body: { confirm: true } });
    if (error || (data && data.error)) {
      alert('No se pudo borrar la cuenta en el servidor. Tus datos siguen guardados.');
      return;
    }
  } catch (e) {
    alert('No se pudo borrar la cuenta en el servidor. Tus datos siguen guardados.');
    return;
  }
  try { await polarDb.auth.signOut(); } catch (e) {}
  borrarDatosLocalesDe(uid);
  verificarSesion();
  alert('Tu cuenta se borró.');
}

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !window.POLAR_NO_SW) { 
  window.addEventListener('load', () => { 
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(e => console.log('Error SW:', e)); 
  }); 
}

let startX = 0;
const panelMenu = document.getElementById('panel-menu');

panelMenu.addEventListener('touchstart', e => startX = e.touches[0].clientX);
panelMenu.addEventListener('touchmove', e => {
  if (startX - e.touches[0].clientX > 50) { 
    if (panelMenu.classList.contains('open')) toggleMenuPanel();
  }
});

panelMenu.addEventListener('mousedown', e => startX = e.clientX);
panelMenu.addEventListener('mousemove', e => {
  if (e.buttons === 1 && startX - e.clientX > 50) {
    if (panelMenu.classList.contains('open')) toggleMenuPanel();
  }
});

[
  ['login-user', 'validarAcceso'],
  ['login-pass', 'validarAcceso'],
  ['signup-email', 'crearCuenta'],
  ['signup-pass', 'crearCuenta'],
  ['signup-pass2', 'crearCuenta'],
  ['reset-email', 'enviarRecuperacion'],
  ['new-pass', 'guardarNuevaContrasena'],
  ['new-pass2', 'guardarNuevaContrasena']
].forEach(([id, fn]) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('keydown', (e) => { if (e.key === 'Enter') window[fn](); });
});
