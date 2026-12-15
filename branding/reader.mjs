// Apply to the pinned Remix build only. Abort on drift so fields never silently move.
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const dir = process.argv[2] || '/app/apps/remix/build/client/assets';
function patch(pattern, replacements) {
  const files = readdirSync(dir).filter(file => pattern.test(file));
  if (files.length !== 1) throw new Error('Expected one bundle for ' + pattern);
  const path = join(dir, files[0]);
  let code = readFileSync(path, 'utf8');
  for (const [needle, replacement] of replacements) {
    if (code.split(needle).length !== 2) throw new Error('Review Documenso patch for ' + needle);
    code = code.replace(needle, () => replacement);
  }
  writeFileSync(path, code);
}

// Use the PDF.js TextLayer bundled in this viewer. Render only on the signing page.
// Keep every interactive field clear even if its underlying label contains text.
function CascadeText({pdf, number, scale, fields}) {
  const ref = tt.useRef(null);
  tt.useEffect(() => {
    const root = ref.current;
    if (!root || !scale) return;
    let disposed = false, layer;
    async function render() {
      const page = await pdf.getPage(number);
      if (disposed) return;
      const viewport = page.getViewport({scale});
      const container = document.createElement('div');
      container.style.setProperty('--total-scale-factor', String(viewport.scale));
      layer = new Tt({container, viewport, textContentSource: page.streamTextContent()});
      await layer.render();
      if (disposed) return;
      root.append(container);
      const box = root.getBoundingClientRect();
      const slots = fields.map(f => ({
        x: box.left + Number(f.positionX) * box.width / 100,
        y: box.top + Number(f.positionY) * box.height / 100,
        w: Number(f.width) * box.width / 100,
        h: Number(f.height) * box.height / 100
      }));
      const exclude = [...container.querySelectorAll('span')].filter(span => {
        if (/\{\{[^}]+\}\}|^[_\s]+$/.test(span.textContent)) return true;
        const b = span.getBoundingClientRect();
        return slots.some(f => b.right >= f.x - 3 && b.left <= f.x + f.w + 3 &&
          b.bottom >= f.y - 3 && b.top <= f.y + f.h + 3);
      });
      for (const span of exclude) span.remove();
      root.classList.add('ready');
    }
    render().catch(() => { if (!disposed) root.replaceChildren(); });
    return () => {
      disposed = true;
      layer?.cancel();
      root.classList.remove('ready');
      root.replaceChildren();
    };
  }, [pdf, number, scale, fields]);
  return ct.jsx('div', {className:'cascade-text', ref});
}

patch(/^pdf-viewer-[\w]+\.js$/, [
  ['class Tt{', 'class Tt{'],
  ['const wa=1,Ea=2,Sa=200;', CascadeText.toString() + '\nconst wa=1,Ea=2,Sa=200;'],
  // Retain the fast first paint, then provide zoom headroom on phones. Bound memory.
  ['E(Ea)},Sa)', 'E(Math.max(1,Math.min(4,Math.max(Ea,1800/s),Math.sqrt(5000000/(s*i)))))},Sa)'],
  ['C.toDataURL("image/jpeg")', 'C.toDataURL("image/png")'],
  ['pageData:{scale:r,pageIndex:h-1', 'pageData:{CascadeText,pdf:t,scale:r,pageIndex:h-1']
]);

patch(/^document-signing-page-view-v2-[\w]+\.js$/, [
  ['const Ms=({pageData:n})=>', 'const Ms=({pageData:n})=>'],
  ['Q=x.useMemo(()=>{let I=v;', 'Q=x.useMemo(()=>{let I=v;'],
  ['e.jsx("div",{className:"konva-container absolute inset-0 z-10 w-full",ref:k})',
   'e.jsx("div",{className:"konva-container absolute inset-0 z-10 w-full",ref:k}),n.CascadeText&&e.jsx(n.CascadeText,{pdf:n.pdf,number:F,scale:E,fields:Q})'],
  ['if(s.inserted)return{type:l.FieldType.SIGNATURE,value:null}',
   'if(s.inserted)return window.confirm("Remove this signature? You can replace it before finishing.")?{type:l.FieldType.SIGNATURE,value:null}:null']
]);

// Vite serves immutable URLs. Give changed modules and their importers a new
// name, leaving original paths available to browsers with older route manifests.
if (!process.argv[2]) {
  const {createHash} = await import('node:crypto');
  const hash = createHash('sha256').update(readFileSync(import.meta.filename)).digest('hex').slice(0, 10);
  const js = readdirSync(dir).filter(f => f.endsWith('.js'));
  const sources = new Map();
  const changed = new Set(js.filter(f => /^(pdf-viewer-|document-signing-page-view-v2-)/.test(f)));
  const refs = /[\w.$-]+\.js\b/g;
  for (const name of js) {
    const source = readFileSync(join(dir, name), 'utf8');
    sources.set(name, {source, imports: source.match(refs) || []});
  }
  let size;
  do {
    size = changed.size;
    for (const [name, {imports}] of sources) {
      if (imports.some(f => changed.has(f))) changed.add(name);
    }
  } while (size !== changed.size);
  const rename = f => changed.has(f) ? f.slice(0, -3) + '-' + hash + '.js' : f;
  const rewrite = code => code.replace(refs, rename);
  for (const f of changed) writeFileSync(join(dir, rename(f)), rewrite(sources.get(f).source));
  const server = join(dir, '../../server/assets');
  const build = readdirSync(server).find(f => /^server-build-.*\.js$/.test(f));
  const path = join(server, build);
  const before = readFileSync(path, 'utf8');
  const after = rewrite(before);
  if (after === before) throw new Error('Server manifest did not reference viewer');
  writeFileSync(path, after);
}
