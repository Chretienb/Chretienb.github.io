// All six animal components in one place for the encounter director.
import { createLion } from "./lion.js";
import { createHyena } from "./hyena.js";
import { createElephant } from "./elephant.js";
import { createBuffalo } from "./buffalo.js";
import { createZebra } from "./zebra.js";
import { createWarthog } from "./warthog.js";

export const ANIMALS = { lion: createLion, hyena: createHyena, elephant: createElephant, buffalo: createBuffalo, zebra: createZebra, warthog: createWarthog };
export { createLion, createHyena, createElephant, createBuffalo, createZebra, createWarthog };
