import * as THREE from 'three';

// Silueta verde: mientras se arrastra o gira un módulo, muestra dónde (y con qué giro) va a
// quedar si se suelta en ese momento, porque cerca hay un anclaje con el cual unirse.
// Verde para no confundirla: rojo = no válido, naranja = selección, azul = hover.
const COLOR_SILUETA = 0x22dd66;

export function crearSilueta(scene) {
  // Caja de 1 x 1 x 1 con la base en y = 0 (como los módulos); se estira con scale al tamaño de cada uno.
  // EdgesGeometry se queda solo con las aristas: una caja "de alambre"
  const geometria = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
  const linea = new THREE.LineSegments(geometria, new THREE.LineBasicMaterial({
    color: COLOR_SILUETA,
    depthTest: false   // se dibuja encima de todo: si no, el propio módulo la taparía
  }));
  linea.renderOrder = 1; // se dibuja después del resto de la escena
  linea.visible = false;
  scene.add(linea);

  // modulo: el ModuloGabinete (para su tamaño); posicion y giro: dónde quedaría
  function mostrar(modulo, posicion, giro) {
    linea.scale.copy(modulo.dimensiones);
    linea.position.copy(posicion);
    linea.rotation.y = giro;
    linea.visible = true;
  }

  function ocultar() {
    linea.visible = false;
  }

  return { mostrar, ocultar };
}
