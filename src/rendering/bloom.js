// The glow of bright things in Clu's game, and in the canyons of RECOGNIZER.
import {Vector2} from 'three';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {config} from '../game/config.js';
export const createBloomPass=()=>new UnrealBloomPass(new Vector2(1,1),config.bloom,.5,.85);
