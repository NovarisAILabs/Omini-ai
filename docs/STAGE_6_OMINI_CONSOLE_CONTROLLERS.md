# Stage 6 — Omini Console and Controllers

## Delivered

- Shared input normalization for keyboard and standard gamepad axes/buttons, including a configurable deadzone and merged inputs.
- Runtime polling for connected gamepads during the viewport simulation; movement, jump, fire, reload and sprint map to the existing player actions.
- An optional Console HUD toggle so the status HUD/radar can be hidden without disabling gameplay.
- Touch-friendly virtual movement/action controls shown during Play Mode. They feed the same keyboard action path as physical keys.
- The console remains an overlay, not a forced permanent editor panel.

## Controls

- Keyboard: WASD / arrows, Space, F, R, Shift.
- Gamepad: left stick, A/B jump, right trigger / X fire, Y reload, left-stick click sprint (standard mapping).
- Touch: on-screen directional pad, jump, fire and reload buttons.

## Validation boundaries

Unit tests cover deadzone handling, standard button mapping and merging keyboard/gamepad movement. Browser/device testing is still needed for controller hardware, touch ergonomics, focus behaviour and platform-specific gamepad support. WorldViewport's distinct walk controls are unchanged in this stage.
