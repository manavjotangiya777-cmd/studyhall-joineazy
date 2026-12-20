import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './fixture.mjs'

test('Assignment visibility and editing',async t=>{
  const {db,url,origin}=await fixture(t)
  async function call(cookie,path,status,data,method='POST'){
    const r=await fetch(url+'/api/'+path,{method:data?method:'GET',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(data)})
    const body=await r.json()
    assert.equal(r.status,status,path+' '+JSON.stringify(body))
    return body
  }
  async function account(name,admin=false){
    const login={email:name+'@example.test',password:'test-12345'}
    const {user}=await call('','auth/register',201,{...login,name})
    if(admin)await db.query("UPDATE users SET role='admin' WHERE id=$1",[user.id])
    const r=await fetch(url+'/api/auth/login',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(login)})
    return r.headers.get('set-cookie').split(';')[0]
  }
  const [prof,other,a,b,c]=await Promise.all([account('prof',true),account('other',true),account('Amy'),account('Ben'),account('Cat')])
  const ga=(await call(a,'groups',201,{name:'Alpha'})).group
  const gb=(await call(b,'groups',201,{name:'Bravo'})).group
  const draft={title:'SQL',description:'Write queries',dueAt:'2030-12-01T12:00:00+05:30',oneDriveUrl:'https://1drv.ms/f/demo',audience:'all'}
  const list=async cookie=>(await call(cookie,'assignments',200)).assignments
  await t.test('Role, input and target validation',async()=>{
    await call('','assignments',401)
    await call(a,'assignments',403,draft)
    for(const bad of [{title:' '},{dueAt:'yesterday'},{oneDriveUrl:'https://1drv.ms.evil.test/x'},{oneDriveUrl:'javascript:alert(1)'},{audience:'groups'},{audience:'groups',groupIds:['99999']},{authorId:'9'}]){
      await call(prof,'assignments',400,{...draft,...bad})
    }
    assert.equal((await list(prof)).length,0)
  })
  await t.test('Reports require the correct role and handle an empty course',async()=>{
    await call('','reports',401)
    await call(a,'reports',403)
    await call(prof,'reports/me',403)
    await call(prof,'reports?assignmentId=abc',400)
    await call(prof,'reports?assignmentId=9999',404)
    assert.equal((await call(prof,'reports',200)).summary.total,0)
    assert.equal((await call(a,'reports/me',200)).group.total,0)
  })
  const global=(await call(prof,'assignments',201,draft)).assignment
  const work=(await call(prof,'assignments',201,{...draft,title:'Restricted',audience:'groups',groupIds:[ga.id]})).assignment
  const path='assignments/'+work.id
  await t.test('Global work includes ungrouped students, selected groups alone see private work',async()=>{
    assert.equal(global.dueAt,'2030-12-01T06:30:00.000Z')
    assert.equal((await list(a)).length,2)
    for(const student of [b,c]){
      assert.deepEqual((await list(student)).map(x=>x.id),[global.id])
      await call(student,path,404)
    }
    assert.equal((await call(a,path,200)).assignment.groupIds,undefined)
  })
  await t.test('Confirmation requires eligible student, explicit intent and no forged identity',async()=>{
    const endpoint=path+'/confirmation'
    await call('',endpoint,401,{confirmed:true},'PUT')
    await call(prof,endpoint,403,{confirmed:true},'PUT')
    await call(b,endpoint,404,{confirmed:true},'PUT')
    await call(c,endpoint,404,{confirmed:true},'PUT')
    await call(a,endpoint,400,{confirmed:false},'PUT')
    await call(a,endpoint,400,{confirmed:true,studentId:gb.ownerId},'PUT')
    assert.equal((await db.query('SELECT * FROM confirmations')).rowCount,0)
  })
  await t.test('Concurrent confirmations preserve one timestamp and private status',async()=>{
    const target='assignments/'+global.id
    await call(prof,target,200,{dueAt:'2020-01-01T00:00:00Z'},'PATCH')
    const confirm=()=>fetch(url+'/api/'+target+'/confirmation',{method:'PUT',headers:{origin,cookie:c,'content-type':'application/json'},body:JSON.stringify({confirmed:true})})
    const responses=await Promise.all([confirm(),confirm()])
    assert.deepEqual(responses.map(r=>r.status).sort(),[200,201])
    const [first,retry]=await Promise.all(responses.map(r=>r.json()))
    assert.ok(first.confirmedAt)
    assert.equal(first.late,true)
    assert.deepEqual(first,retry)
    assert.equal((await call(c,target,200)).assignment.confirmedAt,first.confirmedAt)
    assert.equal((await call(a,target,200)).assignment.confirmedAt,null)
    assert.equal((await db.query('SELECT * FROM confirmations')).rowCount,1)
  })
  await t.test('Reports exclude other groups, include ungrouped global work and count late confirmations',async()=>{
    const selected=await call(prof,'reports?assignmentId='+work.id,200)
    assert.deepEqual(selected.entries.map(e=>e.studentId),[ga.ownerId])
    assert.equal(selected.summary.pending,1)
    const all=await call(prof,'reports',200)
    assert.deepEqual(all.summary,{total:4,confirmed:1,pending:3,late:1,overdue:2})
    assert.equal(all.groups.find(g=>g.id===null).confirmed,1)
    const mine=await call(c,'reports/me',200)
    assert.equal(mine.group,null)
    assert.equal(mine.assignments.length,1)
    assert.equal(mine.summary.late,1)
  })
  await t.test('Author-only partial edits, rollback and multi-group targeting',async()=>{
    await call(other,path,403,{title:'stolen'},'PATCH')
    await call(a,path,403,{title:'stolen'},'PATCH')
    await call(prof,path,400,{title:'bad',groupIds:['999999']},'PATCH')
    assert.equal((await call(a,path,200)).assignment.title,'Restricted')
    await call(prof,path,200,{title:'Updated',groupIds:[ga.id,gb.id],oneDriveUrl:'https://school.sharepoint.com/sites/class'},'PATCH')
    assert.equal((await call(b,path,200)).assignment.title,'Updated')
    await call(c,path,404)
    await call(prof,path,200,{audience:'all'},'PATCH')
    await call(c,path,200)
    assert.equal((await db.query('SELECT * FROM assignment_groups')).rowCount,0)
  })
  await t.test('First confirmation freezes audience only',async()=>{
    const result=await call(a,path+'/confirmation',201,{confirmed:true},'PUT')
    assert.equal(result.late,false)
    await call(prof,path,409,{audience:'groups',groupIds:[gb.id]},'PATCH')
    await call(prof,path,200,{description:'New instructions'},'PATCH')
  })
  await t.test('Two-member team progresses from zero to half to full without exposing peer timestamps',async()=>{
    const second=await account('Dev')
    await call(a,'groups/'+ga.id+'/members',201,{email:'dev@example.test'})
    const task=(await call(prof,'assignments',201,{...draft,audience:'groups',groupIds:[ga.id]})).assignment
    for(const [i,student] of [null,a,second].entries()){
      if(student)await call(student,'assignments/'+task.id+'/confirmation',201,{confirmed:true},'PUT')
      const report=await call(prof,'reports?assignmentId='+task.id,200)
      assert.equal(report.groups.length,1)
      assert.equal(report.groups[0].total,2)
      assert.equal(report.groups[0].confirmed,i)
      assert.equal(report.groups[0].completed,i===2?1:0)
      const mine=await call(second,'reports/me',200)
      const row=mine.assignments.find(r=>r.id===task.id)
      assert.equal(row.submitted,i)
      assert.equal(row.members,2)
      assert.equal(Boolean(row.confirmedAt),i===2)
      assert.equal(mine.group.completed,i===2?1:0)
      assert.equal(JSON.stringify(mine).includes('Amy'),false)
    }
  })
})
