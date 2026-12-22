// The game's colour grade, borrowed from a set of loose plein-air oil paintings Pat liked (2026-12-13): cobalt skies,
// warm light, violet-blue shadows, emerald greens. Done as the frame goes to the screen; detail is untouched.

// Mild S-curve, vibrance, violet-blue shadows, warm creamy lights, blues pushed to cobalt, greens to emerald.
export const PALETTE = { // `grade`: a GLSL function, used by FinishPass (finish.js)
  grade: `float L(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
    vec3 grade(vec3 src, float k){
      vec3 c = src, c0 = c;
      c = mix(c, c * c * (3. - 2. * c), .22);                                  // gentle S-curve
      float l = L(c), mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
      c = mix(vec3(l), c, 1.18 + .35 * (1. - (mx - mn)));                      // vibrance: dull colours gain most
      float sh = 1. - smoothstep(.0, .5, l), hi = smoothstep(.5, 1., l);
      c = mix(c, c * vec3(.8, .84, 1.18) + vec3(.02, .0, .055), sh * .7);     // shadows go violet-blue
      c = mix(c, c * vec3(1.05, 1.01, .9) + vec3(.025, .015, .0), hi * .5);    // lights go warm cream
      float blue = smoothstep(.02, .22, c.b - max(c.r, c.g));
      c = mix(c, vec3(c.r * .55, c.g * .78, min(1., c.b * 1.08)), blue * .65); // sky blue -> cobalt
      float green = smoothstep(.02, .18, c.g - max(c.r, c.b));
      c.r *= 1. - green * .14; c.b += green * .07 * c.g;                       // grass -> emerald
      return mix(c0, clamp(c, 0., 1.), k);
    }`,
};
