/*
  The sky for a given local time: colours for the gradient and the six hill
  layers, where the sun and moon sit, how many stars show, and which ink the
  text over it should use. Pure functions, no DOM.

  Sunrise and sunset are estimated from the date and the viewer's time zone
  (no location is requested), so they are right to within about half an hour.
*/

const SYNODIC_MONTH = 29.530588853;
const KNOWN_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const MOON_UP_HOURS = 12.4;

const SOUTHERN_ZONE = new RegExp([
  '^(Australia|Antarctica)/',
  '^Pacific/(Auckland|Chatham|Fiji|Tongatapu|Apia|Noumea|Efate|Rarotonga|Tahiti|Easter|Port_Moresby)',
  '^America/(Sao_Paulo|Argentina|Buenos_Aires|Santiago|Punta_Arenas|Montevideo|Asuncion|La_Paz|Lima)',
  '^Africa/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone|Luanda)',
  '^Indian/(Mauritius|Reunion|Antananarivo)',
].join('|'));

/* Far hill first, nearest last. The nearest hill is also the ground the page stands on. */
const PALETTES = {
  night: {
    sky: ['#0a1424', '#142a3d', '#23464d'],
    hills: ['#1b3a3c', '#163232', '#112a28', '#0d221f', '#0a1b17', '#07140f'],
    sun: '#fff9e2', glow: 0, stars: 1,
  },
  firstLight: {
    sky: ['#1c2748', '#4a4a77', '#b08699'],
    hills: ['#3a5261', '#2c4551', '#20383f', '#152c2d', '#0e211d', '#091812'],
    sun: '#ffe9c6', glow: 0.25, stars: 0.4,
  },
  preDawn: {
    sky: ['#9ea9d8', '#d9b4c8', '#f6cfb0'],
    hills: ['#a7c1b8', '#84aa9c', '#5d8d7b', '#356655', '#1a4435', '#0f2e20'],
    sun: '#ffeccb', glow: 0.7, stars: 0,
  },
  dawn: {
    sky: ['#c9cdee', '#f1d3dc', '#fde6c4'],
    hills: ['#cfe0d6', '#aecabb', '#7fa893', '#4b7b62', '#25523c', '#123524'],
    sun: '#fff3d6', glow: 0.95, stars: 0,
  },
  morning: {
    sky: ['#b9d6ee', '#d8e9f1', '#f3f1d8'],
    hills: ['#c9e2d0', '#a3caaf', '#74a98a', '#43795b', '#215139', '#123524'],
    sun: '#fffbe6', glow: 0.8, stars: 0,
  },
  noon: {
    sky: ['#a8cfee', '#cfe5f1', '#eaf3df'],
    hills: ['#c6e2cb', '#9fcaaa', '#6fa985', '#3f7a58', '#1f5237', '#123524'],
    sun: '#fffdf0', glow: 0.7, stars: 0,
  },
  afternoon: {
    sky: ['#b7cfee', '#dde3ef', '#f6eed3'],
    hills: ['#c8e0cb', '#a2c7ab', '#72a587', '#41775a', '#205038', '#123524'],
    sun: '#fffbe8', glow: 0.75, stars: 0,
  },
  golden: {
    sky: ['#cfd0ee', '#f0d9da', '#fbe6c0'],
    hills: ['#c9dfcc', '#a3c6ae', '#72a589', '#41765a', '#204f37', '#123524'],
    sun: '#fff4d2', glow: 0.9, stars: 0,
  },
  dusk: {
    sky: ['#d6d0ee', '#f2d2dc', '#fbeac8'],
    hills: ['#c6decd', '#a0c5ae', '#6fa387', '#3f7459', '#1f4d36', '#123524'],
    sun: '#fff9e2', glow: 1, stars: 0,
  },
  afterglow: {
    sky: ['#a9a6d6', '#dcaec4', '#f5c9a8'],
    hills: ['#a9c2b6', '#86ab9a', '#5f8e79', '#366754', '#1b4535', '#0f2e20'],
    sun: '#ffe7c2', glow: 0.7, stars: 0.05,
  },
  twilight: {
    sky: ['#2a2c57', '#5a4d7e', '#a8788f'],
    hills: ['#3d5560', '#2f4852', '#223b40', '#162e2e', '#0e221d', '#091812'],
    sun: '#ffe2c0', glow: 0.25, stars: 0.45,
  },
};

const LIGHT_INK = '#f3f4e6';
const DARK_INK = '#0f2c1e';
const DARK_SCRIM = '#06140d';
const LIGHT_SCRIM = '#f6f4ea';

