import {
  ArriveBehavior,
  EntityManager,
  FleeBehavior,
  GameEntity,
  ObstacleAvoidanceBehavior,
  SeekBehavior,
  Vector3,
  Vehicle,
  WanderBehavior,
} from 'yuka';
import { NpcBehaviorMachine, type NpcBehaviorState } from './npcBehaviorMachine';

export type NpcBrainState = NpcBehaviorState;

interface NpcAgent {
  vehicle: Vehicle;
  seek: SeekBehavior;
  arrive: ArriveBehavior;
  wander: WanderBehavior;
  flee: FleeBehavior;
  avoidance: ObstacleAvoidanceBehavior;
  brain: NpcBehaviorMachine;
  state: NpcBrainState;
  attitude: string;
  baseSpeed: number;
}

/** Yuka owns steering; the Omini behavior machine owns high-level NPC intent. */
export class NpcNavigationSystem {
  private readonly manager = new EntityManager();
  private readonly target = new Vector3();
  private readonly agents = new Map<string, NpcAgent>();
  private readonly obstacles: GameEntity[] = [];

  setObstacles(items: Array<{ position: [number, number, number]; radius: number }>): void {
    this.obstacles.length = 0;
    for (const item of items.slice(0, 160)) {
      const obstacle = new GameEntity();
      obstacle.position.set(item.position[0], item.position[1], item.position[2]);
      obstacle.boundingRadius = Math.max(0.5, Math.min(30, item.radius));
      this.obstacles.push(obstacle);
    }
    for (const entry of this.agents.values()) entry.avoidance.obstacles = this.obstacles;
  }

  register(id: string, position: [number, number, number], attitude: string): void {
    this.remove(id);
    const vehicle = new Vehicle();
    vehicle.position.set(position[0], position[1], position[2]);
    vehicle.maxSpeed = 2.8;
    vehicle.maxForce = 7;
    const seek = new SeekBehavior(this.target);
    const arrive = new ArriveBehavior(this.target);
    const wander = new WanderBehavior();
    const flee = new FleeBehavior(this.target);
    const avoidance = new ObstacleAvoidanceBehavior(this.obstacles);
    avoidance.weight = 2.2;
    seek.active = false;
    arrive.active = false;
    wander.active = true;
    flee.active = false;
    avoidance.active = true;
    vehicle.steering.add(seek);
    vehicle.steering.add(arrive);
    vehicle.steering.add(wander);
    vehicle.steering.add(flee);
    vehicle.steering.add(avoidance);
    this.manager.add(vehicle);
    this.agents.set(id, {
      vehicle, seek, arrive, wander, flee, avoidance,
      brain: new NpcBehaviorMachine({ initialState: 'patrol' }),
      state: 'patrol', attitude, baseSpeed: 2.8,
    });
  }

  remove(id: string): void {
    const entry = this.agents.get(id);
    if (!entry) return;
    this.manager.remove(entry.vehicle);
    this.agents.delete(id);
  }

  clear(): void {
    for (const id of [...this.agents.keys()]) this.remove(id);
  }

  update(delta: number, target: [number, number, number], enabled: boolean): void {
    this.target.set(target[0], target[1], target[2]);
    for (const entry of this.agents.values()) {
      const distance = entry.vehicle.position.distanceTo(this.target);
      const hostile = entry.attitude === 'hostile';
      const wary = entry.attitude === 'wary';
      const brain = entry.brain.update(delta, {
        targetVisible: enabled && (hostile || wary) && distance <= 16,
        targetDistance: distance,
        healthRatio: 1,
        heardNoise: false,
        hasInteractionRequest: false,
        isAtPatrolPoint: false,
        attackReady: true,
      });
      const state = hostile || wary ? brain.state : entry.attitude === 'allied' || entry.attitude === 'devoted' ? 'chase' : 'patrol';
      entry.state = state;
      const { seek, arrive, wander, flee, vehicle } = entry;
      seek.active = state === 'chase' && hostile;
      arrive.active = state === 'chase' && !hostile;
      wander.active = state === 'patrol' || state === 'idle' || state === 'investigate';
      flee.active = state === 'flee';
      if (state === 'attack' || state === 'interact') {
        vehicle.maxSpeed = 0;
        vehicle.velocity.set(0, 0, 0);
      } else if (state === 'chase') {
        vehicle.maxSpeed = entry.baseSpeed * (hostile ? 1.15 : entry.attitude === 'devoted' ? 0.75 : 0.58);
      } else if (state === 'flee') {
        vehicle.maxSpeed = entry.baseSpeed;
      } else {
        vehicle.maxSpeed = entry.baseSpeed * (enabled ? 0.5 : 0.35);
      }
    }
    this.manager.update(Math.min(Math.max(delta, 0), 0.05));
  }

  getPosition(id: string): [number, number, number] | null {
    const entry = this.agents.get(id);
    if (!entry) return null;
    return [entry.vehicle.position.x, entry.vehicle.position.y, entry.vehicle.position.z];
  }

  getState(id: string): NpcBrainState | null {
    return this.agents.get(id)?.state ?? null;
  }
}
