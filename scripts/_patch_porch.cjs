const fs = require('fs');
function edit(p, fn) {
  let s = fs.readFileSync(p, 'utf8');
  const nl = s.includes('\r\n') ? '\r\n' : '\n';
  s = s.split('\r\n').join('\n');
  const n = fn(s);
  if (n === s) throw new Error('nochange ' + p);
  fs.writeFileSync(p, n.split('\n').join(nl));
}
const must = (s, a) => {
  if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 70));
};
edit('src/render/scenekit-buildings.ts', (s) => {
  must(s, '  readonly cladding?: boolean;\n}');
  s = s.replace('  readonly cladding?: boolean;\n}', '  readonly cladding?: boolean;\n  /** Covered front porch with columns and a railing. */\n  readonly porch?: boolean;\n}');
  must(s, "window: 'classic', chimney: true },\n  'house-villa'");
  s = s.replace("window: 'classic', chimney: true },\n  'house-villa'", "window: 'classic', chimney: true, porch: true },\n  'house-villa'");
  must(s, "roofTex: 'clay_roof_tiles_02', window: 'classic' },");
  s = s.replace("roofTex: 'clay_roof_tiles_02', window: 'classic' },", "roofTex: 'clay_roof_tiles_02', window: 'classic', porch: true },");
  const door = "        // front door with canopy and a step\n";
  must(s, door);
  s = s.replace(
    door,
    "        if (spec.porch) {\n          // covered porch: deck, two columns, a roof slab and a railing on three sides\n          const pw = dw + 3.2;\n          bx(pw, 0.28, 2.1, m.stone, cx, y0 + 0, 1.1);\n          for (const sx of [-1, 1]) bx(0.2, 2.45, 0.2, m.white, cx + sx * (pw / 2 - 0.2), y0 + 0.28, 2.0);\n          bx(pw + 0.3, 0.16, 2.5, m.white, cx, y0 + 2.73, 1.2);\n          for (const sx of [-1, 1]) bx(pw / 2 - 0.8, 0.05, 0.06, m.white, cx + sx * (0.8 + (pw / 2 - 0.8) / 2 - 0.1), y0 + 1.15, 2.0);\n          for (const sx of [-1, 1]) {\n            bx(0.05, 0.05, 1.7, m.white, cx + sx * (pw / 2 - 0.2), y0 + 1.15, 1.2);\n            for (let b = 0; b < 4; b++) bx(0.035, 0.85, 0.035, m.white, cx + sx * (pw / 2 - 0.2), y0 + 0.3, 0.5 + b * 0.5);\n          }\n          for (let b = 0; b < Math.floor(pw / 0.5); b++) {\n            const px = cx - pw / 2 + 0.35 + b * 0.5;\n            if (Math.abs(px - cx) > 0.8) bx(0.035, 0.85, 0.035, m.white, px, y0 + 0.3, 2.0);\n          }\n          bx(dw + 0.25, 2.25, 0.08, m.white, cx, y0 + 0.42, 0.045);\n          bx(dw, 2.1, 0.1, m.wood, cx, y0 + 0.42, 0.07);\n          bx(0.08, 0.1, 0.1, plain('#caa24a', 0.3, 0.9), cx + 0.35, y0 + 1.35, 0.14);\n          continue;\n        }\n" + door,
  );
  return s;
});
console.log('porch patched');
