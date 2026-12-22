import { units, type GL } from './gl';
import type { Frame } from './frame';
import { cross, dot, norm, type M4, type V3 } from './math';

export const shadowSizes = [4096,2048,1024,1024];

// Orthographic, symmetric depth range centred on the ensemble.
export function sunCamera(light: V3, centre: V3, span: number, size: number, m = new Float32Array(16)): M4 {
  const x = norm(cross([0,0,1],light)), y = cross(light,x);
  for (let i=0;i<3;i++) {
    m[i*4] = 2*x[i]/span;
    m[i*4+1] = 2*y[i]/span;
    m[i*4+2] = -light[i]/128;
  }
  m[12] = -2*Math.round(dot(x,centre)*size/span)/size;
  m[13] = -2*Math.round(dot(y,centre)*size/span)/size;
  m[14] = dot(light,centre)/128;
  m[15] = 1;
  return m;
}

class Depth {
  texture: WebGLTexture;
  matrix = new Float32Array(16);
  constructor(gl: GL, readonly size: number, readonly unit: number) {
    this.texture = gl.createTexture()!;
    this.bind(gl);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);
    for (const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D,param,gl.LINEAR);
    for (const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
    gl.activeTexture(gl.TEXTURE0);
  }
  bind(gl: GL) {
    gl.activeTexture(gl.TEXTURE0+this.unit);
    gl.bindTexture(gl.TEXTURE_2D,this.texture);
  }
}

export class Shadows {
  private fixed: Depth;
  private moving: Depth;
  private fb: WebGLFramebuffer;
  private focus: V3 = [0,0,0];
  dirty = true;
  constructor(private gl: GL) {
    this.fb = gl.createFramebuffer()!;
    this.fixed = new Depth(gl,1,units.uStaticDepth);
    this.moving = new Depth(gl,1,units.uMovingDepth);
  }
  render(f: Frame, centre: V3, terrain: (frame: Frame)=>void, cast: (frame: Frame)=>void) {
    const gl = this.gl;
    const size = shadowSizes[f.level];
    if (size !== this.fixed.size) {
      this.release();
      this.fixed = new Depth(gl,size,units.uStaticDepth);
      this.moving = new Depth(gl,f.level === 1 ? 512 : size/2,units.uMovingDepth);
      this.dirty = true;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.fb);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.colorMask(false,false,false,false);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.1,2);
    if (this.dirty) {
      this.pass(this.fixed,f,centre,136,terrain);
      this.dirty = false;
    }
    // Follow the near swim lane, keeping its centre stable under small camera movements.
    for(let i=0;i<3;i++) this.focus[i]=centre[i]+Math.max(-8,Math.min(8,f.cam[i]+f.fwd[i]*32-centre[i]));
    this.pass(this.moving,f,this.focus,54,cast);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.colorMask(true,true,true,true);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    f.staticVP = this.fixed.matrix;
    f.movingVP = this.moving.matrix;
  }
  private pass(map: Depth,f: Frame,centre: V3,span: number,draw: (frame: Frame)=>void) {
    const gl = this.gl;
    sunCamera(f.sunDir,centre,span,map.size,map.matrix);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,map.texture,0);
    gl.viewport(0,0,map.size,map.size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const viewProj=f.viewProj;
    f.viewProj=map.matrix;
    try { draw(f); } finally { f.viewProj=viewProj; }
  }
  private release() {
    this.gl.deleteTexture(this.fixed.texture);
    this.gl.deleteTexture(this.moving.texture);
  }
  destroy() { this.release(); this.gl.deleteFramebuffer(this.fb); }
}
