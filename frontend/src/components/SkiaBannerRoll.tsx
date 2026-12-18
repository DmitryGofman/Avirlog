// GPU-shaded banner roll (Skia). This is the piece the plain React Native view
// layer could never do: instead of faking the roll with a rounded rectangle and
// a linear gradient, an SkSL fragment shader treats the rolled cloth as a real
// cylinder and shades it per pixel.
//
// For each pixel it converts the screen y into an angle around the cylinder,
// turns that angle into an arc length along the cloth, and uses the arc length
// to decide (a) whether there is still cloth there at all and (b) how wide the
// cloth is at that point — so the roll narrows into the banner's pointed hem on
// its own. Lighting, the specular crown and the wound seams all fall out of the
// angle, which is why it reads as round rather than as a bar.
//
// Only the *rolled* part is drawn here; the flat, printed part of the banner is
// still the real SVG art. The roll shows the cloth's plain back (no print), so
// it needs no texture at all — the silhouette is computed from the known hem
// geometry instead.
import { Canvas, Fill, Shader, Skia } from "@shopify/react-native-skia";
import React, { useMemo } from "react";

const SKSL = `
uniform float2 size;      // canvas size in px
uniform float  flatH;     // height of the flat (already unrolled) part
uniform float  radius;    // radius of the roll
uniform float  flagH;     // total cloth length
uniform float  artScale;  // screen px per unit of the source art
uniform float  bodyHalf;  // half-width of the straight body, in px
uniform float  taperTop;  // art Y where the pointed hem begins
uniform float  taperTip;  // art Y of the point itself
uniform float3 back;      // plain reverse colour of the cloth
uniform float  layers;    // how many layer edges show: more cloth wound on, more layers

// How wide the cloth is at arc position v — full width down the body, then
// narrowing to nothing across the triangular hem.
float clothHalf(float v) {
  float artY = v / artScale;
  if (artY <= taperTop) {
    return bodyHalf;
  }
  return bodyHalf * max((taperTip - artY) / (taperTip - taperTop), 0.0);
}

half4 main(float2 xy) {
  if (radius < 0.5) { return half4(0.0); }

  // Distance from the cylinder's axis; outside it there is nothing to draw.
  float cy = flatH + radius;
  float dy = xy.y - cy;
  if (abs(dy) > radius) { return half4(0.0); }

  // Screen y -> angle around the front of the cylinder (0 = top rim, PI = bottom),
  // then angle -> how far along the cloth we are. This is the foreshortening:
  // equal steps of cloth compress into ever smaller steps of screen y near the rims.
  float theta = acos(clamp(-dy / radius, -1.0, 1.0));
  float v = flatH + radius * theta;
  if (v > flagH) { return half4(0.0); }

  // Silhouette, so the roll tapers with the hem instead of staying a full bar.
  float half_w = clothHalf(v);
  float dx = abs(xy.x - size.x * 0.5);
  float edge = half_w - dx;
  if (edge <= 0.0) { return half4(0.0); }
  float alpha = clamp(edge, 0.0, 1.0);

  // Round-body lighting: brightest just above the crown, falling to dark rims.
  float lit = sin(theta);
  float shade = 0.26 + 0.98 * pow(lit, 1.25);

  // The wound ends turn away from the light.
  float endFall = 1.0 - 0.38 * pow(clamp(dx / max(half_w, 0.001), 0.0, 1.0), 3.0);
  shade *= endFall;

  // Woven cloth: a very fine thread texture, so it is not a smooth tube.
  shade *= 1.0 + 0.035 * sin(xy.x * 4.2) * lit;

  // One tight highlight above the crown.
  float spec = exp(-pow((theta - 1.12) * 11.0, 2.0)) * 0.30;

  // The edges of the layers wound onto the roll: hairlines evenly spaced
  // around the cylinder (so they crowd toward the rims on screen), each a dark
  // line with a lit one just past it.
  float turn = theta / 3.14159 * layers;
  float f = abs(fract(turn) - 0.5);
  float px = layers / (3.14159 * radius * max(lit, 0.2)); // one screen px, in turns
  float line = 1.0 - smoothstep(0.0, px * 0.7, f);
  float glint = 1.0 - smoothstep(0.0, px * 0.6, abs(fract(turn - px * 1.1) - 0.5));
  float seam = line * 0.30 - glint * 0.10;

  // Crisp dark rims.
  float rimLine = (1.0 - smoothstep(0.0, 1.0, radius - abs(dy))) * 0.35;
  seam += rimLine;

  float3 rgb = clamp(back * shade + spec - seam, float3(0.0), float3(1.0));
  return half4(half3(rgb * alpha), half(alpha)); // premultiplied
}
`;

// Compiled once, defensively: a shader that fails to compile must degrade to
// "draw nothing" rather than crash the Log screen.
let cachedEffect: ReturnType<typeof Skia.RuntimeEffect.Make> | null | undefined;
function getEffect() {
  if (cachedEffect === undefined) {
    try {
      cachedEffect = Skia.RuntimeEffect.Make(SKSL);
    } catch {
      cachedEffect = null;
    }
  }
  return cachedEffect;
}

export interface SkiaBannerRollProps {
  width: number;
  height: number;
  flatH: number;
  radius: number;
  flagH: number;
  artScale: number;
  bodyHalf: number;
  taperTop: number;
  taperTip: number;
  /** Plain reverse colour of the cloth, as 0–1 RGB. */
  back: readonly [number, number, number];
  /** How many layer edges to draw around the roll. */
  layers: number;
}

export function SkiaBannerRoll({
  width,
  height,
  flatH,
  radius,
  flagH,
  artScale,
  bodyHalf,
  taperTop,
  taperTip,
  back,
  layers,
}: SkiaBannerRollProps) {
  const effect = getEffect();
  const uniforms = useMemo(
    () => ({
      size: [width, height],
      flatH,
      radius,
      flagH,
      artScale,
      bodyHalf,
      taperTop,
      taperTip,
      back: [back[0], back[1], back[2]],
      layers,
    }),
    [width, height, flatH, radius, flagH, artScale, bodyHalf, taperTop, taperTip, back, layers],
  );

  if (!effect) return null;

  return (
    <Canvas pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width, height }}>
      <Fill>
        <Shader source={effect} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}

/** Whether the GPU roll is usable at all (Skia present + shader compiled). */
export function skiaRollAvailable(): boolean {
  return !!getEffect();
}
