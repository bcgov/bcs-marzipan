import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, describe, expect, it } from 'vitest';

import { generateLegacySql, readLegacyCsv } from './legacy-import';

const headers =
  'Id,Title,StartDateTime,EndDateTime,Details,Status,IsActive,IsConfidential,IsIssue,Comments,HqComments,Categories,City,';
const first =
  '001,"O\'Brien, résumé",2/29/2024 9:05 AM,3/1/2024 10:00 AM,"Line 1\nLine 2",Changed,1,1,0,private,executive,Event,"City, BC",';
const directories: string[] = [];

async function load(contents: string) {
  const directory = await mkdtemp(join(tmpdir(), 'legacy-import-test-'));
  directories.push(directory);
  const file = join(directory, 'input.csv');
  await writeFile(file, contents, 'utf8');
  return readLegacyCsv(file, 'utf-8');
}

afterEach(async () => {
  for (const directory of directories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

describe('legacy CSV import', () => {
  it('preserves the source and maps dates, permissions-sensitive fields and IDs', async () => {
    const [row] = await load(`${headers}\n${first}\n`);
    expect(row).toMatchObject({
      displayId: 'LEGACY-001',
      externalReference: '001',
      title: "O'Brien, résumé",
      summary: 'Line 1\nLine 2',
      startDate: '2024-02-29',
      endDate: '2024-03-01',
      locationName: 'City, BC',
      rawRecord: {
        confidential: true,
        issue: false,
        notes: 'private',
        executiveSummary: 'executive',
        category: 'Event',
      },
    });
    expect(row.rawRecord).toHaveProperty('sourceColumns', [
      { header: 'Id', value: '001' },
      { header: 'Title', value: "O'Brien, résumé" },
      { header: 'StartDateTime', value: '2/29/2024 9:05 AM' },
      { header: 'EndDateTime', value: '3/1/2024 10:00 AM' },
      { header: 'Details', value: 'Line 1\nLine 2' },
      { header: 'Status', value: 'Changed' },
      { header: 'IsActive', value: '1' },
      { header: 'IsConfidential', value: '1' },
      { header: 'IsIssue', value: '0' },
      { header: 'Comments', value: 'private' },
      { header: 'HqComments', value: 'executive' },
      { header: 'Categories', value: 'Event' },
      { header: 'City', value: 'City, BC' },
      { header: '', value: '' },
    ]);
  });

  it('rejects duplicate IDs, invalid dates and duplicate headers', async () => {
    await expect(load(`${headers}\n${first}\n${first}`)).rejects.toThrow(
      'duplicate Id'
    );
    await expect(
      load(`${headers}\n${first.replace('2/29/2024', '2/29/2025')}`)
    ).rejects.toThrow('StartDateTime');
    await expect(load(`${headers},Id\n${first},other`)).rejects.toThrow(
      'Duplicate CSV headers'
    );
  });

  it('imports ISO calendar dates and timestamps without timezone conversion', async () => {
    const iso = first
      .replace('2/29/2024 9:05 AM', '2024-02-29 23:59:59.123')
      .replace('3/1/2024 10:00 AM', '2024-03-01T00:00:00.000');
    const [row] = await load(`${headers}\n${iso}`);
    expect(row.startDate).toBe('2024-02-29');
    expect(row.endDate).toBe('2024-03-01');
    expect(row.rawRecord).toHaveProperty(
      'sourceColumns',
      expect.arrayContaining([
        { header: 'StartDateTime', value: '2024-02-29 23:59:59.123' },
      ])
    );
    for (const invalid of [
      '2025-02-29 12:00:00.000',
      '2024-02-29 24:00:00.000',
      '2024-02-29T12:00:00Z',
    ]) {
      await expect(
        load(`${headers}\n${iso.replace('2024-02-29 23:59:59.123', invalid)}`)
      ).rejects.toThrow('StartDateTime');
    }
  });

  it('escapes SQL values and guards atomic updates against collisions', async () => {
    const rows = await load(`${headers}\n${first}`);
    const sql = generateLegacySql(rows);
    expect(sql).toContain("'O''Brien, résumé'");
    expect(sql).toContain('BEGIN;');
    expect(sql).toContain('LOCK TABLE legacy_activities');
    expect(sql).toContain('IS DISTINCT FROM');
    expect(sql).toContain("WHERE name = 'archived'");
    expect(sql).toContain('ON CONFLICT (display_id) DO UPDATE');
    expect(sql).not.toContain('last_reviewed_at =');
    expect(sql).toContain('COMMIT;');
  });

  it('rejects invalid UTF-8 instead of silently corrupting text', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'legacy-import-test-'));
    directories.push(directory);
    const file = join(directory, 'input.csv');
    await writeFile(file, Buffer.from([0xff, 0xfe]));
    await expect(readLegacyCsv(file, 'utf-8')).rejects.toThrow('encoding');
  });

  it('decodes Windows-1252 text without replacement characters', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'legacy-import-test-'));
    directories.push(directory);
    const file = join(directory, 'input.csv');
    const csv = `${headers}\n${first.replace("O'Brien, résumé", 'O\u0092Brien, CAFÉ')}`;
    await writeFile(file, Buffer.from(csv, 'latin1'));
    const [row] = await readLegacyCsv(file, 'windows-1252');
    expect(row.title).toBe('O\u2019Brien, CAFÉ');
  });
});
