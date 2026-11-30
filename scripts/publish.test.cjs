const { test } = require('node:test');
const assert = require('node:assert/strict');
const { publish } = require('./publish.cjs');

const pkg = { name: 'article-voice', version: '0.2.0' };

test('publishes the verified tarball using npm and then creates release tags', async () => {
  const commands = [];
  await publish({
    pkg,
    tarball: '/verified.tgz',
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
  ]);
  assert.deepEqual(commands[1].slice(0, 2), ['pnpm', ['changeset', 'git-tag']]);
});

test('retries without republishing a version already in the registry', async () => {
  const commands = [];
  await publish({
    pkg,
    request: async () => ({ status: 200, ok: true }),
    run: (...args) => commands.push(args),
  });
  assert.deepEqual(
    commands.map((args) => args[0]),
    ['pnpm'],
  );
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
