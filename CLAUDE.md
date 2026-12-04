# Visualizador 3D de módulos de cocina

Página web para planear el layout de una cocina: el usuario agrega módulos 3D desde un catálogo, los arrastra sobre un piso y los une por snapping. Debe funcionar en el navegador sin instalar nada. Es proyecto para el negocio de cocinas de un familiar y, a la vez, proyecto universitario de una sola persona (proceso tipo Scrum de un mes, con entregables en GitHub).

Idioma de trabajo: español. Responde y comenta el código en español.

## Cómo trabajar conmigo

- Aprendo haciendo. Explica el porqué de cada cambio y prefiere cambios pequeños y localizados a reescribir archivos completos, salvo que lo pida.
- Vengo de GameMaker (GML); JavaScript me resulta natural, pero conceptos como asincronía, scope y módulos ES todavía los estoy asentando.
- Si algo no coincide con estas notas, confía en el código del repositorio y avísame.

## Stack

- **Three.js 0.184** por CDN con `importmap` en `index.html` (sin bundler, sin npm). Las dos líneas del importmap (`three` y `three/addons/`) deben llevar siempre la misma versión.
- **Bootstrap 5.3.3** por CDN (jsdelivr), tema oscuro (`data-bs-theme="dark"`). Los estilos propios van en `css/estilos.css`, que se carga después de Bootstrap; nada de estilos en línea en el HTML. El JS de Bootstrap se usa solo para los toasts.
- **Blender → GLB** (glTF 2.0). FBX se descartó por sus referencias de texturas frágiles.
- **Docker** con `nginx:alpine` sirviendo la carpeta estática.
- **VS Code + Live Server** para desarrollar. Hay que abrir la página por `http://`, nunca con doble clic (`file://`), porque falla la carga de modelos.
- Aplazados: WordPress (despliegue), Vite y TypeScript (migración futura), base de datos (no hace falta por ahora).

## Estructura

```
Dockerfile, .dockerignore, .gitignore, README.md
docs/                       documentación (sprint-1/, sprint-2/Sprint2.md, sprint-3/Sprint3.md)
PaginaVisualizadorMAP/      la aplicación (es lo único que copia el Dockerfile)
  index.html                orquesta: escena, cámara, luces, paneles, toasts, teclado (Supr, Esc)
  css/estilos.css           estilos propios (paneles, etiquetas de cotas y del gizmo, presupuesto)
  js/
    catalogo.js             DEFINICIONES (tipo, nombre, archivo, precio), precarga de GLB, formatoPrecio
    ModuloGabinete.js       clase del módulo (tipo, mesh, dimensiones, anchors, esquinasHuella(), liberar())
    arrastre.js             selección, arrastre, rotación, resaltado, límites, encimados, snapping, guías, quitar()
    gizmoRotacion.js        anillo + esfera + etiqueta de grados del módulo seleccionado
    silueta.js              caja verde: dónde quedará el módulo si se suelta (snap)
    guias.js                líneas magenta de alineación entre módulos
    colocacion.js           buscarLugarLibre(): dónde aparece un módulo nuevo
    cotas.js                líneas de medida (ancho de filas unidas y del seleccionado)
    presupuesto.js          panel con cantidad, subtotal por tipo y total
    sombras.js              sombras de la luz direccional, recalculadas solo al cambiar la escena
    pantallaCarga.js        progreso, error y desvanecido de la pantalla de carga (#pantallaCarga en el HTML)
    piso.js                 PLANTILLAS (rectángulo, L, U), contorno, paredes, contieneHuella, obtenerBordes
    camara.js               límites de zoom y paneo según el piso
  models/                   GLB exportados
@ Modelos/                  solo Gabinetes.blend (+ .blend1); @ Planos/: medidas en JPG
                            (en .gitignore y .dockerignore, pero Git aún los rastrea)
```

## Comandos

