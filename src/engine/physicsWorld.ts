import RAPIER from '@dimforge/rapier3d-compat';
import type { GameBlueprint, GameEntity } from '../lib/studioTypes';

export interface PhysicsMoveResult {
  position: [number, number, number];
  grounded: boolean;
  verticalVelocity: number;
}

/**
 * Rapier-backed character controller for the Studio play preview.
 * Static world colliders are rebuilt from the generated blueprint.
 */
export class StudioPhysicsWorld {
  private readonly world: RAPIER.World;
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;
  private disposed = false;

  private constructor(world: RAPIER.World, body: RAPIER.RigidBody, collider: RAPIER.Collider, controller: RAPIER.KinematicCharacterController) {
    this.world = world;
    this.body = body;
    this.collider = collider;
    this.controller = controller;
  }

  static async create(blueprint: GameBlueprint): Promise<StudioPhysicsWorld> {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });

    const addBox = (position: [number, number, number], half: [number, number, number], rotationY = 0) => {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...position));
      const q = { x: 0, y: Math.sin(rotationY / 2), z: 0, w: Math.cos(rotationY / 2) };
      const desc = RAPIER.ColliderDesc.cuboid(
        Math.max(0.05, half[0]), Math.max(0.05, half[1]), Math.max(0.05, half[2]),
      ).setRotation(q);
      world.createCollider(desc, body);
    };

    // Continuous floor and invisible arena boundaries.
    addBox([0, -0.15, -10], [9.2, 0.15, 80]);
    addBox([-9.35, 3, -10], [0.2, 3, 80]);
    addBox([9.35, 3, -10], [0.2, 3, 80]);
    addBox([0, 3, -90], [9.5, 3, 0.2]);
    addBox([0, 3, 70], [9.5, 3, 0.2]);

    for (const entity of blueprint.entities) {
      if (entity.type !== 'building' && entity.type !== 'prop') continue;
      const [sx, sy, sz] = entity.scale;
      const centerY = entity.type === 'building' ? sy / 2 : entity.position[1];
      if (entity.shape === 'sphere') {
        const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(entity.position[0], centerY, entity.position[2]));
        world.createCollider(RAPIER.ColliderDesc.ball(Math.max(sx, sy, sz) * 0.5), body);
      } else {
        addBox(
          [entity.position[0], centerY, entity.position[2]],
          [sx * 0.5, sy * 0.5, sz * 0.5],
          entity.rotationY || 0,
        );
      }
    }

    const characterBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.9, 14),
    );
    const characterCollider = world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.35), characterBody);
    const controller = world.createCharacterController(0.01);
    controller.setUp({ x: 0, y: 1, z: 0 });
    controller.setSlideEnabled(true);
    controller.setMaxSlopeClimbAngle(Math.PI / 4);
    controller.setMinSlopeSlideAngle(Math.PI / 3);
    controller.enableAutostep(0.42, 0.22, true);
    controller.enableSnapToGround(0.28);
    controller.setApplyImpulsesToDynamicBodies(false);

    return new StudioPhysicsWorld(world, characterBody, characterCollider, controller);
  }

  setPosition(position: [number, number, number]): void {
    if (this.disposed) return;
    this.body.setTranslation({ x: position[0], y: position[1] + 0.9, z: position[2] }, true);
    this.body.setNextKinematicTranslation({ x: position[0], y: position[1] + 0.9, z: position[2] });
  }

  move(
    position: [number, number, number],
    planarDelta: [number, number],
    verticalVelocity: number,
    dt: number,
  ): PhysicsMoveResult {
    if (this.disposed) return { position, grounded: position[1] <= 0, verticalVelocity };
    this.world.timestep = Math.min(Math.max(dt, 1 / 120), 1 / 20);
    const current = this.body.translation();
    const desired = {
      x: planarDelta[0],
      y: verticalVelocity * dt,
      z: planarDelta[1],
    };
    this.controller.computeColliderMovement(this.collider, desired);
    const movement = this.controller.computedMovement();
    const next = { x: current.x + movement.x, y: current.y + movement.y, z: current.z + movement.z };
    this.body.setNextKinematicTranslation(next);
    this.world.step();
    const actual = this.body.translation();
    const grounded = this.controller.computedGrounded();
    return {
      position: [actual.x, Math.max(0, actual.y - 0.9), actual.z],
      grounded,
      verticalVelocity: grounded && verticalVelocity < 0 ? 0 : verticalVelocity,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.controller.free();
    this.world.free();
  }
}
