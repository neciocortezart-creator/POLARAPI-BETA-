/*
 * Backend de prueba. Solo se carga en la versión de prueba.
 * No habla con el proyecto de producción.
 */
(function () {
  window.POLAR_PRUEBA = true;
  const CLAVE = 'polar_prueba_db';
  const SESION = 'polar_prueba_sesion';
  const VERSION_SIM = 'polar_prueba_version_publicada';

  const sampleConfig = {
    peso: 32,
    toujeo: 8,
    fc: { desayuno: 50, mam: 50, almuerzo: 50, mpm: 50, cena: 50, corroborar: 50 },
    telEmergencia: '131',
    contactoNombre: 'Contacto de prueba',
    contactoTelefono: '555000',
    avatar: 0,
    tema: 'elite',
    ratios: { desayuno: 10, mam: 12, almuerzo: 10, mpm: 15, cena: 12, corroborar: 0 },
    metas: { antes: 100, correccion: 150 },
    factorGrasas: 30,
    setupCompleto: true,
    aceptoAviso: true
  };

  function ahoraMenos(horas) {
    return new Date(Date.now() - horas * 3600 * 1000).toISOString();
  }

  function dbInicial() {
    return {
      users: [{
        id: 'prueba-user-1',
        email: 'prueba@polar.test',
        password: 'prueba1234',
        user_metadata: {
          nombre_lider: 'Paciente Prueba',
          config_elite: sampleConfig,
          favoritos_polar: [
            { id: 101, nombre: 'Pan', carbos: 30 },
            { id: 102, nombre: 'Yogur', carbos: 18 }
          ],
          citas_polar: [
            { id: 201, fecha: '2026-12-30', hora: '10:00', specialist: 'Control de prueba' }
          ]
        }
      }],
      historial: [
        { id: 1, paciente_id: 'prueba-user-1', glucosa: 92, carbos: 30, dosis: 3, tipo_comida: 'desayuno', created_at: ahoraMenos(50) },
        { id: 2, paciente_id: 'prueba-user-1', glucosa: 168, carbos: 45, dosis: 5, tipo_comida: 'almuerzo', created_at: ahoraMenos(46) },
        { id: 3, paciente_id: 'prueba-user-1', glucosa: 64, carbos: 20, dosis: 1, tipo_comida: 'cena', created_at: ahoraMenos(30) },
        { id: 4, paciente_id: 'prueba-user-1', glucosa: 110, carbos: 28, dosis: 3.5, tipo_comida: 'once', created_at: ahoraMenos(8) },
        { id: 5, paciente_id: 'prueba-user-1', glucosa: 188, carbos: 40, dosis: 6, tipo_comida: 'almuerzo', created_at: ahoraMenos(2) }
      ]
    };
  }

  function leerDb() {
    try {
      const raw = localStorage.getItem(CLAVE);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    const db = dbInicial();
    localStorage.setItem(CLAVE, JSON.stringify(db));
    return db;
  }
  function guardarDb(db) { localStorage.setItem(CLAVE, JSON.stringify(db)); }

  function sesionActual() {
    try { return JSON.parse(localStorage.getItem(SESION) || 'null'); } catch (e) { return null; }
  }
  function guardarSesion(user) {
    if (!user) localStorage.removeItem(SESION);
    else localStorage.setItem(SESION, JSON.stringify({ user: user }));
  }

  function usuarioPublico(u) {
    if (!u) return null;
    return { id: u.id, email: u.email, user_metadata: u.user_metadata || {} };
  }

  const listeners = [];

  function crearConsulta(tabla) {
    const estado = { tabla: tabla, filtros: [], orden: null, borrar: false, insertar: null };
    const api = {
      select: function () { return api; },
      insert: function (rows) { estado.insertar = rows; return Promise.resolve(ejecutar(estado)); },
      delete: function () { estado.borrar = true; return api; },
      eq: function (campo, valor) { estado.filtros.push([campo, valor, 'eq']); return api; },
      lt: function (campo, valor) { estado.filtros.push([campo, valor, 'lt']); return api; },
      in: function () { return api; },
      order: function (campo, opts) { estado.orden = { campo: campo, asc: !opts || opts.ascending !== false }; return api; },
      then: function (ok, fail) { return Promise.resolve(ejecutar(estado)).then(ok, fail); }
    };
    return api;
  }

  function pasa(row, filtros) {
    return filtros.every(function (f) {
      if (f[2] === 'eq') return String(row[f[0]]) === String(f[1]);
      if (f[2] === 'lt') return String(row[f[0]]) < String(f[1]);
      return true;
    });
  }

  function ejecutar(estado) {
    const db = leerDb();
    if (estado.tabla !== 'historial_polar') return { data: [], error: null };
    if (estado.insertar) {
      const rows = Array.isArray(estado.insertar) ? estado.insertar : [estado.insertar];
      rows.forEach(function (r) {
        db.historial.push({
          id: Date.now() + Math.random(),
          paciente_id: r.paciente_id,
          glucosa: r.glucosa,
          carbos: r.carbos,
          dosis: r.dosis,
          tipo_comida: r.tipo_comida,
          created_at: r.created_at || new Date().toISOString()
        });
      });
      guardarDb(db);
      return { data: rows, error: null };
    }
    let rows = db.historial.filter(function (r) { return pasa(r, estado.filtros); });
    if (estado.borrar) {
      db.historial = db.historial.filter(function (r) { return !pasa(r, estado.filtros); });
      guardarDb(db);
      return { data: null, error: null };
    }
    if (estado.orden) {
      rows = rows.slice().sort(function (a, b) {
        const av = a[estado.orden.campo];
        const bv = b[estado.orden.campo];
        return estado.orden.asc ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
      });
    }
    return { data: rows, error: null };
  }

  const mock = {
    auth: {
      getSession: async function () {
        const s = sesionActual();
        return { data: { session: s }, error: null };
      },
      onAuthStateChange: function (fn) {
        listeners.push(fn);
        return { data: { subscription: { unsubscribe: function () {} } } };
      },
      signInWithPassword: async function (cred) {
        const db = leerDb();
        const u = db.users.find(function (x) { return x.email === cred.email && x.password === cred.password; });
        if (!u) return { data: { user: null, session: null }, error: { message: 'invalid login credentials' } };
        const user = usuarioPublico(u);
        guardarSesion(user);
        return { data: { user: user, session: { user: user } }, error: null };
      },
      signUp: async function (cred) {
        const db = leerDb();
        if (db.users.some(function (x) { return x.email === cred.email; })) {
          return { data: { user: null }, error: { message: 'already registered' } };
        }
        const u = { id: 'prueba-' + Date.now(), email: cred.email, password: cred.password, user_metadata: {} };
        db.users.push(u);
        guardarDb(db);
        const user = usuarioPublico(u);
        guardarSesion(user);
        return { data: { user: user, session: { user: user } }, error: null };
      },
      signOut: async function () {
        guardarSesion(null);
        return { error: null };
      },
      updateUser: async function (attrs) {
        const s = sesionActual();
        if (!s || !s.user) return { data: { user: null }, error: { message: 'no session' } };
        const db = leerDb();
        const u = db.users.find(function (x) { return x.id === s.user.id; });
        if (!u) return { data: { user: null }, error: { message: 'no user' } };
        if (attrs.password) u.password = attrs.password;
        if (attrs.data) u.user_metadata = Object.assign({}, u.user_metadata || {}, attrs.data);
        guardarDb(db);
        const user = usuarioPublico(u);
        guardarSesion(user);
        return { data: { user: user }, error: null };
      },
      resetPasswordForEmail: async function () { return { data: {}, error: null }; }
    },
    from: function (tabla) { return crearConsulta(tabla); },
    channel: function () {
      return { on: function () { return this; }, subscribe: function () { return this; } };
    },
    removeAllChannels: function () {},
    functions: {
      invoke: async function (nombre) {
        if (nombre !== 'delete-account') return { data: null, error: { message: 'missing' } };
        const s = sesionActual();
        if (!s || !s.user) return { data: null, error: { message: 'auth' } };
        const db = leerDb();
        db.historial = db.historial.filter(function (r) { return r.paciente_id !== s.user.id; });
        db.users = db.users.filter(function (u) { return u.id !== s.user.id; });
        guardarDb(db);
        guardarSesion(null);
        return { data: { ok: true }, error: null };
      }
    }
  };

  window.supabase = { createClient: function () { return mock; } };

  window.polarPruebaVersionPublicada = function () {
    try { return localStorage.getItem(VERSION_SIM) || ''; } catch (e) { return ''; }
  };
  window.polarPruebaAplicarVersion = function () {
    try {
      const v = localStorage.getItem(VERSION_SIM);
      if (v) localStorage.setItem('polar_version_aceptada', v);
    } catch (e) {}
  };
  window.polarPruebaSimularRelease = function () {
    localStorage.setItem(VERSION_SIM, 'polar-prueba-nueva');
    if (window.polarBuscarActualizacion) window.polarBuscarActualizacion();
  };

  function pintarCinta() {
    if (document.getElementById('polar-cinta-prueba')) return;
    const cinta = document.createElement('div');
    cinta.id = 'polar-cinta-prueba';
    cinta.innerHTML = '<strong>Versión de prueba</strong> · no usa la cuenta real · entra con prueba@polar.test / prueba1234 <button type="button" id="polar-simular-release">Simular nueva versión</button>';
    document.body.appendChild(cinta);
    const btn = document.getElementById('polar-simular-release');
    if (btn) btn.addEventListener('click', function () { window.polarPruebaSimularRelease(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pintarCinta);
  else pintarCinta();
})();
