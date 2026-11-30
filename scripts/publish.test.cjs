const { test } = require('node:test');
const assert = require('node:assert/strict');
const { publish } = require('./publish.cjs');

const pkg = { name: 'article-voice', version: '0.2.0' };
const env = {
  GITHUB_ACTIONS: 'true',
  ACTIONS_ID_TOKEN_REQUEST_URL: 'https://example.test/oidc',
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'test-placeholder',
};

test('publishes the verified tarball using npm and then creates release tags', async () => {
  const commands = [];
  await publish({
    pkg,
    tarball: '/verified.tgz',
    env,
    request: async () => ({ status: 404 }),
    run: (...args) => commands.push(args),
  });
  assert.equal(commands[0][0], 'npm');
  assert.deepEqual(commands[0][1], [
    'publish',
    '/verified.tgz',
    '--access',
    'public',
    '--tag',
    'latest',
    '--provenance',
    '--registry=https://registry.npmjs.org/',
    '--loglevel=verbose',
  ]);
  assert.deepEqual(commands[1].slice(0, 2), ['pnpm', ['changeset', 'git-tag']]);
});

test('retries without republishing a version already in the registry', async () => {
  const commands = [];
  await publish({
    pkg,
    env: {},
    request: async () => ({ status: 200, ok: true }),
    run: (...args) => commands.push(args),
  });
  assert.deepEqual(
    commands.map((args) => args[0]),
    ['pnpm'],
  );
});

test('an unpublished version requires GitHub Actions OIDC before running npm', async () => {
  for (const key of Object.keys(env)) {
    await assert.rejects(
      publish({
        pkg,
        tarball: '/verified.tgz',
        env: { ...env, [key]: '' },
        request: async () => ({ status: 404 }),
        run: () => assert.fail('must not publish or tag'),
      }),
      /GitHub Actions OIDC is unavailable. Check id-token: write/,
    );
  }
});

test('registry outages abort without publishing or tagging', async () => {
  await assert.rejects(
    publish({
      pkg,
      request: async () => ({ status: 503, ok: false }),
      run: () => assert.fail('must not run'),
    }),
    /HTTP 503/,
  );
});

test('a rejected publication never creates release tags', async () => {
  const commands = [];
  await assert.rejects(
    publish({
      pkg,
      tarball: '/verified.tgz',
      env,
      request: async () => ({ status: 404 }),
      run: (command) => {
        commands.push(command);
        throw new Error('ENEEDAUTH');
      },
    }),
    /ENEEDAUTH/,
  );
  assert.deepEqual(commands, ['npm']);
});
