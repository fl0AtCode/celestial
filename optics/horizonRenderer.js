/**
 * Renderizador de Horizonte y Suelo Nocturno
 * Dibuja la curva exacta del horizonte (h = 0°) y rellena todo el terreno inferior
 * hasta los bordes del visor sin importar el nivel de zoom.
 */
(function (global) {
  "use strict";

  const CARDINALS = [
    { label: "N", az: 0 },
    { label: "NE", az: 45 },
    { label: "E", az: 90 },
    { label: "SE", az: 135 },
    { label: "S", az: 180 },
    { label: "SO", az: 225 },
    { label: "O", az: 270 },
    { label: "NO", az: 315 }
  ];

  function toRad(deg) {
    return (deg * Math.PI) / 180;
  }

  function render(state) {
    const overlay = document.getElementById("horizon-overlay");
    const mapWrapper = document.getElementById("celestial-map");
    const baseCanvas = mapWrapper ? mapWrapper.querySelector("canvas") : null;

    if (!overlay || !baseCanvas) return;

    const rect = baseCanvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    overlay.width = Math.round(rect.width);
    overlay.height = Math.round(rect.height);
    overlay.style.width = `${rect.width}px`;
    overlay.style.height = `${rect.height}px`;

    const ctx = overlay.getContext("2d");
    ctx.clearRect(0, 0, overlay.width, overlay.height);

    if (!state || state.viewMode !== "local" || !Celestial.mapProjection) {
      return;
    }

    const scaleX = overlay.width / baseCanvas.width;
    const scaleY = overlay.height / baseCanvas.height;
    const [tx, ty] = Celestial.mapProjection.translate();
    const projScale = Celestial.mapProjection.scale();

    const mapCx = tx * scaleX;
    const mapCy = ty * scaleY;
    const S = projScale * scaleX;

    const h0 = toRad(Math.min(89.5, Math.max(2, Number(state.cameraAlt))));
    const sinH0 = Math.sin(h0);
    const cosH0 = Math.cos(h0);

    const projectLocal = (altDeg, azDeg) => {
      const h = toRad(altDeg);
      const dA = toRad(azDeg - state.cameraAz);
      const sinH = Math.sin(h);
      const cosH = Math.cos(h);
      const cosC = sinH0 * sinH + cosH0 * cosH * Math.cos(dA);
      const denom = Math.max(0.08, 1 + cosC);

      const x = mapCx + S * ((cosH * Math.sin(dA)) / denom);
      const y = mapCy - S * ((cosH0 * sinH - sinH0 * cosH * Math.cos(dA)) / denom);
      return [x, y];
    };

    const horizonRing = [];
    for (let dA = -178; dA <= 178; dA += 1) {
      horizonRing.push(projectLocal(0, state.cameraAz + dA));
    }

    const frontPoint = projectLocal(0, state.cameraAz);
    const pad = Math.max(overlay.width, overlay.height) * 2;

    // 1. Suelo nocturno continuo bajo toda la línea del horizonte hasta los bordes del lienzo
    ctx.beginPath();
    ctx.moveTo(horizonRing[0][0], horizonRing[0][1]);
    for (let i = 1; i < horizonRing.length; i++) {
      ctx.lineTo(horizonRing[i][0], horizonRing[i][1]);
    }
    ctx.lineTo(overlay.width + pad, horizonRing[horizonRing.length - 1][1]);
    ctx.lineTo(overlay.width + pad, overlay.height + pad);
    ctx.lineTo(-pad, overlay.height + pad);
    ctx.lineTo(-pad, horizonRing[0][1]);
    ctx.closePath();

    const groundGrad = ctx.createLinearGradient(0, Math.max(0, frontPoint[1] - 10), 0, overlay.height);
    groundGrad.addColorStop(0, "#121b16");
    groundGrad.addColorStop(1, "#050706");
    ctx.fillStyle = groundGrad;
    ctx.fill();

    // 2. Línea del horizonte
    ctx.beginPath();
    ctx.moveTo(horizonRing[0][0], horizonRing[0][1]);
    for (let i = 1; i < horizonRing.length; i++) {
      ctx.lineTo(horizonRing[i][0], horizonRing[i][1]);
    }
    ctx.strokeStyle = "rgba(244, 162, 184, 0.55)";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 3. Puntos cardinales visibles sobre el suelo dentro del marco
    ctx.font = "600 11px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    CARDINALS.forEach((c) => {
      const dA = ((c.az - state.cameraAz + 540) % 360) - 180;
      if (Math.abs(dA) > 105) return;

      const [px, py] = projectLocal(-3.2, c.az);
      if (px < 18 || px > overlay.width - 18 || py < 18 || py > overlay.height - 18) return;

      ctx.fillStyle = c.label.length === 1 ? "#f4a2b8" : "rgba(203, 178, 254, 0.78)";
      ctx.fillText(c.label, px, py);
    });
  }

  global.HorizonRenderer = {
    render
  };
})(window);