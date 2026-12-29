# Polar

Polar es una calculadora de carbohidratos e insulina. Es una aplicación web instalable (PWA) para el cálculo y el registro del día a día.

El sitio público permite usar la aplicación. El código, el diseño, el nombre «Polar» y los recursos pertenecen a su autor.

## Actualizaciones

Cuando hay una versión nueva publicada, Polar muestra un aviso dentro de la app: «Hay una nueva actualización de Polar», con el botón Actualizar. La app no se recarga sola, para no perder un cálculo a medias. El toque en Actualizar carga la versión nueva y conserva la sesión, la configuración y el historial.

La detección no pide un número de versión a mano. Al abrir la app, al volver a primer plano y cada cierto tiempo, Polar compara los archivos publicados (`index.html`, `app.js`, `styles.css`, `sw.js`, `polar-update.js` y `manifest.json`) con los que está usando. Si cambian, aparece el aviso. Sin conexión no se muestra.

Si cambias la lista de archivos del service worker, conviene subir `CACHE_NAME` en `sw.js` (ahora `polar-elite-cache-v23`) y el `?v=` de `index.html`, para vaciar cachés viejas. Eso no hace falta para que el aviso detecte el cambio.

## Licencia

Copyright (c) 2026 Deivis Cortez. Todos los derechos reservados.

Polar es software propietario de Deivis Cortez (Necio). No se permite copiar, modificar, distribuir ni reutilizar el código, el diseño, el nombre «Polar» ni los recursos sin autorización escrita. El repositorio público y el sitio sirven únicamente para usar la aplicación.

El texto completo está en [LICENSE](LICENSE).
