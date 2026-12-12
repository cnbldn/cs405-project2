import * as THREE from "three/webgpu";

export async function loadTextures(renderer) {
  const aniso = renderer.getMaxAnisotropy();
  const loader = new THREE.TextureLoader();

  async function load(url, colorSpace, equirect = false) {
    const tex = await loader.loadAsync(url);
    tex.colorSpace = colorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = aniso;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = equirect ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    return tex;
  }

  const colourTexture = (url, equirect = false) =>
    load(url, THREE.SRGBColorSpace, equirect);
  // Keep normal and roughness maps in linear space
  const dataTexture = (url) => load(url, THREE.NoColorSpace);

  const [
    planet,
    sky,
    shipColor,
    shipNormal,
    shipRoughness,
    rockColor,
    rockNormal,
    rockRoughness,
  ] = await Promise.all([
    colourTexture(
      new URL("../assets/earth_noClouds.jpg", import.meta.url).href,
      true,
    ),
    colourTexture(
      new URL("../assets/gaia-dr4-rgb-cartesian-2000x1000.png", import.meta.url)
        .href,
      true,
    ),
    colourTexture(
      new URL("../assets/spacecraft-hull/albedo.png", import.meta.url).href,
    ),
    dataTexture(
      new URL("../assets/spacecraft-hull/normal.png", import.meta.url).href,
    ),
    dataTexture(
      new URL("../assets/spacecraft-hull/roughness.png", import.meta.url).href,
    ),
    colourTexture(
      new URL("../assets/rock/rock_04_diff_1k.jpg", import.meta.url).href,
    ),
    dataTexture(
      new URL("../assets/rock/rock_04_nor_gl_1k.png", import.meta.url).href,
    ),
    dataTexture(
      new URL("../assets/rock/rock_04_rough_1k.jpg", import.meta.url).href,
    ),
  ]);

  sky.mapping = THREE.EquirectangularReflectionMapping;

  return {
    ship: { color: shipColor, normal: shipNormal, roughness: shipRoughness },
    asteroid: {
      color: rockColor,
      normal: rockNormal,
      roughness: rockRoughness,
    },
    planet,
    sky,
  };
}
