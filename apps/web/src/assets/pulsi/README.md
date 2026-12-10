# Pulsi

Recursos aportados y autorizados por el usuario para esta integración.

- `pulsi-wave.gif`: original `codex-clipboard-2b6658e1-2551-416f-9344-c26f63250b67.gif`, saludo con el ala para apertura del chat.
- `pulsi-welcome.gif`: original `Gemini_Generated_Gif_qnps2cqnps2cqnps.gif`, bienvenida tras login exitoso.
- `*-still.png`: último fotograma de cada GIF, extraído sin redibujar la mascota.

Ambos originales conservan sus bytes: 640×360, 30 fotogramas, 3000 ms. El componente detiene el bucle cambiando a la imagen estática a los 3 segundos de carga y no solicita el GIF con movimiento reducido. No se precargan imágenes mientras no haya saludo.

El chat muestra el centro del recurso en un cuadro de 72×72 px mediante `object-fit: cover`. La bienvenida conserva el formato 16:9 completo. No se incorporó el documento ajeno incluido en la carpeta de origen.
