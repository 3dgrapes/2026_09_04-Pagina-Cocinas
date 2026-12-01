import { DEFINICIONES, formatoPrecio } from './catalogo.js';

// Panel de presupuesto: cuenta cuántos módulos hay de cada tipo en la escena,
// muestra el subtotal de cada tipo y el costo total.
// Los precios salen de DEFINICIONES (catalogo.js): para cambiar un precio solo se edita ahí.

export function crearPresupuesto({ modulos, contenedor }) {
  let ultimoHtml = ''; // para no reescribir el panel si nada cambió

  // Se llama cada vez que la escena cambia (agregar, borrar, mover...)
  function actualizar() {
    // 1. Contar módulos por tipo. Map: tipo → cantidad
    const cantidades = new Map();
    for (const mesh of modulos) {
      const tipo = mesh.userData.modulo.tipo;
      cantidades.set(tipo, (cantidades.get(tipo) ?? 0) + 1); // ?? 0: si no había, empieza en 0
    }

    // 2. Una fila por tipo presente, en el mismo orden que el catálogo
    let total = 0;
    let filas = '';
    for (const def of DEFINICIONES) {
      const cantidad = cantidades.get(def.tipo);
      if (!cantidad) continue; // este tipo no está en la escena

      const subtotal = cantidad * def.precio;
      total += subtotal;
      filas += `
        <tr>
          <td>${def.nombre}</td>
          <td style="text-align:center">${cantidad}</td>
          <td style="text-align:right">${formatoPrecio.format(subtotal)}</td>
        </tr>`;
    }

    // 3. Armar el HTML (si no hay módulos, un mensaje en lugar de la tabla vacía)
    const html = filas
      ? `<table style="border-collapse:collapse; width:100%">
           <tr style="opacity:0.7"><th style="text-align:left">Módulo</th><th>Cant.</th><th style="text-align:right">Subtotal</th></tr>
           ${filas}
           <tr style="border-top:1px solid #fff8; font-weight:bold">
             <td>Total</td>
             <td style="text-align:center">${modulos.length}</td>
             <td style="text-align:right">${formatoPrecio.format(total)}</td>
           </tr>
         </table>`
      : '<div style="opacity:0.7">Agrega módulos para ver el presupuesto.</div>';

    // Durante un arrastre esto se llama muchas veces por segundo; solo se toca la página
    // cuando el contenido realmente cambia
    if (html !== ultimoHtml) {
      contenedor.innerHTML = html;
      ultimoHtml = html;
    }
  }

  actualizar(); // estado inicial: sin módulos
  return { actualizar };
}
