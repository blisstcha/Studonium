# Planes de examen

Los planes contienen temas ordenados, días habituales y objetivos por fecha, sin horas de inicio. El día del examen se excluye. El reparto calcula el máximo diario necesario, usa incrementos de diez minutos y respeta las cinco horas diarias conjuntas entre planes activos. Crear, editar y reorganizar generan una vista previa; confirmar comprueba que los datos siguen siendo los mismos antes de guardar.

`planner.engine.ts` contiene los cálculos puros. `planner.storage.ts` guarda planes y registros de Focus en `studonium.planner.v1`. Cada plan apunta a un examen de `studonium.calendar.v1` mediante `calendarEventId`; el examen guarda `planId`. Su nombre, asignatura, fecha y color se mantienen juntos, conservando el horario y el recordatorio del examen. Los planes antiguos reciben referencias estables sin fusionar registros por nombre. Los cambios de dos claves se comprueban y, si un guardado falla, se intenta restaurar únicamente los valores que la operación todavía controla.

Cada registro de Focus conserva el tiempo efectivo en la fecha local en la que se estudió. En `daily`, el exceso sobre el objetivo de hoy se registra sin adelantar otros días. En `advance`, el crédito adicional cubre otros objetivos del plan mediante `allocations`, sin cambiar la fecha real del estudio ni superar el total previsto. `credited` consulta el crédito por fecha real; `dayAppliedCredit` consulta el aplicado a una fecha objetivo. Inicio descuenta los adelantos de otras fechas al calcular el objetivo diario automático.

Focus también permite elegir un examen o tarea de Agenda sin plan; los eventos no son destinos de estudio. `studyTarget` conserva en el registro la identidad y los datos del destino, aunque después se borre o cambie su enlace con un plan. Estudiar una tarea no la marca automáticamente como completada. El apartado Exámenes del perfil suma el tiempo efectivo por identificador de examen, incluido el exceso que no avance un plan. `studonium.exam-records.v1` guarda únicamente las notas enteras del 1 al 1000 y los datos históricos de los exámenes, sin copiar sus totales de tiempo. Borrar un examen conserva su historial mediante el mismo guardado con comprobación y recuperación ante fallos. Las sesiones antiguas de planes conservados reciben su destino al migrar; las sesiones libres antiguas no se atribuyen a ningún examen por suposición.

Editar y reorganizar conservan los registros originales. `topicBaseline` mantiene el progreso por identificador de tema al reordenar; no se pueden borrar temas con crédito ni reducir su duración por debajo de lo completado. `scheduleRevision` separa las asignaciones nuevas de las anteriores, y `creditBaseMs` conserva el estudio ya incluido en el reparto actual. La vista previa de cambios muestra solo el tiempo pendiente; los objetivos históricos quedan identificados. Archivar un plan conserva su examen y su historial y lo excluye de la carga activa.

Las pausas no suman. El progreso parcial se guarda cada segundo, al pausar y en `pagehide`; no se resta al reiniciar. Recargar detiene el temporizador, pero conserva el progreso ya guardado. Cambiar el planeta equipado modifica la selección del inventario y no crea ni reinicia sesiones.

El perfil suma registros parciales y completos, y usa los identificadores para no volver a sumar una sesión completada de `studonium.study-activity.v1`. Ese historial sigue controlando el número de sesiones completadas y las publicaciones voluntarias. Un error de almacenamiento pausa Focus y ofrece reintentar el guardado.

Pruebas del motor, con Node 22.6 o posterior:

```sh
node --experimental-strip-types tests/planner.test.mjs
```

Suite completa verificada con Node 24, incluyendo conflictos, vínculos, conservación del progreso y fallos de guardado:

```sh
node --experimental-strip-types --test --test-isolation=none tests/*.test.mjs
```
