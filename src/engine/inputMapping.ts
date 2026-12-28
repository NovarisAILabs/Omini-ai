export type ConsoleAction = 'forward' | 'backward' | 'left' | 'right' | 'jump' | 'fire' | 'reload' | 'sprint';
export interface GamepadLike {
  axes?: readonly number[];
  buttons?: readonly { pressed?: boolean; value?: number }[];
}
export interface NormalizedInput {
  forward: number;
  strafe: number;
  jump: boolean;
  fire: boolean;
  reload: boolean;
  sprint: boolean;
}
const DEADZONE = 0.18;

export function normalizeGamepadInput(gamepad?: GamepadLike | null): NormalizedInput {
  const axes = gamepad?.axes ?? [];
  const buttons = gamepad?.buttons ?? [];
  const axis = (value: number | undefined) => {
    const v = Number.isFinite(value) ? value! : 0;
    return Math.abs(v) < DEADZONE ? 0 : Math.max(-1, Math.min(1, v));
  };
  const pressed = (index: number) => Boolean(buttons[index]?.pressed || (buttons[index]?.value ?? 0) >= 0.5);
  return {
    forward: -axis(axes[1]),
    strafe: axis(axes[0]),
    jump: pressed(0) || pressed(1),
    fire: pressed(7) || pressed(2),
    reload: pressed(3),
    sprint: pressed(10),
  };
}

export function mergeConsoleInput(keyboard: ReadonlySet<string>, gamepad?: GamepadLike | null): NormalizedInput {
  const pad = normalizeGamepadInput(gamepad);
  const forward = (keyboard.has('w') || keyboard.has('arrowup') ? 1 : 0) - (keyboard.has('s') || keyboard.has('arrowdown') ? 1 : 0);
  const strafe = (keyboard.has('d') || keyboard.has('arrowright') ? 1 : 0) - (keyboard.has('a') || keyboard.has('arrowleft') ? 1 : 0);
  return {
    forward: Math.max(-1, Math.min(1, forward + pad.forward)),
    strafe: Math.max(-1, Math.min(1, strafe + pad.strafe)),
    jump: keyboard.has(' ') || pad.jump,
    fire: keyboard.has('f') || pad.fire,
    reload: keyboard.has('r') || pad.reload,
    sprint: keyboard.has('shift') || pad.sprint,
  };
}
