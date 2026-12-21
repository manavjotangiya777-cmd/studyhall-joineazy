import {useEffect,useRef} from 'react'

// Return from OneDrive or another tab without discarding forms in progress.
export function useUpdates(update:()=>void){
  const latest=useRef(update)
  latest.current=update
  useEffect(()=>{
    const sync=()=>{
      if(document.visibilityState==='visible'&&!document.querySelector('dialog[open]'))latest.current()
    }
    const timer=setInterval(sync,30000)
    document.addEventListener('visibilitychange',sync)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',sync)}
  },[])
}
