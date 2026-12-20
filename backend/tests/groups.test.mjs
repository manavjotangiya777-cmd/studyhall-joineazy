import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './fixture.mjs'

test('Group membership and ownership',async t=>{
  const {db,url,origin}=await fixture(t)
  const call=(cookie,path='',data)=>fetch(url+'/api/groups'+path,{
    method:data?'POST':'GET',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify(data)
  })
  async function account(name){
    const email=name+'@example.test'
    const post=(route,data)=>fetch(url+'/api/auth/'+route,{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(data)})
    const password='test-password'
    const {user}=await (await post('register',{name,email,password})).json()
    const cookie=(await post('login',{email,password})).headers.get('set-cookie').split(';')[0]
    return {...user,cookie}
  }
  const [a,b,c,d,e,p]=await Promise.all(['asha','raj','lee','mira','dev','prof'].map(account))
  await db.query("UPDATE users SET role='admin' WHERE id=$1",[p.id])
  let group,other
  await t.test('Student creates a group and owns its first membership',async()=>{
    assert.equal((await call('', '/me')).status,401)
    assert.equal((await (await call(a.cookie,'/me')).json()).group,null)
    assert.equal((await call(a.cookie,'',{name:' '})).status,400)
    group=(await (await call(a.cookie,'',{name:' Team A '})).json()).group
    assert.equal(group.name,'Team A')
    assert.equal(group.ownerId,a.id)
    assert.deepEqual(group.members.map(m=>m.id),[a.id])
    other=(await (await call(b.cookie,'',{name:'Team B'})).json()).group
    assert.equal((await call(a.cookie,'',{name:'Reject me'})).status,409)
    assert.equal((await db.query('SELECT * FROM student_groups')).rowCount,2)
  })
  const path='/'+group.id+'/members'
  await t.test('Only owner can add by email or student ID, members share a private roster',async()=>{
    assert.equal((await call(b.cookie,path,{email:c.email})).status,403)
    assert.equal((await call(a.cookie,path,{email:c.email.toUpperCase()})).status,201)
    assert.equal((await call(c.cookie,path,{studentId:d.id})).status,403)
    assert.equal((await call(a.cookie,path,{studentId:d.id})).status,201)
    assert.equal((await call(a.cookie,path,{studentId:c.id})).status,409)
    const roster=async who=>(await (await call(who.cookie,'/me')).json()).group.members
    assert.deepEqual(await roster(a),await roster(c))
    assert.equal((await roster(a)).length,3)
    assert.equal((await roster(b)).length,1)
  })
  await t.test('Invalid, unknown and professor accounts rejected',async()=>{
    for(const studentId of ['abc','0','9999999999999999999'])assert.equal((await call(a.cookie,path,{studentId})).status,400)
    assert.equal((await call(a.cookie,path,{email:p.email})).status,404)
    assert.equal((await call(a.cookie,path,{email:'missing@example.test'})).status,404)
    assert.equal((await call(p.cookie,'',{name:'Team C'})).status,403)
    assert.equal((await call(a.cookie)).status,403)
    assert.equal((await (await call(p.cookie)).json()).groups.length,2)
  })
  await t.test('Concurrent additions give one success and one conflict',async()=>{
    const results=await Promise.all([call(a.cookie,path,{email:e.email}),call(b.cookie,'/'+other.id+'/members',{studentId:e.id})])
    assert.deepEqual(results.map(r=>r.status).sort(),[201,409])
    assert.equal((await db.query('SELECT * FROM memberships WHERE student_id=$1',[e.id])).rowCount,1)
  })
})
