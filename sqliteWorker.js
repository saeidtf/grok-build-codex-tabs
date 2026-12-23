'use strict';

// Keep synchronous SQLite reads and lock waits off the editor's event loop.
const {parentPort, workerData} = require('node:worker_threads');
const {DatabaseSync} = require('node:sqlite');
const {file, sql, busyMs, maxBuffer} = workerData;
const db = new DatabaseSync(file, {readOnly:true, allowExtension:false});
try {
  db.exec('PRAGMA query_only = ON; PRAGMA busy_timeout = ' + busyMs);
  const rows = [];
  let size = 0;
  for (const row of db.prepare(sql).iterate()) {
    size += Buffer.byteLength(JSON.stringify(row)) + 1;
    if (size > maxBuffer) throw new Error('Codex index result is too large.');
    rows.push(row);
  }
  parentPort.postMessage(rows);
} finally {
  db.close();
}
