import * as THREE from 'three';

// Plantillas de piso. Igual que DEFINICIONES en catalogo.js: para agregar una forma nueva,
// se agrega una entrada y aparece sola en el menú.
//
// contorno(ancho, fondo, brazo) devuelve las esquinas del piso como [x, z], en orden, recorriendo
// el borde. El centro del rectángulo que lo encierra queda en (0, 0).
// Ejes: x crece a la derecha, z crece hacia el frente (hacia la cámara al inicio).
// "brazo" es lo ancho de la parte angosta de la L y de la U. El rectángulo no lo usa.
export const PLANTILLAS = [
  {
    tipo: 'rectangulo',
    nombre: 'Rectángulo',
    usaBrazo: false,
    contorno: (a, f) => [[-a/2, -f/2], [a/2, -f/2], [a/2, f/2], [-a/2, f/2]]
  },
  {
    // Brazo vertical a la izquierda y brazo horizontal al frente:
    //  ┌──┐
    //  │  └─────┐
    //  └────────┘
    tipo: 'L',
    nombre: 'L',
    usaBrazo: true,
    valida: (a, f, b) => b < a && b < f,
    contorno: (a, f, b) => [
      [-a/2, -f/2], [-a/2 + b, -f/2], [-a/2 + b, f/2 - b],
      [a/2, f/2 - b], [a/2, f/2], [-a/2, f/2]
    ]
  },
  {
    // Dos brazos verticales unidos al frente:
    //  ┌──┐    ┌──┐
    //  │  └────┘  │
    //  └──────────┘
    tipo: 'U',
    nombre: 'U',
    usaBrazo: true,
    valida: (a, f, b) => 2 * b < a && b < f,
    contorno: (a, f, b) => [
      [-a/2, -f/2], [-a/2 + b, -f/2], [-a/2 + b, f/2 - b],
      [a/2 - b, f/2 - b], [a/2 - b, -f/2], [a/2, -f/2],
      [a/2, f/2], [-a/2, f/2]
    ]
  }
];

const COLOR_PISO = 0x6e6e6e; // gris medio: los gabinetes (claros) resaltan, sin perderse con el fondo (0x2b2b2b)
const COLOR_PARED = 0xd8d8d8;

// ¿El punto (x, z) está dentro del contorno? Método del rayo: se cuenta cuántos bordes
// cruza una línea que sale del punto hacia la derecha. Impar = dentro, par = fuera.
function puntoDentro(x, z, contorno) {
  let dentro = false;
  for (let i = 0, j = contorno.length - 1; i < contorno.length; j = i++) {
    const [xi, zi] = contorno[i];
    const [xj, zj] = contorno[j];
    const cruza = (zi > z) !== (zj > z) &&
      x < (xj - xi) * (z - zi) / (zj - zi) + xi;
    if (cruza) dentro = !dentro;
  }
  return dentro;
}

