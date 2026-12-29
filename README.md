# Polar

Polar es una calculadora de carbohidratos e insulina. Es una aplicación web instalable (PWA) para el cálculo y el registro del día a día.

El sitio público permite usar la aplicación. El código, el diseño, el nombre «Polar» y los recursos pertenecen a su autor.

## Actualizaciones

Cuando hay una versión nueva publicada, Polar muestra un aviso dentro de la app: «Hay una nueva actualización de Polar», con el botón Actualizar. La app no se recarga sola, para no perder un cálculo a medias. El toque en Actualizar carga la versión nueva y conserva la sesión, la configuración y el historial.

Al abrir la app, al volver a primer plano y cada cierto tiempo, Polar pide solo las cabeceras de `index.html`, `app.js`, `styles.css`, `sw.js`, `polar-update.js` y `manifest.json`. Si esa huella es distinta de la que el usuario aceptó, aparece el aviso. No hace falta un paso manual al publicar. La copia en uso sigue en el caché hasta que toca Actualizar, así no se mezclan archivos viejos y nuevos. Sin conexión no se muestra el aviso y la app abre con lo ya guardado.

Si cambias la lista del service worker, conviene subir `CACHE_NAME` en `sw.js` (ahora `polar-elite-cache-v25`). El aviso igual aparece si cambian los archivos publicados.

Los pasos de servidor para borrar la cuenta están en `supabase/PUBLICAR.txt`.

## Licencia

Copyright (c) 2026 Deivis Cortez. Todos los derechos reservados.

Polar es software propietario de Deivis Cortez (Necio). No se permite copiar, modificar, distribuir ni reutilizar el código, el diseño, el nombre «Polar» ni los recursos sin autorización escrita. El repositorio público y el sitio sirven únicamente para usar la aplicación.

El texto completo está en [LICENSE](LICENSE).