```bash
# Desarrollo: abrir PaginaVisualizadorMAP/index.html con Live Server

# Ejecutar como en la entrega
docker build -t visualizador-cocina .
docker run -d --name visualizador -p 8080:80 visualizador-cocina   # http://localhost:8080
docker rm -f visualizador                                         # para reconstruir
```

La imagen guarda una copia de los archivos: tras cambiar código hay que reconstruir.

## Decisiones de diseño que no hay que deshacer

- **El catálogo es un arreglo de datos** (`DEFINICIONES` en `catalogo.js`). Agregar un tipo de módulo es agregar una línea; los botones se generan solos.
- **Los modelos se precargan una vez** y cada módulo nuevo es un `clone()`. Como `clone()` comparte materiales, `ModuloGabinete` **clona los materiales** de cada instancia; si no, el resaltado afecta a todos los módulos del mismo tipo.
- **Pivote normalizado al cargar:** los modelos de Blender no salieron desde el origen, así que `ModuloGabinete` mete el modelo en un `Group` y lo desplaza para que el origen quede en el centro de la huella y la base en `y = 0`. El `Group` (`modulo.mesh`) es lo que se mueve, se arrastra y se rota. Las dimensiones salen de `Box3`, no se escriben a mano.
- **Criterio único de ángulos:** 0 = frente (+Z), π/2 = derecha (+X), π = atrás, −π/2 = izquierda; se calcula con `atan2(x, z)`, igual que `rotation.y`. La dirección de algo en el mundo = su ángulo propio + `rotation.y` del módulo.
- **Anchors de snapping:** Empties `Snap_*` buscados por nombre al crear el módulo (`this.anchors`, cada uno `{ objeto, angulo }`). La dirección de cada anchor se **deduce de la cara en la que está**, no del nombre (el esquinero tiene su `R` en la cara del frente).
- **Snap con rotación:** al soltar (tras arrastrar o rotar), se busca el par de anchors más cercano a menos de `UMBRAL_SNAP` (0.15) que se miren de frente con error ≤ `TOLERANCIA_GIRO` (30°); el módulo se gira lo justo y luego se desplaza. Así se evitan uniones L-L. Solo se mueve el módulo soltado.
- **Snap en dos niveles** (`calcularSnap`): primero entre módulos (`snapEntreModulos`), luego a la pared (`snapAPared`); gana el vecino, porque unirse a un vecino pegado a la pared deja al módulo también contra la pared. Se descarta una propuesta que sacaría al módulo del piso (`cabeEn`). El snap a pared usa la **huella**, no anchors: la espalda contra el borde más cercano (< 15 cm, ±30°) y, en un rincón, también el costado. Usa los bordes del piso (`piso.obtenerBordes()`, con normal hacia dentro), así que funciona con paredes ocultas.
- **El snap se calcula sin mover el módulo:** `calcularSnap` prueba la pose y regresa el módulo como estaba. La misma función alimenta la silueta verde (al arrastrar o girar) y el snap al soltar, para que la silueta muestre exactamente lo que pasará.
- **Guías de alineación:** al arrastrar, si un borde o el centro de la huella queda a < `UMBRAL_GUIA` (5 cm) del borde o centro de otro módulo, se imanta. El imán corrige la posición que **pide el mouse**, no la actual (si no, nunca se soltaría). Las guías se dibujan después de `moverDentro`, con tolerancia de 1 mm, para no mostrar una guía falsa si una pared impidió alinear. Solo módulos derechos (múltiplos de 90°). Si hay silueta, las guías se ocultan.
- **Selección y rotación:** clic selecciona; el gizmo (anillo naranja + esfera al frente) es un objeto **aparte**, no hijo del módulo, para no alterar su `Box3`. La rotación usa la diferencia de ángulos del mouse alrededor del módulo, redondeada a pasos de 5°. Clic en el vacío sin mover el mouse o Esc deseleccionan.
- **Huella en lugar de Box3:** los chequeos de límites, encimados, snap a pared y guías usan `esquinasHuella()` (las 4 esquinas del rectángulo de la huella, girado). Donde aún se usa `Box3` (colocación), va con `setFromObject(obj, true)` (vértices reales); sin `true`, un módulo girado tiene una caja inflada.
- **Los módulos no pueden salir del piso:** `moverDentro` avanza por separado en x y en z con búsqueda binaria (`avanzarEje`) hasta topar, así que contra una pared el módulo se desliza. Un giro que sacaría una esquina no se aplica. Excepción: un módulo que ya estaba fuera (porque se achicó el piso) se mueve y gira libre para poder regresarlo.
- **Encimados:** teorema del eje separador sobre las huellas, encogidas 5 mm (`HOLGURA_TRASLAPE`) para que dos módulos unidos no cuenten. `revisarTodos()` recalcula fuera y encimados de **todos** los módulos tras cualquier cambio.
- **Eliminar:** Supr borra el seleccionado (o el que está bajo el cursor). Se liberan solo materiales: la geometría la comparten las copias del catálogo.
- **Cotas (ancho):** cada anchor guarda también su `lado` ('L', 'R', 'B', del nombre); en las cotas L es la entrada de una fila y R la salida (en el esquinero, R está en el frente). Dos módulos están unidos si la R de uno está a < 1 cm de la L del otro y se miran de frente. La fila se recorre **a través del esquinero** y se parte en **paredes**; el esquinero pertenece a las dos y ocupa 95 cm en cada una (ej. 202.5 + 95 = 297.5 cm). Un módulo es "esquina" si su R no está opuesta a su L (genérico, sin nombrar al esquinero). Módulos normales se miden **entre `Snap_L` y `Snap_R`** (el `Box3` incluye jaladeras: el gabinete da 65 cm de fondo); esquinas, por su huella. Cotas **al frente** (decisión del usuario): la de pared, blanca, a 30 cm del frente de los módulos normales de esa pared (el esquinero no empuja la línea) y llega hasta la esquina exterior; la individual, naranja, a 12 cm (solo el seleccionado). Medidas en cm. `arrastre.js` avisa con `alCambiarEscena` y `index.html` llama a `cotas.recalcular(seleccionado)`; las etiquetas HTML se reacomodan cada frame.
- **Lugar libre:** los módulos nuevos se colocan en una cuadrícula de 10 cm, del centro del piso hacia afuera, en la primera posición sin choque de cajas.
- **Arrastre propio** (no `DragControls`): raycaster contra el plano `y = 0`, para que el módulo siga al cursor sin importar el ángulo de cámara. `DragControls` arrastra sobre un plano perpendicular a la cámara y se desfasaba.
- **Módulo raíz:** un rayo golpea una malla hija (puerta, jaladera); siempre se sube por los padres hasta el mesh raíz registrado en la lista de módulos.
- **Estados por color (emissive):** hover azul, arrastre/rotación gris, **rojo = posición no válida** (fuera del piso o encimado). El rojo tiene prioridad; no uses rojo para otra cosa. Otros colores ya ocupados: naranja = selección (gizmo, cota individual), verde = silueta de snap, magenta = guías, blanco = cotas de pared. El aviso rojo (`alCambiarEstado({ fuera, traslapados })`) cuenta ambos casos.
- **El piso es un contorno** (`PLANTILLAS` en `piso.js`, mismo patrón que `DEFINICIONES`): cada plantilla devuelve sus esquinas en orden a partir de ancho, fondo y brazo; `valida()` rechaza medidas imposibles y `configurar()` devuelve false (index.html muestra un toast). Del contorno salen el `ShapeGeometry` (con `(x, -z)` porque se acuesta −90° en X), `contieneHuella` (4 esquinas dentro **y** ninguna esquina del piso dentro de la huella), los bordes con normal hacia dentro y las paredes. La caja `obtenerLimites()` la usan la cámara, la colocación y el tope de arrastre.
- **Paredes visibles solo por dentro:** un `PlaneGeometry` por borde, material `FrontSide`, girado para mirar hacia dentro. Desde afuera no se dibuja, así que las paredes entre la cámara y la cocina desaparecen solas. Son opcionales y con altura configurable.
- **Interfaz:** Bootstrap (tarjetas, list-group para el catálogo, toast para mensajes en lugar de `alert()`). El teclado (Supr, Esc) se ignora en `INPUT` y `SELECT`; los botones del catálogo hacen `blur()` para que Supr no los dispare.
- **`index.html` tiene una marca "DE AQUI HACIA ARRIBA NO SE TOCA NADA"** (escena, cámara, renderer, luces, ambiente). Lo nuevo va abajo, en archivos de `js/` que reciben lo que necesiten (ej. `crearSombras({ renderer, luz: luzDireccional, piso })`). Los valores de luz (exposición, ambiente) los ajusta el usuario a ojo.
- **Iluminación:** `RoomEnvironment` (calculado una vez) + direccional + ambiental baja, con `NeutralToneMapping`. Sin post-procesado (SSAO, etc.) ni luces extra: deben ir bien en computadoras modestas.
- **Sombras congeladas:** `shadowMap.autoUpdate = false`; se pide `needsUpdate` en `alCambiarEscena`, al agregar un módulo y al cambiar el piso (que además reajusta la caja de la sombra a sus límites). Girar la cámara no recalcula. Las paredes no proyectan sombra (la luz viene de afuera).
- **Interruptor "Alta calidad":** apagado = sin sombras y `pixelRatio` 1. Las sombras se apagan con `luz.castShadow`, no con `shadowMap.enabled` (ese cambio no recompila los materiales). El antialiasing no se cambia (exigiría recrear el renderer).
- **Ajustes de material** (`AJUSTES_MATERIAL` en `catalogo.js`, por nombre de material, aplicados una vez al precargar): `Wood` sin `roughnessMap` y rugosidad 0.65, porque su textura de Poliigon promedia 0.32 (demasiado brillo) y en glTF el factor no puede subirla.
- **Pantalla de carga:** está en el HTML (visible antes de que cargue Three.js). `precargarCatalogo(alProgresar)` usa `Promise.allSettled` (no `all`, que se rinde al primer error) y devuelve las definiciones que fallaron; esas no tienen botón. `mostrarError()` devuelve una promesa que cumple el botón "Continuar sin ellos". Un script clásico avisa si a los 20 s la carga no empezó (sin internet, el CDN no responde).
- **Presupuesto:** cuenta módulos por tipo y usa los precios de `DEFINICIONES`; los precios actuales son **de ejemplo**.
- **Cámara limitada** al área del piso: zoom mínimo/máximo, sin pasar bajo el piso, punto de mira restringido al piso.

