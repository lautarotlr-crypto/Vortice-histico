// Control unificado multitouch real (pointerId independiente por control) estilo Brawl Stars:
// - Joystick Izquierdo: SOLO movimiento (no afecta el apuntado).
// - Botón Ataque Básico (derecho): toque rápido = auto-aim; arrastrar = guía en tiempo real y dispara al soltar; volver al centro = cancela.
// - Botón Súper / Ulti (separado y arrastrable): misma lógica de tap/arrastre/cancelación.
// - Botón Gadget (preparado): misma lógica lista para cuando GADGETS_ENABLED = true.
// - PC intacto: WASD/Flechas, ratón + clic/Espacio, E/Q Súper, F/G/Shift Gadget, Esc/P Pausa.

import { GADGETS_ENABLED } from '../data/heroes.js';

function createStickState(maxRadius = 46, cancelRadius = 18) {
  return {
    active: false,
    pointerId: null,
    originX: 0,
    originY: 0,
    vecX: 0,
    vecY: 0,
    dist: 0,
    angle: 0,
    dragging: false,
    cancelled: false,
    maxRadius,
    cancelRadius,
  };
}

export class InputManager {
  constructor(canvas, joystickZone, joystickKnob, attackButton) {
    this.canvas = canvas;
    this.joystickZone = joystickZone;
    this.joystickKnob = joystickKnob;
    this.attackButton = attackButton;
    this.superButton = null;
    this.gadgetButton = null;

    this.keys = new Set();
    this.mouseScreenX = 0;
    this.mouseScreenY = 0;
    this.hasMouseMoved = false;
    this.lastInputWasTouch = false;

    this.attackHeld = false;
    this.attackQueue = null;  // { mode: 'mouse' | 'auto' | 'angle', angle, distRatio }
    this.superQueue = null;   // { mode: 'mouse' | 'auto' | 'angle', angle, distRatio }
    this.gadgetQueue = null;  // { mode: 'mouse' | 'auto' | 'angle', angle, distRatio }
    this.gadgetEnabledForMatch = GADGETS_ENABLED;
    this.pauseRequested = false;

    // Estado multitouch independiente por pointerId
    this.moveStick = createStickState(42, 0);
    this.attackStick = createStickState(54, 18);
    this.superStick = createStickState(52, 18);
    this.gadgetStick = createStickState(48, 16);

    this.bindEvents();
  }

  clear() {
    this.keys.clear();
    this.attackHeld = false;
    this.attackQueue = null;
    this.superQueue = null;
    this.gadgetQueue = null;
    this.pauseRequested = false;
    this.resetMoveStick();
    this.resetActionStick(this.attackStick, this.attackButton);
    this.resetActionStick(this.superStick, this.superButton);
    this.resetActionStick(this.gadgetStick, this.gadgetButton);
  }

  setGadgetActive(active) {
    this.gadgetEnabledForMatch = Boolean(GADGETS_ENABLED && active);
    if (!this.gadgetEnabledForMatch) {
      this.gadgetQueue = null;
      this.resetActionStick(this.gadgetStick, this.gadgetButton);
    }
  }

  setActionButtons(superBtn, gadgetBtn) {
    this.superButton = superBtn || null;
    this.gadgetButton = gadgetBtn || null;

    if (this.superButton) {
      this.superButton.addEventListener('pointerdown', (e) => {
        this.onActionDown(e, 'super', this.superStick, this.superButton);
      });
    }
    if (this.gadgetButton) {
      this.gadgetButton.addEventListener('pointerdown', (e) => {
        if (!this.gadgetEnabledForMatch) return;
        this.onActionDown(e, 'gadget', this.gadgetStick, this.gadgetButton);
      });
    }
  }

  bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    this.canvas.addEventListener('pointermove', this.onCanvasPointerMove);
    this.canvas.addEventListener('pointerdown', this.onCanvasPointerDown);

    window.addEventListener('pointermove', this.onGlobalPointerMove, { passive: false });
    window.addEventListener('pointerup', this.onGlobalPointerUp);
    window.addEventListener('pointercancel', this.onGlobalPointerUp);

