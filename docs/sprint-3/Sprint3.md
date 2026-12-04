# Sprint 3: demo y mejoras

[← Volver al índice de documentación](../README.md)

## Objetivo del sprint

El usuario puede planear una cocina completa: ve las medidas y el costo de lo que arma, trabaja sobre un piso con la forma real del cuarto y acomoda los módulos con ayudas que evitan posiciones inválidas.

## Resultado

| Historia | Issue | Pull request | Estado |
|---|---|---|---|
| Ver el ancho total de los módulos conectados | #5 | #21 | Completada |
| Visualización del precio total de los módulos | #13 | #22 | Completada |
| Mejora de GUI general | #14 | #23 | Completada |
| Plantillas de piso y paredes opcionales | #20 | #25 | Completada |
| Mejorar el arrastre, posicionamiento y snapping de los módulos | #26 | #27 | Completada |
| Iluminación, sombras y modo de calidad | #30 | #31 | Completada |
| Pantalla de carga | #24 | #32 | Completada |

Además del alcance comprometido, el sprint incluyó:

- **Esquinero rehecho** en Blender: 95 × 95 cm, con sus anclajes en las caras del lado de la puerta.
- **Alacena corregida:** sus anclajes laterales quedaron a 30 cm de la espalda, como el resto de los módulos; antes se desfasaba 1 cm junto a módulos de piso.

## Funcionalidades nuevas

### Cotas de ancho

- **Cota de pared (blanca):** mide cada tramo recto de módulos unidos. Si la fila da vuelta con el esquinero, hay una cota por pared y cada una llega hasta la esquina exterior. El esquinero cuenta completo (95 cm) en las dos paredes.
- **Cota individual (naranja):** mide solo el módulo seleccionado.
- Las cotas van al frente de los módulos, como en un plano, con la medida en centímetros.
- Los módulos se miden entre sus anclajes laterales: las jaladeras y puertas que sobresalen no cuentan.

### Presupuesto

- Un panel plegable muestra cuántos módulos hay de cada tipo, el subtotal de cada tipo y el total en pesos.
- Se actualiza solo al agregar o eliminar módulos.
- Los precios están en el catálogo (`catalogo.js`). **Los precios actuales son de ejemplo** y deben reemplazarse por los del negocio.

### Interfaz

- Todos los estilos se movieron a `css/estilos.css`. El HTML ya no tiene estilos escritos en línea.
- Se adoptó **Bootstrap 5.3** con tema oscuro: tarjetas para los paneles, lista para el catálogo e interruptores y campos agrupados para el piso.
- Los mensajes temporales (por ejemplo, "no hay espacio libre") se muestran en un **toast** que desaparece solo, en lugar de `alert()`, que bloqueaba la página.

### Plantillas de piso y paredes

- El piso puede ser un **rectángulo**, una **L** o una **U**. Se configura con ancho, fondo y, en la L y la U, el ancho del brazo.
- Si las medidas no tienen sentido (por ejemplo, un brazo más ancho que el piso), el piso no cambia y se avisa al usuario.
- Las **paredes** son opcionales y tienen altura configurable.
- Las paredes solo se ven **por dentro**: la que queda entre la cámara y la cocina desaparece sola, así que siempre se puede ver y manipular todo.

### Arrastre, posicionamiento y snapping

- **Los módulos ya no pueden salir del piso.** Al arrastrar contra una pared, el módulo topa y se desliza a lo largo de ella; tampoco se puede girar si una esquina saldría.
- **Módulos encimados en rojo.** Si dos módulos se enciman, los dos se marcan en rojo y el aviso indica cuántos hay. El rojo significa "posición no válida": fuera del piso o encimado.
- **Silueta verde:** mientras se arrastra o se gira un módulo, una caja verde muestra dónde quedará (y con qué giro) si se suelta en ese momento.
- **Snap a las paredes:** la espalda de un módulo se pega a la pared si está a menos de 15 cm y casi derecha (±30°). En un rincón también se pega el costado, así que el esquinero entra justo en la esquina. Funciona aunque las paredes estén ocultas: el borde del piso cuenta como pared. Si hay un módulo vecino con el cual unirse, gana el vecino.
- **Guías de alineación**, como en Google Docs: si un borde o el centro del módulo queda a menos de 5 cm del borde o centro de otro, se "imanta" a esa línea y aparece una guía magenta. El módulo se suelta de la línea al seguir moviendo el mouse. Si hay silueta verde, las guías se ocultan para no saturar la vista.

