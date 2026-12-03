# Reingeniería de Software: Simulador Óptico y Planetario Topocéntrico sobre D3-Celestial

## 1. Identificación y Selección del Repositorio
* **Repositorio original:** `https://github.com/ofrohn/d3-celestial`
* **Repositorio modificado (Fork):** `https://github.com/fl0AtCode/celestial` (rama `reingenieria-optica`)
* **Justificación de la elección:** El proyecto base ofrece un motor cartográfico astronómico preciso y liviano desarrollado en JavaScript puro sobre D3.js, sin dependencias de compilación complejas. Esta separación nativa entre datos astronómicos y renderizado permite aplicar ingeniería reversa de forma transparente y construir sobre él una adaptación de dominio real hacia la astronomía observacional y topocéntrica.

---

## 2. Ingeniería Reversa: Análisis Técnico y Funcional

### 2.1 Propósito y funcionalidades del sistema original
`d3-celestial` es una biblioteca de visualización cartográfica celeste diseñada para proyectar mapas estelares interactivos en navegadores web. Sus funcionalidades principales son:
* Renderizado de estrellas, objetos de cielo profundo (DSO), asterismos, límites de constelaciones y la Vía Láctea mediante proyecciones geográficas adaptadas a la esfera celeste.
* Soporte para múltiples sistemas de coordenadas (ecuatorial, eclíptico, galáctico y supergaláctico) y más de veinte proyecciones cartográficas.
* Filtrado básico de objetos por magnitud aparente numérica y configuración mediante un formulario acoplado directamente a los parámetros internos de la librería.

### 2.2 Lenguajes, tecnologías, bibliotecas y formatos de archivo
* **Lenguajes:** JavaScript (ES5/ES6), HTML5 y CSS3.
* **Bibliotecas principales:** D3.js (`lib/d3.min.js`) y D3 Geo Projection (`lib/d3.geo.projection.min.js`) para cálculos matemáticos de proyección esférica y transformación inversa de coordenadas.
* **Motor de renderizado:** API nativa HTML5 Canvas 2D para dibujar miles de elementos celestes con bajo costo computacional.
* **Tipos y formatos de archivo utilizados:**
  * `.html`: Vistas de demostración (`demo/`) y nueva interfaz desacoplada (`observatory.html`).
  * `.css`: Hojas de estilo base (`celestial.css`) y estilos modulares de la nueva interfaz (`css/observatory.css`).
  * `.js` y `.min.js`: Núcleo compilado de la biblioteca (`celestial.min.js`), código fuente modular (`src/`) y nuevos módulos de física óptica e interacción (`optics/`).
  * `.json` (GeoJSON): Bases de datos astronómicas estáticas en `data/` (`stars.6.json`, `stars.8.json`, `starnames.json`, `dsos.14.json`, `constellations.lines.json`), estructuradas mediante colecciones de entidades (`FeatureCollection`) con coordenadas ecuatoriales `[RA, Dec]` y propiedades físicas (`mag`, `bv`, `desig`).
  * `.md`: Documentación técnica en formato Markdown (`readme.md` y `REINGENIERIA.md`).

### 2.3 Requerimientos técnicos de ejecución
* **Entorno de cliente:** Navegador web moderno con soporte para HTML5 Canvas, ES6 (`Promise`, `fetch`, `Intl`) y CSS Grid/Flexbox.
* **Entorno de servidor:** Servidor HTTP local (por ejemplo, extensión *Live Server* en Visual Studio Code o `python -m http.server 8000`). No es posible ejecutar los archivos mediante doble clic directo (`file://`), ya que las políticas de seguridad CORS de los navegadores bloquean la lectura asíncrona de los catálogos `.json` en `data/`.
* **Hardware recomendado:** Computador de escritorio o portátil con pantalla estándar y dispositivo apuntador (mouse o panel táctil). No requiere GPU dedicada ni instalación de gestores de paquetes externos.

### 2.4 Estructura del proyecto y relación entre componentes
En el sistema original, las vistas de demostración (`demo/interactive.html`) invocaban directamente `Celestial.display()`, acoplando el formulario de configuración (`src/form.js`) con parámetros técnicos abstractos. Tras la reingeniería, la arquitectura quedó organizada en capas independientes:

```text
[ observatory.html + css/observatory.css ]  (Capa de Presentación)
       │
       ├──► [ optics/observatoryController.js ]  (Controlador de Estado y Cámara Virtual)
       │           │
       │           ├──► [ optics/visibilityModel.js ]  (Modelo Físico: Pogson, Bortle y Dawes)
       │           ├──► [ optics/localSky.js ]         (Astronomía Posicional: LST y Horizonte)
       │           ├──► [ optics/horizonRenderer.js ]  (Capa Canvas de Suelo y Horizonte)
       │           └──► [ celestial.min.js ] ────────► [ data/*.json ] (Motor D3 y Catálogos)
       │
       └──► [ optics/skyInspector.js ]           (Proyección Inversa y Diagnóstico Óptico)
```