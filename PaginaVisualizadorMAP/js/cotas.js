import * as THREE from 'three';

// Cotas: líneas de medida en el piso, frente a los módulos, como en un plano.
//   - Cota de pared (blanca): largo de cada tramo recto de módulos unidos. Si la fila da
//     vuelta con un esquinero, hay una cota por pared y cada una llega hasta la esquina exterior.
//   - Cota individual (naranja): ancho del módulo seleccionado.
//
// Cómo se mide:
//   - Módulos normales: entre sus anclajes Snap_L y Snap_R (las caras donde se unen),
//     así no cuentan jaladeras ni puertas que sobresalen.
//   - Esquinero: por su huella (95 × 95 cm). Ocupa su medida completa en cada una de las dos paredes.

const MARGEN_INDIVIDUAL = 0.12; // distancia (m) entre el frente del módulo y su cota
const MARGEN_GRUPO = 0.30;      // la de pared va más lejos para que no se encimen
const REMATE = 0.05;            // medio largo de las rayitas en las puntas de la cota
const ALTURA = 0.01;            // un poco sobre el piso para que no parpadee con él
const TOLERANCIA_UNION = 0.01;  // m: anclajes a menos de esto cuentan como unidos
const TOLERANCIA_ANGULO = 0.01; // rad: margen para comparar ángulos (errores de redondeo)

const COLOR_GRUPO = 0xffffff;
const COLOR_INDIVIDUAL = 0xffaa00; // el mismo naranja del gizmo: "esto es del seleccionado"

