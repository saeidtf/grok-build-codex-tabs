'use strict';

const {mkdirSync, writeFileSync} = require('node:fs');
const {dirname} = require('node:path');
const childProcess = require('node:child_process');
const {codexBinary} = require('../platform');

function installClient(t, dir, script) {
  const binary = codexBinary(dir);
  mkdirSync(dirname(binary), {recursive:true});
  if (process.platform !== 'win32') {
    writeFileSync(binary, script, {mode:0o700});
    return;
  }
  // Windows cannot execute a Node shebang. Keep a real child and real pipes.
  const spawn = childProcess.spawn;
  const fixture = binary + '.js';
  writeFileSync(fixture, script);
  t.mock.method(childProcess, 'spawn', (command, args, options) => {
    if (command !== binary) throw new Error('Unexpected client executable.');
    return spawn(process.execPath, [fixture, ...args], options);
  });
}

module.exports = {installClient};
