const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assets/js/sample-workspace.js');
test('22 service options, application, tracking and invalid code',()=>{
  const s=A.initial();assert.equal(A.services.length,22);assert.throws(()=>A.submit(s,'a',0,false));
  assert.throws(()=>A.submit(s,'c',0,true));assert.throws(()=>A.submit(s,'a',22,true));
  const a=A.submit(s,'a',0,true);assert.equal(A.track(s,a.id,a.pin).status,'pending');
  assert.equal(A.track(s,a.id,'000000000000'),null);assert.equal(A.track(s,a.id,a.pin).pin,undefined);
});
test('officer decisions, isolation and finality',()=>{
  const s=A.initial();const a=A.submit(s,'a',0,true);
  assert.equal(A.visible(s,'U-3').length,1);assert.equal(A.visible(s,'U-4').length,0);
  assert.equal(A.visible(s,'U-1')[0].pin,undefined);
  assert.throws(()=>A.transition(s,'U-3',a.id,'approved'));
  assert.throws(()=>A.transition(s,'U-4',a.id,'approved'));
  A.transition(s,'U-1',a.id,'reviewed');A.transition(s,'U-2',a.id,'approved');
  assert.equal(A.track(s,a.id,a.pin).status,'approved');assert.throws(()=>A.transition(s,'U-1',a.id,'rejected','invalid'));
  assert.equal(s.audit.length,3);
});
test('create/edit/disable/enable sample users and reject',()=>{
  const s=A.initial();const u=A.createUser(s,'entrepreneur','b');const a=A.submit(s,'b',7,true);
  assert.equal(A.visible(s,u.id).length,1);A.updateUser(s,u.id,'administrator','b');A.setEnabled(s,u.id,false);
  assert.throws(()=>A.visible(s,u.id));assert.throws(()=>A.transition(s,u.id,a.id,'rejected','invalid'));
  A.setEnabled(s,u.id,true);assert.throws(()=>A.transition(s,u.id,a.id,'rejected',''));
  A.transition(s,u.id,a.id,'rejected','invalid');assert.equal(A.track(s,a.id,a.pin).status,'rejected');
  assert.throws(()=>A.createUser(s,'superadmin','b'));
});
