import test from 'node:test';
import assert from 'node:assert/strict';
import {preventPageZoom} from '../../src/ui/no-page-zoom.js';

function fakeTarget(){
 const listeners={};
 return {listeners,
  addEventListener(type,fn,options){(listeners[type]??=[]).push({fn,options});},
  removeEventListener(type,fn){listeners[type]=(listeners[type]??[]).filter(l=>l.fn!==fn);},
  dispatch(type,event){for(const l of listeners[type]??[])l.fn(event);}};
}
const event=(props={})=>({...props,prevented:false,preventDefault(){this.prevented=true;}});

test('pinch and Ctrl+scroll page zoom are cancelled; ordinary scrolling is not',()=>{
 const target=fakeTarget(),stop=preventPageZoom(target);
 for(const type of ['wheel','gesturestart','gesturechange'])assert.equal(target.listeners[type][0].options.passive,false,`${type} can cancel`);
 const pinch=event({ctrlKey:true}),scroll=event({ctrlKey:false}),gesture=event();
 target.dispatch('wheel',pinch);target.dispatch('wheel',scroll);target.dispatch('gesturestart',gesture);
 assert.equal(pinch.prevented,true);assert.equal(scroll.prevented,false);assert.equal(gesture.prevented,true);
 stop();
 const later=event({ctrlKey:true});target.dispatch('wheel',later);assert.equal(later.prevented,false);
});
