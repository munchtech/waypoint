// Where the campaign tools read and write. The repo holds the sources; the built pack and handouts go to the outputs folder,
// and the copy of the live campaign used to check edit anchors stays outside the repo (it is private data, never committed).
const fs = require('fs'),
  path = require('path');
const repo = path.join(__dirname, '..'),
  make = path.join(repo, '../..');
// A computer without those private copies uses the untouched v5 campaign the tests carry, so the pack builds from a clone.
const fixture = path.join(repo, 'scripts/fixtures/seventh-bell-v5.waypoint.json');
const copy = (name) => {
  const file = path.join(make, 'work/foresight/db', name);
  return fs.existsSync(file) ? file : fixture;
};
module.exports = {
  app: repo,
  packs: path.join(repo, 'desktop/data/packs'),
  outputs: path.join(make, 'outputs'),
  // The DM's live campaign with revision 7.2 installed (2026-11-01): anchors are checked against what the DM actually has.
  snapshot: copy('live-20261101-0055/snapshot.json'),
  // The untouched v5 campaign: the imported paths a fresh install retires are read from it.
  baseline: copy('current-snapshot.json'),
};
