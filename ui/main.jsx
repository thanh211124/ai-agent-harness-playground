import React, {useEffect, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import Compare from './Compare'
import {AreaChart, Area, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts'
import {Layers, Plus, FolderOpen, FileCode2, FileText, Database, Trash2, Bot, Terminal, Gauge, ArrowUp, ArrowUpRight, Bug, Brain, Minimize2, Activity, Clock3, Wrench, Cpu, ChevronDown, Settings2, Check, CircleAlert, X} from 'lucide-react'

const examples = [
  [Bug, 'Tìm và sửa lỗi', 'Kiểm tra project, tìm lỗi tính tổng, sửa và chạy lại test.'],
  [Minimize2, 'Thử nén context', 'Đọc cả 3 file, chạy test, sau đó đọc lại từng file để đối chiếu kết quả và phân tích chi tiết.'],
  [Brain, 'Ghi nhớ qua phiên', 'Hãy nhớ dự án của tôi dùng Python, FastAPI và quy tắc đặt tên snake_case.']
]
const format = n => n.toLocaleString('vi-VN')
function Code({source}) {
  return <pre className="code">{source.split('\n').map((line,i)=><div key={i}><i>{i+1}</i><span>{line.split(/(\b(?:def|return|for|in|if|else|from|import|add|print|check)\b|[+\-]|\d+)/).map((v,j)=><span key={j} className={j%2 ? (/add|print|check/.test(v)?'mint':'violet'):''}>{v}</span>)}</span></div>)}</pre>
}
function Project({data, send}) {
  const [file, setFile] = useState('calculator.py')
  return <aside className="leftcol">
    <h2><FolderOpen/>Dự án mẫu</h2>
    <div className="px-3 py-4">
      <p className="label mb-3 px-2">DEMO_PROJECT</p>
      {Object.keys(data.files).map(f=><button key={f} onClick={()=>setFile(f)} className={'file '+(file===f?'selected':'')}>
        {f.endsWith('.py')?<FileCode2 className="blue"/>:<FileText/>}{f}</button>)}
    </div>
    <div className="editor"><div className="flex items-center justify-between mb-4">{file}<span className="label">{file.endsWith('py')?'PY':'MD'}</span></div>
      <Code source={data.files[file]}/></div>
    {data.result && <pre className={'test '+(data.result.includes('FAIL')?'warn':'mint')}>{data.result}</pre>}
    <section className="mt-auto">
      <div className="row"><Database/>Bộ nhớ dài hạn<button disabled={!data.notes||data.busy} className="ml-auto" title="Xóa bộ nhớ SQLite" onClick={()=>send({action:'forget'})}><Trash2/></button></div>
      <p className="muted mt-3 whitespace-pre-wrap">{data.notes || 'Chưa có ghi nhớ. Dùng “Hãy nhớ…” để lưu thông tin cho phiên sau.'}</p>
    </section>
  </aside>
}
function Hero({choose}) {
  return <div className="hero">
    <div className="orbit"><div><Bot size={36}/></div></div>
    <h1>Bắt đầu với Agent</h1>
    <p className="muted mb-6">Chọn một tác vụ mẫu hoặc nhập yêu cầu của bạn.</p>
    {examples.map(([Icon,title,prompt])=><button className="example" key={title} onClick={()=>choose(prompt)}>
      <Icon/>{title}<ArrowUpRight className="ml-auto"/></button>)}
  </div>
}
function Chat({data,send}) {
  const [prompt,set] = useState('')
  const input = useRef(), log = useRef()
  useEffect(()=>{log.current.scrollTop=log.current.scrollHeight},[data.events.length,data.busy])
  function submit(){
    if (!data.busy && prompt.trim()){send({prompt}); set('')}
  }
  return <main>
    <h2><Terminal/>Hội thoại <span className="ml-auto label">{data.busy?'ĐANG CHẠY':'AGENT LOOP'}</span></h2>
    <div className="log" ref={log}>
      {!data.events.length && <Hero choose={p=>{set(p);input.current.focus()}}/>}
      {data.events.map(({kind,title,text},i)=>title?
        <details className={kind} key={i}><summary>{kind==='tool'?<Wrench/>:<Minimize2/>}{title}<ChevronDown className="ml-auto"/></summary><pre>{text}</pre></details>:
        <article key={i} className={kind}><b>{kind==='user'?'Bạn':kind==='error'?'Thông báo':'Agent'}</b>{text}</article>)}
      {data.busy && <div className="violet animate-pulse">Agent đang xử lý…</div>}
    </div>
    <div className="p-5 pt-2">
      {!data.ready && <div className="row warn mb-3 text-xs"><CircleAlert/>Thêm OPENAI_API_KEY vào .env rồi khởi động lại.</div>}
      <div className="composer"><textarea ref={input} value={prompt} maxLength={1600} onChange={e=>set(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();submit()}}} placeholder="Nhập yêu cầu cho agent…" />
        <div className="row"><span className="label">Shift + Enter để xuống dòng</span><button className="send ml-auto" aria-label="Gửi" disabled={data.busy||!prompt.trim()} onClick={submit}><ArrowUp size={20}/></button></div>
      </div>
    </div>
  </main>
}
function Inspector({data,mode,limit,setMode,setLimit}) {
  const s=data.stats, pct=Math.round(data.used/limit*100)
  const point=[...data.points].reverse().find(p=>p.before!==p.after)
  return <aside>
    <h2><Gauge/>Context Inspector</h2>
    <section>
      <div className="row">Ngân sách context <strong className={'ml-auto '+(pct>=80?'warn':'mint')}>{pct}%</strong></div>
      <div className="meter"><div style={{width:Math.min(100,pct)+'%',background:pct>=80?'#ffbd72':'#56dfbb'}}/></div>
      <div className="flex justify-between muted text-xs"><span>≈ {format(data.used)} / {format(limit)} token</span><span>Ngưỡng 80%</span></div>
      <details><summary>Xem context gửi đi<ChevronDown className="ml-auto"/></summary><pre>{JSON.stringify({messages:data.messages,tools:data.schemas},null,2)}</pre></details>
    </section>
    <section>
      <div className="row mb-4"><Settings2/>Quản lý context</div>
      <label>Chiến lược<select disabled={data.busy} value={mode} onChange={e=>setMode(e.target.value)}>
        <option value="off">Không xử lý</option><option value="prune">Pruning</option><option value="compact">Pruning + Compaction</option></select></label>
      <label>Giới hạn<select disabled={data.busy} value={limit} onChange={e=>setLimit(+e.target.value)}>{[1000,1500,2000,4000,8000,16000].map(n=><option key={n} value={n}>{format(n)} token</option>)}</select></label>
    </section>
    <section>
      <div className="row"><Activity/>Biến động context</div>
      <div className="flex gap-4 my-3 text-xs"><span className="violet">● Trước xử lý</span><span className="mint">● Sau xử lý</span></div>
      <div className="chart">
        {data.points.length?<ResponsiveContainer width="100%" height="100%"><AreaChart data={data.points}>
          <XAxis dataKey="step" tickLine={false} fontSize={10}/><YAxis hide domain={[0,'auto']}/>
          <Tooltip labelFormatter={n=>'Bước '+n} contentStyle={{background:'#151821',border:'1px solid #363846'}}/>
          {['before','after'].map((key,i)=><Area key={key} isAnimationActive={false} dataKey={key} name={i?'Sau':'Trước'} stroke={i?'#56dfbb':'#ac92ff'} fill={i?'#56dfbb':'#ac92ff'} fillOpacity={.09} dot={{r:2}}/>)}
        </AreaChart></ResponsiveContainer>:<span>Đang chờ lượt gọi LLM đầu tiên</span>}
      </div>
      {point && <p className="muted text-xs mt-3">Lần giảm gần nhất · {point.before} → {point.after} token</p>}
    </section>
    <section className="grid grid-cols-2 gap-y-4">
      {[[Cpu,'Gọi LLM',s.calls],[Wrench,'Gọi tool',s.tools],[Minimize2,'Lần nén',s.compact],[Clock3,'Thời gian',s.seconds+'s']].map(([I,k,v])=><div key={k}><div className="row muted text-xs"><I/>{k}</div><b className="text-lg">{v}</b></div>)}
      <div className="col-span-2 muted">Token API toàn phiên · {format(s.tokens)}</div>
    </section>
  </aside>
}
function App(){
  const [compare,showCompare]=useState(false)
  const [data,update]=useState(), [offline,disconnect]=useState(false)
  const [mode,setMode]=useState('compact'), [limit,setLimit]=useState(4000)
  const ws=useRef()
  useEffect(()=>{
    const key=localStorage.harnessId ||= crypto.randomUUID().replaceAll('-','')
    const socket=ws.current=new WebSocket('ws://'+location.host+'/ws/'+key)
    socket.onmessage=e=>update(JSON.parse(e.data))
    socket.onclose=()=>disconnect(true)
    return ()=>socket.close()
  },[])
  function send(payload){
    if(!data.busy && !offline){
      update({...data,busy:true})
      ws.current.send(JSON.stringify({...payload,limit,mode}))
    }
  }
  if(!data||offline)return <div className="p-8">{offline?'Mất kết nối. Tải lại trang để tạo phiên mới.':'Đang kết nối…'}</div>
  return <>
    <header><div className="brand"><Layers size={22}/></div>Harness <span className="muted font-normal">Playground</span>
      <span className="model ml-auto"><i className={data.ready?'online':''}/>{data.model}</span>
      <button className="violet" disabled={data.busy} onClick={()=>showCompare(!compare)}>{compare?'Hội thoại':'Dual Context'}</button>
      <button disabled={data.busy} onClick={()=>send({action:'reset'})}><Plus/>Phiên mới</button>
    </header>
    {compare && <Compare {...{data,send,mode,setMode,limit,setLimit}} back={()=>showCompare(false)}/>}
    <div className="layout" style={{display:compare?'none':undefined}}><Project {...{data,send}}/><Chat {...{data,send}}/><Inspector {...{data,mode,setMode,limit,setLimit}}/></div>
  </>
}
createRoot(document.querySelector('#root')).render(<App/>)
