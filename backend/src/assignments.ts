import {Router} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'

const id=z.string().refine(v=>/^[1-9]\d{0,18}$/.test(v) && BigInt(v)<=9223372036854775807n)
const fields=z.object({
  title:z.string().trim().min(1).max(160),
  description:z.string().trim().min(1).max(5000),
  dueAt:z.iso.datetime({offset:true}).refine(v=>Number.isFinite(Date.parse(v))),
  oneDriveUrl:z.string().trim().max(4096).refine(value=>{
    try {
      const url=new URL(value)
      return url.protocol==='https:' && !url.username && !url.password && !url.port &&
        url.pathname!=='/' && (['1drv.ms','onedrive.live.com'].includes(url.hostname) ||
          url.hostname.endsWith('.sharepoint.com'))
    } catch {return false}
  },'Enter a valid HTTPS OneDrive or SharePoint sharing link.'),
  audience:z.enum(['all','groups']),
  groupIds:z.array(id)
}).strict()
const input=fields.refine(v=>v.audience==='groups'?v.groupIds.length>0:!v.groupIds.length,
  'Choose at least one group for targeted work and none for all students.')
type Assignment=z.infer<typeof fields>
const selection=`SELECT a.id,a.title,a.description,a.due_at AS "dueAt",a.onedrive_url AS "oneDriveUrl",
 a.author_id AS "authorId",u.name AS "authorName",a.audience,
 ARRAY(SELECT group_id::text FROM assignment_groups WHERE assignment_id=a.id ORDER BY group_id) AS "groupIds",
 EXISTS(SELECT 1 FROM confirmations WHERE assignment_id=a.id) AS "audienceLocked"
 FROM assignments a JOIN users u ON u.id=a.author_id`

export const eligibility=(student:'$1'|'s.id')=>`(a.audience='all' OR EXISTS(
 SELECT 1 FROM assignment_groups ag JOIN memberships m ON m.group_id=ag.group_id
 WHERE ag.assignment_id=a.id AND m.student_id=${student}))`
const eligible=eligibility('$1')

class Problem extends Error {
  status:number
  constructor(status:number,message:string){super(message);this.status=status}
}

