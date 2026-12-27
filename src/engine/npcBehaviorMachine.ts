export type NpcBehaviorState = 'idle' | 'patrol' | 'investigate' | 'chase' | 'attack' | 'flee' | 'interact';

export interface NpcPerception {
  targetVisible: boolean;
  targetDistance: number;
  healthRatio: number;
  heardNoise: boolean;
  hasInteractionRequest: boolean;
  isAtPatrolPoint: boolean;
  attackReady: boolean;
}

export interface NpcBehaviorConfig {
  detectionRange: number;
  attackRange: number;
  fleeHealthRatio: number;
  investigateDuration: number;
  attackCooldown: number;
  initialState?: NpcBehaviorState;
}

export interface NpcBehaviorSnapshot {
  state: NpcBehaviorState;
  stateTime: number;
  attackCooldownRemaining: number;
  transitions: number;
}

const DEFAULTS: NpcBehaviorConfig = {
  detectionRange: 16,
  attackRange: 2.4,
  fleeHealthRatio: 0.2,
  investigateDuration: 5,
  attackCooldown: 1.1,
  initialState: 'patrol',
};

/** Deterministic, data-driven NPC decision layer. It decides intent; Yuka still moves agents. */
export class NpcBehaviorMachine {
  private state: NpcBehaviorState;
  private stateTime = 0;
  private cooldown = 0;
  private transitions = 0;
  private readonly config: NpcBehaviorConfig;

  constructor(config: Partial<NpcBehaviorConfig> = {}) {
    this.config = { ...DEFAULTS, ...config };
    this.state = this.config.initialState ?? 'patrol';
  }

  update(deltaSeconds: number, perception: NpcPerception): NpcBehaviorSnapshot {
    const dt = Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(deltaSeconds, 0.1)) : 0;
    this.stateTime += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);

    const visible = perception.targetVisible && perception.targetDistance <= this.config.detectionRange;
    let next = this.state;

    if (perception.hasInteractionRequest) next = 'interact';
    else if (perception.healthRatio <= this.config.fleeHealthRatio) next = 'flee';
    else if (visible && perception.targetDistance <= this.config.attackRange) {
      next = perception.attackReady && this.cooldown <= 0 ? 'attack' : 'chase';
    } else if (visible) next = 'chase';
    else if (perception.heardNoise) next = 'investigate';
    else if (this.state === 'investigate' && this.stateTime < this.config.investigateDuration) next = 'investigate';
    else if (perception.isAtPatrolPoint || this.state === 'idle' || this.state === 'investigate') next = 'patrol';

    this.transition(next);
    if (this.state === 'attack' && this.stateTime === 0) this.cooldown = this.config.attackCooldown;
    return this.snapshot();
  }

  forceState(state: NpcBehaviorState): void { this.transition(state); }

  snapshot(): NpcBehaviorSnapshot {
    return {
      state: this.state,
      stateTime: this.stateTime,
      attackCooldownRemaining: this.cooldown,
      transitions: this.transitions,
    };
  }

  private transition(next: NpcBehaviorState): void {
    if (next === this.state) return;
    this.state = next;
    this.stateTime = 0;
    this.transitions += 1;
    if (next === 'attack') this.cooldown = this.config.attackCooldown;
  }
}
