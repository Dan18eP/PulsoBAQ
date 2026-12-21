# Clips de simulación para Vigías

Los tres clips son **simulaciones sintéticas** con rótulo visible en todos los fotogramas. Los fondos se crearon con ImageGen para una calle caribeña ficticia. OpenCV añade movimiento ilustrativo a la superficie del agua. Los clips no contienen grabaciones de campo, personas identificables, ubicación real, audio ni datos de sensores.

| Archivo | Escenario esperado |
| --- | --- |
| `dry.mp4` | Calle seca, cámara 01. Control negativo para el detector de inundación. |
| `flash_flood_angle_1.mp4` | Arroyo súbito en la misma calle desde la cámara 01. |
| `flash_flood_angle_2.mp4` | El mismo escenario desde la cámara 02. Puede asociarse a otro dispositivo de prueba para el ensayo de corroboración. |

Usar estos archivos como fuente MP4 local del worker Edge en el entorno de demo. El resultado esperado sirve como referencia para QA. La validación del generador cubre la decodificación, el formato y el movimiento sintético. La inferencia de QVAC se verifica aparte.

## Regenerar o validar sin conexión

Desde `apps/vision/demo/`, con Python y OpenCV con soporte MP4 instalados:

```powershell
python generate_fixtures.py
python generate_fixtures.py --validate-only
```

El generador usa solo el tríptico `synthetic_keyframes.jpg` incluido. Produce MP4 MPEG-4 Part 2 (`mp4v`) para OpenCV, de 480 × 480, 12 fps y 8 segundos. Para una vista web directa, usar el reproductor de demo con un códec compatible con el navegador.
