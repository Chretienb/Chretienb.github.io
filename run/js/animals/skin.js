// Puts a Dustbound model on an animal. The models have no skeleton, so the motion is done here:
// a bounding gallop (rise and fall, rocking nose-to-tail, a little roll). Until the model has
// loaded (or if it fails), the built-in animal stays visible.
import { loadModel } from "../models.js";
import { quadAnimator } from "../autorig.js";

export function wearModel(a, key, opts = {}) {
  const { bounce = 0.12, rock = 0.07, rate = 1 } = opts;
  loadModel(key).then((model) => {
    for (const c of [...a.root.children]) c.visible = false;
    a.root.add(model);
    a.model = model;
    const gallop = quadAnimator(model, { rate: opts.rate ?? 1, swing: opts.swing ?? 0.45, bend: opts.bend ?? 0.7 });
    let t = Math.random() * 10;
    a.animate = (dt, pace = 1) => {
      gallop?.(dt, pace);
      t += dt * (6 + pace * 8) * rate;
      model.position.y = Math.abs(Math.sin(t)) * bounce * 0.4 * pace;
      model.rotation.x = Math.sin(t) * rock * pace;
      model.rotation.z = Math.sin(t * 0.5) * 0.03 * pace;
    };
  }).catch(() => { /* keep the built-in animal */ });
  return a;
}
