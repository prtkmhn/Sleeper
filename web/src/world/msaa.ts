import type { GL, Target } from './gl';

export function samples(level: number, colors: number[], depths: number[]) {
  const cap=level<2?4:level===2?2:0;
  return [4,2].find(n=>n<=cap && colors.includes(n) && depths.includes(n)) ?? 0;
}

export function multisample(gl: GL, scene: Target, hdr: boolean, level: number) {
  const format=hdr?gl.RGBA16F:gl.RGBA8;
  const supported=(type:number)=>gl.getInternalformatParameter(gl.RENDERBUFFER,type,gl.SAMPLES) ?? [];
  const count=samples(level,supported(format),supported(gl.DEPTH_COMPONENT24));
  if(!count) return;
  const fb=gl.createFramebuffer();
  if(!fb) return;
  const attachments=[gl.COLOR_ATTACHMENT0,gl.DEPTH_ATTACHMENT];
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  function attach(type:number,point:number) {
    const buffer=gl.createRenderbuffer();
    if(buffer) {
      gl.bindRenderbuffer(gl.RENDERBUFFER,buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER,count,type,scene.w,scene.h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,point,gl.RENDERBUFFER,buffer);
    }
    return buffer;
  }
  const color=attach(format,attachments[0]), depth=attach(gl.DEPTH_COMPONENT24,attachments[1]);
  const ok=color && depth && gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.bindRenderbuffer(gl.RENDERBUFFER,null);
  function destroy() {
    gl.deleteRenderbuffer(color);
    gl.deleteRenderbuffer(depth);
    gl.deleteFramebuffer(fb);
  }
  if(!ok) { destroy(); return; }
  return {
    fb,count,destroy,
    resolve() {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fb);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,scene.fb);
      gl.blitFramebuffer(0,0,scene.w,scene.h,0,0,scene.w,scene.h,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,attachments);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    }
  };
}
