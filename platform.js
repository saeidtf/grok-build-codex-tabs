'use strict';

const path = require('node:path');

function codexBinary(extensionPath, platform = process.platform, arch = process.arch) {
  const os = {darwin:'macos', linux:'linux', win32:'windows'}[platform];
  const cpu = {arm64:'aarch64', x64:'x86_64'}[arch];
  if (!os || !cpu) throw new Error('Unsupported Codex platform or architecture.');
  const windows = platform === 'win32';
  const paths = windows ? path.win32 : path.posix;
  return paths.join(extensionPath, 'bin', os + '-' + cpu, windows ? 'codex.exe' : 'codex');
}

function writerTool(platform = process.platform) {
  if (platform === 'darwin') return '/usr/sbin/lsof';
  if (platform === 'linux') return '/usr/bin/lsof';
}

// Rust can return canonical Windows paths with the extended-length prefix.
function projectPath(value, paths = path) {
  if (paths.sep !== '\\') return value;
  return paths.normalize(value).replace(/^\\\\\?\\UNC\\/i, '\\\\').replace(/^\\\\\?\\(?=[a-z]:\\)/i, '');
}

module.exports = {codexBinary, writerTool, projectPath};
