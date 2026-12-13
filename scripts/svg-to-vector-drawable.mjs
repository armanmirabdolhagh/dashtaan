// A small, exact SVG -> Android VectorDrawable converter for the icons scripts/native-icons.mjs
// renders. Written here because the general-purpose converter dropped inherited strokes, circles,
// viewBox offsets and clip paths on these very icons. It handles exactly what the PWA's icons use:
// svg/g/path/circle/ellipse/rect/line/polyline/polygon, defs+clipPath, transform (baked into the
// path data, stroke width scaled with it), inherited presentation attributes and inline style.
// Anything else THROWS, so a new SVG feature fails the generator instead of rendering wrong.
// `svgpath` (pure JS) does the path maths; the generator passes it in, so it is not a repo dependency.

const INHERITED = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'fill-opacity', 'stroke-opacity', 'opacity', 'fill-rule'];
const SHAPES = new Set(['path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon']);
const CONTAINERS = new Set(['svg', 'g']);

function parseXml(text) {
  const root = { name: '#root', attrs: {}, children: [] };
  const stack = [root];
  const re = /<\/?([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g;
  let m;
  while ((m = re.exec(text))) {
    const [tag, name, rawAttrs, selfClose] = m;
    if (tag.startsWith('</')) { stack.pop(); continue; }
    const attrs = {};
    for (const a of rawAttrs.matchAll(/([\w:-]+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    const node = { name, attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!selfClose) stack.push(node);
  }
  return root.children[0];
}

const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const IDENTITY = [1, 0, 0, 1, 0, 0];

function parseTransform(s) {
  let m = IDENTITY;
  for (const [, fn, args] of (s || '').matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = args.trim().split(/[\s,]+/).map(Number);
    let t;
    if (fn === 'translate') t = [1, 0, 0, 1, v[0], v[1] || 0];
    else if (fn === 'scale') t = [v[0], 0, 0, v.length > 1 ? v[1] : v[0], 0, 0];
    else if (fn === 'matrix') t = v;
    else if (fn === 'rotate') {
      const r = v[0] * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r);
      t = [c, sn, -sn, c, 0, 0];
      if (v.length === 3) t = mul(mul([1, 0, 0, 1, v[1], v[2]], t), [1, 0, 0, 1, -v[1], -v[2]]);
    } else throw new Error(`unsupported transform ${fn}`);
    m = mul(m, t);
  }
  return m;
}

function styleAttrs(node) {
  const out = { ...node.attrs };
  for (const decl of (node.attrs.style || '').split(';')) {
    const [k, v] = decl.split(':').map(x => x && x.trim());
    if (k && v) out[k] = v;
  }
  return out;
}

const n = x => Number(x || 0);
function shapeToPath(name, a) {
  switch (name) {
    case 'path': return a.d;
    case 'circle': case 'ellipse': {
      const cx = n(a.cx), cy = n(a.cy), rx = n(a.rx ?? a.r), ry = n(a.ry ?? a.r);
      return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
    }
    case 'rect': {
      const x = n(a.x), y = n(a.y), w = n(a.width), h = n(a.height);
      let rx = a.rx != null ? n(a.rx) : (a.ry != null ? n(a.ry) : 0), ry = a.ry != null ? n(a.ry) : rx;
      rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
      if (!rx) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
      return `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}` +
        `H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`;
    }
    case 'line': return `M${n(a.x1)} ${n(a.y1)}L${n(a.x2)} ${n(a.y2)}`;
    case 'polyline': case 'polygon': {
      const p = a.points.trim().split(/[\s,]+/).map(Number);
      let d = `M${p[0]} ${p[1]}`;
      for (let i = 2; i < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`;
      return name === 'polygon' ? d + 'Z' : d;
    }
  }
  throw new Error(`unsupported shape ${name}`);
}

const BLACK = new Set(['#000000', '#000', 'black']);
// Template icons are one colour (the native UI tints them), so anything but black is a mistake there.
// Full-colour art (Narengi) keeps its own #RRGGBB values.
function templateColor(v, opacity) {
  if (v == null || v === 'none') return null;
  if (!BLACK.has(v.toLowerCase())) throw new Error(`template icons are black only, got ${v}`);
  return argb('000000', opacity);
}
function fullColor(v, opacity) {
  if (v == null || v === 'none') return null;
  const m = /^#([0-9a-f]{6})$/i.exec(v);
  if (!m) throw new Error(`full-colour art needs #RRGGBB, got ${v}`);
  return argb(m[1].toUpperCase(), opacity);
}
function argb(rgb, opacity) {
  const a = Math.round(255 * (opacity == null ? 1 : Number(opacity)));
  return '#' + a.toString(16).padStart(2, '0').toUpperCase() + rgb;
}

/** A one-colour template icon (black only). */
export function svgToVectorDrawable(svgText, svgpath) { return convert(svgText, { svgpath, color: templateColor }); }

/** Full-colour art: each shape keeps its own colour. */
export function svgToColorVectorDrawable(svgText, svgpath) { return convert(svgText, { svgpath, color: fullColor }); }

function convert(svgText, { svgpath, color }) {
  const root = parseXml(svgText);
  if (root.name !== 'svg') throw new Error('not an svg');
  const [minX, minY, vw, vh] = (root.attrs.viewBox || `0 0 ${root.attrs.width} ${root.attrs.height}`).trim().split(/[\s,]+/).map(Number);
  const clips = {};
  const collectClips = node => {
    for (const c of node.children) {
      if (c.name === 'clipPath') clips[c.attrs.id] = c;
      else collectClips(c);
    }
  };
  collectClips(root);
  const pathOf = (name, attrs, matrix) => svgpath(shapeToPath(name, attrs)).matrix(matrix).abs().unarc().round(3).toString();
  const out = [];
  const fmt = v => String(Math.round(v * 1000) / 1000);
  const base = [1, 0, 0, 1, -minX, -minY];
  const walk = (node, inherited, matrix, clipD) => {
    const a = styleAttrs(node);
    const ctx = { ...inherited };
    for (const k of INHERITED) if (a[k] != null) ctx[k] = a[k];
    const m = mul(matrix, parseTransform(a.transform));
    let clip = clipD;
    if (a['clip-path']) {
      const id = /url\(#([^)]+)\)/.exec(a['clip-path'])?.[1];
      const cp = clips[id];
      if (!cp) throw new Error(`clip-path ${a['clip-path']} not found`);
      clip = cp.children.filter(c => SHAPES.has(c.name)).map(c => pathOf(c.name, styleAttrs(c), m)).join('');
    }
    if (node.name === 'defs' || node.name === 'clipPath') return;
    if (CONTAINERS.has(node.name)) { for (const c of node.children) walk(c, ctx, m, clip); return; }
    if (!SHAPES.has(node.name)) throw new Error(`unsupported element <${node.name}>`);
    const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
    const op = ctx.opacity;
    const fill = color(ctx.fill ?? '#000000', ctx['fill-opacity'] ?? op);
    const stroke = color(ctx.stroke, ctx['stroke-opacity'] ?? op);
    if (!fill && !stroke) return;
    const lines = [`        android:pathData="${pathOf(node.name, a, m)}"`];
    if (fill) lines.push(`        android:fillColor="${fill}"`);
    if (ctx['fill-rule'] === 'evenodd') lines.push('        android:fillType="evenOdd"');
    if (stroke) {
      lines.push(`        android:strokeColor="${stroke}"`, `        android:strokeWidth="${fmt(Number(ctx['stroke-width'] ?? 1) * scale)}"`);
      if (ctx['stroke-linecap']) lines.push(`        android:strokeLineCap="${ctx['stroke-linecap']}"`);
      if (ctx['stroke-linejoin']) lines.push(`        android:strokeLineJoin="${ctx['stroke-linejoin']}"`);
      if (ctx['stroke-miterlimit']) lines.push(`        android:strokeMiterLimit="${ctx['stroke-miterlimit']}"`);
    }
    const pathXml = `    <path\n${lines.join('\n')}/>`;
    out.push(clip ? `    <group>\n        <clip-path android:pathData="${clip}"/>\n${pathXml.replace(/^/gm, '    ')}\n    </group>` : pathXml);
  };
  walk(root, {}, base, null);
  const w = root.attrs.width || vw, h = root.attrs.height || vh;
  return `<vector xmlns:android="http://schemas.android.com/apk/res/android"\n    android:width="${w}dp"\n    android:height="${h}dp"\n` +
    `    android:viewportWidth="${vw}"\n    android:viewportHeight="${vh}">\n${out.join('\n')}\n</vector>\n`;
}