export function crearPiso(scene) {
  // Material único para todas las paredes. side: FrontSide (el valor por defecto) significa que
  // un plano solo se dibuja por su cara de enfrente. Cada pared se gira para que esa cara mire
  // hacia DENTRO del cuarto: vista desde afuera, se ve su espalda y la tarjeta gráfica no la dibuja.
  // Así las paredes que quedan entre la cámara y la cocina desaparecen solas, y las del fondo se ven.
  const materialPared = new THREE.MeshStandardMaterial({ color: COLOR_PARED, side: THREE.FrontSide });

  const mesh = new THREE.Mesh(
    new THREE.BufferGeometry(), // se reemplaza en configurar()
    new THREE.MeshStandardMaterial({ color: COLOR_PISO })
  );
  mesh.rotation.x = -Math.PI / 2; // la figura se dibuja "parada" (plano XY) y se acuesta
  scene.add(mesh);

  const paredes = new THREE.Group();
  scene.add(paredes);

  let contorno = [];
  let bordes = [];   // un borde por pared: { x1, z1, x2, z2, largo, nx, nz } (n = hacia dentro)
  const limites = new THREE.Box3();
  let alturaParedes = 2.4;
  let conParedes = false;

  // Cambia la forma y el tamaño del piso. Devuelve false si las medidas no tienen sentido
  // para esa plantilla (por ejemplo, un brazo más ancho que el piso) y entonces no cambia nada.
  function configurar({ plantilla, ancho, fondo, brazo }) {
    const p = PLANTILLAS.find((pl) => pl.tipo === plantilla);
    if (!p || !(ancho > 0 && fondo > 0)) return false;
    if (p.usaBrazo && !(brazo > 0 && p.valida(ancho, fondo, brazo))) return false;

    contorno = p.contorno(ancho, fondo, brazo);

    // Shape trabaja en 2D (x, y). Al acostar el piso con rotation.x = -90°, la "y" de la figura
    // termina apuntando hacia -z del mundo; por eso se le pasa -z
    const figura = new THREE.Shape(contorno.map(([x, z]) => new THREE.Vector2(x, -z)));
    mesh.geometry.dispose(); // la geometría anterior ya no sirve
    mesh.geometry = new THREE.ShapeGeometry(figura);

    // Caja que encierra al piso: la usan la cámara, el tope del arrastre y la colocación
    limites.makeEmpty();
    for (const [x, z] of contorno) limites.expandByPoint(new THREE.Vector3(x, 0, z));

    calcularBordes();
    construirParedes();
    return true;
  }

  // Un borde por cada lado del contorno, con la dirección que apunta hacia DENTRO del cuarto (nx, nz).
  // Lo usan las paredes (para mirar hacia dentro) y el snap a paredes de arrastre.js
  function calcularBordes() {
    bordes = contorno.map(([x1, z1], i) => {
      const [x2, z2] = contorno[(i + 1) % contorno.length]; // el último borde cierra con el primero
      const largo = Math.hypot(x2 - x1, z2 - z1);

      // Hacia dónde está el interior: una de las dos perpendiculares al borde.
      // Se prueba un punto un poco hacia un lado; si no queda dentro, es el otro lado.
      let nx = -(z2 - z1) / largo;
      let nz = (x2 - x1) / largo;
      if (!puntoDentro((x1 + x2) / 2 + nx * 0.01, (z1 + z2) / 2 + nz * 0.01, contorno)) { nx = -nx; nz = -nz; }

      return { x1, z1, x2, z2, largo, nx, nz };
    });
  }

  // Una pared (plano) por cada borde del contorno
  function construirParedes() {
    for (const pared of paredes.children) pared.geometry.dispose();
    paredes.clear();

    for (const b of bordes) {
      const pared = new THREE.Mesh(new THREE.PlaneGeometry(b.largo, alturaParedes), materialPared);
      pared.position.set((b.x1 + b.x2) / 2, alturaParedes / 2, (b.z1 + b.z2) / 2);
      // Un plano mira a +Z; se gira para que mire al interior (mismo criterio que rotation.y de los módulos)
      pared.rotation.y = Math.atan2(b.nx, b.nz);
      paredes.add(pared);
    }
    paredes.visible = conParedes;
  }

  function mostrarParedes(mostrar) {
    conParedes = mostrar;
    paredes.visible = mostrar;
  }

  function cambiarAlturaParedes(altura) {
    if (!(altura > 0)) return;
    alturaParedes = altura;
    construirParedes();
  }

  // Caja alineada a los ejes que encierra todo el piso (en la L y la U incluye el hueco)
  function obtenerLimites() {
    return limites.clone();
  }

  // ¿Una huella (4 esquinas de un rectángulo, quizá girado) cabe completa en el piso?
  // Basta con dos pruebas, porque las paredes son rectas:
  //   1. Sus 4 esquinas están dentro del contorno.
  //   2. Ninguna esquina del piso se mete dentro de la huella (eso pasa, por ejemplo, si el
  //      módulo tapa la esquina interior de la L: sus 4 esquinas quedan dentro, pero él no).
  function contieneHuella(esquinas) {
    if (!esquinas.every((p) => puntoDentro(p.x, p.z, contorno))) return false;

    // Ejes de la huella: dos lados que salen de la primera esquina
    const origen = esquinas[0];
    const ladoA = esquinas[1].clone().sub(origen);
    const ladoB = esquinas[3].clone().sub(origen);
    const largoA = ladoA.lengthSq();
    const largoB = ladoB.lengthSq();
    const v = new THREE.Vector3();

    return !contorno.some(([x, z]) => {
      v.set(x - origen.x, 0, z - origen.z);
      // Posición de la esquina del piso medida sobre cada lado (0 a 1 = dentro de la huella)
      const a = v.dot(ladoA) / largoA;
      const b = v.dot(ladoB) / largoB;
      return a > 0 && a < 1 && b > 0 && b < 1;
    });
  }

  return {
    mesh, configurar, mostrarParedes, cambiarAlturaParedes, obtenerLimites, contieneHuella,
    obtenerBordes: () => bordes
  };
}
