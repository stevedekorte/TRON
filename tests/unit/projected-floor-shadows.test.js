import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {floorCasterGeometry} from '../../src/rendering/projected-floor-shadows.js';

test('floor shadows skip faces lying on the floor', () => {
  // A wall face (rising) and a floor-level face, as in the arena model's east wall.
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([0,0,0, 0,10,0, 0,0,5,  0,0,0, -6,0,5, 0,0,5],3));
  const casters=floorCasterGeometry(geometry,new T.Matrix4(),.05);
  assert.notEqual(casters,geometry);
  assert.deepEqual(Array.from(casters.index.array),[0,1,2]);
  assert.equal(casters.attributes.position,geometry.attributes.position,'shares the wall positions');
});

test('floor shadows use world height and keep geometry with nothing to drop', () => {
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([0,0,0, -6,0,5, 0,0,5],3));
  assert.notEqual(floorCasterGeometry(geometry,new T.Matrix4(),.05),geometry);
  assert.equal(floorCasterGeometry(geometry,new T.Matrix4().makeTranslation(0,3,0),.05),geometry,'a raised face casts');
});
