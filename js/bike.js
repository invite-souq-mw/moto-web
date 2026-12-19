'use strict';

// فيزياء موتوسكل ١٢٥ — نفس منطق نسخة أندرويد بالحرف
const BIKE_IDLE = 1400, BIKE_MAXRPM = 9800, BIKE_STALL = 980;
const BIKE_RATIO = [0, 27.5, 19.0, 14.4, 11.6, 9.6];
const BIKE_WHEEL_C = 1.83, BIKE_MASS = 185;

class Bike {
  constructor() { this.reset(); }

  reset() {
    this.rpm = 0; this.speed = 0; this.gear = 0; this.engineOn = false;
    this.throttle = 0; this.clutch = 0; this.brake = 0; this.lean = 0;
    this.dist = 0; this.posX = 0; this.heading = 0; this.stalled = false;
    this.cranking = 0; this.wheelRpm = 0; this.lockedRpm = 0; this.clutchEngage = 1; this.accel = 0;
    this.events = [];
  }

  torqueAt(r) {
    if (r < 900) return 3.2;
    if (r < 2200) return 4.0 + (r - 900) / 1300 * 2.4;
    if (r < 6200) return 6.4 + (r - 2200) / 4000 * 2.8;
    if (r < 8800) return 9.2 - (r - 6200) / 2600 * 1.9;
    return max(2.2, 7.3 - (r - 8800) / 1000 * 4.2);
  }

  shiftUp() {
    if (this.gear >= 5) { this.events.push({ type: 'deny', reason: 'أعلى غيار' }); return; }
    this.applyShift(this.gear + 1);
  }

  shiftDown() {
    if (this.gear <= 0) { this.events.push({ type: 'deny', reason: 'أول غيار' }); return; }
    this.applyShift(this.gear - 1);
  }

  applyShift(g) {
    const hasClutch = this.clutch > 0.5;
    this.gear = g;
    if (!this.engineOn) { this.events.push({ type: 'shift', reason: 'silent' }); return; }
    if (hasClutch) {
      this.events.push({ type: 'shift', reason: 'ok' });
      const target = this.speed / BIKE_WHEEL_C * 60 * BIKE_RATIO[g];
      if (g > 0 && target > this.rpm + 700) this.rpm = min(BIKE_MAXRPM, target);
    } else {
      this.events.push({ type: 'shift', reason: 'grind' });
      this.rpm = max(500, this.rpm - 420);
      const target = g === 0 ? BIKE_IDLE : this.speed / BIKE_WHEEL_C * 60 * BIKE_RATIO[g];
      if (g !== 0 && target < BIKE_STALL) this.stall('بدّلت من غير دبرياج والغيار عالي على السرعة');
    }
  }

  stall(reason) {
    if (!this.engineOn) return;
    this.engineOn = false;
    this.stalled = true;
    this.rpm = 0;
    this.events.push({ type: 'stall', reason });
  }

  pressStart() {
    if (this.engineOn) { this.events.push({ type: 'deny', reason: 'الموتور شغال' }); return; }
    const canCrank = this.gear === 0 || this.clutch > 0.65;
    this.cranking = 0.001;
    this.events.push({ type: 'crank', reason: canCrank ? 'ok' : 'gear' });
    if (!canCrank) {
      this.speed = max(this.speed, 0.7);
      this.stalled = true;
      this.events.push({ type: 'lurch' });
    }
  }

  releaseStart() { this.cranking = 0; }