## Convenciones

- Nombres de dominio en español (`ModuloGabinete`, `buscarLugarLibre`, `DEFINICIONES`).
- Comentarios cortos que expliquen el porqué: el usuario mantendrá el código solo, quizá tras meses sin verlo.
- **Respetar mayúsculas y minúsculas en los nombres de archivo** de los GLB: Windows no distingue, nginx en Docker sí (da 404).
- Los GLB van solo en `PaginaVisualizadorMAP/models/`; `@ Modelos/` guarda únicamente el `.blend`.
- **Convención de exportación** (documentada en `docs/sprint-2/Sprint2.md`): frente en +Z (−Y en Blender); `Snap_L`/`Snap_R` simétricos en las caras laterales y a 30 cm de la espalda; `Snap_B` en la espalda, en el punto medio entre `Snap_L` y `Snap_R`. Las unidades son metros.
- **Pruebas:** no hay pruebas en el repositorio. Los cambios de lógica se verifican con simulaciones en Node (three instalado en el scratchpad, canvas falso con cámara ortográfica cenital, módulos falsos con `Object.create(ModuloGabinete.prototype)`) y luego el usuario prueba en el navegador.
- Avisos `X4122` de WebGL/ANGLE en la consola son ruido de precisión flotante, no errores. Si un modelo no aparece, primero revisar escala sin aplicar en Blender.

