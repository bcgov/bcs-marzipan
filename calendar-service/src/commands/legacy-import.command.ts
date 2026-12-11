import { realpath, writeFile } from 'fs/promises';
import { basename, dirname, isAbsolute, relative, resolve } from 'path';

import { generateLegacySql, readLegacyCsv } from './legacy-import';

function outsideRepository(path: string, repository: string): boolean {
  const relativePath = relative(repository, path);
  return (
    relativePath !== '' &&
    (isAbsolute(relativePath) || relativePath.split(/[\\/]/)[0] === '..')
  );
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (
    args.length !== 4 ||
    args[2] !== '--encoding' ||
    (args[3] !== 'utf-8' && args[3] !== 'windows-1252')
  ) {
    throw new Error(
      'Usage: npm run legacy:generate-sql --workspace=calendar-service -- <input.csv> <output.sql | --dry-run> --encoding <utf-8 | windows-1252>'
    );
  }
  const [input, output, , encoding] = args;
  if (encoding !== 'utf-8' && encoding !== 'windows-1252') {
    throw new Error('Unsupported CSV encoding');
  }
  const repository = await realpath(resolve(__dirname, '..', '..', '..'));
  const inputPath = await realpath(input);
  if (!outsideRepository(inputPath, repository)) {
    throw new Error('Input must be outside the repository');
  }
  let outputPath: string | undefined;
  if (output !== '--dry-run') {
    const directory = await realpath(dirname(resolve(output)));
    outputPath = resolve(directory, basename(output));
    if (!outsideRepository(outputPath, repository)) {
      throw new Error('Output must be outside the repository');
    }
  }
  const rows = await readLegacyCsv(inputPath, encoding);
  if (outputPath) {
    await writeFile(outputPath, generateLegacySql(rows), {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    });
    console.log(`Generated protected SQL for ${rows.length} records.`);
  } else {
    console.log(`Validated ${rows.length} records. No SQL file was created.`);
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Import generation failed'
  );
  process.exitCode = 1;
});
