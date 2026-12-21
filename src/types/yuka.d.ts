declare module 'yuka' {
  export class Vector3 {
    x: number;
    y: number;
    z: number;
    constructor(x?: number, y?: number, z?: number);
    set(x: number, y: number, z: number): this;
    distanceTo(other: Vector3): number;
  }
  export class GameEntity {
    position: Vector3;
    boundingRadius: number;
  }
  export class SeekBehavior {
    active: boolean;
    constructor(target: Vector3);
  }
  export class ArriveBehavior {
    active: boolean;
    constructor(target: Vector3);
  }
  export class WanderBehavior {
    active: boolean;
  }
  export class FleeBehavior {
    active: boolean;
    constructor(target: Vector3);
  }
  export class ObstacleAvoidanceBehavior {
    active: boolean;
    weight: number;
    obstacles: GameEntity[];
    constructor(obstacles?: GameEntity[]);
  }
  export class Vehicle extends GameEntity {
    maxSpeed: number;
    maxForce: number;
    velocity: Vector3;
    steering: { add(behavior: unknown): void };
  }
  export class EntityManager {
    add(entity: GameEntity): void;
    remove(entity: GameEntity): void;
    update(delta: number): void;
  }
}
