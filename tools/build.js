// Pack local modules into one file. No server, CDN or service worker required.
import { readFileSync, writeFileSync } from 'node:fs';
const read = (name) => readFileSync('src/' + name, 'utf8');
const flatten = (names) =>
  names
    .map((name) =>
      read(name + '.js')
        .replace(/^import [^;]+;/gm, '')
        .replace(/^export \{[^;]+;/gm, '')
        .replace(/^export /gm, ''),
    )
    .join('\n');
const worker = flatten([
  'sand',
  'geometry',
  'portal',
  'flight',
  'contact',
  'can',
  'particles',
  'sensor',
  'engine',
  'worker',
]);
const app = flatten([
  'settings',
  'sand',
  'geometry',
  'sensor',
  'camera',
  'art',
  'drawing',
  'stitched',
  'insight',
  'meters',
  'share',
  'app',
]);
const html = read('shell.html')
  .replace('<!--styles-->', () => '<style>\n' + read('style.css') + '</style>')
  .replace(
    '<!--scripts-->',
    () =>
      '<script type="module">\nconst WORKER_SOURCE=' +
      JSON.stringify(worker) +
      ';\n' +
      app +
      '\n</script>',
  );
writeFileSync('index.html', html);
