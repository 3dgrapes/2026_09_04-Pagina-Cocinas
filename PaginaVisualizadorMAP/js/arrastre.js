import * as THREE from 'three';

const UMBRAL_SNAP = 0.15;    // distancia máxima (m) entre anclajes para que se unan
const TOLERANCIA_GIRO = THREE.MathUtils.degToRad(30); // qué tan chueco puede estar un módulo y aun así alinearse
const TOLERANCIA = 0.001;    // evita falsos "fuera" por redondeo cuando el módulo queda pegado al borde
const HOLGURA_TRASLAPE = 0.005; // 5 mm: dos módulos unidos se tocan justo en la orilla, y eso no es traslape
const MARGEN_ARRASTRE = 1;   // solo para un módulo que YA estaba fuera (p. ej. tras achicar el piso): hasta dónde sigue al cursor
const PASOS_BUSQUEDA = 12;   // al topar con una pared, cuántas veces se parte el tramo a la mitad (1/4096 del tramo)
const UMBRAL_GUIA = 0.10;    // a menos de 5 cm de alinearse con otro módulo, se "imanta" a la alineación
const TOLERANCIA_GUIA = 0.001; // 1 mm: a menos de esto, dos bordes cuentan como alineados (se dibuja la guía)
const COLOR = { normal: 0x000000, hover: 0x2255aa, arrastre: 0xaaaaaa, error: 0xff0000 };
const PASO_ROTACION = THREE.MathUtils.degToRad(5); // la rotación avanza de 5 en 5 grados
const UMBRAL_CLIC = 5;       // píxeles: si el mouse se movió menos, fue un clic y no un giro de cámara

