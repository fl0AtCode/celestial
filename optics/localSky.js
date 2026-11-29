/**
 * Módulo de Astronomía Posicional y Horizonte Local (Topocéntrico)
 * Calcula Tiempo Sidéreo Local (LST), cenit, ángulo paraláctico y transformaciones Ecuatorial <-> Horizontal.
 */
(function (global) {
  "use strict";

  const LOCATION_PRESETS = {
    concepcion: { name: "Concepción / Talcahuano", lat: -36.73, lon: -73.11, bortle: 7 },
    santiago: { name: "Santiago Centro", lat: -33.45, lon: -70.66, bortle: 8 },
    atacama: { name: "San Pedro de Atacama", lat: -22.91, lon: -68.20, bortle: 1 },
    custom: { name: "Ubicación detectada / manual", lat: -36.73, lon: -73.11, bortle: 7 }
  };

  const TIMEZONE_FALLBACKS = {
    "America/Santiago": { label: "Chile Continental (Zona horaria)", lat: -36.73, lon: -73.11 },
    "America/Punta_Arenas": { label: "Magallanes (Zona horaria)", lat: -53.16, lon: -70.91 },
    "Pacific/Easter": { label: "Rapa Nui (Zona horaria)", lat: -27.11, lon: -109.35 },
    "America/Argentina/Buenos_Aires": { label: "Buenos Aires (Zona horaria)", lat: -34.60, lon: -58.38 },
    "America/Lima": { label: "Lima (Zona horaria)", lat: -12.04, lon: -77.04 },
    "America/Bogota": { label: "Bogotá (Zona horaria)", lat: 4.71, lon: -74.07 },
    "America/Mexico_City": { label: "Ciudad de México (Zona horaria)", lat: 19.43, lon: -99.13 },
    "Europe/Madrid": { label: "Madrid (Zona horaria)", lat: 40.41, lon: -3.70 }
  };

  function toRad(deg) {
    return (deg * Math.PI) / 180;
  }

  function toDeg(rad) {
    return (rad * 180) / Math.PI;
  }

  function getLocalSiderealTimeDeg(lonDeg, dateObj) {
    const date = dateObj instanceof Date && !isNaN(dateObj) ? dateObj : new Date();
    const jd = date.getTime() / 86400000 + 2440587.5;
    const d = jd - 2451545.0;
    const gmst = (280.46061837 + 360.98564736629 * d) % 360;
    const gmstNorm = (gmst + 360) % 360;
    return (gmstNorm + Number(lonDeg) + 360) % 360;
  }

  function getZenithEquatorial(latDeg, lonDeg, dateObj) {
    const lstDeg = getLocalSiderealTimeDeg(lonDeg, dateObj);
    const raCentered = lstDeg > 180 ? lstDeg - 360 : lstDeg;
    return {
      raDeg: raCentered,
      decDeg: Number(latDeg)
    };
  }

  /**
   * Calcula el ángulo paraláctico (q) en grados entre el Norte Celeste y el Cenit local.
   */
  function getParallacticAngleDeg(raDeg, decDeg, latDeg, lonDeg, dateObj) {
    const lst = getLocalSiderealTimeDeg(lonDeg, dateObj);
    const raNorm = (Number(raDeg) + 360) % 360;
    const ha = toRad((lst - raNorm + 360) % 360);
    const dec = toRad(Number(decDeg));
    const lat = toRad(Number(latDeg));

    const y = Math.sin(ha);
    const x = Math.tan(lat) * Math.cos(dec) - Math.sin(dec) * Math.cos(ha);
    return toDeg(Math.atan2(y, x));
  }

  function equatorialToHorizontal(raDeg, decDeg, latDeg, lonDeg, dateObj) {
    const lst = getLocalSiderealTimeDeg(lonDeg, dateObj);
    const raNorm = (Number(raDeg) + 360) % 360;
    const haDeg = (lst - raNorm + 360) % 360;

    const ha = toRad(haDeg);
    const dec = toRad(Number(decDeg));
    const lat = toRad(Number(latDeg));

    const sinAlt = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha);
    const altRad = Math.asin(Math.min(1, Math.max(-1, sinAlt)));
    const altitude = toDeg(altRad);

    const cosAzDenom = Math.cos(altRad) * Math.cos(lat);
    let azimuth = 0;
    if (Math.abs(cosAzDenom) > 1e-6) {
      const cosAz = (Math.sin(dec) - Math.sin(altRad) * Math.sin(lat)) / cosAzDenom;
      azimuth = toDeg(Math.acos(Math.min(1, Math.max(-1, cosAz))));
      if (Math.sin(ha) > 0) {
        azimuth = 360 - azimuth;
      }
    }

    return {
      altitude: Number(altitude.toFixed(1)),
      azimuth: Number(azimuth.toFixed(1)),
      cardinal: azimuthToCardinal(azimuth),
      aboveHorizon: altitude > 0
    };
  }

  function horizontalToEquatorial(altDeg, azDeg, latDeg, lonDeg, dateObj) {
    const h = toRad(Number(altDeg));
    const A = toRad(Number(azDeg));
    const lat = toRad(Number(latDeg));

    const sinDec = Math.sin(h) * Math.sin(lat) + Math.cos(h) * Math.cos(lat) * Math.cos(A);
    const decRad = Math.asin(Math.min(1, Math.max(-1, sinDec)));
    const decDeg = toDeg(decRad);

    const sinH = -Math.sin(A) * Math.cos(h);
    const cosH = (Math.sin(h) - Math.sin(lat) * sinDec) / Math.max(1e-6, Math.cos(lat));
    const haDeg = (toDeg(Math.atan2(sinH, cosH)) + 360) % 360;

    const lst = getLocalSiderealTimeDeg(lonDeg, dateObj);
    const raNorm = (lst - haDeg + 360) % 360;
    const raCentered = raNorm > 180 ? raNorm - 360 : raNorm;

    return { raDeg: raCentered, decDeg };
  }

  function azimuthToCardinal(az) {
    const dirs = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
    const idx = Math.round((az % 360) / 45) % 8;
    return dirs[idx];
  }

  function formatDatetimeLocal(dateObj) {
    const d = dateObj instanceof Date && !isNaN(dateObj) ? dateObj : new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function estimateLocationFromTimezone() {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Santiago";
    return TIMEZONE_FALLBACKS[tz] || { label: `Estimado (${tz})`, lat: -36.73, lon: -73.11 };
  }

  global.LocalSky = {
    LOCATION_PRESETS,
    getLocalSiderealTimeDeg,
    getZenithEquatorial,
    getParallacticAngleDeg,
    equatorialToHorizontal,
    horizontalToEquatorial,
    formatDatetimeLocal,
    estimateLocationFromTimezone
  };
})(window);