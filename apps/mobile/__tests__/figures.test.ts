import {
  conversionOf,
  csvCell,
  csvFileName,
  figuresCsv,
  percent,
  periodStart,
  sumFigures,
  type Figures,
} from '../src/lib/figures';

const row = (over: Partial<Figures> = {}): Figures => ({
  venueId: 'v1',
  venueName: 'Le Chai',
  citySlug: 'saint-brieuc',
  scans: 40,
  registrations: 10,
  validated: 5,
  conversion: 0.125,
  ...over,
});

describe('periods', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  it('starts 7 and 30 days back, and at the beginning for "all"', () => {
    expect(periodStart('7d', now)).toBe('2026-12-03T12:00:00.000Z');
    expect(periodStart('30d', now)).toBe('2026-11-10T12:00:00.000Z');
    expect(periodStart('all', now)).toBeUndefined();
  });
});

describe('totals and rates', () => {
  it('sums the counts', () => {
    expect(sumFigures([row(), row({ scans: 10, registrations: 2, validated: 1 })])).toEqual({
      scans: 50,
      registrations: 12,
      validated: 6,
    });
    expect(sumFigures([])).toEqual({ scans: 0, registrations: 0, validated: 0 });
  });
  it('formats a rate in French and never divides by zero', () => {
    expect(percent(0.5)).toBe('50 %');
    expect(percent(0.125)).toBe('12,5 %');
    expect(percent(null)).toBe('—');
    expect(conversionOf({ scans: 0, registrations: 0, validated: 0 })).toBeNull();
    expect(conversionOf({ scans: 40, registrations: 10, validated: 5 })).toBe(0.125);
  });
});

describe('csv', () => {
  it('quotes separators, quotes and line breaks', () => {
    expect(csvCell('Bar; le "Chai"')).toBe('"Bar; le ""Chai"""');
    expect(csvCell('a\nb')).toBe('"a\nb"');
    expect(csvCell(12)).toBe('12');
    expect(csvCell(null)).toBe('');
  });
  it('keeps a name that looks like a formula from running as one', () => {
    for (const evil of ['=HYPERLINK("x")', '+1', '-1', '@SUM(A1)']) {
      expect(csvCell(evil).replace(/^"/, '').startsWith("'")).toBe(true);
    }
  });
  it('opens in a French spreadsheet: BOM, semicolons, decimal comma, total last', () => {
    const csv = figuresCsv([
      row(),
      row({
        venueId: 'v2',
        venueName: 'Le Zinc',
        citySlug: 'guingamp',
        scans: 0,
        registrations: 0,
        validated: 0,
        conversion: null,
      }),
    ]);
    expect(csv.startsWith('﻿Lieu;Ville;Scans;Préinscriptions;Validées;Conversion (%)')).toBe(true);
    const lines = csv.trim().split('\r\n');
    expect(lines[1]).toBe('Le Chai;Saint-Brieuc;40;10;5;12,5');
    expect(lines[2]).toBe('Le Zinc;Guingamp;0;0;0;');
    expect(lines[3]).toBe('Total;;40;10;5;12,5');
  });
  it('contains no personal field', () => {
    expect(figuresCsv([row()]).toLowerCase()).not.toMatch(/mail|phone|téléphone|prénom|nom du/);
  });
  it('names the file after the filters and the day', () => {
    const now = new Date('2026-12-10T12:00:00Z');
    expect(csvFileName('30d', 'guingamp', now)).toBe('tecap-chiffres-guingamp-30d-2026-12-10.csv');
    expect(csvFileName('all', null, now)).toBe('tecap-chiffres-toutes-villes-all-2026-12-10.csv');
  });
});
