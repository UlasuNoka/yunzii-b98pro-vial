// Exact 100-key YUNZII B98 PRO matrix & physical geometry (20.5u x 6.5u).
// Order 0..99 and LED (lx, ly) coordinates match keyboards/hfdkb/si2911/keyboard.json rgb_matrix.layout[0..99] 1:1.

export const BOARD_WIDTH_U = 20.5;
export const BOARD_HEIGHT_U = 6.5;
export const ENCODER_MATRIX = Object.freeze({ row: 3, col: 18, x: 19.5, y: 0 });
export const LED_MATRIX_CENTER = Object.freeze({ x: 112, y: 32 });
export const BLED_LED_X = Object.freeze([0, 16]);
export const SLED_LED_X = Object.freeze([32, 48, 64, 80, 96]);

// Exact QMK g_led_config.point[0..99] (x in 0..228, y in 0..64) from keyboard.json.
const LED_POINTS = Object.freeze([
  [0,0],[19,0],[31,0],[42,0],[53,0],[72,0],[83,0],[95,0],[106,0],[126,0],[137,0],[148,0],[160,0],[175,0],[190,0],[201,0],[213,0],
  [0,16],[11,16],[23,16],[34,16],[46,16],[57,16],[68,16],[80,16],[91,16],[103,16],[114,16],[126,16],[137,16],[154,16],[175,16],[190,16],[201,16],[213,16],[224,16],
  [3,28],[17,28],[29,28],[40,28],[52,28],[63,28],[74,28],[86,28],[97,28],[109,28],[120,28],[132,28],[143,28],[157,28],[175,28],[189,28],[201,28],[213,28],[228,34],
  [4,40],[20,40],[31,40],[43,40],[54,40],[65,40],[77,40],[88,40],[100,40],[111,40],[123,40],[134,40],[153,40],[175,40],[190,40],[201,40],[213,40],
  [7,52],[26,52],[37,52],[49,52],[60,52],[71,52],[83,52],[94,52],[106,52],[117,52],[129,52],[144,52],[160,52],[190,52],[201,52],[213,52],[224,52],
  [1,64],[16,64],[30,64],[73,64],[115,64],[130,64],[148,64],[160,64],[171,64],[195,64],[213,64],
]);

