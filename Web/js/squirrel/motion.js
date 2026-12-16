// Rendering-independent squirrel locomotion. World adapters use metres and seconds.
export const TUNING = Object.freeze({
  run: 3.2, sprint: 6.2, radius: 0.14, jump: 4.6, gravity: 16,
  acceleration: 22, braking: 32, step: 0.24, buffer: 0.12, coyote: 0.09,
  glide: 5.4, glideFast: 7.2, glideSink: 1.4, maxFrame: 0.1, substep: 1 / 120,
});
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const blend = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));
export const frameTime = dt => Number.isFinite(dt) ? clamp(dt, 0, TUNING.maxFrame) : 0;
export const axis = value => Number.isFinite(Number(value)) ? clamp(Number(value), 0, 1) : 0;
export function controls(keys = {}) {
  return { forward: axis(keys.forward), backward: axis(keys.backward),
    turn: axis(keys.left) - axis(keys.right), boost: !!keys.boost, jump: !!keys.up };
}
export function resetMotion(s) {
  Object.assign(s, { speed: 0, verticalVel: 0, grounded: true, jumping: false,
    phase: 0, gait: 0, sit: 0, idle: 0, coyote: 0, jumpBuffer: 0,
    jumpHeld: false, climbing: null, climbCooldown: 0, gliding: false, glideBlend: 0 });
}
export function beginFrame(s, input, dt) {
  const pressed = input.jump && !s.jumpHeld;
  s.jumpHeld = input.jump;
  if (pressed) s.jumpBuffer = TUNING.buffer;
  s.climbCooldown = Math.max(0, s.climbCooldown - dt);
  return pressed;
}
export function stepMotion(s, input, world, dt) {
  dt = frameTime(dt);
  if (!dt) return;
  const count = Math.ceil(dt / TUNING.substep), h = dt / count;
  for (let i = 0; i < count; i++) {
    s.heading += input.turn * (s.gliding ? 2 : s.grounded ? 4.8 : 3.2) * h;
    const target = s.gliding
      ? input.backward > 0 ? 3 : input.boost ? TUNING.glideFast : TUNING.glide + input.forward * 0.6
      : (input.forward - input.backward) * (input.boost ? TUNING.sprint : TUNING.run);
    const rate = Math.abs(target) > Math.abs(s.speed) ? TUNING.acceleration : TUNING.braking;
    s.speed += clamp(target - s.speed, -rate * h, rate * h);
    const groundBefore = world.getGroundHeight(s.position.x, s.position.z, 'squirrel', s.position.y);
    s.coyote = s.grounded ? TUNING.coyote : Math.max(0, s.coyote - h);
    // Consume before expiring so a press on the last buffered substep still counts.
    if (s.jumpBuffer > 0 && s.coyote > 0) {
      s.verticalVel = TUNING.jump;
      s.grounded = false; s.jumping = true;
      s.coyote = s.jumpBuffer = 0;
    } else s.jumpBuffer = Math.max(0, s.jumpBuffer - h);
    if (!s.gliding && !input.jump && s.verticalVel > 2) s.verticalVel *= Math.exp(-12 * h);
    if (!s.grounded) {
      const sink = input.backward > 0 ? 3.2 : input.boost ? 2 : TUNING.glideSink;
      s.verticalVel = s.gliding ? Math.max(-sink, s.verticalVel - 5.5 * h) : s.verticalVel - TUNING.gravity * h;
    }
    s.position.y += s.verticalVel * h;
    const x = s.position.x, z = s.position.z, fx = Math.sin(s.heading), fz = Math.cos(s.heading);
    s.prevX = x; s.prevZ = z;
    s.position.x += fx * s.speed * h;
    s.position.z += fz * s.speed * h;
    world.resolveHorizontalCollision(s.position, TUNING.radius, null, s);
    const travelled = ((s.position.x - x) * fx + (s.position.z - z) * fz) / h;
    if (Math.abs(travelled) < Math.abs(s.speed)) s.speed = travelled;
    const ground = world.getGroundHeight(s.position.x, s.position.z, 'squirrel', s.position.y);
    const supported = s.grounded && Math.abs(ground - groundBefore) <= TUNING.step && Math.abs(s.position.y - ground) <= TUNING.step;
    if (supported || (s.position.y <= ground && s.verticalVel <= 0)) {
      s.position.y = ground; s.verticalVel = 0;
      s.grounded = true; s.jumping = s.gliding = false;
    } else { s.grounded = false; s.jumping = true; }
    s.phase = (s.phase + Math.abs(s.speed) * h / 0.65) % 1;
  }
  s.glideBlend = blend(s.glideBlend, s.gliding ? 1 : 0, 12, dt);
  s.idle = Math.abs(s.speed) > 0.1 || !s.grounded ? 0 : s.idle + dt;
  s.gait = blend(s.gait, s.grounded ? Math.min(1, Math.abs(s.speed) / TUNING.run) : 0.8, 18, dt);
}
