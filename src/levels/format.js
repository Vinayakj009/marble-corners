// Writes levels as readable JSON: one line per field, one line per map row.
const pack = v => typeof v === 'string' ? JSON.stringify(v) : JSON.stringify(v, null, 1).replace(/\n\s*/g, ' ').replace(/([[{]) /g, '$1').replace(/ ([\]}])/g, '$1');
const field = ([k, v]) => k === 'map' ? '    "map": [\n' + v.map(r => '      ' + JSON.stringify(r)).join(',\n') + '\n    ]' : `    ${JSON.stringify(k)}: ${pack(v)}`;
export const format = levels => '[\n' + levels.map(l => '  {\n' + Object.entries(l).map(field).join(',\n') + '\n  }').join(',\n') + '\n]\n';
