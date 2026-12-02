// Animal hides and materials, painted once and shared by every animal.
import * as THREE from "three";
import { std } from "./quadruped.js";
import { hide } from "../textures.js";

let H;
export const hides = () => H || (H = {
  lion: std({ color: 0xc99a5b, roughness: 0.9 }),
  mane: std({ color: 0x6e3f1c, roughness: 1, flatShading: true }),
  hyena: std({ map: hide("#b89b6e", "#3b2a1c", "spots"), roughness: 0.95 }),
  elephant: std({ map: hide("#8f8a84", "#5d5853", "wrinkles"), roughness: 1 }),
  buffalo: std({ color: 0x3a332e, roughness: 0.9 }),
  horn: std({ color: 0x6a5d50, roughness: 0.6 }),
  zebra: std({ map: hide("#f2efe6", "#151515", "stripes"), roughness: 0.85 }),
  warthog: std({ color: 0x6e5d50, roughness: 0.95 }),
  ivory: std({ color: 0xf1e6cf, roughness: 0.4 }),
  dark: std({ color: 0x1d1714, roughness: 1, flatShading: true }),
});

