import test from 'node:test';
import assert from 'node:assert/strict';
import { snowball, snowChildren, arrangeSnow, growSnowball, stackSnowball, stepSnow, moveSnowball, isSnowmanHead } from '../src/utils/winterSnow.js';
const make = () => ({ balls: [], nextId: 1, drag: null });
test('검색바의 눈을 모으면 눈덩이가 커지고 아홉 개 이상 만들지 않는다', () => {
  const world = make(), ball = snowball(world, 100, 300);
  const start = ball.r; growSnowball(ball, 250); assert.ok(ball.r > start);
  growSnowball(ball, 10000); assert.equal(ball.r, 43);
  for (let i = 0; i < 8; i++) assert.ok(snowball(world, 100, 300));
  assert.equal(snowball(world, 100, 300), null); assert.equal(world.balls.length, 9);
});
test('던진 눈덩이가 중력으로 내려가 바닥에 멈추고 긴 프레임에도 튀어나가지 않는다', () => {
  const world = make(), ball = snowball(world, 300, 200); ball.vx = 300;
  for (let i = 0; i < 1200; i++) stepSnow(world, 1 / 60, 1200, 800, null);
  assert.ok(Math.abs(ball.y + ball.r - 776) < .01); assert.equal(ball.vx, 0);
  const y = ball.y; stepSnow(world, 30, 1200, 800, null);
  assert.equal(ball.y, y); assert.ok(Number.isFinite(ball.x));
});
test('검색바 위에 내려온 눈덩이는 검색바에 머무르고 가장자리를 벗어나면 떨어진다', () => {
  const world = make(), ball = snowball(world, 300, 250), ledge = { left: 100, right: 600, top: 300 };
  for (let i = 0; i < 90; i++) stepSnow(world, 1 / 60, 1200, 800, ledge);
  assert.ok(Math.abs(ball.y + ball.r - 299) < .01);
  ball.x = 700; stepSnow(world, .03, 1200, 800, ledge); assert.ok(ball.y + ball.r > 299);
});
test('큰 눈덩이 위에 두 개를 포개면 눈사람이 되고 네 번째와 역순 크기는 붙지 않는다', () => {
  const world = make(), base = snowball(world, 300, 700); base.r = 40;
  const middle = snowball(world, 300, base.y - base.r - 28); middle.r = 28;
  assert.equal(stackSnowball(world, middle), true);
  const head = snowball(world, 300, middle.y - middle.r - 18); head.r = 18;
  assert.equal(stackSnowball(world, head), true); assert.equal(isSnowmanHead(world, head), true);
  assert.equal(snowChildren(world, base.id).length, 2);
  const extra = snowball(world, head.x, head.y - head.r - 13);
  assert.equal(stackSnowball(world, extra), false);
  const large = snowball(world, 700, 600); large.r = 40;
  const small = snowball(world, 700, 650); small.r = 15;
  assert.equal(stackSnowball(world, large), false);
});
test('눈사람의 밑을 잡으면 함께 이동하고 머리는 따로 떼어 잡을 수 있다', () => {
  const world = make(), base = snowball(world, 300, 700); base.r = 40;
  const middle = snowball(world, 300, 630); middle.r = 28; middle.parent = base.id;
  const head = snowball(world, 300, 580); head.r = 18; head.parent = middle.id; arrangeSnow(world);
  moveSnowball(world, base, 450, 600, 1200, 800);
  assert.equal(head.x, 450); assert.equal(middle.x, 450);
  world.drag = { id: base.id }; const before = base.y; stepSnow(world, .03, 1200, 800, null); assert.equal(base.y, before);
  head.parent = null; moveSnowball(world, head, 800, 400, 1200, 800);
  assert.equal(head.x, 800); assert.equal(isSnowmanHead(world, head), false);
});
test('눈덩이와 눈사람은 헤더와 화면 경계를 벗어나지 않고 서로 밀어낸다', () => {
  const world = make(), a = snowball(world, 500, 700), b = snowball(world, 500, 700);
  stepSnow(world, .016, 1200, 800, null); assert.notEqual(a.x, b.x);
  moveSnowball(world, a, -900, -900, 1200, 800); assert.ok(a.x >= a.r + 12); assert.ok(a.y - a.r >= 88);
});
