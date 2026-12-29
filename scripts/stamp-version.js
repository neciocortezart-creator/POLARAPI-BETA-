#!/usr/bin/env node
/*
 * Actualiza polar-version.json con una huella de los archivos de la app.
 * Así cada publicación distinta cambia el id sin inventar un número a mano.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const archivos = ['index.html', 'app.js', 'styles.css', 'sw.js', 'polar-update.js', 'manifest.json'];
const hash = crypto.createHash('sha256');
for (const nombre of archivos) {
  hash.update(nombre);
  hash.update(fs.readFileSync(path.join(raiz, nombre)));
}
const id = 'polar-' + hash.digest('hex').slice(0, 16);
fs.writeFileSync(path.join(raiz, 'polar-version.json'), JSON.stringify({ id: id }, null, 2) + '\n');
console.log(id);
