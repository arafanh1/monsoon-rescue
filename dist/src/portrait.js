import * as T from './three.module.min.js'

// The dialogue cameras move during each take. Project the speaker's eye line
// onto the optical axis so the focal plane follows the dolly, including cuts
// across the river. Both faces share the focus band during the phone call.
export function portrait(renderer) {
  const size = new T.Vector2(), point = new T.Vector3()
  const image = new T.WebGLRenderTarget(1, 1, {
    colorSpace: T.SRGBColorSpace,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    samples: Math.min(4, renderer.capabilities.maxSamples),
  })
  const lens = new T.Vector4(), aperture = new T.Vector2()
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3))
  const material = new T.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: {
      colorMap: { value: image.texture },
      zMap: { value: image.depthTexture },
      lens: { value: lens },
      aperture: { value: aperture },
    },
    vertexShader: `
      varying vec2 uvFilm;
      void main() {
        uvFilm = position.xy * .5 + .5;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      varying vec2 uvFilm;
      uniform sampler2D colorMap, zMap;
      uniform vec4 lens;
      uniform vec2 aperture;
      void main() {
        float raw = textureLod(zMap, uvFilm, 0.).r;
        float distanceZ = lens.x * lens.y / (lens.y + (lens.x-lens.y)*raw);
        float focus = clamp(distanceZ, lens.z, lens.w);
        // Thin-lens defocus is proportional to |1 - focus / distance|.
        // Cap the near field to keep an over-the-shoulder silhouette readable.
        float coc = min(abs(1. - focus / distanceZ), distanceZ < focus ? .57 : 1.);
        vec3 color = textureLod(colorMap, uvFilm, 0.).rgb;
        float radius = coc * aperture.y * float(textureSize(colorMap, 0).y);
        if (radius > .45) {
          // Integrate over a disc with filtered taps. The colour mip chain is
          // linear-light and the depth map always stays at native resolution.
          float level = max(0., log2(radius * .64));
          vec2 offset = vec2(0., .7);
          vec3 total = textureLod(colorMap, uvFilm, level).rgb;
          for (int i=0; i<6; ++i) {
            total += textureLod(colorMap, uvFilm + coc * aperture * offset, level).rgb;
            offset = mat2(.5,.8660254,-.8660254,.5) * offset;
          }
          color = mix(color, total / 7., smoothstep(.45, 1.25, radius));
        }
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`,
  })
  const quad = new T.Mesh(geometry, material)
  quad.frustumCulled = false
  return {
    render(scene, camera, phase, time) {
      const river = phase === 'river'
      const dialogue = river
        ? (time >= 2.41 && time < 4.25) || (time >= 7.17 && time < 12.3)
        : phase === 'village' && ((time >= 19.87 && time < 34.14) || (time >= 12 && time < 15) || (time>=38 && time<41.5))
      if (!dialogue) return renderer.render(scene, camera)
      camera.updateMatrixWorld()
      const depth = (x,y,z) => -point.set(x,y,z).applyMatrix4(camera.matrixWorldInverse).z
      if (river) {
        const pilot = time >= 7.17 && time < 10.48
        const focus = pilot ? depth(.53,1.55,-.23) : depth(-.53,1.49,-.18)
        lens.set(camera.near, camera.far, focus-.25, focus+.2)
      } else if(time>=38) {
        const grip=depth(.73,.68,-.73)
        lens.set(camera.near,camera.far,grip-.27,grip+.24)
      } else if(time<15) {
        const center=depth(4,1.46,1.03)
        lens.set(camera.near,camera.far,center-.48,center+.46)
      } else {
        const pilot = depth(.20,1.12,-.21), mira = depth(-.09,1.05,-.20)
        lens.set(camera.near, camera.far, Math.min(pilot,mira)-.30, Math.max(pilot,mira)+.22)
      }
      renderer.getDrawingBufferSize(size)
      image.setSize(size.x, size.y)
      const radius = river ? .0095 : .008
      aperture.set(radius * size.y / size.x, radius)
      const previous = renderer.getRenderTarget()
      renderer.setRenderTarget(image)
      try {
        renderer.render(scene, camera)
      } finally {
        renderer.setRenderTarget(previous)
      }
      renderer.render(quad, camera)
    },
    dispose() {
      image.dispose()
      geometry.dispose()
      material.dispose()
    },
  }
}
