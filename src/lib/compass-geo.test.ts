import { describe, expect, it } from 'vitest';
import {
  calculateBearing,
  calculateDistance,
  getRelativeBearing,
  isWithinAngle,
  normalizeAngle,
  shortestAngleDifference,
} from './compass-geo';

describe('compass geo helpers', () => {
  it('normaliza ângulos negativos e maiores que uma volta', () => {
    expect(normalizeAngle(-1)).toBe(359);
    expect(normalizeAngle(721)).toBe(1);
  });

  it('usa a menor distância ao cruzar 359° e 0°', () => {
    expect(shortestAngleDifference(358, 2)).toBe(4);
    expect(shortestAngleDifference(2, 358)).toBe(-4);
    expect(isWithinAngle(358, 2, 4)).toBe(true);
  });

  it('calcula bearing e direção relativa', () => {
    expect(calculateBearing({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 })).toBeCloseTo(0, 5);
    expect(calculateBearing({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 })).toBeCloseTo(90, 5);
    expect(getRelativeBearing(40, 100)).toBe(60);
  });

  it('calcula distância geodésica aproximada', () => {
    expect(calculateDistance({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 })).toBeCloseTo(111.2, 0);
  });
});
