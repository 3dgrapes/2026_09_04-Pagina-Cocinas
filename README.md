# Visualizador 3D de módulos de cocina

Aplicación web que permite visualizar módulos de cocina en 3D y combinarlos mediante snapping para planear el layout de una cocina, directamente desde el navegador y sin instalar nada.

## Cómo ejecutar

Requiere [Docker](https://www.docker.com/products/docker-desktop/) instalado.

```bash
docker build -t visualizador-cocina .
docker run -d --name visualizador -p 8080:80 visualizador-cocina
```

Después abre `http://localhost:8080` en el navegador.

La aplicación carga Three.js y Bootstrap desde un CDN, por lo que necesita conexión a internet.

## Enlaces del proyecto

- **Repositorio:** https://github.com/3dgrapes/2026_09_04-Pagina-Cocinas
- **Tablero:** https://github.com/users/3dgrapes/projects/1/views/1
- **Documentación:** [docs/](docs/README.md)

## Trazabilidad

| Historia | Issue | Pull request |
|---|---|---|
| Ejecutar con Docker | #3 | #9 |
| Catálogo de módulos | #2 | #11 |
| Eliminación de módulos | #6 | #12 |
| Rotación de módulos | #7 | #16 |
| Snap con rotación | #4 | #16 |
| Ancho total de los módulos conectados | #5 | #21 |
| Presupuesto | #13 | #22 |
| Mejora de la interfaz | #14 | #23 |
| Plantillas de piso y paredes | #20 | #25 |
| Mejoras de arrastre y snapping | #26 | #27 |
| Iluminación, sombras y modo de calidad | #30 | #31 |
| Pantalla de carga | #24 | #32 |