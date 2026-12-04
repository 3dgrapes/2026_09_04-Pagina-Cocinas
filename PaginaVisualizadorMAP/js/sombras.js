import * as THREE from 'three';

// Sombras "congeladas": la luz direccional proyecta las sombras de los módulos sobre el piso.
//
// Cómo funciona una sombra en Three.js: antes de dibujar la escena, la luz la "fotografía" desde
// su punto de vista (el mapa de sombras) para saber qué está tapado. Normalmente se repite cada cuadro.
// Aquí casi nada se mueve (solo la cámara, y la cámara no cambia las sombras), así que la foto
// se toma solo cuando algo cambia: agregar, mover, girar o borrar un módulo, o cambiar el piso.
// Mientras solo se gira la cámara, las sombras no cuestan nada.

const TAMANO_MAPA = 2048;   // resolución del mapa de sombras: más = bordes más finos, más memoria
const DISTANCIA_LUZ = 20;   // qué tan lejos se pone la luz del centro (solo importa su dirección)
const MARGEN = 1;           // m extra alrededor del piso, para que no se corte la sombra en las orillas

export function crearSombras({ renderer, luz, piso }) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // la clave: no recalcular cada cuadro

  // La dirección de la luz es la que ya tiene (desde su posición hacia el centro)
  const direccion = luz.position.clone().normalize();

  luz.castShadow = true;
  luz.shadow.mapSize.set(TAMANO_MAPA, TAMANO_MAPA);
  // Evitan el "acné de sombra": rayitas oscuras cuando una cara se sombrea a sí misma por redondeo
  luz.shadow.bias = -0.0005;
  luz.shadow.normalBias = 0.02;

  piso.mesh.receiveShadow = true;

  // Pide recalcular la sombra en el siguiente cuadro (se llama cuando la escena cambia)
  function actualizar() {
    renderer.shadowMap.needsUpdate = true;
  }

  // La "cámara" de la sombra es una caja: solo lo que queda dentro proyecta sombra.
  // Se ajusta al tamaño del piso, para que la resolución se reparta solo donde hace falta.
  function ajustarAlPiso() {
    const limites = piso.obtenerLimites();
    const centro = limites.getCenter(new THREE.Vector3());
    // Medio diagonal del piso (y de la altura de los módulos): cubre el piso desde cualquier ángulo de la luz
    const radio = limites.getSize(new THREE.Vector3()).setY(2.5).length() / 2 + MARGEN;

    luz.target.position.copy(centro);
    luz.target.updateMatrixWorld(); // el target no está en la escena: hay que actualizarlo a mano
    luz.position.copy(centro).addScaledVector(direccion, DISTANCIA_LUZ);

    const camara = luz.shadow.camera;
    camara.left = -radio;
    camara.right = radio;
    camara.top = radio;
    camara.bottom = -radio;
    camara.near = DISTANCIA_LUZ - radio;
    camara.far = DISTANCIA_LUZ + radio;
    camara.updateProjectionMatrix();
    actualizar();
  }

  // Un módulo nuevo: todas sus piezas proyectan sombra y también la reciben (una puerta sobre otra)
  function agregarModulo(mesh) {
    mesh.traverse((hijo) => {
      if (hijo.isMesh) {
        hijo.castShadow = true;
        hijo.receiveShadow = true;
      }
    });
    actualizar();
  }

  // Para el modo de calidad baja. Se apaga la sombra de la luz (no renderer.shadowMap.enabled):
  // así Three.js nota el cambio y reconstruye los materiales solo; con shadowMap.enabled no lo nota
  function activar(encendidas) {
    luz.castShadow = encendidas;
    actualizar();
  }

  ajustarAlPiso();
  return { actualizar, ajustarAlPiso, agregarModulo, activar };
}
