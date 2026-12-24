import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect,it } from 'vitest';
import { PlayerDock } from '../src/ui/conductor/Dock';
import type { World } from '../src/world';
import { Dock } from '../src/ui/water/Controls';

const noop=()=>{};
it('exposes all player commands and four world destinations',()=>{
  const world={stage:'sleep',groups:[{id:'spermWhale',voice:'bass'},{id:'lantern',voice:'arp'}]} as unknown as World;
  const html=renderToStaticMarkup(createElement(PlayerDock,{world,volume:.4,map:noop,mood:noop,dive:noop,tools:noop}));
  expect(html).toContain('low strings');
  expect(html.match(/Dive into/g)).toHaveLength(4);
  for(const word of ['Cue','Solo','Mute','Softer','Louder']) expect(html.split('>'+word+'<')).toHaveLength(3);
  for(const word of ['Volume up','Volume down','Play a note','Describe a mood','Faster','Slower']) expect(html).toContain(word);
});
it('keeps three labelled transport buttons, with Mix and Tools in sight beside them',()=>{
  const html=renderToStaticMarkup(createElement(Dock,{song:'focus',timerLeft:1,playing:true,timerText:'',onTimer:noop,onToggle:noop,onTools:noop,onMix:noop,onSounds:noop}));
  expect(html.match(/<button/g)).toHaveLength(5);
  for(const label of ['Mix','Tools','Sounds','Pause','Timer']) expect(html).toContain('aria-label="'+label+'"');
});