function buildB98Keys() {
  const keys = [];
  let idx = 0;
  const push = (row, col, x, y, w, h, label, role, zone) => {
    const pt = LED_POINTS[idx] || [0, 0];
    keys.push(Object.freeze({
      id: `k_${row}_${col}`,
      idx: idx++,
      row,
      col,
      x,
      y,
      w,
      h,
      lx: pt[0],
      ly: pt[1],
      label,
      role,
      zone,
    }));
  };

  // Row 0 (y=0): 17 LED keys + rotary encoder push [3,18] at x=19.5 (no LED)
  push(0, 0, 0, 0, 1, 1, "Esc", "accent", "mod");
  ["F1", "F2", "F3", "F4"].forEach((l, i) => push(0, 2 + i, 2 + i, 0, 1, 1, l, "alpha", "f"));
  ["F5", "F6", "F7", "F8"].forEach((l, i) => push(0, 6 + i, 6.5 + i, 0, 1, 1, l, "mod", "f"));
  ["F9", "F10", "F11", "F12"].forEach((l, i) => push(0, 10 + i, 11 + i, 0, 1, 1, l, "alpha", "f"));
  push(0, 14, 15.25, 0, 1, 1, "Del", "mod", "mod");
  push(0, 15, 16.5, 0, 1, 1, "Home", "mod", "num");
  push(0, 16, 17.5, 0, 1, 1, "End", "mod", "num");
  push(0, 17, 18.5, 0, 1, 1, "Pause", "mod", "num");

  // Row 1 (y=1.5): 19 LED keys
  const r1 = ["`", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "="];
  r1.forEach((l, i) => push(1, i, i, 1.5, 1, 1, l, "alpha", "alpha"));
  push(1, 13, 13, 1.5, 2, 1, "Bksp", "mod", "mod");
  push(1, 14, 15.25, 1.5, 1, 1, "Ins", "mod", "mod");
  ["Num", "/", "*", "-"].forEach((l, i) => push(1, 15 + i, 16.5 + i, 1.5, 1, 1, l, "mod", "num"));

  // Row 2 (y=2.5): 19 LED keys (Numpad '+' [2,18] is 2u tall)
  push(2, 0, 0, 2.5, 1.5, 1, "Tab", "mod", "mod");
  const r2 = ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "[", "]"];
  r2.forEach((l, i) => push(2, 1 + i, 1.5 + i, 2.5, 1, 1, l, "alpha", l === "W" ? "wasd" : "alpha"));
  push(2, 13, 13.5, 2.5, 1.5, 1, "\\", "alpha", "alpha");
  push(2, 14, 15.25, 2.5, 1, 1, "PgUp", "mod", "mod");
  ["7", "8", "9"].forEach((l, i) => push(2, 15 + i, 16.5 + i, 2.5, 1, 1, l, "alpha", "num"));
  push(2, 18, 19.5, 2.5, 1, 2, "+", "mod", "num");

  // Row 3 (y=3.5): 17 LED keys
  push(3, 0, 0, 3.5, 1.75, 1, "Caps", "mod", "mod");
  const r3 = ["A", "S", "D", "F", "G", "H", "J", "K", "L", ";", "'"];
  r3.forEach((l, i) => push(3, 1 + i, 1.75 + i, 3.5, 1, 1, l, "alpha", ["A", "S", "D"].includes(l) ? "wasd" : "alpha"));
  push(3, 13, 12.75, 3.5, 2.25, 1, "Enter", "mod", "mod");
  push(3, 14, 15.25, 3.5, 1, 1, "PgDn", "mod", "mod");
  ["4", "5", "6"].forEach((l, i) => push(3, 15 + i, 16.5 + i, 3.5, 1, 1, l, "alpha", "num"));

  // Row 4 (y=4.5): 17 LED keys (Numpad Ent [4,18] is 2u tall)
  push(4, 0, 0, 4.5, 2.25, 1, "Shift", "mod", "mod");
  const r4 = ["Z", "X", "C", "V", "B", "N", "M", ",", ".", "/"];
  r4.forEach((l, i) => push(4, 1 + i, 2.25 + i, 4.5, 1, 1, l, "alpha", "alpha"));
  push(4, 13, 12.25, 4.5, 1.75, 1, "Shift", "mod", "mod");
  push(4, 14, 14.0, 4.5, 1, 1, "↑", "detail", "arrow");
  ["1", "2", "3"].forEach((l, i) => push(4, 15 + i, 16.5 + i, 4.5, 1, 1, l, "alpha", "num"));
  push(4, 18, 19.5, 4.5, 1, 2, "Ent", "mod", "num");

  // Row 5 (y=5.5): 11 LED keys (Numpad 0 [5,16] is 2u wide)
  push(5, 0, 0, 5.5, 1.25, 1, "Ctrl", "mod", "mod");
  push(5, 1, 1.25, 5.5, 1.25, 1, "Win", "mod", "mod");
  push(5, 2, 2.5, 5.5, 1.25, 1, "Alt", "mod", "mod");
  push(5, 5, 3.75, 5.5, 6.25, 1, "Space", "accent", "mod");
  push(5, 11, 10.0, 5.5, 1.25, 1, "Alt", "mod", "mod");
  push(5, 12, 11.25, 5.5, 1.25, 1, "Fn", "mod", "mod");
  push(5, 13, 13.0, 5.5, 1, 1, "←", "detail", "arrow");
  push(5, 14, 14.0, 5.5, 1, 1, "↓", "detail", "arrow");
  push(5, 15, 15.0, 5.5, 1, 1, "→", "detail", "arrow");
  push(5, 16, 16.5, 5.5, 2, 1, "0", "alpha", "num");
  push(5, 17, 18.5, 5.5, 1, 1, ".", "alpha", "num");

  return Object.freeze(keys);
}

export const KB_KEYS = buildB98Keys();
export const KEY_BY_ID = new Map(KB_KEYS.map((k) => [k.id, k]));
export const KEY_BY_IDX = new Map(KB_KEYS.map((k) => [k.idx, k]));