// Diferencia entre dos ángulos por el camino corto (entre -π y π)
function diferenciaAngulo(a, b) {
  const d = a - b;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

// El anclaje 'L' (entrada) o 'R' (salida) de un módulo, o undefined si no tiene
function anclaje(modulo, lado) {
  return modulo.anchors.find((a) => a.lado === lado);
}

// Solo se miden módulos con entrada y salida. Hoy son todos menos los que no tienen anclajes.
function esMedible(modulo) {
  return anclaje(modulo, 'L') && anclaje(modulo, 'R');
}

// Un módulo es esquina si su salida no está en la cara opuesta a su entrada.
// Normal: L mira a la izquierda (-90°) y R a la derecha (+90°): opuestos.
// Esquinero: L mira a la izquierda (-90°) y R al frente (0°): la fila da vuelta.
function esEsquina(modulo) {
  const giro = diferenciaAngulo(anclaje(modulo, 'R').angulo, anclaje(modulo, 'L').angulo + Math.PI);
  return Math.abs(giro) > TOLERANCIA_ANGULO;
}

// Ejes propios de algo girado "giro" radianes: hacia su derecha (+X local) y su frente (+Z local)
function ejes(giro) {
  return {
    derecha: new THREE.Vector3(Math.cos(giro), 0, -Math.sin(giro)),
    frente: new THREE.Vector3(Math.sin(giro), 0, Math.cos(giro))
  };
}

// Las 4 esquinas de la huella de un módulo, en coordenadas del mundo
function esquinasHuella(modulo) {
  const { derecha, frente } = ejes(modulo.mesh.rotation.y);
  const mx = modulo.dimensiones.x / 2;
  const mz = modulo.dimensiones.z / 2;
  return [[-mx, -mz], [mx, -mz], [mx, mz], [-mx, mz]].map(([x, z]) =>
    modulo.mesh.position.clone()
      .add(derecha.clone().multiplyScalar(x))
      .add(frente.clone().multiplyScalar(z)));
}

// Las medidas se muestran en cm, como en los planos: 0.425 m → "42.5 cm"
function formatear(metros) {
  return `${Number((metros * 100).toFixed(1))} cm`;
}

export function crearCotas({ scene, camera, renderer, modulos }) {
  const materiales = {
    grupo: new THREE.LineBasicMaterial({ color: COLOR_GRUPO }),
    individual: new THREE.LineBasicMaterial({ color: COLOR_INDIVIDUAL })
  };

  let cotas = [];            // las cotas dibujadas ahora: { linea, centro, texto, estilo }
  const etiquetas = [];      // divs HTML que se reciclan entre recálculos
  const posA = new THREE.Vector3();
  const posB = new THREE.Vector3();
  const enPantalla = new THREE.Vector3();

  // ¿La salida (R) de "a" está pegada a la entrada (L) de "b"?
  function estanUnidos(a, b) {
    const salida = anclaje(a, 'R');
    const entrada = anclaje(b, 'L');
    salida.objeto.getWorldPosition(posA);
    entrada.objeto.getWorldPosition(posB);
    if (posA.distanceTo(posB) > TOLERANCIA_UNION) return false;

    // Además deben mirarse de frente (ángulos opuestos), como los deja el snap.
    // Así no cuenta si solo coinciden en un punto por casualidad.
    const anguloSalida = a.anguloEnMundo(salida);
    const anguloEntrada = b.anguloEnMundo(entrada);
    return Math.abs(diferenciaAngulo(anguloSalida, anguloEntrada + Math.PI)) < TOLERANCIA_ANGULO;
  }

  // Arma las filas: cadenas de módulos unidos de entrada a salida (pueden dar vuelta en esquinas)
  function armarFilas(medibles) {
    const siguiente = new Map(); // módulo → el que está pegado a su salida
    const tieneAnterior = new Set();

    for (const a of medibles) {
      for (const b of medibles) {
        if (a !== b && estanUnidos(a, b)) {
          siguiente.set(a, b);
          tieneAnterior.add(b);
        }
      }
    }

    // Cada fila empieza en un módulo sin nadie en su entrada y avanza hacia las salidas
    const filas = [];
    for (const inicio of medibles) {
      if (tieneAnterior.has(inicio)) continue;
      const fila = [inicio];
      let actual = inicio;
      // El límite de largo es solo un seguro contra ciclos (no deberían existir)
      while (siguiente.has(actual) && fila.length <= medibles.length) {
        actual = siguiente.get(actual);
        fila.push(actual);
      }
      filas.push(fila);
    }
    return filas;
  }

  // Parte una fila en paredes (tramos rectos). La esquina pertenece a las dos paredes que une.
  // Ejemplo: [A, B, Esquinero, C, D] → [A, B, Esquinero] y [Esquinero, C, D]
  function partirEnParedes(fila) {
    const paredes = [];
    let actual = [];
    fila.forEach((modulo, i) => {
      actual.push(modulo);
      if (esEsquina(modulo) && i < fila.length - 1) {
        paredes.push(actual);
        actual = [modulo]; // la esquina también empieza la siguiente pared
      }
    });
    paredes.push(actual);
    return paredes;
  }

  // Dibuja una cota frente a un tramo recto de módulos (o frente a un solo módulo)
  function dibujarCota(tramo, margen, estilo) {
    // La dirección del tramo la marca un módulo normal (el esquinero está girado respecto a una
    // de sus dos paredes). Si el tramo es solo un esquinero, se usa el esquinero.
    const normales = tramo.filter((m) => !esEsquina(m));
    const referencia = normales[0] ?? tramo[0];
    const { derecha, frente } = ejes(referencia.mesh.rotation.y);

    // Cualquier punto del piso = s·derecha + t·frente. Con dot() se obtienen s y t de un punto.
    // s: el tramo va del punto más a la izquierda al más a la derecha.
    //    Normales: sus anclajes L y R. Esquinas: las esquinas de su huella.
    let s0 = Infinity;
    let s1 = -Infinity;
    for (const m of tramo) {
      const puntos = esEsquina(m)
        ? esquinasHuella(m)
        : [anclaje(m, 'L').objeto.getWorldPosition(new THREE.Vector3()),
           anclaje(m, 'R').objeto.getWorldPosition(new THREE.Vector3())];
      for (const p of puntos) {
        const s = p.dot(derecha);
        s0 = Math.min(s0, s);
        s1 = Math.max(s1, s);
      }
    }

    // t: frente a la cara más adelantada (con jaladeras) de los módulos normales, más el margen.
    // El esquinero no cuenta: su otro brazo sale hacia el frente de esta pared y empujaría la cota
    // hasta la otra pared. Si el tramo es solo un esquinero, se usa su huella.
    let t = -Infinity;
    for (const m of normales.length ? normales : tramo) {
      for (const p of esquinasHuella(m)) t = Math.max(t, p.dot(frente));
    }
    t += margen;

    const punto = (s, tt) => derecha.clone().multiplyScalar(s)
      .add(frente.clone().multiplyScalar(tt)).setY(ALTURA);

    // LineSegments une los puntos de dos en dos: línea principal + un remate en cada punta
    const geometria = new THREE.BufferGeometry().setFromPoints([
      punto(s0, t), punto(s1, t),
      punto(s0, t - REMATE), punto(s0, t + REMATE),
      punto(s1, t - REMATE), punto(s1, t + REMATE)
    ]);
    const linea = new THREE.LineSegments(geometria, materiales[estilo]);
    scene.add(linea);

    cotas.push({ linea, centro: punto((s0 + s1) / 2, t), texto: formatear(s1 - s0), estilo });
  }

  // Borra las cotas anteriores (las etiquetas no se borran: se reciclan)
  function limpiar() {
    for (const c of cotas) {
      scene.remove(c.linea);
      c.linea.geometry.dispose(); // los materiales son compartidos y se quedan
    }
    cotas = [];
  }

  function obtenerEtiqueta(i) {
    if (!etiquetas[i]) {
      const div = document.createElement('div');
      div.style.cssText = 'position:absolute; z-index:10; pointer-events:none;' +
        'transform:translate(-50%, -50%); padding:1px 6px; border-radius:4px; font:12px sans-serif;';
      document.body.appendChild(div);
      etiquetas[i] = div;
    }
    return etiquetas[i];
  }

  // Se llama cuando cambia algo en la escena (mover, rotar, borrar, seleccionar...)
  function recalcular(seleccionado) {
    limpiar();

    // Se trabaja con las instancias de ModuloGabinete, no con los mesh
    const medibles = modulos.map((m) => m.userData.modulo).filter(esMedible);

    for (const fila of armarFilas(medibles)) {
      for (const pared of partirEnParedes(fila)) {
        // Un módulo solo no es "grupo", y una pared hecha solo de esquinas no tiene qué medir
        if (pared.length >= 2 && pared.some((m) => !esEsquina(m))) {
          dibujarCota(pared, MARGEN_GRUPO, 'grupo');
        }
      }
    }

    const sel = seleccionado?.userData.modulo; // ?. por si no hay nada seleccionado
    if (sel && esMedible(sel)) dibujarCota([sel], MARGEN_INDIVIDUAL, 'individual');

    // Prepara una etiqueta por cota y oculta las que sobran
    etiquetas.forEach((div) => { div.style.display = 'none'; });
    cotas.forEach((c, i) => {
      const div = obtenerEtiqueta(i);
      div.textContent = c.texto;
      div.style.background = c.estilo === 'grupo' ? 'rgba(0,0,0,0.65)' : 'rgba(255,170,0,0.9)';
      div.style.color = c.estilo === 'grupo' ? '#fff' : '#000';
    });
  }

  // Se llama en cada frame: la cámara se mueve, así que las etiquetas se reacomodan
  function actualizarEtiquetas() {
    const rect = renderer.domElement.getBoundingClientRect();
    cotas.forEach((c, i) => {
      const div = etiquetas[i];
      enPantalla.copy(c.centro).project(camera); // de metros a pantalla (-1 a 1)
      if (enPantalla.z > 1) { div.style.display = 'none'; return; } // detrás de la cámara
      div.style.display = 'block';
      div.style.left = `${rect.left + (enPantalla.x + 1) / 2 * rect.width}px`;
      div.style.top = `${rect.top + (1 - enPantalla.y) / 2 * rect.height}px`;
    });
  }

  return { recalcular, actualizarEtiquetas };
}