    if (this.joystickZone) {
      this.joystickZone.addEventListener('pointerdown', this.onJoyDown);
    }

    if (this.attackButton) {
      this.attackButton.addEventListener('pointerdown', (e) => {
        this.onActionDown(e, 'attack', this.attackStick, this.attackButton);
      });
    }
  }

  destroy() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('pointermove', this.onCanvasPointerMove);
    this.canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
    window.removeEventListener('pointermove', this.onGlobalPointerMove);
    window.removeEventListener('pointerup', this.onGlobalPointerUp);
    window.removeEventListener('pointercancel', this.onGlobalPointerUp);
  }

  onKeyDown = (e) => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }
    this.keys.add(code);
    if (code === 'Space') {
      this.lastInputWasTouch = false;
      this.attackQueue = { mode: this.hasMouseMoved ? 'mouse' : 'auto', angle: 0, distRatio: 1 };
      this.attackHeld = true;
    } else if (code === 'KeyE' || code === 'KeyQ') {
      this.lastInputWasTouch = false;
      this.superQueue = { mode: this.hasMouseMoved ? 'mouse' : 'auto', angle: 0, distRatio: 1 };
    } else if (code === 'KeyF' || code === 'KeyG' || code === 'ShiftLeft') {
      if (this.gadgetEnabledForMatch) {
        this.lastInputWasTouch = false;
        this.gadgetQueue = { mode: this.hasMouseMoved ? 'mouse' : 'auto', angle: 0, distRatio: 1 };
      }
    } else if (code === 'Escape' || code === 'KeyP') {
      this.pauseRequested = true;
    }
  };

  onKeyUp = (e) => {
    this.keys.delete(e.code);
    if (e.code === 'Space') {
      this.attackHeld = false;
    }
  };

  onBlur = () => {
    this.clear();
  };

  onCanvasPointerMove = (e) => {
    if (e.pointerType === 'touch') return;
    this.lastInputWasTouch = false;
    const rect = this.canvas.getBoundingClientRect();
    this.mouseScreenX = e.clientX - rect.left;
    this.mouseScreenY = e.clientY - rect.top;
    this.hasMouseMoved = true;
  };

  onCanvasPointerDown = (e) => {
    if (e.button === 0 && e.pointerType !== 'touch') {
      this.lastInputWasTouch = false;
      const rect = this.canvas.getBoundingClientRect();
      this.mouseScreenX = e.clientX - rect.left;
      this.mouseScreenY = e.clientY - rect.top;
      this.hasMouseMoved = true;
      this.attackQueue = { mode: 'mouse', angle: 0, distRatio: 1 };
      this.attackHeld = true;
    }
  };

  onJoyDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (this.moveStick.active) return;
    this.lastInputWasTouch = e.pointerType === 'touch' || this.lastInputWasTouch;
    const rect = this.joystickZone.getBoundingClientRect();
    this.moveStick.active = true;
    this.moveStick.pointerId = e.pointerId;
    this.moveStick.maxRadius = Math.max(32, Math.min(54, rect.width * 0.36));
    this.moveStick.originX = rect.left + rect.width * 0.5;
    this.moveStick.originY = rect.top + rect.height * 0.5;
    this.updateMoveStick(e.clientX, e.clientY);
  };

  onActionDown(e, kind, stick, buttonEl) {
    e.preventDefault();
    e.stopPropagation();
    if (stick.active) return;
    this.lastInputWasTouch = true;
    const rect = buttonEl.getBoundingClientRect();
    stick.active = true;
    stick.pointerId = e.pointerId;
    stick.kind = kind;
    stick.maxRadius = Math.max(40, Math.min(62, rect.width * 0.58));
    stick.cancelRadius = Math.max(14, Math.min(22, rect.width * 0.2));
    stick.originX = rect.left + rect.width * 0.5;
    stick.originY = rect.top + rect.height * 0.5;
    stick.vecX = 0;
    stick.vecY = 0;
    stick.dist = 0;
    stick.dragging = false;
    stick.cancelled = false;
    buttonEl.classList.add('aiming');
    buttonEl.classList.remove('cancel-aim');
    this.updateActionStickVisual(stick, buttonEl, 0, 0);
  }

  onGlobalPointerMove = (e) => {
    if (this.moveStick.active && e.pointerId === this.moveStick.pointerId) {
      e.preventDefault();
      this.updateMoveStick(e.clientX, e.clientY);
      return;
    }
    if (this.attackStick.active && e.pointerId === this.attackStick.pointerId) {
      e.preventDefault();
      this.updateActionStick(this.attackStick, this.attackButton, e.clientX, e.clientY);
      return;
    }
    if (this.superStick.active && e.pointerId === this.superStick.pointerId) {
      e.preventDefault();
      this.updateActionStick(this.superStick, this.superButton, e.clientX, e.clientY);
      return;
    }
    if (this.gadgetStick.active && e.pointerId === this.gadgetStick.pointerId) {
      e.preventDefault();
      this.updateActionStick(this.gadgetStick, this.gadgetButton, e.clientX, e.clientY);
    }
  };

  onGlobalPointerUp = (e) => {
    if (e.pointerType !== 'touch') {
      this.attackHeld = false;
    }

    if (this.moveStick.active && e.pointerId === this.moveStick.pointerId) {
      this.resetMoveStick();
      return;
    }

    if (this.attackStick.active && e.pointerId === this.attackStick.pointerId) {
      if (e.type !== 'pointercancel' && !this.attackStick.cancelled) {
        this.attackQueue = this.attackStick.dragging
          ? {
              mode: 'angle',
              angle: this.attackStick.angle,
              distRatio: Math.min(1, this.attackStick.dist / this.attackStick.maxRadius),
            }
          : { mode: 'auto', angle: 0, distRatio: 1 };
      }
      this.resetActionStick(this.attackStick, this.attackButton);
      return;
    }

    if (this.superStick.active && e.pointerId === this.superStick.pointerId) {
      if (e.type !== 'pointercancel' && !this.superStick.cancelled) {
        this.superQueue = this.superStick.dragging
          ? {
              mode: 'angle',
              angle: this.superStick.angle,
              distRatio: Math.min(1, this.superStick.dist / this.superStick.maxRadius),
            }
          : { mode: 'auto', angle: 0, distRatio: 1 };
      }
      this.resetActionStick(this.superStick, this.superButton);
      return;
    }

    if (this.gadgetStick.active && e.pointerId === this.gadgetStick.pointerId) {
      if (this.gadgetEnabledForMatch && e.type !== 'pointercancel' && !this.gadgetStick.cancelled) {
        this.gadgetQueue = this.gadgetStick.dragging
          ? {
              mode: 'angle',
              angle: this.gadgetStick.angle,
              distRatio: Math.min(1, this.gadgetStick.dist / this.gadgetStick.maxRadius),
            }
          : { mode: 'auto', angle: 0, distRatio: 1 };
      }
      this.resetActionStick(this.gadgetStick, this.gadgetButton);
    }
  };

  updateMoveStick(clientX, clientY) {
    const dx = clientX - this.moveStick.originX;
    const dy = clientY - this.moveStick.originY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, this.moveStick.maxRadius);
    const angle = Math.atan2(dy, dx);
    const knobX = dist > 0 ? Math.cos(angle) * clamped : 0;
    const knobY = dist > 0 ? Math.sin(angle) * clamped : 0;

    if (this.joystickKnob) {
      this.joystickKnob.style.transform = `translate(${knobX}px, ${knobY}px)`;
    }

    if (dist > 6) {
      this.moveStick.vecX = knobX / this.moveStick.maxRadius;
      this.moveStick.vecY = knobY / this.moveStick.maxRadius;
    } else {
      this.moveStick.vecX = 0;
      this.moveStick.vecY = 0;
    }
  }

  updateActionStick(stick, buttonEl, clientX, clientY) {
    const dx = clientX - stick.originX;
    const dy = clientY - stick.originY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, stick.maxRadius);
    const angle = Math.atan2(dy, dx);

    stick.dist = dist;
    stick.angle = angle;
    stick.vecX = dist > 0 ? (dx / dist) * (clamped / stick.maxRadius) : 0;
    stick.vecY = dist > 0 ? (dy / dist) * (clamped / stick.maxRadius) : 0;

    if (dist >= stick.cancelRadius + 6) {
      stick.dragging = true;
      stick.cancelled = false;
    } else if (stick.dragging) {
      // Volvió hacia el centro -> cancelar disparo al soltar
      stick.cancelled = true;
    }

    if (buttonEl) {
      buttonEl.classList.toggle('cancel-aim', stick.cancelled);
    }
    const tx = dist > 0 ? Math.cos(angle) * Math.min(dist, 26) : 0;
    const ty = dist > 0 ? Math.sin(angle) * Math.min(dist, 26) : 0;
    this.updateActionStickVisual(stick, buttonEl, tx, ty);
  }

  updateActionStickVisual(stick, buttonEl, tx, ty) {
    if (!buttonEl) return;
    buttonEl.style.setProperty('--drag-x', `${Math.round(tx)}px`);
    buttonEl.style.setProperty('--drag-y', `${Math.round(ty)}px`);
  }

  resetMoveStick() {
    this.moveStick.active = false;
    this.moveStick.pointerId = null;
    this.moveStick.vecX = 0;
    this.moveStick.vecY = 0;
    if (this.joystickKnob) {
      this.joystickKnob.style.transform = 'translate(0px, 0px)';
    }
  }

  resetActionStick(stick, buttonEl) {
    stick.active = false;
    stick.pointerId = null;
    stick.vecX = 0;
    stick.vecY = 0;
    stick.dist = 0;
    stick.dragging = false;
    stick.cancelled = false;
    if (buttonEl) {
      buttonEl.classList.remove('aiming', 'cancel-aim');
      buttonEl.style.setProperty('--drag-x', '0px');
      buttonEl.style.setProperty('--drag-y', '0px');
    }
  }

  // Devuelve el estado de apuntado táctil activo para dibujar la guía en tiempo real en Canvas
  getActiveAimPreview() {
    if (this.superStick.active && this.superStick.dragging && !this.superStick.cancelled) {
      return {
        kind: 'super',
        angle: this.superStick.angle,
        distRatio: Math.min(1, this.superStick.dist / this.superStick.maxRadius),
      };
    }
    if (this.gadgetStick.active && this.gadgetStick.dragging && !this.gadgetStick.cancelled && this.gadgetEnabledForMatch) {
      return {
        kind: 'gadget',
        angle: this.gadgetStick.angle,
        distRatio: Math.min(1, this.gadgetStick.dist / this.gadgetStick.maxRadius),
      };
    }
    if (this.attackStick.active && this.attackStick.dragging && !this.attackStick.cancelled) {
      return {
        kind: 'attack',
        angle: this.attackStick.angle,
        distRatio: Math.min(1, this.attackStick.dist / this.attackStick.maxRadius),
      };
    }
    return null;
  }

  get joyActive() {
    return this.moveStick.active;
  }

  getMoveVector() {
    let x = 0;
    let y = 0;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;

    if (x !== 0 || y !== 0) {
      const len = Math.hypot(x, y);
      x /= len;
      y /= len;
    } else if (this.moveStick.active) {
      x = this.moveStick.vecX;
      y = this.moveStick.vecY;
    }

    return { x, y };
  }

  consumeAttack() {
    if (this.attackQueue) {
      const q = this.attackQueue;
      this.attackQueue = null;
      return q;
    }
    if (this.attackHeld && !this.lastInputWasTouch) {
      return { mode: this.hasMouseMoved ? 'mouse' : 'auto', angle: 0, distRatio: 1 };
    }
    return null;
  }

  consumeSuper() {
    if (!this.superQueue) return null;
    const q = this.superQueue;
    this.superQueue = null;
    return q;
  }

  consumeGadget() {
    if (!this.gadgetEnabledForMatch || !this.gadgetQueue) return null;
    const q = this.gadgetQueue;
    this.gadgetQueue = null;
    return q;
  }

  consumePause() {
    if (!this.pauseRequested) return false;
    this.pauseRequested = false;
    return true;
  }
}
