import RAPIER from '@dimforge/rapier3d-compat';

export interface ImportedPhysicsDescriptor {
  physics: {
    body: 'fixed' | 'dynamic' | 'kinematic';
    collider: 'box' | 'capsule' | 'sphere' | 'trimesh';
    mass: number;
    friction: number;
    restitution: number;
    gravityScale: number;
  };
  colliderBounds: {
    center: [number, number, number];
    halfExtents: [number, number, number];
  };
}

export interface PhysicsCharacterMove {
  position: [number, number, number];
  grounded: boolean;
  verticalVelocity: number;
}

/**
 * Runtime physics for imported GLB assets. Complex imported meshes currently use
 * measured box proxies for predictable performance; this avoids expensive,
 * unstable triangle-mesh colliders on moving bodies.
 */
export class ImportedAssetPhysicsWorld {
  private readonly world: RAPIER.World;
  private readonly entries = new Map<string, { body: RAPIER.RigidBody; initial: [number, number, number] }>();
  private readonly characterBody: RAPIER.RigidBody;
  private readonly characterCollider: RAPIER.Collider;
  private readonly characterController: RAPIER.KinematicCharacterController;
  private disposed = false;
  private verticalVelocity = 0;

  private constructor(world: RAPIER.World) {
    this.world = world;
    const floor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.18, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(100, 0.18, 100).setFriction(0.9), floor);

