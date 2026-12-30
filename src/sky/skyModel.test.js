import {
  contrast,
  mixColor,
  moonPath,
  moonPhase,
  phaseName,
  skyAt,
  sunTimes,
  textZone,
} from './skyModel';

const winter = { sunrise: 7.83, sunset: 17.17, noon: 12.5, southern: false };
const summer = { sunrise: 6.15, sunset: 20.85, noon: 13.5, southern: false };
const fullMoon = { phase: 0.5, illumination: 1, name: 'Full moon' };

test('hero text stays readable over the sky at every minute of the day', () => {
  [winter, summer].forEach((sun) => {
    for (let minute = 0; minute < 24 * 60; minute += 5) {
      const sky = skyAt(minute / 60, sun, fullMoon);
      expect(sky.ink.scrim).toBeLessThanOrEqual(0.3);
      textZone(sky.palette).forEach((background) => {
        const behindText = mixColor(background, sky.ink.scrimColor, sky.ink.scrim);
        expect(contrast(sky.ink.ink, behindText)).toBeGreaterThanOrEqual(4.5);
      });
    }
  });
});

test('the sky is dark at night and light in the day', () => {
  expect(skyAt(1, winter, fullMoon).tone).toBe('dark');
  expect(skyAt(12.5, winter, fullMoon).tone).toBe('light');
  expect(skyAt(17.17, winter, fullMoon).tone).toBe('light');
  expect(skyAt(22, winter, fullMoon).tone).toBe('dark');
  expect(Number(skyAt(1, winter, fullMoon).vars['--stars'])).toBe(1);
  expect(Number(skyAt(12.5, winter, fullMoon).vars['--stars'])).toBe(0);
});

test('names the part of the day', () => {
  expect(phaseName(3, winter)).toBe('Night');
  expect(phaseName(8, winter)).toBe('Dawn');
  expect(phaseName(12.5, winter)).toBe('Midday');
  expect(phaseName(17.2, winter)).toBe('Dusk');
  expect(phaseName(18.2, winter)).toBe('Twilight');
  expect(phaseName(23.5, winter)).toBe('Night');
});

test('the sun is up between sunrise and sunset only', () => {
  expect(skyAt(12.5, winter, fullMoon).sun.visible).toBe(1);
  expect(skyAt(2, winter, fullMoon).sun.visible).toBe(0);
});

test('a full moon is up all night and a new moon never shows', () => {
  expect(skyAt(23, winter, fullMoon).moon.visible).toBeGreaterThan(0.9);
  expect(skyAt(23, winter, { phase: 0, illumination: 0, name: 'New moon' }).moon.visible).toBe(0);
});

test('days are longer in summer', () => {
  const june = sunTimes(new Date(2026, 5, 21, 12), 'Europe/Istanbul');
  const december = sunTimes(new Date(2026, 11, 21, 12), 'Europe/Istanbul');
  expect(june.sunset - june.sunrise).toBeGreaterThan(14);
  expect(december.sunset - december.sunrise).toBeLessThan(10);
});

test('moon phase follows the lunar month', () => {
  expect(moonPhase(new Date(Date.UTC(2024, 3, 8, 18, 21))).name).toBe('New moon');
  expect(moonPhase(new Date(Date.UTC(2024, 3, 23, 23, 49))).name).toBe('Full moon');
  expect(moonPhase(new Date(Date.UTC(2024, 3, 15, 19, 13))).name).toBe('First quarter');
});

test('draws a crescent, a half and a full disc', () => {
  expect(moonPath(0.5, 40)).toBe('M0 -40A40 40 0 0 1 0 40A40.00 40 0 0 1 0 -40Z');
  expect(moonPath(0.25, 40)).toContain('A0.00 40');
  expect(moonPath(0.1, 40)).toMatch(/A40 40 0 0 1 0 40A\d+\.\d+ 40 0 0 0 0 -40Z/);
});
