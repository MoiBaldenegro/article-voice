const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');

async function publish({ pkg, tarball, request = fetch, run = execFileSync }) {
  const response = await request(
    `https://registry.npmjs.org/${encodeURIComponent(pkg.name)}/${pkg.version}`,
    { signal: AbortSignal.timeout(30000) },
  );
  if (response.status === 404) {
    // Call the updated npm directly; pnpm's bundled npm may not support OIDC.
    run(
      'npm',
      [
        'publish',
        tarball,
        '--access',
        'public',
        '--tag',
        pkg.version.includes('-') ? 'next' : 'latest',
        '--provenance',
      ],
      { stdio: 'inherit' },
    );
  } else if (!response.ok) {
    throw new Error(`npm registry returned HTTP ${response.status}; publication aborted`);
  }
  // Also repairs missing tags after a successful publish whose job was interrupted.
  // CHANGESETS_OUTPUT is inherited so changesets/action can create the GitHub release.
  run('pnpm', ['changeset', 'git-tag'], { stdio: 'inherit' });
}

module.exports = { publish };

if (require.main === module) {
  if (process.env.GITHUB_REF !== 'refs/heads/main' || !process.env.RUNNER_TEMP) {
    throw new Error('Publication requires the Release workflow on main');
  }
  publish({
    pkg: JSON.parse(readFileSync('package.json', 'utf8')),
    tarball: join(process.env.RUNNER_TEMP, 'article-voice.tgz'),
  }).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
