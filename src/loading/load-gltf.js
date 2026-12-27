// Loads a GLB, trying again after a dropped connection. One failed download on a phone
// changing networks used to end in the error screen (error reports, November 22 –
// December 20: "Failed to fetch", "Load failed").
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {retryDownload} from './retry-download.js';

export const loadGltf=url=>retryDownload(()=>new GLTFLoader().loadAsync(url),url);