async function save(client:PoolClient,author:string,body:unknown,key?:string){
  let previous
  if(key){
    if(!id.safeParse(key).success)throw new Problem(400,'Invalid assignment ID.')
    // Lock before reading targets and confirmations to serialize concurrent edits.
    const locked=await client.query('SELECT author_id FROM assignments WHERE id=$1 FOR UPDATE',[key])
    if(!locked.rowCount)throw new Problem(404,'Assignment not found.')
    if(locked.rows[0].author_id!==author)throw new Problem(403,'Only the author can edit this assignment.')
    previous=(await client.query(selection+' WHERE a.id=$1',[key])).rows[0]
  }
  const patch=fields.partial().safeParse(body)
  if(!patch.success)throw new Problem(400,patch.error.issues[0].message)
  if(!Object.keys(patch.data).length)throw new Problem(400,'Enter assignment details.')
  const base:Partial<Assignment>=previous?{
    title:previous.title,description:previous.description,dueAt:previous.dueAt.toISOString(),
    oneDriveUrl:previous.oneDriveUrl,audience:previous.audience,groupIds:previous.groupIds
  }:{groupIds:[]}
  const parsed=input.safeParse({...base,...patch.data,
    groupIds:patch.data.groupIds??(patch.data.audience==='all'?[]:base.groupIds)})
  if(!parsed.success)throw new Problem(400,parsed.error.issues[0].message)
  const {title,description,dueAt,oneDriveUrl,audience,groupIds}=parsed.data
  const targets=[...new Set(groupIds)]
  const changeTargets=!previous || previous.audience!==audience ||
    targets.length!==previous.groupIds.length || targets.some(g=>!previous.groupIds.includes(g))
  if(changeTargets && previous?.audienceLocked)throw new Problem(409,'Audience is locked after the first confirmation.')
  if(changeTargets && targets.length){
    const found=await client.query('SELECT id FROM student_groups WHERE id=ANY($1::bigint[]) FOR KEY SHARE',[targets])
    if(found.rowCount!==targets.length)throw new Problem(400,'A selected group no longer exists.')
  }
  const values=[title,description,dueAt,oneDriveUrl,audience]
  if(key){
    await client.query('UPDATE assignments SET title=$1,description=$2,due_at=$3,onedrive_url=$4,audience=$5 WHERE id=$6',[...values,key])
    if(changeTargets)await client.query('DELETE FROM assignment_groups WHERE assignment_id=$1',[key])
  }else{
    key=(await client.query(`INSERT INTO assignments(title,description,due_at,onedrive_url,audience,author_id)
      VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,[...values,author])).rows[0].id
  }
  if(changeTargets && targets.length)await client.query(
    'INSERT INTO assignment_groups(assignment_id,group_id) SELECT $1,unnest($2::bigint[])',[key,targets])
  return (await client.query(selection+' WHERE a.id=$1',[key])).rows[0]
}

export function assignments(db:Pool){
  const router=Router()
  router.get(['/', '/:id'],async(req,res)=>{
    const key=req.params.id
    if(key && !id.safeParse(key).success){res.status(400).json({error:'Invalid assignment ID.'});return}
    const user=res.locals.user
    const professor=user.role==='admin'
    const {rows}=await db.query(`SELECT work.*, c.confirmed_at AS "confirmedAt",
      c.confirmed_at > work."dueAt" AS late FROM (${selection}
      WHERE ($1::bigint IS NULL OR ${eligible}) AND ($2::bigint IS NULL OR a.id=$2)
      ) work LEFT JOIN confirmations c ON c.assignment_id=work.id AND c.student_id=$1
      ORDER BY work."dueAt",work.id`,[professor?null:user.id,key??null])
    if(!professor)for(const row of rows){delete row.groupIds;delete row.audienceLocked}
    if(key && !rows.length){res.status(404).json({error:'Assignment not found.'});return}
    res.json(key?{assignment:rows[0]}:{assignments:rows})
  })
  router.put('/:id/confirmation',async(req,res)=>{
    const user=res.locals.user
    if(user.role!=='student'){res.status(403).json({error:'Student access required.'});return}
    if(!id.safeParse(req.params.id).success || !z.object({confirmed:z.literal(true)}).strict().safeParse(req.body).success){
      res.status(400).json({error:'Explicit confirmation is required.'});return
    }
    const params=[user.id,req.params.id]
    const client=await db.connect()
    try{
      await client.query('BEGIN')
      // Wait for any audience edit before taking a fresh eligibility snapshot.
      await client.query('SELECT id FROM assignments WHERE id=$1 FOR SHARE',[req.params.id])
      const allowed=await client.query(`SELECT 1 FROM assignments a WHERE a.id=$2 AND ${eligible}`,params)
      if(!allowed.rowCount){
        await client.query('ROLLBACK')
        res.status(404).json({error:'Assignment unavailable. Refresh your assignments.'});return
      }
      const inserted=await client.query(`INSERT INTO confirmations(student_id,assignment_id,confirmed_at)
        VALUES($1,$2,clock_timestamp()) ON CONFLICT DO NOTHING`,params)
      const {rows}=await client.query(`SELECT c.confirmed_at AS "confirmedAt", c.confirmed_at>a.due_at AS late
        FROM confirmations c JOIN assignments a ON a.id=c.assignment_id
        WHERE c.student_id=$1 AND c.assignment_id=$2`,params)
      await client.query('COMMIT')
      res.status(inserted.rowCount?201:200).json(rows[0])
    }catch(error){
      await client.query('ROLLBACK')
      throw error
    }finally{client.release()}
  })
  router.use((_req,res,next)=>{
    if(res.locals.user.role!=='admin'){res.status(403).json({error:'Professor access required.'});return}
    next()
  })
  const write:import('express').RequestHandler=async(req,res)=>{
    const client=await db.connect()
    try{
      await client.query('BEGIN')
      const assignment=await save(client,res.locals.user.id,req.body,req.params.id as string|undefined)
      await client.query('COMMIT')
      res.status(req.method==='POST'?201:200).json({assignment})
    }catch(err){
      await client.query('ROLLBACK')
      if(err instanceof Problem){res.status(err.status).json({error:err.message});return}
      throw err
    }finally{client.release()}
  }
  router.post('/',write)
  router.patch('/:id',write)
  return router
}