## Flujo de Git (exigido por el curso)

- Trabajo solo, con GitHub Desktop. Una rama y un pull request por tema: `feature/...`, `docs/...`.
- Cada pull request enlaza su issue: `Closes #N` si lo termina, `Refs #N` si no.
- No hay otro integrante que revise: cada pull request se autorrevisa con la lista de verificación (corre con Docker, caso normal y un caso de error probados, sin `console.log` de depuración, mayúsculas de archivos correctas, issue enlazado).
- No hacer commits directos a `main`.
- Tablero de GitHub Projects con una tarjeta por historia; milestones por sprint.
- GitHub Desktop no tiene `git rm --cached`; para eso se usa la terminal.

## Estado actual

Sprints 1, 2 y 3 fusionados en `main`. Trazabilidad (issue → pull request): Docker #3 → #9, catálogo #2 → #11, eliminar #6 → #12, rotar #7 y snap con rotación #4 → #16, docs del sprint 2 → #17, ancho total #5 → #21, presupuesto #13 → #22, interfaz #14 → #23, plantillas de piso #20 → #25, mejoras de arrastre #26 → #27, gráficos #30 → #31, pantalla de carga #24 → #32. Documentación del sprint 3 en `docs/sprint-3/Sprint3.md`.

Funciona: pantalla de carga con progreso y aviso de errores, catálogo de 9 módulos con precios, arrastre sin salir del piso, selección, rotación en pasos de 5°, snap con rotación (lado a lado, espalda con espalda, esquinero) y a las paredes, silueta de snap, guías de alineación, encimados en rojo, eliminar, colocación en lugar libre, piso en rectángulo / L / U con paredes opcionales, cotas de ancho por pared, presupuesto, interfaz con Bootstrap, iluminación con sombras e interruptor de calidad, límites de cámara, Docker.

