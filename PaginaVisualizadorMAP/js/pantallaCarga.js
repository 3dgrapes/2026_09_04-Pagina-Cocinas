// Pantalla de carga: cubre la página mientras se descargan los modelos (~16 MB).
// El HTML ya está en index.html (#pantallaCarga), visible desde el inicio: así aparece incluso
// antes de que termine de cargar Three.js. Aquí solo se actualiza y se oculta.

export function crearPantallaCarga() {
  const pantalla = document.getElementById('pantallaCarga');
  const barra = document.getElementById('cargaBarra');
  const texto = document.getElementById('cargaTexto');
  const error = document.getElementById('cargaError');
  const botones = document.getElementById('cargaBotones');
  const botonReintentar = document.getElementById('botonReintentar');
  const botonContinuar = document.getElementById('botonContinuar');

  // Se pasa tal cual a precargarCatalogo()
  function progreso({ terminados, total, fraccion }) {
    barra.style.width = `${Math.round(fraccion * 100)}%`;
    texto.textContent = `Cargando modelos… ${terminados} de ${total}`;
  }

  // Muestra qué modelos fallaron y espera a que el usuario decida.
  // Devuelve una promesa que se cumple al apretar "Continuar sin ellos": así index.html puede
  // hacer "await" y seguir justo ahí. "Reintentar" recarga la página (la promesa nunca se cumple).
  // puedeContinuar: false si no cargó ningún modelo (no hay nada con qué trabajar).
  function mostrarError(nombres, puedeContinuar) {
    barra.classList.add('bg-danger');
    barra.classList.remove('progress-bar-animated');
    texto.textContent = 'No se pudieron cargar todos los modelos.';
    error.textContent = `Fallaron: ${nombres.join(', ')}. Revisa tu conexión a internet y vuelve a intentar.`;
    error.classList.remove('d-none');
    botones.classList.remove('d-none');
    botonContinuar.classList.toggle('d-none', !puedeContinuar);

    botonReintentar.addEventListener('click', () => location.reload());
    return new Promise((resolver) => {
      botonContinuar.addEventListener('click', resolver);
    });
  }

  // Se desvanece (transición en css/estilos.css) y después se quita de la página
  function ocultar() {
    pantalla.classList.add('oculta');
    pantalla.addEventListener('transitionend', () => pantalla.remove(), { once: true });
  }

  return { progreso, mostrarError, ocultar };
}
