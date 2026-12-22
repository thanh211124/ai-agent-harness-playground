import React from 'react'
import {ArrowLeft, Play, ChevronDown, GitFork, Bot} from 'lucide-react'

const modes = {off:'Không xử lý',prune:'Pruning',compact:'Pruning + Compaction'}
const number = v => v == null ? '—' : v.toLocaleString('vi-VN')

function Trace({actor,title}){
  if(!actor) return null
  return <details>
    <summary><Bot/>{title} · {actor.calls} lượt LLM<ChevronDown className="ml-auto"/></summary>
    <div className="p-3 muted">Các bước đã chạy</div>
    <pre>{actor.events.map(e=>[e.title||e.kind,e.text].join('\n')).join('\n\n')}</pre>
    <div className="p-3 muted">Tin nhắn còn trong context</div>
    <pre>{JSON.stringify(actor.messages,null,2)}</pre>
  </details>
}

function Result({row,dual}){
  const rate = row?.totals
  return <div className="result">
    <h2>{dual?<GitFork/>:<Bot/>}{dual?'Dual Context':'Single Context'}</h2>
    <section>
      <p className="muted">{dual?'Main → Worker → Báo cáo → Main':'Main tự đọc file, sửa lỗi và chạy test'}</p>
      <p className="violet my-3">{row?.phase || 'Chờ chạy'}</p>
      {[
        ['Context Main lớn nhất (≈ token)',number(row?.main?.peak)],
        ['Token API · Main',number(row?.main?.tokens)],
        ['Token API · Worker',number(row?.worker?.tokens)],
        ['Tổng token API',number(row?.total)],
        ['Số lần nén',number(row?.compact)],
        ['Thời gian',row?number(row.seconds)+' s':'—'],
        ['Hoàn thành',rate?.[1]? rate.join('/')+' · '+Math.round(100*rate[0]/rate[1])+'%':'—'],
        ['Thông tin giữ đúng',row?.checks?Object.values(row.checks).filter(Boolean).length+'/3':'—']
      ].map(([k,v])=><div className="metric" key={k}><span>{k}</span><b>{v}</b></div>)}
      {row?.error && <p className="warn mt-4">{row.error}</p>}
      {row?.checks && <div className="flex flex-wrap gap-3 my-3">
        {Object.entries(row.checks).map(([k,v])=><span key={k} className={v?'mint':'warn'}>{v?'✓':'×'} {k}</span>)}
      </div>}
      {row?.plan && <article><b>Kế hoạch của Main</b>{row.plan}</article>}
      {row?.report && <article><b>Worker gửi về Main</b>{row.report}</article>}
      {row?.answer && <article><b>Kết luận của Main</b>{row.answer}</article>}
      {row?.tests && <details><summary>{row.passed?'✓ Đạt':'Chưa đạt'} · Kết quả test<ChevronDown className="ml-auto"/></summary><pre>{row.tests}</pre></details>}
      <Trace actor={row?.main} title="Main Context"/>
      <Trace actor={row?.worker} title="Worker Context"/>
    </section>
  </div>
}

export default function Compare({data,send,mode,setMode,limit,setLimit,back}){
  const {single,dual}=data.comparison
  const diff=single?.main?.peak-dual?.main?.peak
  return <div className="compare">
    <button className="muted" disabled={data.busy} onClick={back}><ArrowLeft/>Về hội thoại</button>
    <h1 className="mt-4">Single Context và Dual Context</h1>
    <p className="muted">Hai bản sao mới của cùng bài toán, không dùng bộ nhớ cá nhân. Mỗi lần chạy sẽ gọi API cho cả hai chế độ.</p>
    <details><summary>Xem nhiệm vụ chung<ChevronDown className="ml-auto"/></summary><pre>{data.task}</pre></details>
    <div className="controls">
      <label>Chiến lược<select disabled={data.busy} value={mode} onChange={e=>setMode(e.target.value)}>
        {Object.entries(modes).map(([v,k])=><option value={v} key={v}>{k}</option>)}
      </select></label>
      <label>Giới hạn<select disabled={data.busy} value={limit} onChange={e=>setLimit(+e.target.value)}>
        {[1000,1500,2000,4000,8000,16000].map(n=><option key={n} value={n}>{number(n)} token</option>)}
      </select></label>
      <button className="run" disabled={data.busy||!data.ready} onClick={()=>send({action:'compare'})}><Play/>{data.busy?'Đang chạy…':'Chạy so sánh'}</button>
    </div>
    {!data.ready && <p className="warn mb-4">Thêm OPENAI_API_KEY vào .env rồi khởi động lại để chạy.</p>}
    {single && <p className="mb-3 muted">Kết quả · {modes[single.mode]} · {number(single.limit)} token</p>}
    {dual?.answer && single?.answer && <p className="mb-4 mint">
      So với Single, context Main lớn nhất của Dual {diff>=0?'giảm':'tăng'} {Math.abs(100*diff/single.main.peak).toFixed(1)}%.
      {' '}Tổng token API {dual.total>single.total?'tăng':'giảm'} {number(Math.abs(dual.total-single.total))}.
    </p>}
    <div className="grid md:grid-cols-2 gap-4">
      <Result row={single}/><Result row={dual} dual/>
    </div>
    <p className="muted mt-5">Tỷ lệ hoàn thành tính trên các lượt cùng cấu hình trong phiên. Mỗi lượt cần sửa file và chạy đạt 4 test. Điểm ghi nhớ đối chiếu tên file, toán tử sai ban đầu và số test đạt trong câu trả lời cuối. Mở từng context để xem dữ liệu mà agent giữ lại.</p>
  </div>
}
