export default function Campus(){
  return <svg aria-hidden="true" viewBox="0 0 640 425" className="absolute bottom-0 left-0 w-full">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stopColor="#5243c5"/><stop offset="1" stopColor="#c59cf6"/></linearGradient>
      <pattern id="windows" width="37" height="50" patternUnits="userSpaceOnUse">
        <path fill="#382b87" d="M7 43V22a9 9 0 0 1 18 0v21Z"/><path fill="#ffd5a2" d="M10 24h5v15h-5zm7 0h5v15h-5Z"/>
      </pattern>
      <g id="tree"><path d="M0 0Q-34 -6 -20 -66Q0 -180 20 -66Q34 -6 0 0" fill="currentColor"/><path d="M0 20V-89m0 56 15-21M0-50l-12-20" fill="none" stroke="#231956" strokeWidth="3"/></g>
    </defs>
    <path fill="url(#sky)" d="M0 0h640v425H0z"/>
    <circle cx="425" cy="193" r="121" fill="#ffdb9e"/>
    <path d="M0 226Q110 171 215 222T470 215T640 194V420H0" fill="#8d74df"/>
    <path d="M59 156h136m-98-12h41m352-15h120m-54-11h30" stroke="#d7c7ff" opacity=".6" strokeWidth="4" strokeLinecap="round"/>
    <path d="M142 81q11-3 20 8 5-13 16-14m11-16q7-2 12 5 4-9 11-10m261 7q8-3 15 5 6-10 14-10" stroke="#30256f" strokeWidth="3" fill="none"/>
    <path fill="#a395f4" d="M62 233H580V360H62Z"/><path fill="#392b87" d="M40 239l45-36h468l46 36z"/>
    <path fill="url(#windows)" d="M70 245h500v102H70z"/>
    <path fill="#e5d9ff" d="M271 204v-75h98v75Z"/>
    <path fill="#302478" d="M262 132l58-64 58 64zM318 74V32h4v42Z"/>
    <path fill="#ff957e" d="M322 32q14-7 35 3l-6 14q-15-8-29-2z"/>
    <circle cx="320" cy="157" r="19" fill="#fff1bb" stroke="#7463c9" strokeWidth="4"/><path d="M320 144v13l9 3" fill="none" stroke="#302478" strokeWidth="3"/>
    <path fill="#4234a2" d="M195 240h250v125H195z"/>
    <path d="M178 239l142-62 142 62z" fill="#f7decb"/><path d="M210 233l110-46 110 46z" fill="#7862cc"/>
    <path fill="#f8d6aa" d="M293 354v-62a27 27 0 0 1 54 0v62z"/>
    {[204,245,374,415].map(x=><path key={x} fill="#e8dfff" d={`M${x} 247h21v111h-21z`}/>)}
    <path stroke="#baabfa" strokeWidth="9" d="M184 244h272M190 356h260m-270 11h280m-290 11h300"/>
    <path fill="#423678" d="M0 358h185l-35 30h340l-35-30h185v67H0z"/>
    <path fill="#e9bdc6" d="M299 388h42l80 37H219Z"/>
    {[12,79,131,501,557,628].map((x,i)=><use key={x} href="#tree" color={i%2?'#2c2264':'#4c399e'} transform={`translate(${x} 372) scale(${[1.7,1.25,.88,1,1.62,1.3][i]})`}/>)}
    <path fill="#211948" d="M0 360q38-32 79 7 46-29 82 11 45-9 90 47H0Zm640 0q-52-32-101 7-39-12-66 19-50-10-84 39h251z"/>
  </svg>
}
