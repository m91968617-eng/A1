import { MAX_PARTICLES } from '../core/constants';

export type ParticleKind = 'dust' | 'spark' | 'glow' | 'smoke';

export interface Particle {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravityScale: number;
  grow: number; // size growth multiplier per second (for dust/smoke puffs)
}

/**
 * Zero-GC pre-allocated particle ring buffer.
 * Supports soft dust clouds, velocity-aligned sparks, glowing boost orbs, and exhaust smoke.
 */
export class ParticlePool {
  public readonly items: Particle[];
  private cursor = 0;

  constructor(capacity = MAX_PARTICLES) {
    this.items = new Array(capacity);
    for (let i = 0; i < capacity; i++) {
      this.items[i] = {
        active: false,
        kind: 'dust',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 0.12,
        color: '#22d3ee',
        gravityScale: 1,
        grow: 0,
      };
    }
  }

  public clear(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
    this.cursor = 0;
  }

  public spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    size: number,
    color: string,
    gravityScale = 0.7,
    kind: ParticleKind = 'dust',
    grow = 0,
  ): void {
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    p.active = true;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = life;
    p.maxLife = life;
    p.size = size;
    p.color = color;
    p.gravityScale = gravityScale;
    p.grow = grow;
  }

  public burst(
    x: number,
    y: number,
    count: number,
    speed: number,
    color: string,
    size = 0.11,
    gravityScale = 0.85,
    kind: ParticleKind = 'spark',
  ): void {
    const grow = kind === 'dust' || kind === 'smoke' ? 1.4 : 0;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 1.4 - Math.PI * 0.2;
      const spd = speed * (0.42 + Math.random() * 0.8);
      this.spawn(
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        (kind === 'dust' || kind === 'smoke' ? 0.42 : 0.24) + Math.random() * 0.34,
        size * (0.7 + Math.random() * 0.75),
        color,
        gravityScale,
        kind,
        grow,
      );
    }
  }

  public update(dt: number, gravity: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.kind === 'dust' || p.kind === 'smoke') {
        p.vx *= Math.max(0, 1 - dt * 2.2);
        p.size += p.grow * dt * 0.28;
      }
      p.vy -= gravity * p.gravityScale * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }
}