const toRgb = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
const toHex = (rgb) => `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;
const lerp = (from, to, amount) => from + (to - from) * amount;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const smooth = (amount) => amount * amount * (3 - 2 * amount);
const wrap24 = (hour) => ((hour % 24) + 24) % 24;

export function mixColor(from, to, amount) {
  const start = toRgb(from);
  const end = toRgb(to);
  return toHex(start.map((channel, index) => lerp(channel, end[index], amount)));
}

export function luminance(hex) {
  const [red, green, blue] = toRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrast(first, second) {
  const [dark, light] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

function resolveZone(timeZone) {
  if (timeZone) return timeZone;
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch (error) {
    return '';
  }
}

export function isSouthern(date = new Date(), timeZone) {
  const year = date.getFullYear();
  const january = new Date(year, 0, 1).getTimezoneOffset();
  const july = new Date(year, 6, 1).getTimezoneOffset();
  if (january !== july) return january < july;
  return SOUTHERN_ZONE.test(resolveZone(timeZone));
}

/* Decimal local hours. Day length swings ±2.7 h around 12 h, as it does near 40° latitude. */
export function sunTimes(date = new Date(), timeZone) {
  const year = date.getFullYear();
  const dayOfYear = Math.floor((Date.UTC(year, date.getMonth(), date.getDate()) - Date.UTC(year, 0, 0)) / 86400000);
  const season = Math.cos((2 * Math.PI * (dayOfYear - 172)) / 365);
  const southern = isSouthern(date, timeZone);
  const dayLength = 12 + 2.7 * season * (southern ? -1 : 1);

  const standardOffset = Math.max(
    new Date(year, 0, 1).getTimezoneOffset(),
    new Date(year, 6, 1).getTimezoneOffset(),
  );
  const noon = 12.5 + (date.getTimezoneOffset() < standardOffset ? 1 : 0);

  return {
    sunrise: noon - dayLength / 2,
    sunset: noon + dayLength / 2,
    noon,
    southern,
  };
}

const MOON_NAMES = [
  [0.03, 'New moon'],
  [0.22, 'Waxing crescent'],
  [0.28, 'First quarter'],
  [0.47, 'Waxing gibbous'],
  [0.53, 'Full moon'],
  [0.72, 'Waning gibbous'],
  [0.78, 'Last quarter'],
  [0.97, 'Waning crescent'],
  [1.01, 'New moon'],
];

/* phase: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
export function describeMoon(value) {
  const phase = ((value % 1) + 1) % 1;
  return {
    phase,
    illumination: (1 - Math.cos(2 * Math.PI * phase)) / 2,
    name: MOON_NAMES.find(([limit]) => phase < limit)[1],
  };
}

export function moonPhase(date = new Date()) {
  return describeMoon((date.getTime() - KNOWN_NEW_MOON) / 86400000 / SYNODIC_MONTH);
}

/* The lit part of a moon of radius `radius`, centred on 0,0, lit side on the right. */
export function moonPath(phase, radius = 40) {
  const bulge = Math.cos(2 * Math.PI * phase);
  const terminator = (Math.abs(bulge) * radius).toFixed(2);
  const gibbous = bulge < 0 ? 1 : 0;
  return `M0 ${-radius}A${radius} ${radius} 0 0 1 0 ${radius}A${terminator} ${radius} 0 0 ${gibbous} 0 ${-radius}Z`;
}

function schedule({ sunrise, sunset, noon }) {
  return [
    [sunset + 1.75 - 24, 'night'],
    [sunrise - 1.75, 'night'],
    [sunrise - 0.9, 'firstLight'],
    [sunrise - 0.35, 'preDawn'],
    [sunrise, 'dawn'],
    [sunrise + 1.5, 'morning'],
    [noon, 'noon'],
    [sunset - 2, 'afternoon'],
    [sunset - 0.75, 'golden'],
    [sunset, 'dusk'],
    [sunset + 0.35, 'afterglow'],
    [sunset + 0.8, 'twilight'],
    [sunset + 1.75, 'night'],
  ];
}

function blendPalettes(from, to, amount) {
  return {
    sky: from.sky.map((color, index) => mixColor(color, to.sky[index], amount)),
    hills: from.hills.map((color, index) => mixColor(color, to.hills[index], amount)),
    sun: mixColor(from.sun, to.sun, amount),
    glow: lerp(from.glow, to.glow, amount),
    stars: lerp(from.stars, to.stars, amount),
  };
}

function paletteAt(hour, sun) {
  const frames = schedule(sun);
  const start = frames[0][0];
  let time = hour;
  while (time < start) time += 24;
  while (time >= start + 24) time -= 24;

  const index = Math.max(0, frames.findIndex(([at], position) => (
    position < frames.length - 1 && time >= at && time < frames[position + 1][0]
  )));
  const [fromAt, fromName] = frames[index];
  const [toAt, toName] = frames[index + 1];
  return blendPalettes(PALETTES[fromName], PALETTES[toName], smooth((time - fromAt) / (toAt - fromAt)));
}

export function phaseName(hour, { sunrise, sunset, noon }) {
  const time = wrap24(hour);
  if (time < sunrise - 1.3 || time >= sunset + 1.3) return 'Night';
  if (time < sunrise - 0.2) return 'First light';
  if (time < sunrise + 0.75) return 'Dawn';
  if (time < noon - 1.5) return 'Morning';
  if (time < noon + 1.5) return 'Midday';
  if (time < sunset - 1.2) return 'Afternoon';
  if (time < sunset - 0.2) return 'Golden hour';
  if (time < sunset + 0.5) return 'Dusk';
  return 'Twilight';
}

/*
  What sits behind the hero text: the sky from the headline down to the
  horizon, and the two far hills behind the paragraph and buttons.
*/
export function textZone(palette) {
  const [top, mid, low] = palette.sky;
  return [
    mixColor(top, mid, 0.45),
    mixColor(top, mid, 0.9),
    mixColor(mid, low, 0.5),
    palette.hills[0],
    palette.hills[1],
  ];
}

/* The least wash behind the text that lifts every background in the zone to AA against `ink`. */
function washNeeded(zone, ink, wash) {
  for (let alpha = 0; alpha <= 1; alpha += 0.01) {
    if (zone.every((color) => contrast(ink, mixColor(color, wash, alpha)) >= 4.6)) return alpha;
  }
  return 1;
}

/* Pick the ink, and the soft wash behind the text that keeps it at AA in the minutes around dawn and dusk. */
function inkFor(palette) {
  const zone = textZone(palette);
  const forLightInk = washNeeded(zone, LIGHT_INK, DARK_SCRIM);
  const forDarkInk = washNeeded(zone, DARK_INK, LIGHT_SCRIM);

  return forLightInk <= forDarkInk
    ? { tone: 'dark', ink: LIGHT_INK, scrim: forLightInk, scrimColor: DARK_SCRIM }
    : { tone: 'light', ink: DARK_INK, scrim: forDarkInk, scrimColor: LIGHT_SCRIM };
}

export function skyAt(hour, sun = sunTimes(), moon = moonPhase()) {
  const time = wrap24(hour);
  const palette = paletteAt(time, sun);
  const ink = inkFor(palette);

  const dayProgress = (time - sun.sunrise) / (sun.sunset - sun.sunrise);
  const sunTravel = clamp(dayProgress, -0.16, 1.16);
  const sunVisible = clamp(1 - Math.max(-0.06 - dayProgress, dayProgress - 1.06, 0) / 0.1, 0, 1);

  const moonrise = wrap24(sun.sunrise + moon.phase * 24);
  const moonTravel = wrap24(time - moonrise) / MOON_UP_HOURS;
  const moonUp = moonTravel <= 1 && moon.illumination > 0.04;
  /* By day only a moon past its quarter shows, as a pale disc well away from the sun. */
  const byDay = 0.5 * clamp((moon.illumination - 0.3) / 0.2, 0, 1);
  const moonVisible = moonUp ? byDay + (1 - byDay) * Math.min(1, palette.stars * 2.2) : 0;

  return {
    hour: time,
    label: phaseName(time, sun),
    tone: ink.tone,
    palette,
    ink,
    sun: { progress: sunTravel, visible: sunVisible },
    moon: {
      ...moon,
      progress: moonUp ? moonTravel : 0,
      visible: moonVisible,
      litOnLeft: (moon.phase >= 0.5) !== sun.southern,
    },
    vars: {
      '--sky-top': palette.sky[0],
      '--sky-mid': palette.sky[1],
      '--sky-low': palette.sky[2],
      '--hill-1': palette.hills[0],
      '--hill-2': palette.hills[1],
      '--hill-3': palette.hills[2],
      '--hill-4': palette.hills[3],
      '--hill-5': palette.hills[4],
      '--hill-6': palette.hills[5],
      '--ground': palette.hills[5],
      '--sun': palette.sun,
      '--sun-glow-o': palette.glow.toFixed(3),
      '--sun-p': sunTravel.toFixed(4),
      '--sun-arc': Math.sin(Math.PI * sunTravel).toFixed(4),
      '--sun-o': sunVisible.toFixed(3),
      '--moon-p': (moonUp ? moonTravel : 0).toFixed(4),
      '--moon-arc': (moonUp ? Math.sin(Math.PI * moonTravel) : 0).toFixed(4),
      '--moon-o': moonVisible.toFixed(3),
      '--stars': palette.stars.toFixed(3),
      '--scene-scrim': ink.scrim.toFixed(3),
      '--scene-scrim-color': ink.scrimColor,
    },
  };
}
