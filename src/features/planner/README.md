# Planes de examen

Los planes contienen temas ordenados, disponibilidad y objetivos por fecha, sin horas de inicio. El día del examen se excluye. El reparto usa incrementos de diez minutos y respeta tanto el límite elegido para cada plan como las cinco horas diarias conjuntas. La vista previa se vuelve a calcular al guardar para evitar reservar dos veces la misma capacidad.

`planner.engine.ts` contiene los cálculos puros. `planner.storage.ts` guarda planes y registros de Focus en `studonium.planner.v1`. La lectura valida los datos y bloquea escrituras si no puede recuperarlos. Reorganizar conserva los créditos anteriores y sustituye los objetivos pendientes desde hoy; los días anteriores quedan archivados.

Cada registro de Focus conserva tiempo efectivo y tiempo aplicado al plan por fecha local. Solo se acredita el objetivo pendiente del día; el exceso queda como estudio extra. Los temas avanzan según el crédito acumulado. Las pausas no suman. El progreso parcial se guarda cada segundo, al pausar y en `pagehide`; no se resta al reiniciar. Recargar detiene el temporizador, pero conserva el progreso ya guardado.

El perfil suma registros parciales y completos, y usa los identificadores para no volver a sumar una sesión completada de `studonium.study-activity.v1`. Ese historial sigue controlando el número de sesiones completadas y las publicaciones voluntarias. Un error de almacenamiento pausa Focus y ofrece reintentar el guardado.

Pruebas del motor, con Node 22.6 o posterior:

```sh
node --experimental-strip-types tests/planner.test.mjs
```
