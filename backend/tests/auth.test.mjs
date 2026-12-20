import test from 'node:test'
import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'
import {fixture} from './fixture.mjs'

test('PostgreSQL authentication lifecycle', async t=>{
  const {db,url,origin,secret}=await fixture(t)
  const login={email:'Asha@example.test',password:'local-test-123'}
  const student={...login,name:'Asha Shah'}
  let cookie=''
  async function call(path,status,data,from=origin){
    const response=await fetch(url+'/api/'+path,{method:data?'POST':'GET',
      headers:{'Content-Type':'application/json',origin:from,cookie},body:JSON.stringify(data)})
    assert.equal(response.status,status,path)
    return response
  }
  await t.test('No session, forged admin signup, invalid input and cross-origin requests denied',async()=>{
    await call('auth/me',401)
    await call('auth/register',400,{...student,role:'admin'})
    await call('auth/register',400,{...student,password:'short'})
    await call('auth/register',403,student,'https://other.test')
  })
  await t.test('Student only, normalized unique email, Argon2id password',async()=>{
    const {user}=await (await call('auth/register',201,student)).json()
    assert.equal(user.role,'student')
    assert.equal(user.email,'asha@example.test')
    assert.ok(!('password_hash' in user))
    assert.match((await db.query('select password_hash from users')).rows[0].password_hash,/^\$argon2id/)
    await call('auth/register',409,{...student,email:user.email})
    await call('auth/login',401,{...login,password:'wrong-password'})
  })
  await t.test('JWT cookie, student permissions, tampering, expiry and logout replay',async()=>{
    const header=(await call('auth/login',200,login)).headers.get('set-cookie')
    assert.match(header,/HttpOnly/)
    assert.match(header,/SameSite=Lax/)
    const original=header.split(';')[0]
    cookie=original
    await call('auth/me',200)
    await call('student/dashboard',200)
    await call('professor/dashboard',403)
    cookie=original+'x'
    await call('auth/me',401)
    const claims=jwt.decode(original.split('=')[1])
    cookie='session='+jwt.sign({...claims,exp:1},secret)
    await call('auth/me',401)
    cookie=original
    await call('auth/logout',204,{})
    await call('auth/me',401)
  })
  await t.test('Professor permissions checked against current database role',async()=>{
    await db.query("UPDATE users SET role='admin'")
    cookie=(await call('auth/login',200,login)).headers.get('set-cookie').split(';')[0]
    await call('professor/dashboard',200)
    await call('student/dashboard',403)
    await db.query("UPDATE users SET role='student'")
    await call('professor/dashboard',403)
  })
})
