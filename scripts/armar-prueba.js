#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const raiz = path.join(__dirname, '..');
const dest = process.argv[2] || '/tmp/polar-prueba';
const zip = process.argv[3] || '/opt/cursor/artifacts/polar-prueba.zip';

function copiar(src, out) {
  fs.mkdirSync(out, { recursive: true });
  for (const nombre of fs.readdirSync(src)) {
    if (['.git', 'node_modules', 'scripts', 'supabase'].includes(nombre)) continue;
    const a = path.join(src, nombre);
    const b = path.join(out, nombre);
    if (fs.statSync(a).isDirectory()) copiar(a, b);
    else fs.copyFileSync(a, b);
  }
}

fs.rmSync(dest, { recursive: true, force: true });
copiar(raiz, dest);
fs.copyFileSync(path.join(__dirname, 'prueba', 'polar-mock.js'), path.join(dest, 'polar-mock.js'));
fs.copyFileSync(path.join(__dirname, 'prueba', 'estilos-prueba.css'), path.join(dest, 'estilos-prueba.css'));

let html = fs.readFileSync(path.join(dest, 'index.html'), 'utf8');
html = html.replace('<script src="supabase.js"></script>', '<script src="supabase.js"></script>\n  <script src="polar-mock.js"></script>');
html = html.replace('</head>', '  <link rel="stylesheet" href="estilos-prueba.css">\n</head>');
html = html.replace('<title>App Polar</title>', '<title>Polar · versión de prueba</title>');
html = html.replace('<h2>Polar</h2>', '<h2>Polar</h2>\n    <p class="aviso-medico">Versión de prueba. No entra a la cuenta real.</p>');
fs.writeFileSync(path.join(dest, 'index.html'), html);

let sw = fs.readFileSync(path.join(dest, 'sw.js'), 'utf8');
sw = sw.replace("'./polar-update.js?v=24',", "'./polar-update.js?v=24',\n  './polar-mock.js',\n  './estilos-prueba.css',");
fs.writeFileSync(path.join(dest, 'sw.js'), sw);

fs.writeFileSync(path.join(dest, 'LEEME-PRUEBA.txt'), [
  'Polar · versión de prueba',
  '',
  'Esta copia no se conecta al proyecto real de Supabase.',
  'Abre index.html por HTTP local o súbela a un hosting de prueba.',
  'Cuenta de ejemplo: prueba@polar.test',
  'Contraseña: prueba1234',
  '',
  'Para ver el aviso de actualización, entra y toca «Simular nueva versión».',
  'Después toca Actualizar. El aviso debe desaparecer.',
  ''
].join('\n'));

fs.mkdirSync(path.dirname(zip), { recursive: true });
try { fs.unlinkSync(zip); } catch (e) {}
execSync('cd ' + JSON.stringify(dest) + ' && zip -qr ' + JSON.stringify(zip) + ' .');
console.log(zip);
