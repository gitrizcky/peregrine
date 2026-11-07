export type Cam = {px: number; py: number; rx: number; ry: number; rz: number; k: number; ox: number; oy: number};
const D = 2200;

/** Plane element is placed at screen (540,960) with transform-origin 0 0, so the vanishing point is frame centre. */
export const camCss = (c: Cam) =>
  `perspective(${D}px) translate(${c.px - 540}px, ${c.py - 960}px) rotateX(${c.rx}deg) rotateY(${c.ry}deg) rotateZ(${c.rz}deg) scale(${c.k}) translate(${-c.ox}px, ${-c.oy}px)`;

/** Project a source-space point to screen space (mirrors camCss). */
export const project = (c: Cam, sx: number, sy: number): [number, number] => {
  const r = Math.PI / 180;
  let x = (sx - c.ox) * c.k;
  let y = (sy - c.oy) * c.k;
  let z = 0;
  const cz = Math.cos(c.rz * r), sz = Math.sin(c.rz * r);
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  const cy = Math.cos(c.ry * r), sy_ = Math.sin(c.ry * r);
  [x, z] = [x * cy + z * sy_, -x * sy_ + z * cy];
  const cx = Math.cos(c.rx * r), sx_ = Math.sin(c.rx * r);
  [y, z] = [y * cx - z * sx_, y * sx_ + z * cx];
  x += c.px - 540;
  y += c.py - 960;
  const s = D / (D - z);
  return [540 + x * s, 960 + y * s];
};
