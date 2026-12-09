export const maxSnowballs = 9;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export function snowball(world, x, y) {
  if (world.balls.length >= maxSnowballs) return null;
  const ball = { id: world.nextId++, x, y, r: 13, vx: 0, vy: 0, angle: 0, parent: null };
  world.balls.push(ball);
  return ball;
}
export function snowChildren(world, id) {
  const children = world.balls.filter(ball => ball.parent === id);
  return children.flatMap(ball => [ball, ...snowChildren(world, ball.id)]);
}
export function arrangeSnow(world) {
  function arrange(parent) {
    for (const ball of world.balls.filter(item => item.parent === parent.id)) {
      ball.x = parent.x; ball.y = parent.y - (parent.r + ball.r) * .9;
      ball.vx = 0; ball.vy = 0; ball.angle = 0;
      arrange(ball);
    }
  }
  world.balls.filter(ball => !ball.parent).forEach(arrange);
}
export function growSnowball(ball, distance) {
  ball.r = Math.min(43, Math.sqrt(ball.r * ball.r + Math.max(0, distance) * 3.5));
}
export function stackSnowball(world, ball) {
  const carried = snowChildren(world, ball.id);
  for (const target of world.balls) {
    if (target === ball || carried.includes(target) || world.balls.some(item => item.parent === target.id)) continue;
    let root = target, depth = 1;
    while (root.parent) { root = world.balls.find(item => item.id === root.parent); depth++; }
    if (depth + 1 + carried.length > 3 || ball.r > target.r * 1.15) continue;
    if (ball.y >= target.y - target.r * .5) continue;
    if (Math.abs(ball.x - target.x) < (ball.r + target.r) * .58
      && Math.abs((ball.y + ball.r) - (target.y - target.r)) < 27) {
      ball.parent = target.id; ball.vx = 0; ball.vy = 0;
      arrangeSnow(world); return true;
    }
  }
  return false;
}
export function stepSnow(world, seconds, width, height, ledge) {
  const dt = clamp(seconds, 0, .035);
  let changed = false;
  const held = world.drag ? [world.drag.id, ...snowChildren(world, world.drag.id).map(b => b.id)] : [];
  for (const ball of world.balls) {
    if (ball.parent || held.includes(ball.id)) continue;
    const oldBottom = ball.y + ball.r;
    ball.vy += 700 * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    ball.angle += ball.vx * dt / ball.r * 180 / Math.PI;
    const minX = ball.r + 12, maxX = Math.max(minX, width - 76 - ball.r);
    if (ball.x < minX || ball.x > maxX) { ball.x = clamp(ball.x, minX, maxX); ball.vx *= -.35; }
    let floor = height - 24;
    if (ledge && ball.x > ledge.left + 20 && ball.x < ledge.right - 20 && oldBottom <= ledge.top + 4) floor = Math.min(floor, ledge.top - 1);
    if (ball.y + ball.r >= floor) {
      ball.y = floor - ball.r;
      ball.vy = Math.abs(ball.vy) < 80 ? 0 : -ball.vy * .15;
      ball.vx *= Math.pow(.08, dt);
      if (Math.abs(ball.vx) < 2) ball.vx = 0;
    } else ball.vx *= Math.pow(.82, dt);
    if (ball.vy >= 0 && stackSnowball(world, ball)) changed = true;
  }
  const free = world.balls.filter(ball => !ball.parent && !held.includes(ball.id));
  for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) {
    const a = free[i], b = free[j], dx = b.x - a.x, dy = b.y - a.y;
    const distance = Math.hypot(dx, dy), contact = (a.r + b.r) * .94;
    if (distance >= contact) continue;
    const direction = dx === 0 ? (a.id < b.id ? 1 : -1) : Math.sign(dx);
    const shift = (contact - distance) * .5;
    a.x -= direction * shift; b.x += direction * shift;
    a.vx -= direction * shift * 2; b.vx += direction * shift * 2;
  }
  for (const ball of free) moveSnowball(world, ball, ball.x, ball.y, width, height);
  arrangeSnow(world);
  return changed;
}
export function moveSnowball(world, ball, x, y, width, height) {
  const top = Math.min(ball.y - ball.r, ...snowChildren(world, ball.id).map(item => item.y - item.r));
  const headroom = ball.y - top;
  ball.x = clamp(x, ball.r + 12, Math.max(ball.r + 12, width - 76 - ball.r));
  ball.y = clamp(y, headroom + 88, Math.max(headroom + 88, height - 24 - ball.r));
  arrangeSnow(world);
}
export function isSnowmanHead(world, ball) {
  const parent = world.balls.find(item => item.id === ball.parent);
  return Boolean(parent?.parent);
}
