# Polar

Polar es una calculadora de carbohidratos e insulina. Es una aplicación web instalable (PWA) para el cálculo y el registro del día a día.

El sitio público permite usar la aplicación. El código, el diseño, el nombre «Polar» y los recursos pertenecen a su autor.

## Actualizaciones

Cuando hay una versión nueva publicada, Polar muestra un aviso dentro de la app: «Hay una nueva actualización de Polar», con el botón Actualizar. La app no se recarga sola, para no perder un cálculo a medias. El toque en Actualizar carga la versión nueva y conserva la sesión, la configuración y el historial.

Al abrir la app, al volver a primer plano y cada cierto tiempo, Polar consulta solo `polar-version.json`. Si ese id es distinto del que el usuario aceptó, aparece el aviso. La copia en uso sigue en el caché hasta que toca Actualizar, así no se mezclan archivos viejos y nuevos. Sin conexión no se muestra el aviso y la app abre con lo ya guardado.

Antes de publicar, ejecuta `node scripts/stamp-version.js` para que `polar-version.json` cambie con los archivos. Si no se ejecuta y los archivos sí cambian, el aviso puede no aparecer. Si cambias la lista del service worker, sube también `CACHE_NAME` en `sw.js` (ahora `polar-elite-cache-v24`).

Los pasos de servidor para borrar la cuenta están en `supabase/PUBLICAR.txt`.

## Licencia

Copyright (c) 2026 Deivis Cortez. Todos los derechos reservados.

Polar es software propietario de Deivis Cortez (Necio). No se permite copiar, modificar, distribuir ni reutilizar el código, el diseño, el nombre «Polar» ni los recursos sin autorización escrita. El repositorio público y el sitio sirven únicamente para usar la aplicación.

El texto completo está en [LICENSE](LICENSE).