    this.characterBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(14, 9.3, 22),
    );
    this.characterCollider = world.createCollider(
      RAPIER.ColliderDesc.capsule(0.85, 0.35).setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL),
      this.characterBody,
    );
    this.characterController = world.createCharacterController(0.04);
    this.characterController.setUp({ x: 0, y: 1, z: 0 });
    this.characterController.setSlideEnabled(true);
    this.characterController.setMaxSlopeClimbAngle(Math.PI / 4);
    this.characterController.setMinSlopeSlideAngle(Math.PI / 3);
    this.characterController.enableAutostep(0.35, 0.2, true);
    this.characterController.enableSnapToGround(0.2);
    this.characterController.setApplyImpulsesToDynamicBodies(true);
  }

  static async create(): Promise<ImportedAssetPhysicsWorld> {
    await RAPIER.init();
    return new ImportedAssetPhysicsWorld(new RAPIER.World({ x: 0, y: -9.81, z: 0 }));
  }

  syncAsset(id: string, position: [number, number, number], rotationY: number, descriptor: ImportedPhysicsDescriptor): void {
    if (this.disposed) return;
    this.removeAsset(id);
    const { physics, colliderBounds } = descriptor;
    const [hx, hy, hz] = colliderBounds.halfExtents.map((v) => Math.max(0.05, Math.min(100, v))) as [number, number, number];
    const center = colliderBounds.center;
    const cos = Math.cos(rotationY);
    const sin = Math.sin(rotationY);
    const rotatedCenter: [number, number, number] = [center[0] * cos + center[2] * sin, center[1], -center[0] * sin + center[2] * cos];
    const bodyPosition: [number, number, number] = [
      position[0] + rotatedCenter[0], position[1] + rotatedCenter[1], position[2] + rotatedCenter[2],
    ];
    const rotation = { x: 0, y: Math.sin(rotationY / 2), z: 0, w: Math.cos(rotationY / 2) };
    const bodyDesc = physics.body === 'dynamic'
      ? RAPIER.RigidBodyDesc.dynamic()
      : physics.body === 'kinematic'
        ? RAPIER.RigidBodyDesc.kinematicPositionBased()
        : RAPIER.RigidBodyDesc.fixed();
    bodyDesc.setTranslation(...bodyPosition).setRotation(rotation);
    if ('setGravityScale' in bodyDesc) bodyDesc.setGravityScale(physics.gravityScale);
    const body = this.world.createRigidBody(bodyDesc);
    const collider = (physics.collider === 'sphere'
      ? RAPIER.ColliderDesc.ball(Math.max(hx, hy, hz))
      : physics.collider === 'capsule'
        ? RAPIER.ColliderDesc.capsule(Math.max(0.05, hy - Math.min(hx, hz)), Math.max(0.05, Math.min(hx, hz)))
        : RAPIER.ColliderDesc.cuboid(hx, hy, hz))
      .setFriction(physics.friction)
      .setRestitution(physics.restitution)
      .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL);
    this.world.createCollider(collider, body);
    if (physics.mass > 0 && physics.body === 'dynamic') body.setAdditionalMass(physics.mass, true);
    this.entries.set(id, { body, initial: position });
    // Refresh Rapier's broadphase so the character controller sees newly imported colliders immediately.
    this.world.step();
  }


  /** Arcade vehicle forces for verified wheel-bearing imported assets. */
  applyVehicleInput(id: string, throttle: number, steering: number, dt: number): boolean {
    const entry = this.entries.get(id);
    if (!entry || this.disposed || entry.body.bodyType() !== RAPIER.RigidBodyType.Dynamic) return false;
    const step = Math.min(0.05, Math.max(0, Number.isFinite(dt) ? dt : 0));
    const drive = Math.max(-1, Math.min(1, Number.isFinite(throttle) ? throttle : 0));
    const turn = Math.max(-1, Math.min(1, Number.isFinite(steering) ? steering : 0));
    const rotation = entry.body.rotation();
    const forwardX = -2 * rotation.y * rotation.w;
    const forwardZ = -(1 - 2 * rotation.y * rotation.y);
    const speed = Math.hypot(entry.body.linvel().x, entry.body.linvel().z);
    const traction = Math.max(0.25, 1 - speed / 42);
    entry.body.applyImpulse({ x: forwardX * drive * 520 * step * traction, y: 0, z: forwardZ * drive * 520 * step * traction }, true);
    entry.body.applyTorqueImpulse({ x: 0, y: turn * 260 * step * Math.max(0.2, Math.min(1, speed / 5)), z: 0 }, true);
    const velocity = entry.body.linvel();
    const horizontalSpeed = Math.hypot(velocity.x, velocity.z);
    if (horizontalSpeed > 42) {
      const scale = 42 / horizontalSpeed;
      entry.body.setLinvel({ x: velocity.x * scale, y: velocity.y, z: velocity.z * scale }, true);
    }
    return true;
  }

  removeAsset(id: string): void {
    const entry = this.entries.get(id);
    if (!entry || this.disposed) return;
    this.world.removeRigidBody(entry.body);
    this.entries.delete(id);
  }

  setCharacterPosition(position: [number, number, number]): void {
    if (this.disposed) return;
    this.characterBody.setTranslation({ x: position[0], y: position[1] - 1.9, z: position[2] }, true);
    this.verticalVelocity = 0;
  }

  moveCharacter(position: [number, number, number], delta: [number, number, number], dt = 1 / 60, externalVerticalVelocity?: number): PhysicsCharacterMove {
    if (this.disposed) return { position, grounded: position[1] <= 0.05, verticalVelocity: 0 };
    this.world.timestep = Math.min(Math.max(dt, 1 / 120), 1 / 20);
    if (externalVerticalVelocity !== undefined) this.verticalVelocity = externalVerticalVelocity;
    this.verticalVelocity -= 9.81 * dt;
    const current = this.characterBody.translation();
    const desired = { x: delta[0], y: delta[1] + this.verticalVelocity * dt, z: delta[2] };
    this.characterController.computeColliderMovement(this.characterCollider, desired);
    const movement = this.characterController.computedMovement();
    const next = { x: current.x + movement.x, y: current.y + movement.y, z: current.z + movement.z };
    this.characterBody.setNextKinematicTranslation(next);
    this.world.step();
    const actual = this.characterBody.translation();
    const grounded = this.characterController.computedGrounded();
    if (grounded && this.verticalVelocity < 0) this.verticalVelocity = 0;
    return {
      position: [actual.x, actual.y + 1.9, actual.z],
      grounded,
      verticalVelocity: this.verticalVelocity,
    };
  }

  step(dt: number): void {
    if (this.disposed) return;
    this.world.timestep = Math.min(Math.max(dt, 1 / 120), 1 / 20);
    this.world.step();
  }

  getAssetPosition(id: string): [number, number, number] | null {
    const entry = this.entries.get(id);
    if (!entry || this.disposed) return null;
    const p = entry.body.translation();
    return [p.x, p.y, p.z];
  }

  getAssetRotation(id: string): [number, number, number, number] | null {
    const entry = this.entries.get(id);
    if (!entry || this.disposed) return null;
    const q = entry.body.rotation();
    return [q.x, q.y, q.z, q.w];
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.characterController.free();
    this.world.free();
    this.entries.clear();
  }
}
