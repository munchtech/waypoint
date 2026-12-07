// flags.json plus every flags-7.27-<scope>.json: {flags:[...new flags], addOptions:[{id, options:[{id,label}]}]}.
const fs = require('fs'),
  path = require('path');
const flags = JSON.parse(fs.readFileSync(path.join(__dirname, 'flags.json'), 'utf8'));
for (const f of fs.readdirSync(__dirname).filter((n) => /^flags-7\.27-.*\.json$/.test(n)).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
  for (const fl of d.flags || []) {
    if (flags.some((x) => x.id === fl.id)) throw new Error(f + ': flag ' + fl.id + ' already exists');
    flags.push(fl);
  }
  for (const a of d.addOptions || []) {
    const t = flags.find((x) => x.id === a.id);
    if (!t || !t.options) throw new Error(f + ': no option flag ' + a.id);
    for (const o of a.options) {
      if (t.options.some((x) => x.id === o.id)) throw new Error(f + ': ' + a.id + '=' + o.id + ' already exists');
      t.options.push(o);
    }
  }
}
module.exports = flags;
