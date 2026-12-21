import {useEffect,useState,type FormEvent} from 'react'
import {createRoot} from 'react-dom/client'
import {BrowserRouter,Link,Navigate,Route,Routes,useNavigate} from 'react-router-dom'
import {GraduationCap,ArrowRight,Eye,EyeOff,Mail,LockKeyhole,UserRound,LogOut} from 'lucide-react'
import {api,ApiError,routeFor,type User} from './api'
import Campus from './Campus'
import {useSearchParams} from 'react-router-dom'
import Groups from './Groups'
import Assignments from './Assignments'
import Analytics from './Analytics'
import './style.css'

function Brand(){
  return <div className="flex items-center gap-2 text-2xl font-bold tracking-tight"><GraduationCap size={34}/>Studyhall</div>
}
function Auth({register=false}:{register?:boolean}){
  const [visible,show]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const navigate=useNavigate()
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const {name,email,password}=Object.fromEntries(new FormData(event.currentTarget)) as Record<string,string>
    setBusy(true);setError('')
    try{
      if(register)await api('/auth/register',{name,email,password})
      const user=await api('/auth/login',{email,password})
      if(user)navigate(routeFor(user),{replace:true})
    }catch(e){setError(e instanceof ApiError?e.message:'Unable to connect. Try again.')}
    finally{setBusy(false)}
  }
  return <form onSubmit={submit} className="w-full max-w-[390px]">
    <h1>{register?'Create your account':'Welcome back'}</h1>
    <p className="mt-2 mb-8 text-slate-500">{register?'Register as a student to join your group.':'Sign in to your campus portal.'}</p>
    {register&&<><label htmlFor="name">Full name</label><div className="field"><UserRound/><input id="name" name="name" autoComplete="name" placeholder="Your full name" required minLength={2} maxLength={80}/></div></>}
    <label htmlFor="email">Email address</label>
    <div className="field"><Mail/><input name="email" id="email" type="email" autoComplete="email" placeholder="you@university.edu" required maxLength={254}/></div>
    <label htmlFor="password">Password</label>
    <div className="field"><LockKeyhole/><input name="password" id="password" type={visible?'text':'password'} placeholder={register?'At least 8 characters':'Enter your password'} required minLength={8} maxLength={128} autoComplete={register?'new-password':'current-password'}/>
      <button type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>show(!visible)}>{visible?<EyeOff/>:<Eye/>}</button></div>
    {error&&<p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
    <button className="primary" disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'}<ArrowRight size={19}/></button>
    <p className="mt-7 text-center text-sm text-slate-500">{register?'Already have an account?':'New to Studyhall?'} <Link to={register?'/login':'/register'}>{register?'Sign in':'Create student account'}</Link></p>
  </form>
}
function Portal({path}:{path:string}){
  const [search,setSearch]=useSearchParams()
  const sections=['Groups','Assignments','Analytics']
  const section=sections.find(name=>name.toLowerCase()===search.get('tab'))??'Groups'
  const [user,setUser]=useState<User|null>(null)
  const [error,setError]=useState(false)
  const navigate=useNavigate()
  useEffect(()=>{
    let active=true
    async function load(){
      try{
        const me=await api('/auth/me')
        if(!active||!me)return
        if(routeFor(me)!==path){navigate(routeFor(me),{replace:true});return}
        const current=await api(path+'/dashboard')
        if(active)setUser(current)
      }catch(e){
        if(!active)return
        if(e instanceof ApiError&&e.status===401)navigate('/login',{replace:true})
        else setError(true)
      }
    }
    void load()
    const refresh=()=>{if(document.visibilityState==='visible')void load()}
    document.addEventListener('visibilitychange',refresh)
    const timer=setInterval(refresh,60000)
    return ()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[path,navigate])
  async function logout(){
    try{await api('/auth/logout',{})}
    catch(e){if(!(e instanceof ApiError&&e.status===401)){setError(true);return}}
    navigate('/login',{replace:true})
  }
  if(error)return <div role="alert">Connection lost. <button onClick={()=>location.reload()}>Retry</button></div>
  if(!user)return <p role="status">Checking your session…</p>
  return <div className="min-h-dvh bg-[#f6f6fc]">
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 text-[#5243c5] sm:px-10">
        <Brand/>
        <button className="flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-indigo-700" onClick={logout}>Sign out <LogOut size={17}/></button>
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-10 sm:py-12">
      <h1 className="wrap-anywhere">{user.role==='admin'?'Professor':'Student'} dashboard</h1>
      <p className="mt-2 mb-6 text-sm text-slate-600 wrap-anywhere">{user.name}{user.role==='student'&&' · Student ID '+user.id}</p>
      <nav aria-label="Dashboard" className="mb-6 flex justify-between border-b border-slate-200 text-sm sm:justify-start sm:gap-8 sm:text-base">
        {sections.map(name=><button key={name} aria-pressed={section===name}
          onClick={()=>{if(name!==section)setSearch(name==='Groups'?{}:{tab:name.toLowerCase()})}} className={'border-b-2 py-3 font-semibold '+(section===name?'border-indigo-600 text-indigo-700':'border-transparent text-slate-500')}>{name}</button>)}
      </nav>
      {section==='Groups'?<Groups key={user.id+user.role} user={user}/>:section==='Assignments'?<Assignments key={user.id+user.role} user={user}/>:<Analytics key={user.id+user.role} user={user}/>}
    </main>
  </div>
}
function Access(){
  return <main className="grid min-h-dvh md:grid-cols-2">
    <aside className="relative overflow-hidden bg-[#5243c5] px-[6vw] py-6 text-white md:py-12">
      <Brand/>
      <div className="relative z-10 mt-[9vh] hidden pb-[32vw] md:block">
        <p className="text-[clamp(36px,4vw,72px)] font-bold leading-[1.06] tracking-[-.05em]">Your campus,<br/><span className="text-[#ffdda5]">connected.</span></p>
        <p className="mt-5 max-w-[345px] text-lg leading-relaxed text-indigo-100">Keep up with assignments and track your group’s progress in one place.</p>
      </div>
      <div className="hidden md:block"><Campus/></div>
    </aside>
    <div className="flex items-center justify-center px-6 py-12 md:px-12">
      <Routes>
        <Route path="/login" element={<Auth key="login"/>}/>
        <Route path="/register" element={<Auth key="register" register/>}/>
        <Route path="*" element={<Navigate replace to="/"/>}/>
      </Routes>
    </div>
  </main>
}
createRoot(document.getElementById('root')!).render(<BrowserRouter><Routes>
  {['/','/student','/professor'].map(path=><Route key={path} path={path} element={<Portal key={path} path={path}/>}/>)}
  <Route path="*" element={<Access/>}/>
</Routes></BrowserRouter>)
