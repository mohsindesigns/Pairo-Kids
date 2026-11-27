// The 3D engine and the page animations read these from window.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';

window.THREE = Object.assign({}, THREE, { GLTFLoader, RoomEnvironment });
window.gsap = gsap;
