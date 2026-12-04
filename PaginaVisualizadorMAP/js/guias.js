import * as THREE from 'three';

// Guías de alineación (como en Google Docs): mientras se arrastra un módulo, líneas que muestran
// que uno de sus bordes o su centro está alineado con el de otro módulo.
// Magenta para no confundirla: rojo = no válido, naranja = selección, azul = hover, verde = silueta.
const COLOR_GUIA = 0xff44cc;
const ALTURA = 0.02;      // un poco sobre el piso (y sobre las cotas, que van a 0.01)
const EXTENSION = 0.10;   // la guía sobresale 10 cm de los módulos, para que se note dónde empieza

export function crearGuias(scene) {
  const material = new THREE.LineBasicMaterial({
    color: COLOR_GUIA,
    depthTest: false   // se dibuja encima de los módulos: la guía cruza por ellos
  });
  const lineas = new THREE.LineSegments(new THREE.BufferGeometry(), material);
  lineas.renderOrder = 1;
  lineas.visible = false;
  scene.add(lineas);

  // guias: [{ x1, z1, x2, z2 }], cada una paralela al eje X o al eje Z
  function mostrar(guias) {
    if (guias.length === 0) { ocultar(); return; }
    const puntos = [];
    for (const g of guias) {
      // Se alarga un poco por cada punta, en la dirección de la propia línea
      const largo = Math.hypot(g.x2 - g.x1, g.z2 - g.z1) || 1;
      const dx = (g.x2 - g.x1) / largo * EXTENSION;
      const dz = (g.z2 - g.z1) / largo * EXTENSION;
      puntos.push(new THREE.Vector3(g.x1 - dx, ALTURA, g.z1 - dz));
      puntos.push(new THREE.Vector3(g.x2 + dx, ALTURA, g.z2 + dz));
    }
    lineas.geometry.dispose(); // las guías cambian en cada movimiento del mouse
    lineas.geometry = new THREE.BufferGeometry().setFromPoints(puntos);
    lineas.visible = true;
  }

  function ocultar() {
    lineas.visible = false;
  }

  return { mostrar, ocultar };
}
