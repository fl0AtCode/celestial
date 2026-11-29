/**
 * Controlador principal del Simulador Óptico
 * Coordina la UI, el modelo físico (VisibilityModel) y el renderizado D3-Celestial.
 */
(function () {
  "use strict";

  const presetSelect = document.getElementById("preset-select");
  const apertureRange = document.getElementById("aperture-range");
  const bortleRange = document.getElementById("bortle-range");

  const apertureVal = document.getElementById("aperture-val");
  const bortleVal = document.getElementById("bortle-val");

  const metricMeff = document.getElementById("metric-meff");
  const metricDawes = document.getElementById("metric-dawes");
  const metricNelm = document.getElementById("metric-nelm");
  const metricCatalog = document.getElementById("metric-catalog");

  const state = {
    aperture: 50,
    bortle: 4,
    effectiveLimit: 10.2,
    selectedObject: null
  };

  function getInitialConfig(mEff) {
    return {
      width: 0,
      projection: "aitoff",
      transform: "equatorial",
      center: [0, 0, 0],
      datapath: "data/",
      stars: {
        show: true,
        limit: mEff,
        colors: true,
        style: { fill: "#ffffff", opacity: 1 },
        names: true,
        proper: true,
        desig: false,
        namelimit: Math.min(4.8, mEff - 1.5),
        size: 6,
        exponent: -0.26,
        data: mEff > 6.2 ? "stars.8.json" : "stars.6.json"
      },
      dsos: {
        show: true,
        limit: Math.max(4, mEff - 0.5),
        colors: true,
        style: { fill: "#f4a2b8", stroke: "#f4a2b8", width: 1.5, opacity: 0.85 },
        names: true,
        desig: true,
        namelimit: Math.min(8.5, mEff - 1),
        data: "dsos.14.json"
      },
      constellations: {
        names: true,
        namesType: "iau",
        nameStyle: {
          fill: "#cbb2fe",
          align: "center",
          baseline: "middle",
          font: ["12px 'Segoe UI', sans-serif", "10px 'Segoe UI', sans-serif", "9px 'Segoe UI', sans-serif"]
        },
        lines: true,
        lineStyle: { stroke: "#cbb2fe", width: 1, opacity: 0.45 },
        bounds: false
      },
      mw: {
        show: true,
        style: { fill: "#ffffff", opacity: state.bortle <= 5 ? 0.14 : 0.04 }
      },
      lines: {
        graticule: { show: true, stroke: "#cbb2fe", width: 0.5, opacity: 0.25 },
        equatorial: { show: true, stroke: "#f4a2b8", width: 1, opacity: 0.45 },
        ecliptic: { show: false },
        galactic: { show: false },
        supergalactic: { show: false }
      },
      background: {
        fill: "#0b0a12",
        stroke: "#f4a2b8",
        opacity: 1,
        width: 1.5
      },
      interactive: true,
      form: false
    };
  }

  function updateSimulation(isInitial) {
    state.aperture = Number(apertureRange.value);
    state.bortle = Number(bortleRange.value);

    const mEff = VisibilityModel.calculateEffectiveLimit(state.aperture, state.bortle);
    const dawes = VisibilityModel.calculateDawesLimit(state.aperture);
    const nelm = VisibilityModel.calculateNelmFromBortle(state.bortle);
    const catalogFile = mEff > 6.2 ? "stars.8.json" : "stars.6.json";

    state.effectiveLimit = mEff;

    apertureVal.textContent = `${state.aperture} mm`;
    bortleVal.textContent = VisibilityModel.BORTLE_LABELS[state.bortle];
    metricMeff.textContent = `${mEff.toFixed(1)} mag`;
    metricDawes.textContent = `${dawes}"`;
    metricNelm.textContent = `${nelm.toFixed(1)} mag`;
    metricCatalog.textContent = mEff > 6.2 ? "Profundo (mag 8)" : "Estándar (mag 6)";

    if (isInitial) {
      Celestial.display(getInitialConfig(mEff));
    } else {
      Celestial.apply({
        stars: {
          limit: mEff,
          namelimit: Math.min(4.8, mEff - 1.5),
          data: catalogFile
        },
        dsos: {
          limit: Math.max(4, mEff - 0.5),
          namelimit: Math.min(8.5, mEff - 1)
        },
        mw: {
          style: { fill: "#ffffff", opacity: state.bortle <= 5 ? 0.14 : 0.04 }
        }
      });
    }

    if (state.selectedObject && window.SkyInspector) {
      window.SkyInspector.renderInspectorCard(state.selectedObject, state.effectiveLimit, state.bortle);
    }
  }

  presetSelect.addEventListener("change", function () {
    apertureRange.value = presetSelect.value;
    updateSimulation(false);
  });

  apertureRange.addEventListener("input", function () {
    updateSimulation(false);
  });

  bortleRange.addEventListener("input", function () {
    updateSimulation(false);
  });

  window.ObservatoryState = state;
  updateSimulation(true);
})();