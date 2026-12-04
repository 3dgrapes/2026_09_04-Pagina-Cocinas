import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

// Aquí se define toda la información de los módulos presentes. Si vas a poner módulos nuevos, solo agrega una nueva entrada que siga el formato de los demás módulos:
// {tipo, nombre, archivo, precio}
// precio: en pesos mexicanos, sin signo ni comas (ej. 4500). El formato "$4,500.00" se pone al mostrarlo.
// ⚠ PRECIOS DE EJEMPLO: reemplazar por los precios reales del negocio.
export const DEFINICIONES = [
    {tipo: 'alacena', nombre: 'Alacena', archivo: 'models/Alacena.glb', precio: 3500},
    {tipo: 'cajonPuertas', nombre: 'Gabinete de cajón y puertas', archivo: 'models/CajoneraCajonPuertas.glb', precio: 5200},
    {tipo: 'cajoneraChica', nombre: 'Cajonera Chica', archivo: 'models/CajoneraChica.glb', precio: 4100},
    {tipo: 'cajoneraGrande', nombre: 'Cajonera Grande', archivo: 'models/CajoneraGrande.glb', precio: 5800},
    {tipo: 'especiero', nombre: 'Especiero', archivo: 'models/Especiero.glb', precio: 2900},
    {tipo: 'esquinero', nombre: 'Esquinero', archivo: 'models/Esquinero.glb', precio: 6500},
    {tipo: 'puertas', nombre: 'Gabinete de Puertas', archivo: 'models/GabinetePuertas.glb', precio: 4500},
    {tipo: 'isla', nombre: 'Isla', archivo: 'models/Isla.glb', precio: 9800},
    {tipo: 'sink', nombre: 'Sink', archivo: 'models/Sink.glb', precio: 5500}
]

// Formato de dinero: 12500 → "$12,500.00". Intl.NumberFormat es del navegador: ya sabe
// poner comas, decimales y el signo según el país ('es-MX') y la moneda ('MXN').
export const formatoPrecio = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

// Ajustes a materiales que vienen de Blender, por nombre de material.
// Wood: la textura de rugosidad (Poliigon) promedia 0.32, que es madera barnizada muy brillante:
// refleja demasiado el ambiente. En glTF la rugosidad final es factor × textura y el factor no
// pasa de 1, así que desde Blender no se puede subir. Se quita la textura y se pone un valor fijo
// (más mate, como melamina). La textura de metal es la misma imagen, pero sigue como metalnessMap.
const AJUSTES_MATERIAL = {
    Wood: { roughnessMap: null, roughness: 0.65 }
};

function ajustarMateriales(modelo) {
    modelo.traverse((hijo) => {
        const ajuste = hijo.isMesh && AJUSTES_MATERIAL[hijo.material.name];
        if (!ajuste) return;
        Object.assign(hijo.material, ajuste); // copia cada propiedad del ajuste al material
        hijo.material.needsUpdate = true;     // quitar una textura cambia el shader: hay que recompilarlo
    });
}

const modelos = new Map(); // Para guardar relaciones entre tipos y los modelos en escena

// Precarga todos los modelos para utilizarse
export async function precargarCatalogo() {                 // Es async porque corre en el background
    const loader = new GLTFLoader();                        // Loader para cargar los modelos
    await Promise.all(DEFINICIONES.map(async (def) =>{      // Await Promise hace que se carguen todos los modelos primero
        const gtlf = await loader.loadAsync(def.archivo);   // Se cargan todos los modelos usando el Loader. El await loader.LoaderAsync hace que la funcion en si sea async tambien.
        ajustarMateriales(gtlf.scene);                      // Antes de guardarlo: así todas las copias heredan el ajuste
        modelos.set(def.tipo, gtlf.scene);                // Se guarda el tipo del gabinete y el objeto relacionado en la escena en el Map de arriba.
    }));
}

export function obtenerModelo(tipo) {                       // Obtiene el modelo basado en un tipo entrada
  const base = modelos.get(tipo);                           // Busca el tipo del modelo y guarda la referencia al mesh almacendado en modelos.
  if (!base) throw new Error(`Tipo desconocido: ${tipo}`);  // Da error si los modelos aun no cargan O si no existe el tipo de modelo pedido 
  return base.clone();                                      // Si no hay errores, crea una nueva instancia independiente de modelo buscado.
}

