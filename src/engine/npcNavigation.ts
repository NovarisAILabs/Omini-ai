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

export type NpcBrainState = 'idle' | 'patrol' | 'chase' | 'attack' | 'flee';

interface NpcAgent {
  vehicle: Vehicle;
  seek: SeekBehavior;
  arrive: ArriveBehavior;
  wander: WanderBehavior;
  flee: FleeBehavior;
  avoidance: ObstacleAvoidanceBehavior;
  state: NpcBrainState;
  attitude: string;
  baseSpeed: number;
}

/**
 * Lightweight Yuka-backed NPC steering for the world preview.
 * The Three.js scene remains the renderer; Yuka owns steering and movement.
 */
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
    this.agents.set(id, { vehicle, seek, arrive, wander, flee, avoidance, state: 'patrol', attitude, baseSpeed: 2.8 });
  }

  remove(id: string): void {
    const entry = this.agents.get(id);
    if (!entry) return;
    this.manager.remove(entry.vehicle);
    this.agents.delete(id);
  }

  clear(): void {
    for (const id of this.agents.keys()) this.remove(id);
  }

  update(delta: number, target: [number, number, number], enabled: boolean): void {
    this.target.set(target[0], target[1], target[2]);
    for (const entry of this.agents.values()) {
      const distance = entry.vehicle.position.distanceTo(this.target);
      const { seek, arrive, wander, flee, vehicle } = entry;
      seek.active = false;
      arrive.active = false;
      wander.active = false;
      flee.active = false;

      if (!enabled) {
        wander.active = true;
        entry.state = 'patrol';
        vehicle.maxSpeed = entry.baseSpeed * 0.35;
      } else if (entry.attitude === 'hostile') {
        if (distance < 2.8) {
          entry.state = 'attack';
          vehicle.maxSpeed = 0;
          vehicle.velocity.set(0, 0, 0);
        } else {
          entry.state = 'chase';
          vehicle.maxSpeed = entry.baseSpeed * 1.15;
          seek.active = true;
        }
      } else if (entry.attitude === 'wary') {
        if (distance < 8) {
          entry.state = 'flee';
          vehicle.maxSpeed = entry.baseSpeed;
          flee.active = true;
        } else {
          entry.state = 'patrol';
          vehicle.maxSpeed = entry.baseSpeed * 0.45;
          wander.active = true;
        }
      } else if (entry.attitude === 'allied' || entry.attitude === 'devoted') {
        entry.state = 'chase';
        vehicle.maxSpeed = entry.attitude === 'devoted' ? 2.1 : 1.6;
        arrive.active = true;
      } else {
        entry.state = 'patrol';
        vehicle.maxSpeed = entry.baseSpeed * 0.5;
        wander.active = true;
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
