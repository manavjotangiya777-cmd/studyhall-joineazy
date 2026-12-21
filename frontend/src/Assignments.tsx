import {useEffect,useRef,useState,type FormEvent} from 'react'
import {useNavigate} from 'react-router-dom'
import {CalendarDays,ExternalLink,FileText,Pencil,Plus,X} from 'lucide-react'
import {useUpdates} from './useUpdates'
import {ApiError,request,type User} from './api'

type Group={id:string;name:string;memberCount:number}
type Work={
  confirmedAt?:string|null;late?:boolean
  id:string;title:string;description:string;dueAt:string;oneDriveUrl:string
  authorName:string;authorId:string;audience:'all'|'groups';groupIds?:string[];audienceLocked?:boolean
}
const localTime=(iso:string)=>{
  const date=new Date(iso)
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
const dueFormat=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'})
const inputStyle='mt-2 mb-4 block w-full min-w-0 rounded-xl border border-slate-300 px-3 py-2.5 text-base font-normal outline-indigo-600'

function Editor({work,groups,onClose,onSave}:{work:Work|null;groups:Group[];onClose:()=>void;onSave:(item:Work)=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [audience,setAudience]=useState(work?.audience??'all')
  const [selected,setSelected]=useState(work?.groupIds??[])
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const navigate=useNavigate()
  useEffect(()=>{dialog.current?.showModal()},[])
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(busy)return
    if(audience==='groups'&&!selected.length){setError('Select at least one group.');return}
    const data=new FormData(event.currentTarget)
    setBusy(true);setError('')
    try{
      const date=String(data.get('dueAt'))
      const body={title:data.get('title'),description:data.get('description'),oneDriveUrl:data.get('oneDriveUrl'),
        dueAt:work && localTime(work.dueAt)===date?work.dueAt:new Date(date).toISOString(),
        audience,groupIds:audience==='groups'?selected:[]}
      const result=await request<{assignment:Work}>(work?'/assignments/'+work.id:'/assignments',body,work?'PATCH':'POST')
      onSave(result.assignment)
    }catch(e){
      if(e instanceof ApiError&&e.status===401)navigate('/login',{replace:true})
      else setError(e instanceof ApiError?e.message:'Unable to save. Check the date and your connection.')
    }finally{setBusy(false)}
  }
  return <dialog ref={dialog} aria-labelledby="editor-title" onCancel={e=>{e.preventDefault();if(!busy)onClose()}}
    className="m-auto max-h-[92dvh] w-[min(94vw,570px)] rounded-3xl p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/45">
    <form onSubmit={save} className="p-5 sm:p-7">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 id="editor-title" className="text-2xl font-bold">{work?'Edit assignment':'New assignment'}</h2>
        <button type="button" aria-label="Close" disabled={busy} onClick={onClose}><X/></button>
      </div>
      <label>Title<input className={inputStyle} name="title" required maxLength={160} pattern=".*\S.*" defaultValue={work?.title}/></label>
      <label>Description<textarea className={inputStyle} name="description" rows={3} required maxLength={5000} defaultValue={work?.description}/></label>
      <label>Due date and time<input className={inputStyle} name="dueAt" type="datetime-local" required defaultValue={work?localTime(work.dueAt):''}/></label>
      <p className="-mt-3 mb-4 text-xs text-slate-500">Local time · {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
      <label>OneDrive submission link<input className={inputStyle} name="oneDriveUrl" type="url" required maxLength={4096} defaultValue={work?.oneDriveUrl} placeholder="https://1drv.ms/…"/></label>
      <fieldset disabled={work?.audienceLocked} className="min-w-0">
        <legend className="mb-2 text-sm font-bold">Assign to</legend>
        <div className="flex flex-wrap gap-4">
          {(['all','groups'] as const).map(option=><label key={option} className="flex items-center gap-2">
            <input type="radio" name="audience" checked={audience===option} onChange={()=>setAudience(option)}/>
            {option==='all'?'All students':'Selected groups'}</label>)}
        </div>
        {audience==='groups'&&<div className="mt-3 max-h-44 overflow-y-auto rounded-xl bg-slate-50 p-3">
          {!groups.length&&<p>No groups yet. Students can create groups from their dashboard.</p>}
          {groups.map(g=><label className="flex items-center gap-2 py-2 wrap-anywhere" key={g.id}>
            <input type="checkbox" checked={selected.includes(g.id)} onChange={e=>setSelected(e.target.checked?[...selected,g.id]:selected.filter(id=>id!==g.id))}/>
            {g.name} · #{g.id}</label>)}
        </div>}
      </fieldset>
      {work?.audienceLocked&&<p className="mt-2 text-sm">Audience locked after the first confirmation.</p>}
      {error&&<p className="mt-4 text-sm text-red-700" role="alert">{error}</p>}
      <div className="mt-6 flex items-center gap-5">
        <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="primary" disabled={busy}>{busy?'Saving…':work?'Save changes':'Publish assignment'}</button>
      </div>
    </form>
  </dialog>
}

function Submission({item,user,onSaved}:{item:Work;user:User;onSaved:(result:Pick<Work,'confirmedAt'|'late'>)=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const navigate=useNavigate()
  async function confirm(){
    if(busy)return
    setBusy(true);setError('')
    try{
      const result=await request<{confirmedAt:string;late:boolean}>('/assignments/'+item.id+'/confirmation',{confirmed:true},'PUT')
      dialog.current?.close()
      onSaved(result)
    }catch(e){
      if(e instanceof ApiError&&e.status===401)navigate('/login',{replace:true})
      else setError(e instanceof ApiError?e.message:'Unable to check your confirmation. Please retry.')
    }finally{setBusy(false)}
  }
  return <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm">
    {item.confirmedAt?<div role="status" className="flex flex-wrap items-center gap-3">
      <strong className={item.late?'text-amber-800':'text-emerald-800'}>{item.late?'Submitted late':'Submitted'}</strong>
      <time className="text-slate-600" dateTime={item.confirmedAt}>Confirmed {dueFormat.format(new Date(item.confirmedAt))}</time>
    </div>:<>
      <strong className="text-amber-800">{Date.parse(item.dueAt)<Date.now()?'Overdue':'Pending'}</strong>
      <button className="rounded-xl bg-[#5243c5] px-4 py-3 font-semibold text-white hover:bg-indigo-800"
        onClick={()=>{setError('');dialog.current?.showModal()}}>Yes, I have submitted</button>
      <dialog ref={dialog} aria-labelledby={'confirm-'+item.id} onCancel={e=>{if(busy)e.preventDefault()}}
        className="m-auto w-[min(92vw,440px)] rounded-3xl p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/45">
        <h3 className="text-xl font-bold" id={'confirm-'+item.id}>Confirm submission?</h3>
        <p className="my-4 text-base wrap-anywhere">Have you uploaded <strong>{item.title}</strong> to OneDrive as <strong>{user.name}</strong>?</p>
        <p className="text-slate-600">This records your confirmation only. Studyhall cannot check the uploaded file. You cannot undo this step.</p>
        {Date.parse(item.dueAt)<Date.now()&&<p className="mt-3 text-amber-800">This confirmation will be marked late.</p>}
        {error&&<p role="alert" className="mt-3 text-red-700">{error}</p>}
        <div className="mt-6 flex items-center gap-4">
          <button disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>
          <button className="primary" disabled={busy} onClick={confirm}>{busy?'Confirming…':'Confirm submission'}</button>
        </div>
      </dialog>
    </>}
  </div>
}

export default function Assignments({user}:{user:User}){
  const professor=user.role==='admin'
  const navigate=useNavigate()
  const [items,setItems]=useState<Work[]>([])
  const [groups,setGroups]=useState<Group[]>([])
  const [editor,setEditor]=useState<Work|null|undefined>(undefined)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const serial=useRef(0)
  async function load(quiet=false){
    const current=++serial.current
    if(!quiet){setLoading(true);setError('');setNotice('')}
    try{
      const [result,choices]=await Promise.all([request<{assignments:Work[]}>('/assignments'),
        professor?request<{groups:Group[]}>('/groups'):Promise.resolve({groups:[]})])
      if(current!==serial.current||document.querySelector('dialog[open]'))return
      setItems(result.assignments);setGroups(choices.groups);setError('')
    }catch(e){
      if(e instanceof ApiError&&e.status===401)navigate('/login',{replace:true})
      else if(!quiet)setError('Could not load assignments.')
    }finally{setLoading(false)}
  }
  useEffect(()=>{void load()},[])
  useUpdates(()=>{if(!loading&&editor===undefined)void load(true)})
  function saved(item:Work){
    serial.current++
    setItems(old=>[...old.filter(a=>a.id!==item.id),item].sort((a,b)=>Date.parse(a.dueAt)-Date.parse(b.dueAt)))
    setNotice(editor?'Assignment updated.':'Assignment published.')
    setEditor(undefined)
  }
  return <section aria-label="Assignment list">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
      <h2 className="text-lg font-semibold">{professor?'Published assignments':'My assignments'}</h2>
      {professor&&<div><button disabled={loading||!!error} className="primary" onClick={()=>setEditor(null)}><Plus size={18}/>New assignment</button></div>}
    </div>
    {notice&&<p role="status" className="mb-4 text-emerald-800">{notice}</p>}
    {error?<p role="alert">{error} <button onClick={()=>load()}>Retry</button></p>:loading?<p>Loading assignments…</p>:items.length===0?
      <div className="rounded-3xl border border-slate-200 bg-white px-6 py-14 text-center">
        <FileText className="mx-auto mb-4 text-indigo-500" size={34}/>
        <h2 className="text-xl font-bold">No assignments yet</h2>
        <p className="mt-2 text-slate-600">{professor?'Publish work for everyone or select specific groups.':'Your assignments will appear here when a professor shares them.'}</p>
      </div>:<div className="grid gap-4">
      {items.map(a=>{
        const past=!a.confirmedAt&&Date.parse(a.dueAt)<Date.now()
        const audience=a.audience==='all'?'All students':professor?a.groupIds?.map(id=>(groups.find(g=>g.id===id)?.name??'Group')+' #'+id).join(', '):'Your group'
        return <article key={a.id} className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 wrap-anywhere">
              <p className="mb-2 text-sm font-semibold text-indigo-700">{audience}</p>
              <h2 className="text-xl font-bold">{a.title}</h2>
              <p className="mt-1 text-sm text-slate-500">Posted by {a.authorName}</p>
            </div>
            {professor&&a.authorId===user.id&&<button className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-indigo-50" onClick={()=>setEditor(a)}><Pencil size={15}/>Edit</button>}
          </div>
          <p className="my-5 whitespace-pre-wrap text-slate-700 wrap-anywhere">{a.description}</p>
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 text-sm">
            <time dateTime={a.dueAt} className={'flex items-center gap-2 '+(past?'text-amber-800':'text-slate-600')}>
              <CalendarDays size={16}/>{past?'Past due':'Due'} · {dueFormat.format(new Date(a.dueAt))}</time>
            <a className="flex items-center gap-2" href={a.oneDriveUrl} target="_blank" rel="noopener noreferrer">Open OneDrive <ExternalLink size={15}/></a>
          </div>
          {!professor&&<Submission item={a} user={user} onSaved={result=>{
            serial.current++
            setItems(old=>old.map(item=>item.id===a.id?{...item,...result}:item))}}/>}
        </article>
      })}
    </div>}
    {editor!==undefined&&<Editor work={editor} groups={groups} onClose={()=>setEditor(undefined)} onSave={saved}/>}
  </section>
}
