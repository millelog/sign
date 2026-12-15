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
