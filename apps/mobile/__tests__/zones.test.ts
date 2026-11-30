import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pilotZoneNames, parsePilotZones, PILOT_ZONES } from '../src/lib/zones';
import {
  clockTime,
  durationLabel,
  MAX_STATUS_MINUTES,
  OUTING_OPTIONS,
  STATUS_DURATIONS,
  statusTypeLabel,
} from '../src/lib/outings';

describe('pilot zones', () => {
  it('defaults to Saint-Brieuc and Guingamp', () => {
    expect(PILOT_ZONES.map((zone) => zone.slug)).toEqual(['saint-brieuc', 'guingamp']);
    expect(parsePilotZones(undefined).map((zone) => zone.name)).toEqual([
      'Saint-Brieuc',
      'Guingamp',
    ]);
  });

  it('is configurable, ignores unknown or duplicate zones and falls back when empty', () => {
    expect(parsePilotZones('guingamp').map((zone) => zone.slug)).toEqual(['guingamp']);
    expect(
      parsePilotZones(' Guingamp , saint-brieuc,guingamp, atlantis ').map((z) => z.slug),
    ).toEqual(['guingamp', 'saint-brieuc']);
    expect(parsePilotZones('atlantis').map((zone) => zone.slug)).toEqual([
      'saint-brieuc',
      'guingamp',
    ]);
    expect(parsePilotZones('').length).toBe(2);
  });

  it('writes the zones as a sentence', () => {
    expect(pilotZoneNames(parsePilotZones('saint-brieuc,guingamp'))).toBe(
      'Saint-Brieuc et Guingamp',
    );
    expect(pilotZoneNames(parsePilotZones('guingamp'))).toBe('Guingamp');
  });
});

describe('no stray city in the app', () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
    });

  it('never mentions Rennes anywhere in the app source: the pilot zone is Saint-Brieuc and Guingamp', () => {
    const offenders = walk(join(__dirname, '..', 'src')).filter((file) =>
      /rennes|rennais/i.test(readFileSync(file, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});

describe('outing helpers', () => {
  it('offers no "nothing planned" status: not publishing is the default', () => {
    expect(OUTING_OPTIONS).not.toContain('Rien de prévu');
    expect(OUTING_OPTIONS).toContain('Verre / bar');
  });

  it('keeps every offered duration within the 12-hour server cap', () => {
    expect(MAX_STATUS_MINUTES).toBe(720);
    expect(Math.max(...STATUS_DURATIONS)).toBeLessThanOrEqual(MAX_STATUS_MINUTES);
  });

  it('shows human labels, never raw database keys', () => {
    expect(statusTypeLabel('bar')).toBe('Verre / bar');
    expect(statusTypeLabel('beach')).toBe('Plage');
    expect(statusTypeLabel('whatever')).toBe('Autre');
    expect(statusTypeLabel('Concert')).toBe('Concert');
    expect(durationLabel(30)).toBe('30 min');
    expect(durationLabel(120)).toBe('2 h');
    expect(clockTime('not a date')).toBe('');
    expect(clockTime(new Date(2026, 10, 29, 9, 5))).toMatch(/09:05/);
  });
});
