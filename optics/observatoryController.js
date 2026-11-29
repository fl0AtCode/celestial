/**
 * Controlador principal del Simulador Óptico
 * Coordina modo Global vs. Vista Local con zoom inicial fiable,
 * arrastre fluido y sincronización limpia del horizonte.
 */
(function () {
  "use strict";

  const btnGlobal = document.getElementById("btn-mode-global");
  const btnLocal = document.getElementById("btn-mode-local");
  const localPanel = document.getElementById("local-controls");
  const mapStage = document.getElementById("map-stage");
  const planetariumHud = document.getElementById("planetarium-hud");
  const compassDial = document.getElementById("compass-dial");
  const hudReadout = document.getElementById("hud-readout");

  const citySelect = document.getElementById("city-select");
  const btnGps = document.getElementById("btn-gps");
  const gpsStatus = document.getElementById("gps-status");
  const inputLat = document.getElementById("input-lat");
  const inputLon = document.getElementById("input-lon");
  const datetimeInput = document.getElementById("obs-datetime");
  const btnNow = document.getElementById("btn-now");
  const mapHintText = document.getElementById("map-hint-text");
  const gazeButtons = document.querySelectorAll(".compass-btn");

  const presetSelect = document.getElementById("preset-select");
  const apertureRange = document.getElementById("aperture-range");
  const bortleRange = document.getElementById("bortle-range");

  const apertureVal = document.getElementById("aperture-val");
  const bortleVal = document.getElementById("bortle-val");

  const metricMeff = document.getElementById("metric-meff");
  const metricDawes = document.getElementById("metric-dawes");
  const metricNelm = document.getElementById("metric-nelm");
  const metricCatalog = document.getElementById("metric-catalog");

  const DEFAULT_FRONT_ALT = 18;
  const DEFAULT_LOCAL_ZOOM = 1.65;

  let rafPending = false;
  let zoomApplyTimer = null;

  const state = {
    viewMode: "global",
    lat: -36.73,
    lon: -73.11,
    obsDate: new Date(),
    cameraAz: 270,
    cameraAlt: DEFAULT_FRONT_ALT,
    localZoom: DEFAULT_LOCAL_ZOOM,
    aperture: 50,
    bortle: 4,
    effectiveLimit: 10.2,
    selectedObject: null,
    wasDragged: false
  };

  datetimeInput.value = LocalSky.formatDatetimeLocal(state.obsDate);

  function clearBaseCanvas() {
    const baseCanvas = document.querySelector("#celestial-map canvas");
    if (!baseCanvas) return;
    const ctx = baseCanvas.getContext("2d");
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, baseCanvas.width, baseCanvas.height);
    ctx.restore();
  }

  function getCardinalFullName(az) {
    const norm = ((az % 360) + 360) % 360;
    const names = ["Norte", "Noreste", "Este", "Sureste", "Sur", "Suroeste", "Oeste", "Noroeste"];
    const idx = Math.round(norm / 45) % 8;
    return names[idx];
  }

  function updateHudLabels() {
    const azNorm = Math.round(((state.cameraAz % 360) + 360) % 360);
    const altRound = Math.round(state.cameraAlt);

    if (compassDial) {
      compassDial.style.transform = `rotate(${-azNorm}deg)`;
    }
    if (hudReadout) {
      hudReadout.textContent = altRound >= 82
        ? `${getCardinalFullName(azNorm)} · Mirando al Cenit`
        : `${getCardinalFullName(azNorm)} · ${azNorm}° · Elev. ${altRound}°`;
    }
  }

  function computeLocalCenter() {
    const target = LocalSky.horizontalToEquatorial(
      state.cameraAlt,
      state.cameraAz,
      state.lat,
      state.lon,
      state.obsDate
    );

    const topSample = LocalSky.horizontalToEquatorial(
      Math.min(89.9, state.cameraAlt + 0.5),
      state.cameraAz,
      state.lat,
      state.lon,
      state.obsDate
    );

    const dec0 = (target.decDeg * Math.PI) / 180;
    const dec1 = (topSample.decDeg * Math.PI) / 180;
    const dRa = ((topSample.raDeg - target.raDeg) * Math.PI) / 180;

    const y = Math.sin(dRa) * Math.cos(dec1);
    const x = Math.cos(dec0) * Math.sin(dec1) - Math.sin(dec0) * Math.cos(dec1) * Math.cos(dRa);
    const bearingFromNorth = (Math.atan2(y, x) * 180) / Math.PI;

    return {
      target,
      roll: bearingFromNorth
    };
  }

  function renderLocalFrame() {
    rafPending = false;
    if (state.viewMode !== "local" || !Celestial.mapProjection) return;

    const { target, roll } = computeLocalCenter();
    Celestial.rotate({ center: [target.raDeg, target.decDeg, roll] });

    updateHudLabels();
    if (window.HorizonRenderer) {
      window.HorizonRenderer.render(state);
    }
  }

  function scheduleLocalFrame() {
    updateHudLabels();
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(renderLocalFrame);
  }

  function applyInitialLocalZoomWithRetry(attemptsLeft) {
    clearTimeout(zoomApplyTimer);
    if (state.viewMode !== "local") return;

    if (!Celestial.mapProjection || typeof Celestial.zoomBy !== "function") {
      if (attemptsLeft > 0) {
        zoomApplyTimer = setTimeout(() => applyInitialLocalZoomWithRetry(attemptsLeft - 1), 90);
      }
      return;
    }

    const beforeScale = Celestial.mapProjection.scale();
    Celestial.zoomBy(state.localZoom);
    const afterScale = Celestial.mapProjection.scale();

    renderLocalFrame();

    if (Math.abs(afterScale - beforeScale) < 1 && attemptsLeft > 0) {
      zoomApplyTimer = setTimeout(() => applyInitialLocalZoomWithRetry(attemptsLeft - 1), 120);
    }
  }

  function buildFullConfig(mEff) {
    const isLocal = state.viewMode === "local";
    const showDsos = mEff >= 5.8;
    const showConstLines = mEff >= 4.6;
    const showConstNames = mEff >= 3.8;
    const starCatalog = !isLocal && mEff > 6.2 ? "stars.8.json" : "stars.6.json";
    const initialCenter = isLocal ? computeLocalCenter() : null;

    return {
      width: 0,
      projection: isLocal ? "stereographic" : "aitoff",
      transform: "equatorial",
      center: isLocal ? [initialCenter.target.raDeg, initialCenter.target.decDeg, initialCenter.roll] : [0, 0, 0],
      datapath: "data/",
      stars: {
        show: true,
        limit: isLocal ? Math.min(6.2, mEff) : mEff,
        colors: true,
        style: { fill: "#ffffff", opacity: 1 },
        names: true,
        proper: true,
        desig: false,
        namelimit: Math.min(4.0, mEff - 0.6),
        size: isLocal ? 6.5 : 6,
        exponent: -0.26,
        data: starCatalog
      },
      dsos: {
        show: showDsos,
        limit: Math.max(4.5, mEff - 1.4),
        colors: true,
        style: { fill: "#f4a2b8", stroke: "#f4a2b8", width: 1.5, opacity: 0.8 },
        names: showDsos,
        desig: true,
        namelimit: Math.min(5.8, mEff - 2.4),
        data: "dsos.14.json"
      },
      constellations: {
        names: showConstNames,
        namesType: "iau",
        nameStyle: {
          fill: "#cbb2fe",
          align: "center",
          baseline: "middle",
          font: ["12px 'Segoe UI', sans-serif", "10px 'Segoe UI', sans-serif", "9px 'Segoe UI', sans-serif"]
        },
        lines: showConstLines,
        lineStyle: { stroke: "#cbb2fe", width: 1.0, opacity: 0.42 },
        bounds: false
      },
      mw: {
        show: state.bortle <= 5,
        style: { fill: "#ffffff", opacity: state.bortle <= 4 ? 0.14 : 0.05 }
      },
      lines: {
        graticule: { show: !isLocal, stroke: "#cbb2fe", width: 0.5, opacity: 0.2 },
        equatorial: { show: !isLocal, stroke: "#f4a2b8", width: 1, opacity: 0.4 },
        ecliptic: { show: false },
        galactic: { show: false },
        supergalactic: { show: false }
      },
      horizon: {
        show: false
      },
      background: {
        fill: isLocal ? "#101628" : "#0b0a12",
        stroke: "#f4a2b8",
        opacity: 1,
        width: 2
      },
      interactive: !isLocal,
      form: false
    };
  }

  function updateSimulation(rebuildMap) {
    state.aperture = Number(apertureRange.value);
    state.bortle = Number(bortleRange.value);
    state.lat = Math.min(90, Math.max(-90, Number(inputLat.value) || -36.73));
    state.lon = Math.min(180, Math.max(-180, Number(inputLon.value) || -73.11));

    const parsedDate = new Date(datetimeInput.value);
    state.obsDate = !isNaN(parsedDate.getTime()) ? parsedDate : new Date();

    const isLocal = state.viewMode === "local";
    const mEff = VisibilityModel.calculateEffectiveLimit(state.aperture, state.bortle);
    const dawes = VisibilityModel.calculateDawesLimit(state.aperture);
    const nelm = VisibilityModel.calculateNelmFromBortle(state.bortle);
    const showDsos = mEff >= 5.8;
    const showConstLines = mEff >= 4.6;
    const showConstNames = mEff >= 3.8;
    const starCatalog = !isLocal && mEff > 6.2 ? "stars.8.json" : "stars.6.json";

    state.effectiveLimit = mEff;

    apertureVal.textContent = `${state.aperture} mm`;
    bortleVal.textContent = VisibilityModel.BORTLE_LABELS[state.bortle];
    metricMeff.textContent = `${mEff.toFixed(1)} mag`;
    metricDawes.textContent = `${dawes}"`;
    metricNelm.textContent = `${nelm.toFixed(1)} mag`;
    metricCatalog.textContent = showDsos ? "Profundo + DSO" : "Estándar (ligero)";

    if (rebuildMap) {
      Celestial.display(buildFullConfig(mEff));

      if (isLocal) {
        updateHudLabels();
        applyInitialLocalZoomWithRetry(6);
      } else if (window.HorizonRenderer) {
        window.HorizonRenderer.render(state);
      }
    } else {
      Celestial.apply({
        stars: {
          limit: isLocal ? Math.min(6.2, mEff) : mEff,
          namelimit: Math.min(4.0, mEff - 0.6),
          data: starCatalog
        },
        dsos: {
          show: showDsos,
          limit: Math.max(4.5, mEff - 1.4),
          names: showDsos,
          namelimit: Math.min(5.8, mEff - 2.4)
        },
        constellations: {
          names: showConstNames,
          lines: showConstLines
        },
        mw: {
          show: state.bortle <= 5,
          style: { fill: "#ffffff", opacity: state.bortle <= 4 ? 0.14 : 0.05 }
        }
      });
      if (isLocal) {
        renderLocalFrame();
      }
    }

    if (state.selectedObject && window.SkyInspector) {
      window.SkyInspector.renderInspectorCard(state.selectedObject, state);
    }
  }

  function attachFirstPersonControls() {
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;
    let resizeTimer = null;

    mapStage.addEventListener("pointerdown", function (e) {
      if (state.viewMode !== "local") return;
      isDragging = true;
      state.wasDragged = false;
      startX = lastX = e.clientX;
      startY = lastY = e.clientY;
    });

    window.addEventListener("pointermove", function (e) {
      if (!isDragging || state.viewMode !== "local") return;
      const totalMove = Math.hypot(e.clientX - startX, e.clientY - startY);
      if (totalMove > 5) {
        state.wasDragged = true;
      }

      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      const pxPerDeg = Math.max(3.5, mapStage.clientWidth / 130);
      state.cameraAz = (state.cameraAz - dx / pxPerDeg + 360) % 360;
      state.cameraAlt = Math.min(89, Math.max(8, state.cameraAlt + dy / pxPerDeg));

      scheduleLocalFrame();
    });

    window.addEventListener("pointerup", function () {
      isDragging = false;
    });

    mapStage.addEventListener(
      "wheel",
      function (e) {
        e.preventDefault();
        e.stopPropagation();

        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;

        if (state.viewMode === "local") {
          const nextZoom = Math.min(4.5, Math.max(1.0, state.localZoom * factor));
          const step = nextZoom / state.localZoom;
          if (Math.abs(step - 1) < 1e-4) return;
          state.localZoom = nextZoom;

          if (step < 1) {
            clearBaseCanvas();
          }
          if (typeof Celestial.zoomBy === "function") {
            Celestial.zoomBy(step);
          }
          if (window.HorizonRenderer) {
            window.HorizonRenderer.render(state);
          }
        } else {
          if (factor < 1) {
            clearBaseCanvas();
          }
          if (typeof Celestial.zoomBy === "function") {
            Celestial.zoomBy(factor);
          }
        }
      },
      { capture: true, passive: false }
    );

    mapStage.addEventListener(
      "click",
      function (e) {
        if (e.target && e.target.id === "celestial-zoomout") {
          clearBaseCanvas();
        }
      },
      true
    );

    const handleViewportChange = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        updateSimulation(true);
      }, 220);
    };

    window.addEventListener("resize", handleViewportChange);
    document.addEventListener("fullscreenchange", handleViewportChange);
  }

  function setViewMode(mode) {
    state.viewMode = mode;
    const isLocal = mode === "local";

    btnGlobal.classList.toggle("active", !isLocal);
    btnLocal.classList.toggle("active", isLocal);
    localPanel.classList.toggle("hidden", !isLocal);
    planetariumHud.classList.toggle("hidden", !isLocal);
    mapStage.classList.toggle("first-person-active", isLocal);

    mapHintText.textContent = isLocal
      ? "Vista local: la zona inferior es el horizonte frente a ti. Arrastra hacia los lados para girar 360° o hacia abajo para mirar al Cenit."
      : "Haz clic sobre cualquier estrella u objeto de cielo profundo para inspeccionar su visibilidad. Usa la rueda para hacer zoom.";

    if (isLocal) {
      state.cameraAlt = DEFAULT_FRONT_ALT;
      state.localZoom = DEFAULT_LOCAL_ZOOM;
      const preset = LocalSky.LOCATION_PRESETS[citySelect.value];
      if (preset && citySelect.value !== "custom") {
        inputLat.value = preset.lat;
        inputLon.value = preset.lon;
        bortleRange.value = preset.bortle;
      }
    }

    updateSimulation(true);
  }

  async function detectLocationWithFallback() {
    btnGps.textContent = "⏳...";
    gpsStatus.textContent = "Consultando ubicación...";

    const applyCoords = (lat, lon, sourceLabel) => {
      inputLat.value = Number(lat).toFixed(2);
      inputLon.value = Number(lon).toFixed(2);
      citySelect.value = "custom";
      btnGps.textContent = "📍 GPS";
      gpsStatus.textContent = sourceLabel;
      updateSimulation(true);
    };

    const fallbackChain = async () => {
      try {
        const res = await fetch("https://get.geojs.io/v1/ip/geo.json");
        const data = await res.json();
        if (data && data.latitude && data.longitude) {
          applyCoords(data.latitude, data.longitude, `Red: ${data.city || "Ubicación IP"}`);
          return;
        }
      } catch (e) {
        // Continúa al respaldo local por zona horaria
      }

      const tzEst = LocalSky.estimateLocationFromTimezone();
      applyCoords(tzEst.lat, tzEst.lon, tzEst.label);
    };

    if (!navigator.geolocation) {
      await fallbackChain();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => applyCoords(pos.coords.latitude, pos.coords.longitude, "GPS del dispositivo"),
      () => fallbackChain(),
      { enableHighAccuracy: false, timeout: 4500, maximumAge: 300000 }
    );
  }

  btnGlobal.addEventListener("click", () => setViewMode("global"));
  btnLocal.addEventListener("click", () => setViewMode("local"));

  citySelect.addEventListener("change", function () {
    const preset = LocalSky.LOCATION_PRESETS[citySelect.value];
    if (preset && citySelect.value !== "custom") {
      inputLat.value = preset.lat;
      inputLon.value = preset.lon;
      bortleRange.value = preset.bortle;
      gpsStatus.textContent = "";
      updateSimulation(true);
    }
  });

  btnGps.addEventListener("click", detectLocationWithFallback);
  inputLat.addEventListener("change", () => {
    citySelect.value = "custom";
    updateSimulation(true);
  });
  inputLon.addEventListener("change", () => {
    citySelect.value = "custom";
    updateSimulation(true);
  });

  datetimeInput.addEventListener("change", () => updateSimulation(true));

  btnNow.addEventListener("click", function () {
    state.obsDate = new Date();
    datetimeInput.value = LocalSky.formatDatetimeLocal(state.obsDate);
    updateSimulation(true);
  });

  gazeButtons.forEach((btn) => {
    btn.addEventListener("click", function () {
      const dir = btn.dataset.dir;
      state.cameraAlt = dir === "zenith" ? 88 : DEFAULT_FRONT_ALT;
      renderLocalFrame();
    });
  });

  presetSelect.addEventListener("change", function () {
    apertureRange.value = presetSelect.value;
    updateSimulation(false);
  });

  apertureRange.addEventListener("input", () => updateSimulation(false));
  bortleRange.addEventListener("input", () => updateSimulation(false));

  attachFirstPersonControls();
  window.ObservatoryState = state;
  updateSimulation(true);
})();