### Iluminación, sombras y modo de calidad

- **Iluminación más natural:** tone mapping (`NeutralToneMapping`), que evita que las zonas claras se "quemen", y menos luz ambiental, para que las caras de los gabinetes se distingan.
- **Madera mate:** la textura de la madera la hacía ver barnizada y muy brillante (rugosidad 0.32); se ajusta a 0.65 al cargar el modelo.
- **Sombras de los gabinetes sobre el piso.** Solo se recalculan cuando algo cambia (agregar, mover, girar, borrar o cambiar el piso): girar la cámara no cuesta nada.
- **Interruptor "Alta calidad"** en el panel del piso: apagado quita las sombras y baja la resolución, para computadoras lentas.

### Pantalla de carga

- Cubre la página desde el primer instante, con una barra de progreso según los bytes descargados (los modelos suman unos 16 MB).
- Si un modelo no carga, se dice cuál y se ofrece reintentar o continuar sin él; los que fallan no aparecen en el catálogo. Antes, si un modelo fallaba, no aparecía ningún botón ni mensaje.
- Si en 20 segundos la carga ni siquiera empezó, se avisa al usuario que revise su conexión.

## Demo

### Cómo ejecutarla

```bash
docker build -t visualizador-cocina .
docker run -d --name visualizador -p 8080:80 visualizador-cocina
```

Abrir `http://localhost:8080` en el navegador.

### Guion

1. Elegir la plantilla en L, cambiar sus medidas y activar las paredes. Girar la cámara: las paredes del frente desaparecen.
2. Arrastrar un gabinete hacia una pared: topa y se desliza. Acercar la espalda a la pared: aparece la silueta verde y, al soltar, queda pegado.
3. Meter el esquinero en un rincón: se pega a las dos paredes.
4. Armar una fila desde el esquinero hacia ambos lados: las cotas blancas miden cada pared.
5. Seleccionar un módulo: aparece su cota naranja.
6. Mover un gabinete suelto a la altura de otro: aparecen las guías magenta.
7. Encimar dos gabinetes: se ponen rojos y aparece el aviso.
8. Revisar el panel de presupuesto, eliminar un módulo y ver cómo cambia el total.
9. Mover un gabinete y observar cómo lo sigue su sombra; apagar "Alta calidad" y ver que desaparecen las sombras.
10. En las herramientas del navegador (F12 → Network), simular una conexión lenta y recargar: se ve la pantalla de carga avanzar. Bloquear un modelo y recargar: aparece el error con las opciones.

## Problemas encontrados y cómo se resolvieron