El **esquinero** mide 95 × 95 cm, con anchors en las caras del lado de la puerta (`Snap_LEsq` a la izquierda, `Snap_REsq` al frente; la fila de la salida va girada 270°).

Nada en curso: el usuario dio el proyecto por "terminado" en esta etapa (2026-12-03). Lo que siga sale de los pendientes.

## Pendientes

1. **Precios reales:** los de `DEFINICIONES` son de ejemplo; reemplazarlos por los del negocio.
2. Dejar de rastrear `@ Modelos/Gabinetes.blend1` y decidir si `.blend` y `@ Planos/` se quedan en GitHub (y alinear el `.gitignore`).
3. Título de la página: sigue "Visor de cocina - punto de partida".
4. Acceso desde la página web del negocio (WordPress, prioridad baja).
5. Más adelante: Three.js y Bootstrap sin CDN para funcionar sin internet; migrar a Vite y TypeScript.
6. **Acabados** (texturas de paredes, piso y cubiertas): idea registrada, **no implementar hasta que el cliente la apruebe y la pague**. Lo que implica (analizado 2026-12-03):
   - **Antes de programar, definir con el cliente:** qué zonas, qué acabados, si cambian el precio (una cubierta suele cobrarse por metro lineal o m², no por módulo) y si se elige por cocina completa o por módulo.
   - **Imágenes:** color (la única en `SRGBColorSpace`), normal y roughness; metal casi siempre es un número fijo (0). AO opcional. 1024 px basta; KTX2 para aligerar más adelante. Licencias: Poliigon hay que revisarla para uso comercial; ambientCG y Poly Haven son CC0.
   - **Blender (lo más largo):** material propio por zona (hoy la tapa comparte `Wood` con el resto), nombres de material uniformes en los 9 modelos (ej. `Cubierta`, `Frente`, `Cuerpo`, `Jaladera`) y **UVs a escala real**, iguales en todos los modelos (si no, la veta se ve enorme en una cubierta chica y diminuta en una grande). Cuidar la dirección de la veta.
   - **Código:** catálogo de acabados como datos (igual que `DEFINICIONES`: id, nombre, zona, imágenes, tamaño real, precio); carga **bajo demanda** con caché (no en la pantalla de carga); se cambia `map`/`normalMap`/`roughnessMap` en los materiales ya clonados de cada módulo, buscando por nombre (como `AJUSTES_MATERIAL`); `RepeatWrapping` y `anisotropy`. El piso ya tiene UVs en metros (`ShapeGeometry`): basta `repeat`. Las **paredes no** (`PlaneGeometry` va de 0 a 1): reescribir sus UVs en metros en `construirParedes()`. Panel con miniaturas.
