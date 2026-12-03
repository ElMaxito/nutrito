import { describe, expect, it } from 'vitest';
import { createVeganStarterPack } from '../lib/demoSeed';
import { mealLabel, translate } from '../lib/i18n';

describe('i18n (DE / EN)', () => {
  it('translates core UI strings and meal labels into German and English', () => {
    expect(translate('en', 'nav.diary')).toBe('Diary');
    expect(translate('de', 'nav.diary')).toBe('Tagebuch');
    expect(mealLabel('breakfast', 'de')).toBe('Frühstück');
    expect(mealLabel('dinner', 'de')).toBe('Abendessen');
    expect(translate('de', 'summary.remaining', { n: 420 })).toBe('420 übrig');
  });

  it('localizes the vegan 2g/kg starter pack', () => {
    const de = createVeganStarterPack(1, 'de');
    const en = createVeganStarterPack(1, 'en');
    expect(de.foods[0].name).toBe('Räuchertofu');
    expect(en.foods[0].name).toContain('Smoked Tofu');
    expect(de.meals[1].name).toContain('Rote-Linsen-Pasta');
    expect(en.meals[1].name).toContain('Red Lentil Pasta');
  });
});