| Problema | Causa | Solución |
|---|---|---|
| La cota de un gabinete daba 65 cm de fondo y medía de más | La caja (`Box3`) incluye jaladeras y puertas que sobresalen | Medir entre los anclajes `Snap_L` y `Snap_R`, que están en las caras donde se unen los módulos |
| La cota de una pared con esquinero llegaba hasta la otra pared | El otro brazo del esquinero sale hacia el frente de la pared y empujaba la línea | La posición de la cota la deciden solo los módulos normales; el esquinero cuenta solo para el largo |
| Con piso en L o U, un módulo podía quedar sobre el hueco sin marcarse | Comparar cajas alineadas a los ejes no sirve para pisos que no son rectángulos | Preguntar al piso si las 4 esquinas de la huella están dentro del contorno y si ninguna esquina del piso se mete dentro de la huella |
| Las paredes tapaban los módulos desde casi cualquier ángulo | Un plano se dibuja igual por las dos caras | Material de una sola cara (`FrontSide`), con cada pared girada para mirar hacia dentro |
| Un módulo dentro de una cocina con paredes podía perderse detrás de ellas | Se permitía soltar módulos fuera del piso | El arrastre ya no deja salir a los módulos: si el punto no cabe, avanza por separado en cada eje (búsqueda binaria) hasta topar |
| Dos gabinetes unidos lado a lado contaban como encimados | Al unirse se tocan justo en la orilla | Encoger 5 mm las huellas antes de compararlas |
| El snap a la pared podía dejar un módulo a unos centímetros de su vecino | Se pegaba a la pared aunque hubiera un vecino ya pegado a ella | La unión entre módulos tiene prioridad sobre la pared |
| Los gabinetes se veían demasiado brillantes | La textura de rugosidad de la madera promedia 0.32 (barnizada), y en glTF no se puede subir desde Blender: la rugosidad final es factor × textura y el factor no pasa de 1 | Al cargar el modelo se quita esa textura y se fija la rugosidad en 0.65 |
| Si un modelo fallaba, no aparecía ningún botón del catálogo | `Promise.all` se detiene con el primer error y no dice qué sí cargó | `Promise.allSettled` espera a todos y reporta cuáles fallaron |

## Decisiones técnicas

- **Encimado con el teorema del eje separador:** dos rectángulos (aunque estén girados) no se tocan si existe una dirección en la que sus "sombras" no se tocan. Basta con probar las 4 direcciones de sus lados.
- **El snap se calcula sin mover el módulo:** la misma función alimenta la silueta verde (mientras se arrastra) y el snap al soltar. Así, lo que muestra la silueta es exactamente lo que pasa al soltar.
- **El snap a la pared usa la huella, no anclajes:** la espalda es el lado de atrás de la huella. Funciona con cualquier módulo, incluido el esquinero, que no tiene `Snap_B`.
- **El piso es un contorno:** cada plantilla devuelve las esquinas del piso en orden. A partir de ellas se dibuja el piso, se construyen las paredes, se revisan los límites y se calcula el snap a la pared. Agregar una forma nueva es agregar una entrada a `PLANTILLAS`.
- **El imán de las guías corrige la posición que pide el mouse, no la actual del módulo:** así se queda pegado a la línea mientras el mouse no se aleje más de 5 cm, y se suelta solo al seguir moviéndolo.
- **Sombras "congeladas":** el mapa de sombras se recalcula solo cuando la escena cambia (`shadowMap.autoUpdate = false`), no en cada cuadro. Sin post-procesado ni luces extra, para que la página funcione en computadoras modestas.
- **Un color por significado:** rojo = posición no válida, naranja = selección, azul = hover, gris = arrastre, verde = silueta de snap, magenta = guías, blanco = cotas de pared.

## Pendientes y mejoras para el siguiente sprint

| Historia del backlog | Historia o mejora | Prioridad |
|---|---|---|
| — | Reemplazar los precios de ejemplo por los precios reales del negocio | Alta |
| — | Cambiar el título de la página ("Visor de cocina - punto de partida") | Baja |
| — | Jalar las paredes del piso con el mouse en lugar de escribir las medidas | Media |
| — | Sacar del repositorio los archivos que el `.gitignore` excluye pero siguen rastreados (`.blend1`, planos) | Baja |
| 7 | Acceder a la herramienta desde la página web del negocio | Baja |
| — | Elegir acabados de piso y cubiertas (madera, mármol, etc.), sujeto a aprobación del cliente | Por definir |

## Limitaciones conocidas

- Three.js y Bootstrap se cargan desde un CDN, por lo que la aplicación necesita conexión a internet.
- No hay pruebas automatizadas en el repositorio; la verificación se hace manualmente (durante el sprint se usaron simulaciones en Node que no forman parte del proyecto).
- Las guías de alineación solo funcionan con módulos derechos (0°, 90°, 180° o 270°).
- La búsqueda de lugar libre usa cajas alineadas a los ejes: no aprovecha huecos como el interior de la "L" del esquinero.
- No hay soporte táctil para celular.
