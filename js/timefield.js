// timefield.js — makes the browser's own time picker start at 00:00.
//
// On an empty <input type="time"> the pickers start at the current time: choose
// 9 o'clock at 14:37 and the field says 09:37. There is no attribute to change
// that, so an empty field gets the value 00:00 right before its picker opens
// and is emptied again if nothing was chosen. "No time" has to stay different
// from midnight: such cards come first in their day.
//
// The pickers report no change when the time they started with is confirmed, so
// exactly 00:00 has to be typed, or reached by way of another time.

// Returns a function that empties the field if it only shows the preset.
export function startAtMidnight(input) {
  let preset = false;
  const undo = () => {
    if (preset) input.value = '';
    preset = false;
  };
  const beforePicker = () => {
    if (input.disabled || input.value || input.validity.badInput) return;   // badInput: partly typed
    input.value = '00:00';
    preset = true;
  };

  // Pressing comes before the picker on every platform; focus is too late on
  // iOS. A press that turns into scrolling, or ends elsewhere, opens no picker.
  const press = input.closest('label') || input;
  press.addEventListener('pointerdown', () => {
    beforePicker();
    setTimeout(() => { if (document.activeElement !== input) undo(); }, 800);
  });
  press.addEventListener('pointercancel', undo);
  input.addEventListener('keydown', e => {
    if (e.key === ' ' || e.key === 'F4' || (e.altKey && e.key.startsWith('Arrow'))) {
      beforePicker();
    } else if (preset && /^\d$/.test(e.key)) {
      // typing 0000 over the preset changes nothing, so the browser reports nothing
      input.dispatchEvent(new Event('input'));
    }
  });
  input.addEventListener('input', () => { preset = false; });
  input.addEventListener('blur', undo);
  return undo;
}
