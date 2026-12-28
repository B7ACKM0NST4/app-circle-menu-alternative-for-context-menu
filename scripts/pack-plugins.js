// Packt die Plugins als ZIP. `tar -a` kann das nur unter Windows; Node bringt alles Nötige auf
// beiden Systemen mit.
import { readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateRawSync } from 'node:zlib';

const FILES = ['plugin.json', 'info.json', 'main.js', 'preview.svg'];
const PLUGINS = {
  favorites: [...FILES, 'preview.en.svg'],
  example: FILES,
  'profile-categories': [...FILES, 'preview.en.svg'],
};

const DEFLATE = 8;
const VERSION = 20;
// Namen sind UTF-8.
const FLAGS = 0x0800;
// Ein festes Datum (1.1.2026): Gleicher Inhalt ergibt so immer dieselbe Datei.
const DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

const numbers = (...fields) =>
  Buffer.concat(
    fields.map(([size, value]) => {
      const bytes = Buffer.alloc(size);
      bytes.writeUIntLE(value, 0, size);
      return bytes;
    }),
  );

function zip(entries) {
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const packed = deflateRawSync(data);
    const label = Buffer.from(name);
    // Diese Angaben stehen gleich vor der Datei und noch einmal im Verzeichnis am Ende.
    const shared = numbers(
      [2, VERSION],
      [2, FLAGS],
      [2, DEFLATE],
      [2, 0],
      [2, DATE],
      [4, crc32(data)],
      [4, packed.length],
      [4, data.length],
      [2, label.length],
      [2, 0],
    );
    const file = Buffer.concat([numbers([4, 0x04034b50]), shared, label, packed]);
    directory.push(
      numbers([4, 0x02014b50], [2, VERSION]),
      shared,
      numbers([2, 0], [2, 0], [2, 0], [4, 0], [4, offset]),
      label,
    );
    parts.push(file);
    offset += file.length;
  }
  const list = Buffer.concat(directory);
  const count = entries.length;
  const end = numbers(
    [4, 0x06054b50],
    [2, 0],
    [2, 0],
    [2, count],
    [2, count],
    [4, list.length],
    [4, offset],
    [2, 0],
  );
  return Buffer.concat([...parts, list, end]);
}

for (const [plugin, files] of Object.entries(PLUGINS)) {
  const entries = files.map((name) => [name, readFileSync(`plugins/${plugin}/${name}`)]);
  writeFileSync(`plugins/${plugin}.zip`, zip(entries));
}
