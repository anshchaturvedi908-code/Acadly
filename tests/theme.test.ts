import assert from 'node:assert/strict';
import test from 'node:test';

import {
  darkColors,
  getThemeColors,
  lightColors,
  resolveThemeMode,
} from '../src/shared/ui/theme.ts';

function hexLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;

  const linear = [r, g, b].map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = hexLuminance(fgHex);
  const l2 = hexLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test('resolveThemeMode follows system preference or explicit user override', () => {
  assert.equal(resolveThemeMode('system', 'dark'), 'dark');
  assert.equal(resolveThemeMode('system', 'light'), 'light');
  assert.equal(resolveThemeMode('system', null), 'light');
  assert.equal(resolveThemeMode('system', undefined), 'light');
  assert.equal(resolveThemeMode('dark', 'light'), 'dark');
  assert.equal(resolveThemeMode('light', 'dark'), 'light');
});

test('getThemeColors returns matching light and dark token sets', () => {
  assert.deepEqual(Object.keys(lightColors).sort(), Object.keys(darkColors).sort());
  assert.equal(getThemeColors('light'), lightColors);
  assert.equal(getThemeColors('dark'), darkColors);
  assert.notEqual(darkColors.background, lightColors.background);
  assert.notEqual(darkColors.surface, lightColors.surface);
  assert.notEqual(darkColors.text, lightColors.text);
});

test('darkColors maintains WCAG AA contrast across text, buttons, and status banners', () => {
  assert.ok(contrastRatio(darkColors.text, darkColors.background) >= 4.5);
  assert.ok(contrastRatio(darkColors.text, darkColors.surface) >= 4.5);
  assert.ok(contrastRatio(darkColors.textSecondary, darkColors.background) >= 4.5);
  assert.ok(contrastRatio(darkColors.textSecondary, darkColors.surface) >= 4.5);
  assert.ok(contrastRatio(darkColors.textMuted, darkColors.surface) >= 4.5);
  assert.ok(contrastRatio(darkColors.onPrimary, darkColors.primary) >= 4.5);
  assert.ok(contrastRatio(darkColors.onDanger, darkColors.danger) >= 4.5);
  assert.ok(contrastRatio(darkColors.primaryText, darkColors.surface) >= 4.5);
  assert.ok(contrastRatio(darkColors.primaryText, darkColors.primarySoft) >= 4.5);
  assert.ok(contrastRatio(darkColors.dangerText, darkColors.dangerSoft) >= 4.5);
  assert.ok(contrastRatio(darkColors.successText, darkColors.successSoft) >= 4.5);
  assert.ok(contrastRatio(darkColors.warningText, darkColors.warningSoft) >= 4.5);
});

test('lightColors maintains WCAG AA contrast across text, buttons, and status banners', () => {
  assert.ok(contrastRatio(lightColors.text, lightColors.background) >= 4.5);
  assert.ok(contrastRatio(lightColors.text, lightColors.surface) >= 4.5);
  assert.ok(contrastRatio(lightColors.textSecondary, lightColors.background) >= 4.5);
  assert.ok(contrastRatio(lightColors.textSecondary, lightColors.surface) >= 4.5);
  assert.ok(contrastRatio(lightColors.textMuted, lightColors.background) >= 4.5);
  assert.ok(contrastRatio(lightColors.textMuted, lightColors.surface) >= 4.5);
  assert.ok(contrastRatio(lightColors.onPrimary, lightColors.primary) >= 4.5);
  assert.ok(contrastRatio(lightColors.onDanger, lightColors.danger) >= 4.5);
  assert.ok(contrastRatio(lightColors.primaryText, lightColors.surface) >= 4.5);
  assert.ok(contrastRatio(lightColors.primaryText, lightColors.primarySoft) >= 4.5);
  assert.ok(contrastRatio(lightColors.dangerText, lightColors.dangerSoft) >= 4.5);
  assert.ok(contrastRatio(lightColors.successText, lightColors.successSoft) >= 4.5);
  assert.ok(contrastRatio(lightColors.warningText, lightColors.warningSoft) >= 4.5);
});
