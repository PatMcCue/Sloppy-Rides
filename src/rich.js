// The High-only extras (soft shadows, lights on wet ground, truck close-ups). One shared uniform: 1 on the very top
// rung of the quality ladder (app.js buildRungs), which only the High preset has, 0 everywhere else. Shaders that read
// it must skip their extra texture reads and maths in a branch when it is 0: the rung below is the plain High picture
// at its plain speed.
export const rich = { value: 0 };
