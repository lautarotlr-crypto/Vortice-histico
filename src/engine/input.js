// Control unificado: teclado WASD/Flechas, ratón para apuntar/atacar y joystick virtual (táctil o ratón).
import { GADGETS_ENABLED } from '../data/heroes.js';

export class InputManager {
  constructor(canvas, joystickZone, joystickKnob, attackButton) {
    this.canvas = canvas;
    this.joystickZone = joystickZone;
    this.joystickKnob = joystickKnob;
    this.attackButton = attackButton;

    this.keys = new Set();
    this.mouseScreenX = 0;
    this.mouseScreenY = 0;
    this.hasMouseMoved = false;
    this.attackRequested = false;
    this.attackHeld = false;

    // Estado del joystick virtual
    this.joyActive = false;
    this.joyPointerId = null;
    this.joyVecX = 0;
    this.joyVecY = 0;
    this.joyMaxRadius = 42;
    this.superRequested = false;
    this.gadgetRequested = false;
    this.pauseRequested = false;

    this.bindEvents();
  }

  clear() {
    this.keys.clear();
    this.attackRequested = false;
    this.attackHeld = false;
    this.superRequested = false;
    this.gadgetRequested = false;
    this.pauseRequested = false;
    this.resetJoystick();
  }

  setActionButtons(superBtn, gadgetBtn) {
    if (superBtn) {
      superBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.superRequested = true;
      });
    }
    if (gadgetBtn) {
      gadgetBtn.addEventListener('pointerdown', (e) => {
        if (!GADGETS_ENABLED) return;
        e.preventDefault();
        e.stopPropagation();
        this.gadgetRequested = true;
      });
    }
  }

  bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerdown', this.onCanvasPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);

    if (this.joystickZone) {
      this.joystickZone.addEventListener('pointerdown', this.onJoyDown);
      window.addEventListener('pointermove', this.onJoyMove);
      window.addEventListener('pointerup', this.onJoyUp);
      window.addEventListener('pointercancel', this.onJoyUp);
    }

    if (this.attackButton) {
      this.attackButton.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.attackRequested = true;
        this.attackHeld = true;
      });
    }
  }

  destroy() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('pointermove', this.onJoyMove);
    window.removeEventListener('pointerup', this.onJoyUp);
    window.removeEventListener('pointercancel', this.onJoyUp);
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
      this.attackRequested = true;
      this.attackHeld = true;
    } else if (code === 'KeyE' || code === 'KeyQ') {
      this.superRequested = true;
    } else if (code === 'KeyF' || code === 'KeyG' || code === 'ShiftLeft') {
      if (GADGETS_ENABLED) this.gadgetRequested = true;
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

  onPointerMove = (e) => {
    if (e.pointerType === 'touch') return;
    const rect = this.canvas.getBoundingClientRect();
    this.mouseScreenX = e.clientX - rect.left;
    this.mouseScreenY = e.clientY - rect.top;
    this.hasMouseMoved = true;
  };

  onCanvasPointerDown = (e) => {
    if (e.button === 0 && e.pointerType !== 'touch') {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseScreenX = e.clientX - rect.left;
      this.mouseScreenY = e.clientY - rect.top;
      this.hasMouseMoved = true;
      this.attackRequested = true;
      this.attackHeld = true;
    }
  };

  onPointerUp = () => {
    this.attackHeld = false;
  };

  onJoyDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    this.joyActive = true;
    this.joyPointerId = e.pointerId;
    this.updateJoystickFromEvent(e);
  };

  onJoyMove = (e) => {
    if (!this.joyActive || e.pointerId !== this.joyPointerId) return;
    this.updateJoystickFromEvent(e);
  };

  onJoyUp = (e) => {
    if (!this.joyActive || e.pointerId !== this.joyPointerId) return;
    this.resetJoystick();
  };

  updateJoystickFromEvent(e) {
    const rect = this.joystickZone.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, this.joyMaxRadius);
    const angle = Math.atan2(dy, dx);

    const knobX = dist > 0 ? Math.cos(angle) * clamped : 0;
    const knobY = dist > 0 ? Math.sin(angle) * clamped : 0;

    if (this.joystickKnob) {
      this.joystickKnob.style.transform = `translate(${knobX}px, ${knobY}px)`;
    }

    if (dist > 6) {
      this.joyVecX = knobX / this.joyMaxRadius;
      this.joyVecY = knobY / this.joyMaxRadius;
    } else {
      this.joyVecX = 0;
      this.joyVecY = 0;
    }
  }

  resetJoystick() {
    this.joyActive = false;
    this.joyPointerId = null;
    this.joyVecX = 0;
    this.joyVecY = 0;
    if (this.joystickKnob) {
      this.joystickKnob.style.transform = 'translate(0px, 0px)';
    }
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
    } else if (this.joyActive) {
      x = this.joyVecX;
      y = this.joyVecY;
    }

    return { x, y };
  }

  consumeAttack() {
    if (!this.attackRequested && !this.attackHeld) return false;
    this.attackRequested = false;
    return true;
  }

  consumeSuper() {
    if (!this.superRequested) return false;
    this.superRequested = false;
    return true;
  }

  consumeGadget() {
    if (!GADGETS_ENABLED || !this.gadgetRequested) return false;
    this.gadgetRequested = false;
    return true;
  }

  consumePause() {
    if (!this.pauseRequested) return false;
    this.pauseRequested = false;
    return true;
  }
}
