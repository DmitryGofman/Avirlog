// Cloth in the wind, as a fragment shader (SkSL).
//
// The flag's picture is a texture. For every pixel the shader works out how far
// the cloth stands off the page at that point (`lift`: three waves of different
// length and speed, travelling down from the rod and growing toward the free
// hem), moves the picture by it, and lights the slope. Folds, highlights and
// the wavering outline all come from the same surface, which is what makes it
// read as cloth rather than as a picture being bent.
//
// It works in the flag's own units (see FLAG_BOX), whatever size it is drawn at.
export const CLOTH_SKSL = `
uniform shader art;
uniform float2 size;     // the flag, in its own units
uniform float2 texSize;  // the picture, in pixels
uniform float2 touch;    // where it was last tapped
uniform float  time;     // seconds, already at this cloth's pace
uniform float  wind;     // strength of the wind, 1 = a light breeze
uniform float  phase;    // so neighbouring flags are not in step
uniform float  glow;     // 1 = normal; brighter when chosen
uniform float  sinceTap; // seconds since the tap
uniform float  open;     // how far down it is unrolled
uniform float  fade;     // 1 = shown
uniform float3 back;     // the plain reverse, seen on the roll

float lift(float2 c) {
  float v = clamp(c.y / size.y, 0.0, 1.05);
  float e = 0.1 + 0.9 * v;
  float z = e * (8.0 * sin(c.y * 0.019 - time * 1.35 + c.x * 0.014 + phase)
               + 4.5 * sin(c.y * 0.034 - time * 2.1 - c.x * 0.022 + phase * 1.7)
               + 2.6 * sin(c.x * 0.07 + c.y * 0.011 - time * 0.8 + phase * 0.6));
  if (sinceTap < 4.0) {
    // The tap: a ring spreading out from the finger and dying away.
    float r = distance(c, touch);
    z += v * 13.0 * exp(-1.6 * sinceTap) * sin(r * 0.055 - sinceTap * 9.0)
       * smoothstep(0.0, 70.0, sinceTap * 430.0 - r) * exp(-r * 0.004);
  }
  return z * wind;
}

float2 drift(float2 c) {
  float v = clamp(c.y / size.y, 0.0, 1.05);
  float h = lift(c);
  return float2(v * (h * 0.5 + wind * 4.0 * v * sin(time * 0.5 + phase)), v * h * 0.16);
}

half4 main(float2 p) {
  bool rolled = open < size.y - 2.0;
  // Below the unrolled edge everything moves with that edge, roll included.
  float2 anchor = float2(p.x, min(p.y, open));
  float2 k = anchor;
  for (int i = 0; i < 3; i++) { k = anchor - drift(k); }
  float2 c = p - drift(k);
  float4 col = float4(0.0);

  if (c.y <= open && c.y >= 0.0 && c.x > 0.0 && c.x < size.x && c.y < size.y) {
    float hx = (lift(k + float2(1.5, 0.0)) - lift(k - float2(1.5, 0.0))) / 3.0;
    float hy = (lift(k + float2(0.0, 1.5)) - lift(k - float2(0.0, 1.5))) / 3.0;
    col = float4(art.eval(c / size * texSize));
    col.rgb *= clamp(1.0 + 0.8 * hx - 0.9 * hy, 0.5, 1.5) * glow;
    col.rgb += col.a * 0.16 * pow(clamp(0.55 + 0.9 * hx - 1.1 * hy, 0.0, 1.0), 5.0);
    if (rolled) { col.rgb *= 1.0 - 0.4 * smoothstep(18.0, 0.0, open - c.y); }
  }

  // The part still wound up. The roll is the flag's own cloth, wound from the
  // hem: the picture says how wide the cloth is at each place around the roll.
  // So a swallowtail rolls up as two tails and a point as a point, and there is
  // never a roll where there is no cloth. It gets thinner as cloth leaves it.
  if (rolled && c.y > open) {
    float rest = max(0.0, size.y * 0.98 - open);
    float rr = min(3.5 + 9.5 * sqrt(1.0 - open / size.y), rest / 3.1416);
    float y = (c.y - open) / max(2.0 * rr, 0.01);
    if (y < 1.0 && c.x > 0.0 && c.x < size.x) {
      float n = y * 2.0 - 1.0;
      float turn = acos(clamp(-n, -1.0, 1.0)); // 0 at the top of the roll, PI at its foot
      float2 at = float2(c.x, open + rr * turn);
      float shape = art.eval(at / size * texSize).a;
      float m = (n + 0.3) / 1.3;
      float lit = 0.3 + 0.95 * sqrt(max(0.0, 1.0 - m * m));
      float seam = 1.0 - 0.3 * smoothstep(0.8, 1.0, sin(turn * 9.0)) * smoothstep(3.0, 6.0, rr);
      float a = shape * clamp((1.0 - y) * 2.0 * rr, 0.0, 1.0);
      col = float4(back * lit * seam * glow, 1.0) * a;
    }
  }
  col = clamp(col, 0.0, 1.0);
  col.rgb = min(col.rgb, col.a); // stay premultiplied
  return half4(col * fade);
}
`;

/** Each flag's size in its own units; the rig is ROW wide and scaled to fit. */
export const FLAG_BOX = { left: { w: 138, h: 382 }, both: { w: 46, h: 372 }, right: { w: 138, h: 382 } } as const;
export const ROW = 342;
/** Room around a flag for it to swing into. */
export const SWING = { side: 26, below: 40 };

/** How each cloth takes the wind: silk is quick and wide, linen slow and stiff. */
export const CLOTH_MOTION = {
  stitched: { pace: 1.1, sway: 1 },
  linen: { pace: 0.85, sway: 0.8 },
  silk: { pace: 1.45, sway: 1.25 },
} as const;
