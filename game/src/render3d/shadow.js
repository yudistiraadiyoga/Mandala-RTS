// Bayangan yang lebih murah untuk pertempuran dan peta kampanye. Cukup diimpor sekali sebelum material dibuat.
import * as THREE from 'three';

// Three.js mengambil lima contoh bayangan per piksel dengan sepuluh sin/cos. Dua contoh tetap, masing-masing sudah dihaluskan
// perangkat keras, tampak hampir sama dan jauh lebih murah.
const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, five = /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \)[\s\S]*?\) \* 0\.2;/;
if (five.test(chunk)) THREE.ShaderChunk.shadowmap_pars_fragment = chunk.replace(five, 'shadow = 0.5 * ( texture( shadowMap, vec3( shadowCoord.xy + 0.35 * texelSize, shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - 0.35 * texelSize, shadowCoord.z ) ) );');
else console.warn('Potongan bayangan Three.js berubah; memakai bawaan.');
