import * as THREE from 'three';
import { obtenerModelo } from './catalogo.js';

export class ModuloGabinete {
  constructor({ tipo, posicion = new THREE.Vector3() }) {
    this.tipo = tipo;

    const modelo = obtenerModelo(tipo);

    // Materiales propios para que el resaltado no afecte a otras copias
    modelo.traverse((hijo) => {
      if (hijo.isMesh) hijo.material = hijo.material.clone();
    });

    // Se mide donde quedó la geometría y se mueve el modelo para que
    // el pivote caiga en el centro de la huella, con la base en y = 0
    const caja = new THREE.Box3().setFromObject(modelo);
    const centro = caja.getCenter(new THREE.Vector3());
    modelo.position.set(-centro.x, -caja.min.y, -centro.z);

    this.dimensiones = caja.getSize(new THREE.Vector3());

    // El contenedor es lo que se mueve, se arrastra y se rota
    this.mesh = new THREE.Group();
    this.mesh.add(modelo);
    this.mesh.userData.modulo = this;

    // Los anclajes se preparan aquí, mientras el contenedor sigue en el origen y sin girar
    this.anchors = this.#prepararAnchors();

    this.mesh.position.copy(posicion);
  }

  // Busca los Empties "Snap_*" y calcula hacia dónde mira cada uno.
  // La dirección se deduce de su posición: un anclaje en la cara izquierda del
  // módulo mira hacia la izquierda. No se usa el nombre (L, R, B) porque el
  // esquinero tiene su "R" en la cara de atrás, no a la derecha.
  //
  // Cada anclaje queda como { objeto, angulo, lado }:
  //   objeto: el Empty (se sigue usando para saber su posición en el mundo)
  //   angulo: hacia dónde mira, en radianes, medido en el módulo SIN girar.
  //           0 = al frente (+Z), π/2 = derecha (+X), π = atrás (-Z), -π/2 = izquierda (-X)
  //   lado:   'L', 'R' o 'B', según el nombre del Empty
  #prepararAnchors() {
    this.mesh.updateMatrixWorld(true); // asegura que las posiciones ya incluyan el ajuste de pivote

    const anchors = [];
    this.mesh.traverse((hijo) => {
      if (!hijo.name.startsWith('Snap_')) return;

      // Posición del anclaje respecto al centro de la huella
      const p = hijo.getWorldPosition(new THREE.Vector3());
      this.mesh.worldToLocal(p);

      // Se queda con el eje en el que más se aleja del centro: esa es su cara
      const direccion = Math.abs(p.x) > Math.abs(p.z)
        ? new THREE.Vector3(Math.sign(p.x), 0, 0)
        : new THREE.Vector3(0, 0, Math.sign(p.z));

      anchors.push({
        objeto: hijo,
        // atan2(x, z): mismo criterio de ángulos que rotation.y y el gizmo
        angulo: Math.atan2(direccion.x, direccion.z),
        // 'L', 'R' o 'B', tomado del nombre ("Snap_LEsq" → 'L'). El snap no lo usa (se guía por
        // la cara), pero las cotas sí: L es la entrada de una fila y R la salida, también en el
        // esquinero, donde R está en el frente y no a la derecha.
        lado: hijo.name.charAt(5)
      });
    });
    return anchors;
  }

  // Libera la memoria de la tarjeta gráfica al borrar el módulo.
  // Solo los materiales: son propios de esta copia. La geometría la comparten
  // todas las copias del mismo tipo, así que no se toca.
  liberar() {
    this.mesh.traverse((hijo) => {
      if (hijo.isMesh) hijo.material.dispose();
    });
  }

  // Hacia dónde mira un anclaje en el mundo: su ángulo propio más lo que esté girado el módulo
  anguloEnMundo(anchor) {
    return anchor.angulo + this.mesh.rotation.y;
  }

  // Las 4 esquinas de la huella (el rectángulo que ocupa en el piso), en coordenadas del mundo,
  // ya giradas. "margen" la encoge por cada lado; sirve para que un módulo pegado justo al
  // borde del piso no cuente como "fuera" por un error de redondeo.
  esquinasHuella(margen = 0) {
    const giro = this.mesh.rotation.y;
    const derecha = new THREE.Vector3(Math.cos(giro), 0, -Math.sin(giro));
    const frente = new THREE.Vector3(Math.sin(giro), 0, Math.cos(giro));
    const mx = this.dimensiones.x / 2 - margen;
    const mz = this.dimensiones.z / 2 - margen;
    return [[-mx, -mz], [mx, -mz], [mx, mz], [-mx, mz]].map(([x, z]) =>
      this.mesh.position.clone()
        .add(derecha.clone().multiplyScalar(x))
        .add(frente.clone().multiplyScalar(z)));
  }
}

