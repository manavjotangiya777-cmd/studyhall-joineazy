import {useEffect,useRef,useState,type FormEvent} from 'react'
import {useNavigate} from 'react-router-dom'
import {UsersRound,UserPlus,Plus,Crown} from 'lucide-react'
import {useUpdates} from './useUpdates'
import {ApiError,request,type User} from './api'

type Member = Pick<User,'id'|'name'|'email'> & {joinedAt:string}
type Group = {id:string;name:string;ownerId:string;members:Member[]}
type Summary = Pick<Group,'id'|'name'> & {memberCount:number}
const card='rounded-3xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm min-w-0'
const heading='text-xl font-bold tracking-tight wrap-anywhere'

export default function Groups({user}:{user:User}){
  const professor=user.role==='admin'
  const navigate=useNavigate()
  const [group,setGroup]=useState<Group|null>(null)
  const [list,setList]=useState<Summary[]>([])
  const [ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  const [value,setValue]=useState('')
  const serial=useRef(0)
  const owner=group?.ownerId===user.id

  function failure(e:unknown){
    if(e instanceof ApiError && e.status===401){navigate('/login',{replace:true});return}
    setError(e instanceof ApiError?e.message:'Could not reach the server. Please retry.')
  }
  async function refresh(quiet=false){
    const current=++serial.current
    if(!quiet){setBusy(true);setError('');setMessage('')}
    try{
      if(professor){
        const result=await request<{groups:Summary[]}>('/groups')
        if(current===serial.current)setList(result.groups)
      }else{
        const result=await request<{group:Group|null}>('/groups/me')
        if(current===serial.current){
          setGroup(result.group)
          if(group?.id!==result.group?.id)setValue('')
        }
      }
      if(current===serial.current)setReady(true)
    }catch(e){if(current===serial.current&&(!quiet||e instanceof ApiError&&e.status===401))failure(e)}
    finally{if(current===serial.current)setBusy(false)}
  }
  useEffect(()=>{void refresh();return ()=>{serial.current++}},[])
  useUpdates(()=>{if(ready&&!busy&&!value)void refresh(true)})
  async function submit(e:FormEvent){
    e.preventDefault()
    if(busy)return
    serial.current++
    const text=value.trim()
    const input:Record<string,string>=!group?{name:text}:text.includes('@')?{email:text}:{studentId:text}
    setBusy(true);setError('');setMessage('')
    try{
      const result=await request<{group:Group}>(group?'/groups/'+group.id+'/members':'/groups',input)
      setGroup(result.group);setValue('');setMessage(group?'Member added.':'Group created.')
    }catch(e){failure(e)}finally{setBusy(false)}
  }
  return <section aria-label="Groups">
    <div className="mb-4 flex items-center justify-between">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><UsersRound size={22}/>{professor?'Student groups':'My group'}</h2>
      {error&&!ready&&<button onClick={()=>refresh()}>Retry</button>}
    </div>
    {error&&<p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
    {message&&<p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-emerald-800">{message}</p>}
    {!ready?busy&&<p>Loading groups…</p>:professor?
      <div className={card}>{!list.length?'No groups yet.':list.map(g=>
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 py-4 last:border-0" key={g.id}>
          <span className="wrap-anywhere font-semibold">{g.name} <small className="text-slate-500">#{g.id}</small></span>
          <span className="shrink-0 text-sm">{g.memberCount} {g.memberCount===1?'member':'members'}</span>
        </div>)}</div>:
      <div className="grid items-start gap-5 md:grid-cols-[1.6fr_1fr]">
        {group?<article className={card}>
          <h3 className={heading}>{group.name}</h3>
          <p className="mt-1 text-sm text-slate-500">Group #{group.id} · {group.members.length} {group.members.length===1?'member':'members'}</p>
          <ul className="mt-4 divide-y divide-slate-100">{group.members.map(m=>
            <li key={m.id} className="flex items-center gap-3 py-4">
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-indigo-100 font-bold text-indigo-800">{m.name.slice(0,1).toUpperCase()}</span>
              <div className="min-w-0 wrap-anywhere">
                <div className="flex flex-wrap items-center gap-2"><strong>{m.name}{m.id===user.id?' (you)':''}</strong>
                {m.id===group.ownerId&&<span className="flex items-center gap-1 rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900"><Crown size={13}/>Owner</span>}</div>
                <p className="text-sm text-slate-600">{m.email}</p>
                <p className="mt-1 text-xs text-slate-500">ID {m.id} · Joined {new Date(m.joinedAt).toLocaleDateString()}</p>
              </div>
            </li>)}</ul>
        </article>:<article className="rounded-3xl bg-[#5243c5] p-7 text-white sm:p-10">
          <UsersRound size={40} className="mb-6 text-[#ffdda5]"/>
          <h3 className="text-2xl font-bold">Start a study group</h3>
          <p className="mt-3 max-w-md leading-relaxed text-indigo-100">Create a group and add classmates, or share your email or student ID with a group owner. You can belong to one group at a time.</p>
          <p className="mt-6 font-bold">Your student ID · {user.id}</p>
        </article>}
        {(!group||owner)?<form className={card} onSubmit={submit}>
          <h3 className={heading}>{group?'Add a classmate':'Create a group'}</h3>
          <p className="mt-2 mb-5 text-sm leading-relaxed text-slate-600">{group?'Registered students are added immediately.':'You’ll be the owner and can add members.'}</p>
          <label htmlFor="group-input">{group?'Student email or ID':'Group name'}</label>
          <div className="field"><input id="group-input" value={value} onChange={e=>setValue(e.target.value)} required disabled={busy} maxLength={group?254:80} minLength={group?1:2} placeholder={group?'Email or numeric ID':'e.g. Design Lab'}/></div>
          <button className="primary" disabled={busy}>{group?<UserPlus size={18}/>:<Plus size={18}/>}{group?'Add member':'Create group'}</button>
        </form>:<aside className={card}><h3 className={heading}>Adding classmates</h3><p className="mt-2 text-slate-600">Ask the group owner to add a student by email or student ID.</p></aside>}
      </div>}
  </section>
}