  update(dt0, inThrottle, inClutch, inBrake, inLean) {
    const dt = min(dt0, 0.05);
    this.throttle = inThrottle; this.clutch = inClutch; this.brake = inBrake; this.lean = inLean;
    const ratio = BIKE_RATIO[this.gear];
    this.wheelRpm = this.speed / BIKE_WHEEL_C * 60;
    this.lockedRpm = this.gear === 0 ? 0 : this.wheelRpm * ratio;
    this.clutchEngage = 1 - this.clutch;

    if (this.cranking > 0) {
      this.cranking += dt;
      const canCrank = this.gear === 0 || this.clutch > 0.65;
      if (this.cranking > 0.55 && canCrank && !this.engineOn) {
        this.engineOn = true;
        this.stalled = false;
        this.rpm = 1500;
        this.cranking = 0;
        this.events.push({ type: 'fire' });
      } else if (this.cranking > 2.2) {
        this.cranking = 0;
        this.events.push({ type: 'crankfail' });
      }
    }

    if (this.engineOn) {
      const freeTarget = BIKE_IDLE + this.throttle * (BIKE_MAXRPM - BIKE_IDLE) * 0.98;
      if (this.gear === 0 || this.clutchEngage < 0.03) {
        const rate = freeTarget > this.rpm ? 7.5 : 4.6;
        this.rpm += (freeTarget - this.rpm) * min(1, dt * rate);
      } else if (this.clutchEngage < 0.93) {
        const blended = freeTarget * (1 - this.clutchEngage) + max(this.lockedRpm, 0) * this.clutchEngage;
        this.rpm += (blended - this.rpm) * min(1, dt * 9);
        if (this.rpm < 700) this.stall('سِبت الدبرياج بسرعة والموتور لسه مشدش');
      } else {
        if (this.lockedRpm < BIKE_STALL) {
          this.rpm = max(0, this.lockedRpm);
          this.stall('سِبت الدبرياج مرة واحدة على غيار والمكنة واقفة');
        } else {
          this.rpm += (this.lockedRpm - this.rpm) * min(1, dt * 12);
          if (this.rpm > BIKE_MAXRPM + 200) { this.rpm = BIKE_MAXRPM; this.events.push({ type: 'redline' }); }
        }
      }
    } else {
      this.rpm = max(0, this.rpm - dt * 5200);
    }

    let force = 0;
    if (this.engineOn && this.gear !== 0 && this.clutchEngage >= 0.03) {
      const slip = max(0, this.rpm - this.lockedRpm);
      const grip = min(1, 0.35 + slip / 1400);
      const eff = this.clutchEngage >= 0.93 ? 1 : this.clutchEngage * grip;
      let tq = this.torqueAt(this.rpm) * (0.06 + this.throttle * 0.94);
      if (this.throttle < 0.06 && this.clutchEngage >= 0.93) tq = -2.4 * min(1, this.rpm / 3000);
      force = tq * ratio * 0.9 / 0.29 * eff;
    }

    const drag = 0.185 * this.speed * this.speed;
    const roll = this.speed > 0.05 ? 36 : 0;
    const brakeForce = 1450 * this.brake;
    const res = drag + roll + brakeForce;
    let a = (force - res * (this.speed > 0 ? 1 : -1)) / BIKE_MASS;
    if (this.speed <= 0.02 && a < 0) a = 0;
    this.accel = a;
    this.speed = max(0, this.speed + a * dt);
    if (this.speed > 34) this.speed = 34;

    this.wheelRpm = this.speed / BIKE_WHEEL_C * 60;
    this.lockedRpm = this.gear === 0 ? 0 : this.wheelRpm * ratio;

    if (this.engineOn && this.gear !== 0 && this.clutchEngage > 0.85 && this.speed < 0.35 && this.lockedRpm < BIKE_STALL) {
      this.stall('فرملت لحد ما وقفت والدبرياج سايب');
    }

    this.posX += this.lean * 2.2 * dt * min(1, this.speed / 6);
    this.posX = max(-14, min(14, this.posX));
    this.heading = this.lean * 0.055;
    this.dist += this.speed * dt;
    if (abs(this.posX) > 3.3 && this.speed > 1) this.speed = max(0, this.speed - 2.6 * dt);
  }

  kmh() { return this.speed * 3.6; }
  gearLabel() { return this.gear === 0 ? 'N' : fmtNum(this.gear); }
  takeEvents() { const e = this.events; this.events = []; return e; }
}
