import { describe, it, expect } from 'vitest';
import { themeVisuals } from './themeMorph';

describe('themeVisuals', () => {
  it('de noche: pomo a la derecha, estrellas visibles y nubes ocultas', () => {
    const v = themeVisuals(true);
    expect(v.knob).toBe('translateX(32px)');
    expect(v.starOpacity).toBe(1);
    expect(v.cloudOpacity).toBe(0);
    expect(v.trackBg).toBe('#E9E2D3');
    expect(v.knobBg).toBe('#0E201E');
  });

  it('de día: pomo a la izquierda, nubes visibles y estrellas ocultas', () => {
    const v = themeVisuals(false);
    expect(v.knob).toBe('translateX(0px)');
    expect(v.starOpacity).toBe(0);
    expect(v.cloudOpacity).toBe(0.95);
    expect(v.cloudOpacity2).toBe(0.75);
    expect(v.trackBg).toBe('#CFE8E2');
    expect(v.knobBg).toBe('#FFFFFF');
  });

  it('luna: núcleo entero, mordisco cerca y giro de 25 grados', () => {
    const v = themeVisuals(true);
    expect(v.core).toBe('scale(1)');
    expect(v.bite).toBe('translate(2.97px, -2.97px)');
    expect(v.spin).toBe('rotate(25deg)');
    expect(v.raysOpacity).toBe(0);
  });

  it('sol: núcleo pequeño, mordisco fuera, rayos visibles y giro de -65 grados', () => {
    const v = themeVisuals(false);
    expect(v.core).toBe('scale(0.52)');
    expect(v.bite).toBe('translate(16.97px, -16.97px)');
    expect(v.spin).toBe('rotate(-65deg)');
    expect(v.raysOpacity).toBe(1);
    expect(v.rays).toBe('scale(1) rotate(0deg)');
  });

  it('rayos recogidos en la luna', () => {
    expect(themeVisuals(true).rays).toBe('scale(0.55) rotate(-45deg)');
  });
});