7. **Mejora potencial: jalar las paredes del piso con el mouse** en lugar de escribir medidas (idea del usuario, 2026-12-03; aplazada). Plan acordado: agarraderas en el centro de cada pared (no en esquinas, al menos al inicio); cada plantilla declara qué medida mueve cada borde (ancho, fondo o brazo); el piso necesita un **centro** desplazable para que la pared opuesta no se mueva (hoy el contorno siempre está centrado en el origen); pasos de 5–10 cm, campos del panel sincronizados y medidas visibles al arrastrar; en un archivo aparte (`editorPiso.js`) con prioridad de clic antes que los módulos. Falta decidir si los módulos pegados a la pared se mueven con ella o se quedan (y se marcan en rojo).
8. **Mejora potencial: foto "proof of concept"** (idea del usuario, 2026-12-03; aplazada). Un botón que coloca la cámara, dibuja un cuadro de alta calidad y lo descarga como imagen. Lo analizado:
   - **Captura:** render a un `WebGLRenderTarget` del tamaño deseado (puede superar la pantalla; respetar `renderer.capabilities.maxTextureSize`), `toBlob()` y `<a download>`. Ocultar ayudas durante el cuadro (gizmo, silueta, guías, emissive rojo, quizá cotas) y restaurar la cámara. Vistas predefinidas calculadas con los límites del piso.
   - **Calidad solo para ese cuadro** (un cuadro puede tardar medio segundo sin problema): sombras a 4096, `GTAOPass` (oclusión ambiental, en los addons de Three.js), antialiasing acumulado. Mostrar "Generando foto…": compilar los shaders nuevos puede congelar 1–3 s la primera vez.
   - **Opcional, nivel "catálogo":** path tracing con `three-gpu-pathtracer` (progresivo: segundos o minutos, con barra de progreso; verificar compatibilidad con Three.js 0.184).
   - **Luz "baked" (idea del papá del usuario):** hornear toda la iluminación no sirve, porque los módulos se mueven y la luz entre vecinos cambia. **Sí sirve hornear en Blender la oclusión ambiental de cada módulo consigo mismo** (interior, rendijas, voladizo de la cubierta, zoclo) como `aoMap`: es válida en cualquier posición, no cuesta en tiempo real y mejora también la vista normal. Hacerlo junto con la preparación de UVs de los acabados (pendiente 6).
   - **Orden sugerido:** AO horneado por módulo → botón de foto con calidad subida → path tracing si se quiere más. Render en servidor con Blender descartado por ahora (no hay backend).

## Decisiones abiertas

- Al achicar el piso, los módulos que quedan fuera se marcan en rojo y se pueden arrastrar de vuelta; no se reacomodan solos.
- La búsqueda de lugar libre usa cajas alineadas a los ejes: no aprovecha el hueco de la "L" del esquinero.
- Cotas: las líneas de WebGL miden siempre 1 px; si se ven delgadas, cambiar a rectángulos planos.
