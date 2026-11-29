/**
 * Inspector Interactivo de Astros mediante Proyección Inversa
 * Convierte clics en el canvas D3 a coordenadas celestes (RA/Dec) y evalúa altura local.
 */
(function (global) {
  "use strict";

  const inspectorContainer = document.getElementById("inspector-content");
  let catalogCache = [];
  let isLoaded = false;

  function toRadians(deg) {
    return (deg * Math.PI) / 180;
  }

  function angularDistanceDeg(coord1, coord2) {
    const lon1 = toRadians(coord1[0]);
    const lat1 = toRadians(coord1[1]);
    const lon2 = toRadians(coord2[0]);
    const lat2 = toRadians(coord2[1]);

    const cosAngle =
      Math.sin(lat1) * Math.sin(lat2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.cos(lon1 - lon2);

    const clamped = Math.min(1, Math.max(-1, cosAngle));
    return (Math.acos(clamped) * 180) / Math.PI;
  }

  function formatRA(lonDeg) {
    const normalizedDeg = (lonDeg + 360) % 360;
    const totalHours = normalizedDeg / 15;
    const hours = Math.floor(totalHours);
    const totalMinutes = (totalHours - hours) * 60;
    const minutes = Math.floor(totalMinutes);
    const seconds = Math.round((totalMinutes - minutes) * 60);
    return `${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`;
  }

  function formatDec(latDeg) {
    const sign = latDeg >= 0 ? "+" : "-";
    const absDeg = Math.abs(latDeg);
    const deg = Math.floor(absDeg);
    const min = Math.round((absDeg - deg) * 60);
    return `${sign}${String(deg).padStart(2, "0")}° ${String(min).padStart(2, "0")}'`;
  }

  async function loadCatalogs() {
    if (isLoaded) return;
    try {
      const [starsRes, namesRes, dsosRes] = await Promise.all([
        fetch("data/stars.8.json"),
        fetch("data/starnames.json"),
        fetch("data/dsos.14.json")
      ]);

      const starsGeo = await starsRes.json();
      const starNames = await namesRes.json();
      const dsosGeo = await dsosRes.json();

      const stars = (starsGeo.features || []).map((f) => {
        const meta = starNames[f.id] || {};
        const label = meta.name || meta.bayer || meta.flam || `HIP ${f.id}`;
        return {
          category: "Estrella",
          id: `HIP ${f.id}`,
          name: label,
          mag: Number(f.properties.mag),
          coords: f.geometry.coordinates
        };
      });

      const dsos = (dsosGeo.features || []).map((f) => {
        const props = f.properties || {};
        return {
          category: `Cielo Profundo (${props.type || "DSO"})`,
          id: f.id || props.desig || "DSO",
          name: props.name || f.id || "Objeto de cielo profundo",
          mag: Number(props.mag || 9.5),
          coords: f.geometry.coordinates
        };
      });

      catalogCache = [...dsos, ...stars];
      isLoaded = true;
    } catch (err) {
      console.error("Error cargando catálogos astronómicos:", err);
    }
  }

  function findNearestObject(targetCoords, maxRadiusDeg) {
    let best = null;
    let minDist = maxRadiusDeg;

    for (let i = 0; i < catalogCache.length; i++) {
      const item = catalogCache[i];
      if (!item.coords || isNaN(item.mag)) continue;
      const dist = angularDistanceDeg(targetCoords, item.coords);
      if (dist < minDist) {
        minDist = dist;
        best = item;
      }
    }
    return best;
  }

  function renderInspectorCard(obj, state) {
    const effectiveLimit = state.effectiveLimit;
    const bortleClass = state.bortle;
    const diagnosis = VisibilityModel.diagnoseVisibility(obj.mag, effectiveLimit, bortleClass);

    let horizontalRow = "";
    let badgeClass = diagnosis.cssClass;
    let badgeText = diagnosis.status;

    if (state.viewMode === "local" && window.LocalSky) {
      const horiz = LocalSky.equatorialToHorizontal(
        obj.coords[0],
        obj.coords[1],
        state.lat,
        state.lon,
        state.obsDate
      );
      horizontalRow = `<p><span class="key">Altura / Acimut:</span> <strong>${horiz.altitude}° · ${horiz.azimuth}° (${horiz.cardinal})</strong></p>`;

      if (!horiz.aboveHorizon) {
        badgeClass = "badge-bad";
        badgeText = `Bajo el horizonte (${horiz.altitude}°) — Oculto a esta hora`;
      }
    }

    inspectorContainer.className = "inspector-data";
    inspectorContainer.innerHTML = `
      <p><span class="key">Objeto:</span> <strong>${obj.name}</strong></p>
      <p><span class="key">Catálogo / Tipo:</span> <span>${obj.id} · ${obj.category}</span></p>
      <p><span class="key">Ascensión Recta (α):</span> <span>${formatRA(obj.coords[0])}</span></p>
      <p><span class="key">Declinación (δ):</span> <span>${formatDec(obj.coords[1])}</span></p>
      ${horizontalRow}
      <p><span class="key">Magnitud aparente:</span> <strong>${obj.mag.toFixed(2)} mag</strong></p>
      <p><span class="key">Margen óptico:</span> <span>${diagnosis.margin}</span></p>
      <p><span class="key">Apertura mín. (Bortle ${bortleClass}):</span> <span>${diagnosis.requiredAperture} mm</span></p>
      <div class="badge ${badgeClass}">${badgeText}</div>
    `;
  }

  function attachCanvasListener() {
    const mapWrapper = document.getElementById("map-stage");
    mapWrapper.addEventListener("click", function (event) {
      if (window.ObservatoryState && window.ObservatoryState.wasDragged) {
        window.ObservatoryState.wasDragged = false;
        return;
      }
      const canvas = mapWrapper.querySelector("canvas");
      if (!canvas || !Celestial.mapProjection || !isLoaded) return;

      const rect = canvas.getBoundingClientRect();
      const scaleFactor = canvas.width / rect.width;

      const x = (event.clientX - rect.left) * scaleFactor;
      const y = (event.clientY - rect.top) * scaleFactor;

      const skyCoords = Celestial.mapProjection.invert([x, y]);
      if (!skyCoords || isNaN(skyCoords[0]) || isNaN(skyCoords[1])) return;

      const nearest = findNearestObject(skyCoords, 3.2);
      if (!nearest) {
        inspectorContainer.className = "inspector-empty";
        inspectorContainer.textContent = `Coordenadas α: ${formatRA(skyCoords[0])}, δ: ${formatDec(skyCoords[1])}. No hay objetos catalogados a menos de 3° de ese punto.`;
        return;
      }

      if (window.ObservatoryState) {
        window.ObservatoryState.selectedObject = nearest;
        renderInspectorCard(nearest, window.ObservatoryState);
      }
    });
  }

  loadCatalogs();
  attachCanvasListener();

  global.SkyInspector = {
    renderInspectorCard
  };
})(window);