// Cuánto hay que girar para ir del ángulo "desde" al ángulo "hasta", por el camino corto.
// Siempre da un valor entre -π y π (-180° y 180°). Ejemplo: de 350° a 10° da +20°, no -340°.
// Truco: seno y coseno "olvidan" las vueltas completas, y atan2 los convierte de vuelta en ángulo.
function diferenciaAngulo(hasta, desde) {
  const d = hasta - desde;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

// Mínimo y máximo de unas esquinas "proyectadas" sobre un eje: su sombra sobre esa línea
function proyectar(esquinas, eje) {
  const valores = esquinas.map((p) => p.dot(eje));
  return [Math.min(...valores), Math.max(...valores)];
}

// ¿Las huellas de dos módulos se enciman? Sirve aunque estén girados.
// Teorema del eje separador: dos rectángulos NO se tocan si existe una dirección en la que sus
// "sombras" no se tocan. Basta con probar 4 direcciones: los 2 lados de cada rectángulo.
function seTraslapan(a, b) {
  const ha = a.userData.modulo.esquinasHuella(HOLGURA_TRASLAPE);
  const hb = b.userData.modulo.esquinasHuella(HOLGURA_TRASLAPE);
  for (const h of [ha, hb]) {
    for (let i = 0; i < 2; i++) {
      const eje = h[i + 1].clone().sub(h[i]); // lado 0→1 y lado 1→2
      const [minA, maxA] = proyectar(ha, eje);
      const [minB, maxB] = proyectar(hb, eje);
      if (maxA <= minB || maxB <= minA) return false; // hay hueco en esta dirección: no se tocan
    }
  }
  return true; // en ninguna dirección hubo hueco
}

function aplicarEmissive(objeto, color) {
  objeto.traverse((hijo) => {
    if (hijo.isMesh) hijo.material.emissive.set(color);
  });
}

// alCambiarEstado({ fuera, traslapados }): cuántos módulos hay fuera del piso y cuántos encimados (para el aviso rojo)
// alCambiarEscena(): algo se movió, giró, borró o se (de)seleccionó (para recalcular las cotas)
// ¿El módulo está derecho respecto a los ejes (girado 0°, 90°, 180° o 270°)?
// Solo esos se alinean: la "caja" de un módulo girado 35° no coincide con sus caras.
function alineadoAEjes(modulo) {
  const cuartos = modulo.rotation.y / (Math.PI / 2);
  return Math.abs(cuartos - Math.round(cuartos)) < 0.001;
}

// Los 3 valores que se pueden alinear en cada eje: borde menor, centro y borde mayor de la huella
function lineasDe(modulo) {
  const esquinas = modulo.userData.modulo.esquinasHuella();
  const xs = esquinas.map((p) => p.x);
  const zs = esquinas.map((p) => p.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minZ = Math.min(...zs), maxZ = Math.max(...zs);
  return {
    x: [minX, (minX + maxX) / 2, maxX],
    z: [minZ, (minZ + maxZ) / 2, maxZ],
    minX, maxX, minZ, maxZ
  };
}

// silueta: la caja verde que muestra dónde quedará el módulo si se une a otro (silueta.js)
// guias: las líneas magenta de alineación con otros módulos (guias.js)
export function crearArrastre({ modulos, camera, renderer, orbit, piso, gizmo, silueta, guias, alCambiarEstado, alCambiarEscena }) {
  const canvas = renderer.domElement;
  const raycaster = new THREE.Raycaster();
  const puntero = new THREE.Vector2();
  const planoPiso = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const puntoPiso = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const inicioClic = new THREE.Vector2(); // dónde se apretó el botón, para distinguir clic de arrastre

  let arrastrando = null;
  let hover = null;
  let seleccionado = null;
  let rotando = null;
  let anguloInicio = 0;    // ángulo del mouse alrededor del módulo al apretar la esfera
  let rotacionInicio = 0;  // rotación que tenía el módulo en ese momento

  function obtenerRaiz(objeto) {
    let actual = objeto;
    while (actual.parent && !modulos.includes(actual)) actual = actual.parent;
    return actual;
  }

  function apuntarRayo(event) {
    const rect = canvas.getBoundingClientRect();
    puntero.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    puntero.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(puntero, camera);
  }

  function moduloBajoPuntero() {
    const golpes = raycaster.intersectObjects(modulos, true);
    return golpes.length > 0 ? obtenerRaiz(golpes[0].object) : null;
  }

  function sobreEsfera() {
    return seleccionado !== null && raycaster.intersectObject(gizmo.esfera).length > 0;
  }

  // Ángulo de un punto del piso visto desde el centro del módulo.
  // atan2(x, z) da 0 cuando el punto está justo al frente (+Z), igual que rotation.y = 0.
  function anguloHacia(punto, modulo) {
    return Math.atan2(punto.x - modulo.position.x, punto.z - modulo.position.z);
  }

  // Selección -------------------------------------------------------------------------
  function seleccionar(modulo) {
    seleccionado = modulo;
    gizmo.mostrar(modulo);
    alCambiarEscena?.(); // aparece la cota individual
  }

  function deseleccionar() {
    seleccionado = null;
    gizmo.ocultar();
    alCambiarEscena?.(); // desaparece la cota individual
  }

  // Al empezar a arrastrar o rotar: la cámara se queda quieta y el mouse queda "atrapado"
  // por el canvas aunque salga de él
  function empezarGesto(e) {
    e.stopImmediatePropagation(); // OrbitControls ya no recibe este clic
    orbit.enabled = false;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
  }

  // Límites ---------------------------------------------------------------------------
  function estaFuera(modulo) {
    // El piso puede ser una L o una U, así que ya no basta con comparar cajas:
    // se pregunta al piso si la huella real del módulo (girada) cabe en su contorno.
    // TOLERANCIA encoge un poco la huella para que pegado al borde no cuente como fuera.
    return !piso.contieneHuella(modulo.userData.modulo.esquinasHuella(TOLERANCIA));
  }

  // Busca, sobre un solo eje ('x' o 'z'), lo más lejos que se puede avanzar de "desde" hacia
  // "hasta" sin salir del piso. Búsqueda binaria: se prueba la mitad del tramo; si cabe se
  // avanza, si no se retrocede, y se repite. Deja el módulo en el mejor punto encontrado.
  function avanzarEje(modulo, eje, desde, hasta) {
    modulo.position[eje] = hasta;
    if (!estaFuera(modulo)) return; // cabe completo: listo

    let bien = desde; // último valor que sí cabe
    let mal = hasta;  // primer valor que ya no cabe
    for (let i = 0; i < PASOS_BUSQUEDA; i++) {
      const medio = (bien + mal) / 2;
      modulo.position[eje] = medio;
      if (estaFuera(modulo)) mal = medio;
      else bien = medio;
    }
    modulo.position[eje] = bien;
  }

  // Mueve el módulo hacia (x, z) sin dejar que salga del piso. Si el punto no cabe, avanza por
  // separado en x y en z: así, al empujar contra una pared en diagonal, se desliza a lo largo de ella
  // en lugar de quedarse pegado.
  function moverDentro(modulo, x, z) {
    // Si ya estaba fuera (por ejemplo, porque se achicó el piso), se mueve libre para poder regresarlo
    if (modulo.userData.fueraDeLimites) {
      modulo.position.x = x;
      modulo.position.z = z;
      return;
    }
    avanzarEje(modulo, 'x', modulo.position.x, x);
    avanzarEje(modulo, 'z', modulo.position.z, z);
  }

  // El rojo ("posición no válida": fuera del piso o encimado) tiene prioridad sobre cualquier otro estado
  function refrescarColor(modulo) {
    let color = COLOR.normal;
    if (modulo.userData.fueraDeLimites || modulo.userData.traslapado) color = COLOR.error;
    else if (modulo === arrastrando || modulo === rotando) color = COLOR.arrastre;
    else if (modulo === hover) color = COLOR.hover;
    aplicarEmissive(modulo, color);
  }

  // Se llama cada vez que un módulo se revisa (al moverlo, girarlo, soltarlo o borrarlo),
  // así que también es el lugar para avisar que la escena cambió
  function notificar() {
    alCambiarEstado?.({
      fuera: modulos.filter((m) => m.userData.fueraDeLimites).length,
      traslapados: modulos.filter((m) => m.userData.traslapado).length
    });
    alCambiarEscena?.();
  }

  // Revisa TODOS los módulos, aunque solo se haya movido uno: al moverlo, el que antes estaba
  // encimado con él puede dejar de estarlo. Con pocas decenas de módulos es instantáneo.
  // Úsala al mover, girar, soltar, agregar o borrar un módulo y al cambiar el piso.
  function revisarTodos() {
    for (const m of modulos) {
      m.userData.fueraDeLimites = estaFuera(m);
      m.userData.traslapado = false;
    }
    // Cada par se revisa una sola vez: j empieza después de i
    for (let i = 0; i < modulos.length; i++) {
      for (let j = i + 1; j < modulos.length; j++) {
        if (seTraslapan(modulos[i], modulos[j])) {
          modulos[i].userData.traslapado = true;
          modulos[j].userData.traslapado = true;
        }
      }
    }
    for (const m of modulos) refrescarColor(m);
    notificar();
  }

  // Eliminar --------------------------------------------------------------------------
  // Quita el módulo de la escena y de la lista
  function quitar(modulo) {
    if (arrastrando || rotando) return; // no se borra a medio gesto
    const i = modulos.indexOf(modulo);  // -1 si no está en la lista
    if (i === -1) return;

    modulos.splice(i, 1);              // fuera de la lista: ya no lo ven el raycaster ni el snapping
    modulo.removeFromParent();         // fuera de la escena: ya no se dibuja
    modulo.userData.modulo.liberar();  // libera sus materiales

    if (seleccionado === modulo) deseleccionar(); // si no, el anillo se quedaría flotando

    if (hover === modulo) {
      hover = null;
      canvas.style.cursor = 'auto';
    }
    revisarTodos(); // el que estaba encimado con él ya no lo está, y el aviso debe actualizarse
  }

  // Snapping --------------------------------------------------------------------------
  // Hay dos tipos de unión. Cada uno propone dónde quedaría el módulo ({ posicion, giro }) o null:
  //   1. snapEntreModulos: anclaje con anclaje de otro módulo (lado a lado, espalda con espalda, esquinero).
  //   2. snapAPared: la espalda contra una pared (y, en un rincón, también un costado).
  // Gana la unión entre módulos: si el vecino ya está pegado a la pared, unirse a él deja al
  // módulo también contra la pared Y junto al vecino. Si ganara la pared, podría quedar a unos cm del vecino.
  // Una propuesta que sacaría al módulo del piso se descarta.
  //
  // calcularSnap NO mueve el módulo: solo dice dónde quedaría ({ posicion, giro }) o null.
  // Así sirve para dos cosas: la silueta verde mientras se arrastra, y aplicarSnap al soltar.
  // Como las dos usan el mismo cálculo, lo que muestra la silueta es exactamente lo que pasa al soltar.
  function calcularSnap(moduloActivo) {
    const entreModulos = snapEntreModulos(moduloActivo);
    if (entreModulos && cabeEn(moduloActivo, entreModulos)) return entreModulos;

    const aPared = snapAPared(moduloActivo);
    if (aPared && cabeEn(moduloActivo, aPared)) return aPared;

    return null;
  }

  // ¿El módulo cabría en el piso con esa posición y giro? Se prueba y se regresa como estaba.
  // Ejemplo de por qué hace falta: un vecino pegado a la pared con su anclaje hacia la pared;
  // unirse ahí sacaría al módulo. (Si ya estaba fuera, porque se achicó el piso, se acepta.)
  function cabeEn(modulo, { posicion, giro }) {
    if (modulo.userData.fueraDeLimites) return true;
    const posicionAntes = modulo.position.clone();
    const giroAntes = modulo.rotation.y;
    modulo.position.copy(posicion);
    modulo.rotation.y = giro;
    const cabe = !estaFuera(modulo);
    modulo.position.copy(posicionAntes);
    modulo.rotation.y = giroAntes;
    return cabe;
  }

  // 1. Entre módulos. Busca el par de anclajes (uno suyo y uno de otro módulo) que:
  //   a. estén a menos de UMBRAL_SNAP de distancia, y
  //   b. se miren casi de frente (con un error de hasta TOLERANCIA_GIRO).
  // De todos los pares válidos se queda con el más cercano, y calcula dónde quedaría el módulo si:
  //   - se gira lo justo para que los anclajes queden exactamente frente a frente, y
  //   - se desplaza para que los dos anclajes coincidan en el mismo punto.
  // El otro módulo nunca se mueve; solo se acomoda el que se arrastra.
  function snapEntreModulos(moduloActivo) {
    const activo = moduloActivo.userData.modulo; // la instancia de ModuloGabinete
    const posA = new THREE.Vector3();
    const posB = new THREE.Vector3();

    let mejor = null; // { anchorA, anchorB, distancia, correccion }

    for (const otro of modulos) {
      if (otro === moduloActivo) continue;
      const vecino = otro.userData.modulo;

      for (const anchorA of activo.anchors) {
        anchorA.objeto.getWorldPosition(posA);

        for (const anchorB of vecino.anchors) {
          anchorB.objeto.getWorldPosition(posB);

          // 1. ¿Están cerca?
          const distancia = posA.distanceTo(posB);
          if (distancia >= UMBRAL_SNAP) continue;

          // 2. ¿Se miran de frente? Para eso, A debe apuntar justo al lado contrario
          //    de B: el ángulo de B más media vuelta (π). "correccion" es cuánto le
          //    falta girar a A para lograrlo.
          const deseado = vecino.anguloEnMundo(anchorB) + Math.PI;
          const correccion = diferenciaAngulo(deseado, activo.anguloEnMundo(anchorA));
          if (Math.abs(correccion) > TOLERANCIA_GIRO) continue; // demasiado chueco: no era la intención

          if (!mejor || distancia < mejor.distancia) {
            mejor = { anchorA, anchorB, distancia, correccion };
          }
        }
      }
    }

    if (!mejor) return null; // nada cerca: no hay unión

    // Para saber dónde quedaría, se mueve el módulo "de prueba" y al final se regresa como estaba
    const posicionAntes = moduloActivo.position.clone();
    const giroAntes = moduloActivo.rotation.y;

    // a. Girar. Se gira alrededor del centro del módulo, así que el anclaje se mueve un poco...
    moduloActivo.rotation.y += mejor.correccion;
    moduloActivo.updateMatrixWorld(true); // recalcula posiciones con el nuevo giro

    // b. ...y por eso la posición del anclaje se vuelve a leer después de girar
    mejor.anchorA.objeto.getWorldPosition(posA);
    mejor.anchorB.objeto.getWorldPosition(posB);
    moduloActivo.position.add(posB.sub(posA)); // mueve el módulo lo que separa a los dos anclajes

    const resultado = { posicion: moduloActivo.position.clone(), giro: moduloActivo.rotation.y };

    // Regresa el módulo a donde estaba
    moduloActivo.position.copy(posicionAntes);
    moduloActivo.rotation.y = giroAntes;
    moduloActivo.updateMatrixWorld(true);
    return resultado;
  }

  // Distancia de un punto (x, z) a la línea de un borde, medida hacia DENTRO del cuarto
  function distanciaABorde(x, z, b) {
    return (x - b.x1) * b.nx + (z - b.z1) * b.nz;
  }

  // ¿El punto (x, z) queda frente a este tramo de pared? (y no frente a la prolongación de su línea)
  function frenteAlBorde(x, z, b) {
    const t = ((x - b.x1) * (b.x2 - b.x1) + (z - b.z1) * (b.z2 - b.z1)) / b.largo; // 0 = inicio, largo = fin
    return t >= 0 && t <= b.largo;
  }

  // 2. Contra la pared. No usa anclajes, sino la huella: la espalda es su lado de atrás.
  //   a. Busca la pared más cercana a la espalda (a menos de UMBRAL_SNAP) a la que la espalda
  //      mire casi de frente (error de hasta TOLERANCIA_GIRO).
  //   b. Gira el módulo para que la espalda quede paralela y lo empuja hasta tocarla.
  //   c. Rincón: si además un costado queda cerca de otra pared, lo desliza hasta tocarla también.
  //      Así el esquinero entra justo en la esquina del cuarto.
  // Funciona aunque las paredes estén ocultas: el borde del piso cuenta como pared.
  function snapAPared(moduloActivo) {
    const { dimensiones } = moduloActivo.userData.modulo;
    const pos = moduloActivo.position;
    const bordes = piso.obtenerBordes();

    // a. La pared para la espalda
    let mejor = null; // { borde, giro, hueco }
    for (const b of bordes) {
      // La espalda mira hacia giro + π; la pared está hacia -n (n apunta hacia dentro)
      const correccion = diferenciaAngulo(Math.atan2(-b.nx, -b.nz), moduloActivo.rotation.y + Math.PI);
      if (Math.abs(correccion) > TOLERANCIA_GIRO) continue; // la espalda no mira a esta pared
      if (!frenteAlBorde(pos.x, pos.z, b)) continue;

      // El giro es alrededor del centro, así que el centro no se mueve: ya girada, la espalda
      // queda a medio fondo del centro. "hueco" = espacio entre la espalda y la pared
      const hueco = distanciaABorde(pos.x, pos.z, b) - dimensiones.z / 2;
      if (Math.abs(hueco) >= UMBRAL_SNAP) continue;

      if (!mejor || Math.abs(hueco) < Math.abs(mejor.hueco)) {
        mejor = { borde: b, giro: moduloActivo.rotation.y + correccion, hueco };
      }
    }
    if (!mejor) return null;

    // b. Empujar hasta la pared: se mueve "hueco" en dirección contraria a n
    const posicion = pos.clone();
    posicion.x -= mejor.borde.nx * mejor.hueco;
    posicion.z -= mejor.borde.nz * mejor.hueco;

    // c. Rincón. Hacia dónde da cada costado ya girado: derecha = (cos g, -sin g), izquierda = al revés
    const derechaX = Math.cos(mejor.giro);
    const derechaZ = -Math.sin(mejor.giro);
    let costado = null; // { borde, hueco }
    for (const lado of [1, -1]) { // 1 = costado derecho, -1 = costado izquierdo
      for (const b of bordes) {
        if (b === mejor.borde) continue;
        // El costado debe mirar justo hacia la pared (ya está girado exacto, así que casi -1)
        if (derechaX * lado * b.nx + derechaZ * lado * b.nz > -0.99) continue;
        if (!frenteAlBorde(posicion.x, posicion.z, b)) continue;

        const hueco = distanciaABorde(posicion.x, posicion.z, b) - dimensiones.x / 2;
        if (Math.abs(hueco) >= UMBRAL_SNAP) continue;
        if (!costado || Math.abs(hueco) < Math.abs(costado.hueco)) costado = { borde: b, hueco };
      }
    }
    if (costado) {
      posicion.x -= costado.borde.nx * costado.hueco;
      posicion.z -= costado.borde.nz * costado.hueco;
    }

    return { posicion, giro: mejor.giro };
  }

  // Al soltar: si hay unión, el módulo se va a donde marcaba la silueta
  function aplicarSnap(moduloActivo) {
    silueta.ocultar();
    const snap = calcularSnap(moduloActivo);
    if (!snap) return;
    moduloActivo.position.copy(snap.posicion);
    moduloActivo.rotation.y = snap.giro;
  }

  // Durante el arrastre o el giro: muestra u oculta la silueta según haya unión o no
  function actualizarSilueta(moduloActivo) {
    const snap = calcularSnap(moduloActivo);
    if (snap) silueta.mostrar(moduloActivo.userData.modulo, snap.posicion, snap.giro);
    else silueta.ocultar();
    return snap !== null;
  }

  // Guías de alineación ---------------------------------------------------------------
  // "Imán": recibe a dónde quiere ir el módulo (x, z) y, si uno de sus bordes o su centro queda a
  // menos de UMBRAL_GUIA del borde o centro de otro módulo, corrige x o z para que coincidan.
  // Se aplica a la posición que pide el mouse (no a la actual): así el módulo se queda "pegado"
  // mientras el mouse no se aleje más de UMBRAL_GUIA, y se suelta solo al seguir moviéndolo.
  function alinearConVecinos(moduloActivo, x, z) {
    if (!alineadoAEjes(moduloActivo)) return { x, z };

    // Bordes y centro del módulo medidos desde su centro (no cambian mientras se arrastra)
    const propias = lineasDe(moduloActivo);
    const desdeCentro = {
      x: propias.x.map((v) => v - moduloActivo.position.x),
      z: propias.z.map((v) => v - moduloActivo.position.z)
    };

    // Por cada eje, la corrección más chica que alinea algo
    const correccion = { x: null, z: null };
    const deseado = { x, z };
    for (const otro of modulos) {
      if (otro === moduloActivo || !alineadoAEjes(otro)) continue;
      const ajenas = lineasDe(otro);
      for (const eje of ['x', 'z']) {
        for (const valorOtro of ajenas[eje]) {
          for (const d of desdeCentro[eje]) {
            const c = valorOtro - (deseado[eje] + d);
            if (Math.abs(c) < UMBRAL_GUIA && (correccion[eje] === null || Math.abs(c) < Math.abs(correccion[eje]))) {
              correccion[eje] = c;
            }
          }
        }
      }
    }
    return { x: x + (correccion.x ?? 0), z: z + (correccion.z ?? 0) };
  }

  // Qué guías dibujar con el módulo donde quedó (pudo topar con una pared y no alinearse).
  // Una guía por cada borde o centro del módulo que coincide con el de otros módulos; va de punta
  // a punta de todos los que comparten esa línea.
  function calcularGuias(moduloActivo) {
    if (!alineadoAEjes(moduloActivo)) return [];
    const propias = lineasDe(moduloActivo);
    const otras = modulos.filter((m) => m !== moduloActivo && alineadoAEjes(m)).map(lineasDe);

    const resultado = [];
    for (const valor of propias.x) {
      // Guía vertical (a lo largo de z) en x = valor
      const alineados = otras.filter((o) => o.x.some((v) => Math.abs(v - valor) < TOLERANCIA_GUIA));
      if (alineados.length === 0) continue;
      const todos = [propias, ...alineados];
      resultado.push({
        x1: valor, z1: Math.min(...todos.map((o) => o.minZ)),
        x2: valor, z2: Math.max(...todos.map((o) => o.maxZ))
      });
    }
    for (const valor of propias.z) {
      // Guía horizontal (a lo largo de x) en z = valor
      const alineados = otras.filter((o) => o.z.some((v) => Math.abs(v - valor) < TOLERANCIA_GUIA));
      if (alineados.length === 0) continue;
      const todos = [propias, ...alineados];
      resultado.push({
        x1: Math.min(...todos.map((o) => o.minX)), z1: valor,
        x2: Math.max(...todos.map((o) => o.maxX)), z2: valor
      });
    }
    return resultado;
  }

  // Eventos de puntero ----------------------------------------------------------------
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    apuntarRayo(e);
    inicioClic.set(e.clientX, e.clientY);

    // 1. La esfera va primero: si el rayo toca la esfera y un módulo, gana la esfera
    if (sobreEsfera()) {
      if (!raycaster.ray.intersectPlane(planoPiso, puntoPiso)) return;
      rotando = seleccionado;
      anguloInicio = anguloHacia(puntoPiso, rotando);
      rotacionInicio = rotando.rotation.y;
      empezarGesto(e);
      refrescarColor(rotando);
      return;
    }

    // 2. Un módulo: se selecciona y empieza el arrastre
    const modulo = moduloBajoPuntero();
    if (!modulo) return; // 3. Nada: la cámara orbita (al soltar se decide si se deselecciona)

    seleccionar(modulo);
    arrastrando = modulo;
    raycaster.ray.intersectPlane(planoPiso, puntoPiso);
    offset.copy(modulo.position).sub(puntoPiso);
    empezarGesto(e);
    refrescarColor(modulo);
  }, { capture: true });

  canvas.addEventListener('pointermove', (e) => {
    apuntarRayo(e);

    if (rotando) {
      if (raycaster.ray.intersectPlane(planoPiso, puntoPiso)) {
        // Cuánto ha girado el mouse alrededor del módulo desde que se apretó la esfera.
        // Usar la diferencia (y no el ángulo directo) evita un salto si no se apretó justo al centro.
        const giro = anguloHacia(puntoPiso, rotando) - anguloInicio;
        // Redondear al múltiplo de 5° más cercano
        const anterior = rotando.rotation.y;
        rotando.rotation.y = Math.round((rotacionInicio + giro) / PASO_ROTACION) * PASO_ROTACION;
        // Si con el giro una esquina se sale del piso, ese giro no se permite: se queda como estaba.
        // (Si ya estaba fuera antes, sí se deja girar, para poder acomodarlo.)
        if (estaFuera(rotando) && !rotando.userData.fueraDeLimites) rotando.rotation.y = anterior;
        revisarTodos();
        actualizarSilueta(rotando); // ¿con este giro ya se uniría a algo?
      }
      return;
    }

    if (arrastrando) {
      if (raycaster.ray.intersectPlane(planoPiso, puntoPiso)) {
        // Tope: la caja del piso más un margen. Solo importa si el módulo ya estaba fuera;
        // si estaba dentro, moverDentro() no lo deja salir
        const l = piso.obtenerLimites();
        const x = THREE.MathUtils.clamp(puntoPiso.x + offset.x, l.min.x - MARGEN_ARRASTRE, l.max.x + MARGEN_ARRASTRE);
        const z = THREE.MathUtils.clamp(puntoPiso.z + offset.z, l.min.z - MARGEN_ARRASTRE, l.max.z + MARGEN_ARRASTRE);
        const alineado = alinearConVecinos(arrastrando, x, z); // el "imán" de las guías
        moverDentro(arrastrando, alineado.x, alineado.z);
        revisarTodos();
        // ¿Si se suelta aquí, se une a algo? Si sí, la silueta basta: las guías se ocultan para no saturar
        const hayUnion = actualizarSilueta(arrastrando);
        if (hayUnion) guias.ocultar();
        else guias.mostrar(calcularGuias(arrastrando));
      }
      return;
    }

    // Sin gesto activo: resaltar lo que esté bajo el cursor
    const enEsfera = sobreEsfera();
    gizmo.resaltar(enEsfera);

    const modulo = enEsfera ? null : moduloBajoPuntero(); // sobre la esfera, el módulo no se resalta
    if (modulo !== hover) {
      const anterior = hover;
      hover = modulo;
      if (anterior) refrescarColor(anterior);
      if (hover) refrescarColor(hover);
    }
    canvas.style.cursor = (hover || enEsfera) ? 'grab' : 'auto';
  });

  function soltar(e) {
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);

    if (rotando) {
      const modulo = rotando;
      rotando = null;
      orbit.enabled = true;
      aplicarSnap(modulo);   // si quedó junto a otro, se termina de alinear
      revisarTodos();        // vuelve a su color normal (o rojo si quedó encimado)
      canvas.style.cursor = 'grab';
      return;
    }

    if (arrastrando) {
      const modulo = arrastrando;
      arrastrando = null;
      orbit.enabled = true;
      guias.ocultar();
      aplicarSnap(modulo);
      hover = modulo;
      revisarTodos(); // el snap pudo moverlo, se vuelve a revisar
      canvas.style.cursor = 'grab';
      return;
    }

    // Clic en el vacío sin mover el mouse: se quita la selección.
    // Si el mouse sí se movió, era para girar la cámara y la selección se conserva.
    if (e.type !== 'pointerup' || e.button !== 0) return;
    const distancia = Math.hypot(e.clientX - inicioClic.x, e.clientY - inicioClic.y);
    apuntarRayo(e);
    if (distancia < UMBRAL_CLIC && !moduloBajoPuntero()) deseleccionar();
  }

  canvas.addEventListener('pointerup', soltar);
  canvas.addEventListener('pointercancel', soltar);

  // Lo que index.html puede usar. obtenerHover es una función (no el valor) para que
  // siempre devuelva el hover actual, no el que había al crear el arrastre.
  return {
    revisarTodos,
    quitar,
    deseleccionar,
    obtenerHover: () => hover,
    obtenerSeleccionado: () => seleccionado
  };
}