/**
 * Módulo de Física Óptica y Visibilidad Astronómica
 * Desacoplado del motor de renderizado D3-Celestial.
 */
(function (global) {
  "use strict";

  const BORTLE_LABELS = {
    1: "1 — Cielo oscuro excelente",
    2: "2 — Cielo verdaderamente oscuro",
    3: "3 — Cielo rural",
    4: "4 — Transición rural/suburbana",
    5: "5 — Cielo suburbano",
    6: "6 — Suburbano brillante",
    7: "7 — Transición suburbana/urbana",
    8: "8 — Cielo de ciudad",
    9: "9 — Centro urbano intenso"
  };

  /**
   * Magnitud límite teórica de un instrumento según su apertura D (mm).
   * Fórmula de Pogson: m_lim = 2 + 5 * log10(D)
   */
  function calculateTheoreticalLimit(apertureMm) {
    const d = Math.max(5, Number(apertureMm) || 7);
    return 2 + 5 * Math.log10(d);
  }

  /**
   * Magnitud límite a simple vista (NELM) estimada desde la escala Bortle (1-9).
   */
  function calculateNelmFromBortle(bortleClass) {
    const b = Math.min(9, Math.max(1, Number(bortleClass) || 4));
    return 7.6 - 0.58 * (b - 1);
  }

  /**
   * Magnitud límite efectiva combinando apertura óptica y degradación por brillo del cielo.
   */
  function calculateEffectiveLimit(apertureMm, bortleClass) {
    const mLim = calculateTheoreticalLimit(apertureMm);
    const nelm = calculateNelmFromBortle(bortleClass);
    const skyDegradation = Math.max(0, 6.5 - nelm);
    const effective = mLim - 0.85 * skyDegradation;
    return Number(Math.max(1.5, effective).toFixed(2));
  }

  /**
   * Criterio de resolución angular de Dawes en segundos de arco (arcsec).
   */
  function calculateDawesLimit(apertureMm) {
    const d = Math.max(5, Number(apertureMm) || 7);
    return Number((116 / d).toFixed(2));
  }

  /**
   * Calcula la apertura mínima requerida (mm) para detectar un objeto de magnitud dada.
   */
  function calculateRequiredAperture(objectMag, bortleClass) {
    const nelm = calculateNelmFromBortle(bortleClass);
    const skyDegradation = Math.max(0, 6.5 - nelm);
    const targetTheoretical = Number(objectMag) + 0.75 * skyDegradation;
    const requiredMm = Math.pow(10, (targetTheoretical - 2) / 5);
    return Math.ceil(Math.max(7, requiredMm));
  }

  /**
   * Evalúa si un objeto celeste es observable con la configuración actual.
   */
  function diagnoseVisibility(objectMag, effectiveLimit, bortleClass) {
    const mag = Number(objectMag);
    const margin = Number((effectiveLimit - mag).toFixed(2));
    const requiredAperture = calculateRequiredAperture(mag, bortleClass);

    if (margin >= 1.2) {
      return {
        status: "Fácilmente visible",
        cssClass: "badge-ok",
        margin: `+${margin} mag`,
        requiredAperture
      };
    }
    if (margin >= 0) {
      return {
        status: "En el límite de detección (visión lateral)",
        cssClass: "badge-warn",
        margin: `+${margin} mag`,
        requiredAperture
      };
    }
    return {
      status: "No visible con este equipo/cielo",
      cssClass: "badge-bad",
      margin: `${margin} mag`,
      requiredAperture
    };
  }

  global.VisibilityModel = {
    BORTLE_LABELS,
    calculateTheoreticalLimit,
    calculateNelmFromBortle,
    calculateEffectiveLimit,
    calculateDawesLimit,
    calculateRequiredAperture,
    diagnoseVisibility
  };
})(window);