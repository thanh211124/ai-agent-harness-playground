import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Check,
  X,
  RotateCcw,
  LockKeyhole,
  FileCode,
  Play,
  Search,
  ChevronDown,
  Terminal,
  Split,
  Activity,
  Database,
  Settings2,
  Minimize2,
} from "lucide-react";

const start = {
  window: 128000,
  output: 8000,
  reserve: 16000,
  lines: 60,
  mode: "hybrid",
  files: [],
  query: "phiên hết hạn",
  auto: true,
  manual: false,
  omit: false,
  reread: false,
  writable: true,
  dual: false,
  patch: "original",
  live: false,
};
const steps = [
  "Ngân sách",
  "Chọn & ghép",
  "Nén lịch sử",
  "Sửa & kiểm thử",
  "Đánh giá",
];
const fmt = (n) => Number(n).toLocaleString("vi-VN");
const sum = (u) => u.main + u.worker;
async function post(path, config) {
  const res = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  });
  if (!res.ok)
    throw Error("Không thể xử lý. Kiểm tra các giá trị cấu hình và server.");
  return res.json();
}
function Inspect({ title, value }) {
  return (
    <details>
      <summary>
        {title}
        <ChevronDown />
      </summary>
      <pre>
        {typeof value === "string" ? value : JSON.stringify(value, null, 2)}
      </pre>
    </details>
  );
}
function Toggle({ checked, onChange, children, disabled }) {
  return (
    <label className="toggle">
      <input
        type="checkbox"
        disabled={disabled}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {children}
    </label>
  );
}
function Choice({ options, value, change }) {
  return (
    <select value={value} onChange={(e) => change(e.target.value)}>
      {Object.entries(options).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
}
function Budget({ c, set, d }) {
  return (
    <>
      <h2>Context Window & Token Budget</h2>
      <p>
        Chia cửa sổ thành ba phần. Tăng dung lượng dự phòng để xem đầu vào còn
        lại bao nhiêu.
      </p>
      <div className="split">
        <strong className="big">
          {fmt(d.budget)} <small>token đầu vào</small>
        </strong>
        <button
          onClick={() => set({ window: 4000, output: 800, reserve: 600 })}
        >
          Thử cửa sổ 4K
        </button>
      </div>
      <div className="bar">
        {[d.budget, c.output, c.reserve].map((n, i) => (
          <div
            key={i}
            style={{ width: Math.max(0, (n / c.window) * 100) + "%" }}
          />
        ))}
      </div>
      <div className="legend">
        <span>Đầu vào</span>
        <span>Trả lời</span>
        <span>Dự phòng</span>
      </div>
      {Object.entries({
        window: "Cửa sổ",
        output: "Dành cho trả lời",
        reserve: "Dự phòng",
      }).map(([key, label]) => (
        <label className="slider" key={key}>
          {label}
          <input
            type="range"
            min={key === "window" ? 1000 : 0}
            max={key === "window" ? 160000 : Math.max(c[key], c.window)}
            step="100"
            value={c[key]}
            onChange={(e) => set({ [key]: +e.target.value })}
          />
          <b>{fmt(c[key])}</b>
        </label>
      ))}
      <div className="note">
        {fmt(c.window)} − {fmt(c.output)} − {fmt(c.reserve)} = {fmt(d.budget)}{" "}
        token.{" "}
        {d.budget <= 0
          ? "Hãy giảm phần dự phòng hoặc tăng cửa sổ."
          : "Các con số trên là giới hạn của bài thực hành."}
      </div>
    </>
  );
}
function Selection({ c, set, d, setBusy }) {
  const [semantic, rank] = useState(null);
  const [warning, warn] = useState("");
  useEffect(() => {
    rank(null);
    warn("");
  }, [c.query, c.live]);
  async function embed() {
    setBusy(true);
    try {
      rank(await post("semantic", c));
      warn("");
    } catch {
      warn("Không lấy được embedding. Kiểm tra API key và quyền dùng model.");
    } finally {
      setBusy(false);
    }
  }
  function toggle(name) {
    set({
      files: c.files.includes(name)
        ? c.files.filter((n) => n !== name)
        : [...c.files, name],
    });
  }
  return (
    <>
      <h2>Context Selection & Assembly</h2>
      <p>
        Chọn tệp để đưa mã vào Working Context. Kết quả đã xếp hạng theo từ
        khóa, khái niệm, định nghĩa hàm, phụ thuộc và nhánh trả 500 trong cây cú
        pháp.
      </p>
      <label className="search">
        <Search />
        <input
          aria-label="Tìm mã"
          value={c.query}
          maxLength={80}
          onChange={(e) => set({ query: e.target.value })}
        />
      </label>
      <div className="row">
        {["login", "checkExpiry", "phiên hết hạn", "500"].map((q) => (
          <button key={q} onClick={() => set({ query: q })}>
            {q}
          </button>
        ))}
      </div>
      {c.live && (
        <div className="row space">
          <button disabled={!c.query.trim()} onClick={embed}>
            Xếp hạng với OpenAI Embeddings
          </button>
          {semantic && <small>{semantic.tokens} token embedding</small>}
        </div>
      )}
      {warning && <p className="alert">{warning}</p>}
      <div className="files">
        {(semantic || d).ranked.map((f) => (
          <button
            key={f.name}
            aria-pressed={c.files.includes(f.name)}
            onClick={() => toggle(f.name)}
          >
            <FileCode />
            {f.name}
            <small>{f.reasons.join("  ·  ")}</small>
            {c.files.includes(f.name) && <Check />}
          </button>
        ))}
      </div>
      <p className="small">
        Tra cứu theo nghĩa dùng bộ từ đồng nghĩa cục bộ. Chọn auth.py rồi lần
        theo phụ thuộc đến errors.py.
      </p>
      {Object.entries(d.payload.working.source).map(([name, src]) => (
        <Inspect key={name} title={name} value={src} />
      ))}
    </>
  );
}
function Compact({ c, set, d }) {
  const w = d.payload.working;
  return (
    <>
      <h2>Context Compaction</h2>
      <p>
        Tăng log vượt 80% đầu vào hoặc nén thủ công. Control Context được giữ
        riêng trong cả năm phương án.
      </p>
      <label className="slider">
        Dòng lặp
        <input
          type="range"
          min="1"
          max="4000"
          value={c.lines}
          onChange={(e) => set({ lines: +e.target.value })}
        />
        <b>{fmt(c.lines)}</b>
      </label>
      <div className="row">
        <button onClick={() => set({ lines: 4000 })}>Nạp 4.000 dòng log</button>
        <button onClick={() => set({ lines: 60 })}>Giảm còn 60</button>
      </div>
      <div className="row space">
        <Choice
          options={d.modes}
          value={c.mode}
          change={(mode) => set({ mode, reread: false })}
        />
        <button
          className="primary"
          disabled={c.mode === "full"}
          onClick={() => set({ manual: !c.manual })}
        >
          <Minimize2 />
          {c.manual ? "Bỏ ép nén" : "Nén thủ công"}
        </button>
      </div>
      <Toggle checked={c.auto} onChange={(auto) => set({ auto })}>
        Tự động nén từ 80%
      </Toggle>
      <div className="numbers">
        <div>
          Ban đầu<b>{fmt(d.before)}</b>
        </div>
        {c.mode === "hybrid" && (
          <div>
            Sau lọc lặp<b>{fmt(d.pruned)}</b>
          </div>
        )}
        <div>
          Đầu vào cuối<b>{fmt(d.after)}</b>
        </div>
      </div>
      {["summary", "hybrid"].includes(c.mode) && (
        <>
          <Toggle
            checked={c.omit}
            onChange={(omit) => set({ omit, manual: true })}
          >
            Thử bỏ sót điều kiện mã hợp lệ khi tóm tắt
          </Toggle>
          {w.summary && (
            <Inspect title="Bản nháp JSON trước kiểm tra" value={d.preview} />
          )}
          {d.restored.length > 0 && (
            <div className="note">
              Đã đối chiếu với Control và khôi phục yêu cầu “{d.restored[0]}”.
            </div>
          )}
        </>
      )}
      {d.triggered && c.mode !== "full" && (
        <Toggle checked={c.reread} onChange={(reread) => set({ reread })}>
          Đọc lại 3 dòng cuối từ logs/login.log
        </Toggle>
      )}
      <Inspect title="Nhật ký gốc · logs/login.log" value={d.log} />
      <Inspect title="Working Context sau xử lý" value={w} />
    </>
  );
}
function Run({ c, set, d, result, run, busy }) {
  return (
    <>
      <h2>Kiểm tra đủ ba điều kiện</h2>
      <p>
        Chạy bộ test trên hai trạng thái đăng nhập. Thử một bản sửa sai rồi đổi
        sang bản sửa giới hạn ở nhánh hết hạn.
      </p>
      <Toggle checked={c.writable} onChange={(writable) => set({ writable })}>
        Cho phép áp dụng bản sửa trong phiên thử
      </Toggle>
      <Toggle checked={c.dual} onChange={(dual) => set({ dual })}>
        Main–Worker · giao log gốc cho Worker
      </Toggle>
      {!c.live && (
        <div className="patches">
          {Object.entries(d.patches).map(([patch, name]) => (
            <button
              aria-pressed={c.patch === patch}
              key={patch}
              onClick={() => set({ patch })}
            >
              <span />
              {name}
            </button>
          ))}
        </div>
      )}
      <button className="primary" disabled={busy} onClick={run}>
        <Play />
        {busy
          ? "Đang chạy…"
          : c.live
            ? "Gọi OpenAI và kiểm thử"
            : "Chạy kiểm thử"}
      </button>
      {result && (
        <>
          {result.error ? (
            <div className="alert">{result.error}</div>
          ) : (
            <>
              <div className={result.success ? "success" : "alert"}>
                {result.checks.filter(Boolean).length}/3 đạt ·{" "}
                {d.patches[result.patch]}
              </div>
              <p>{result.reason}</p>
              <div className="responses">
                {["expired", "valid"].map((k) => (
                  <div key={k}>
                    <b>
                      {k === "expired" ? "Mã hết hạn" : "Mã hợp lệ"} · HTTP{" "}
                      {result[k][0]}
                    </b>
                    <pre>{JSON.stringify(result[k][1], null, 2)}</pre>
                  </div>
                ))}
              </div>
            </>
          )}
          <p>
            Main ≈ {fmt(result.mainSize)} · Worker ≈ {fmt(result.workerSize)}{" "}
            token đầu vào · {result.ms} ms
          </p>
          {c.live && (
            <p>
              Token API · Main {result.usage.main} + Worker{" "}
              {result.usage.worker} = {fmt(sum(result.usage))}
            </p>
          )}
          {result.report && (
            <Inspect
              title="Báo cáo Worker chuyển cho Main"
              value={result.report}
            />
          )}
          <Inspect title="Context của Main" value={result.context} />
        </>
      )}
    </>
  );
}
function Sidebar({ d, c, result }) {
  const percent = d.budget > 0 ? Math.round((d.after * 100) / d.budget) : 100;
  return (
    <aside>
      <div className="card">
        <h3>
          <ShieldCheck />
          Control Context
        </h3>
        <p className="small">Điều kiện bắt buộc · luôn giữ</p>
        {d.goals.map((g, i) => {
          const ok = (
            result && !result.error ? result : d.payload.working.latest
          ).checks[i];
          return (
            <div key={g} className={"goal " + (ok ? "ok" : "bad")}>
              {ok ? <Check /> : <X />}
              {g}
            </div>
          );
        })}
        <div className="permission">
          <LockKeyhole />
          {c.writable ? "Được sửa trong mẫu" : "Chỉ đọc"} · quyền lưu riêng
        </div>
      </div>
      <div className="card">
        <h3>
          <Database />
          Working Context
        </h3>
        <div className="split">
          <b>
            ≈ {fmt(d.after)} / {fmt(d.budget)}
          </b>
          <b>{percent}%</b>
        </div>
        <div className={"meter " + (percent >= 80 ? "high" : "")}>
          <div style={{ width: Math.min(100, percent) + "%" }} />
        </div>
        <p className="small">Tổng đầu vào ước tính · gồm Control</p>
        {d.after > d.budget && <p className="alert">Đầu vào vượt ngân sách</p>}
        <div className="split">
          Tệp đã ghép<b>{c.files.length} / 6</b>
        </div>
        <div className="split">
          Log gốc<b>{fmt(c.lines + 2)} dòng</b>
        </div>
        <Inspect title="Xem đầu vào đã ghép" value={d.payload} />
      </div>
    </aside>
  );
}

function Evaluate({ c, d, busy, setBusy }) {
  const [rows, show] = useState([]),
    [repeat, count] = useState(1),
    [error, fail] = useState("");
  const [price, rate] = useState([0, 0]);
  const stop = React.useRef(false);
  async function compare() {
    setBusy(true);
    show([]);
    fail("");
    stop.current = false;
    try {
      for (const mode of Object.keys(d.modes)) {
        for (let i = 0; i < repeat; i++) {
          if (stop.current) return;
          const r = await post("run", {
            ...c,
            mode,
            dual: false,
            manual: true,
            reread: mode === "hybrid",
            patch: "fix",
          });
          show((list) => [...list, { mode, ...r }]);
          if (r.error && !r.error.includes("ngân sách")) {
            fail(r.error);
            return;
          }
        }
      }
    } catch (e) {
      fail(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h2>So sánh năm phương án</h2>
      <p>
        Cùng bài đăng nhập, cùng tập tệp và giới hạn {fmt(d.budget)} token. Ép
        xử lý lịch sử ở mỗi phương án trừ mốc toàn bộ. Đo Main–Worker riêng ở
        bước 4.
      </p>
      {!c.live ? (
        <div className="note">
          Chạy cục bộ với cùng bản sửa đúng. Chỉ kiểm tra đầu vào có vừa ngân
          sách và có vượt qua bộ test. Không đo năng lực LLM.
        </div>
      ) : (
        <>
          <fieldset disabled={busy}>
            <div className="row">
              Số lượt mỗi cách{" "}
              <Choice
                options={{ 1: "1 lượt", 5: "5 lượt" }}
                value={repeat}
                change={(v) => {
                  count(+v);
                  show([]);
                }}
              />
            </div>
          </fieldset>
          <p>Đơn giá USD / triệu token để ước tính chi phí</p>
          <div className="row">
            {price.map((v, i) => (
              <label key={i}>
                {i ? "Đầu ra" : "Đầu vào"}{" "}
                <input
                  type="number"
                  min="0"
                  value={v}
                  onChange={(e) =>
                    rate(
                      price.map((n, j) =>
                        i === j ? Math.max(0, +e.target.value) : n,
                      ),
                    )
                  }
                />
              </label>
            ))}
          </div>
        </>
      )}
      <div className="row space">
        <button
          className="primary"
          disabled={busy || !c.writable}
          onClick={compare}
        >
          <Activity />
          {busy
            ? "Đang chạy…"
            : c.live
              ? "Chạy tối đa " + repeat * 5 + " lượt API"
              : "So sánh cục bộ"}
        </button>
        {busy && (
          <button onClick={() => (stop.current = true)}>
            Dừng sau lượt này
          </button>
        )}
      </div>
      {!c.writable && <p>Bật quyền sửa ở bước 4 để chạy.</p>}
      {error && <p className="alert">{error}</p>}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "Phương án",
                "≈ Đầu vào",
                "Đạt",
                "Bỏ sót TB",
                "ms TB",
                "Token API",
                "USD / đạt",
              ].map((v) => (
                <th key={v}>{v}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(d.modes).map(([k, v]) => {
              const rs = rows.filter((r) => r.mode === k),
                n = rs.length,
                ok = rs.filter((r) => r.success).length;
              const total = (f) => rs.reduce((s, r) => s + f(r), 0);
              const cost =
                total(
                  (r) => r.usage.input * price[0] + r.usage.output * price[1],
                ) / 1e6;
              return (
                <tr key={k}>
                  <td>{v}</td>
                  {n ? (
                    <>
                      <td>{fmt(rs[0].mainSize)}</td>
                      <td>
                        {ok}/{n}
                      </td>
                      <td>
                        {rs.some((r) => r.error)
                          ? "—"
                          : fmt(
                              total((r) => r.checks.filter((x) => !x).length) /
                                n,
                            )}
                      </td>
                      <td>{fmt(total((r) => r.ms) / n)}</td>
                      <td>{c.live ? fmt(total((r) => sum(r.usage))) : "—"}</td>
                      <td>
                        {cost && ok && price.every(Boolean)
                          ? (cost / ok).toFixed(6)
                          : "—"}
                      </td>
                    </>
                  ) : (
                    <td colSpan="6">Chưa chạy</td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.map((r, i) => (
        <Inspect
          key={i}
          title={
            d.modes[r.mode] +
            " · " +
            (r.error || r.checks.filter(Boolean).length + "/3 đạt")
          }
          value={{
            patch: r.patch,
            checks: r.checks,
            reason: r.reason,
            ms: r.ms,
            usage: r.usage,
          }}
        />
      ))}
      <p className="small">
        Bỏ sót là số điều kiện kiểm thử không đạt. Lượt bị chặn trước khi sửa
        không có điểm này. Đầu vào ước tính từ JSON, token API lấy từ usage.
      </p>
    </>
  );
}
function App() {
  const [c, config] = useState(start),
    [d, data] = useState(),
    [step, go] = useState(0),
    [result, save] = useState(),
    [busy, setBusy] = useState(false),
    [error, fail] = useState("");
  const [fresh, ready] = useState(false);
  function set(p) {
    config((old) => ({ ...old, ...p }));
    save(null);
    ready(false);
  }
  useEffect(() => {
    let active = true;
    post("context", c)
      .then((v) => {
        if (active) {
          data(v);
          ready(true);
          fail("");
        }
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [c]);
  async function run() {
    setBusy(true);
    fail("");
    save(null);
    try {
      save(await post("run", c));
    } catch (e) {
      fail(e.message);
    } finally {
      setBusy(false);
    }
  }
  function move(i) {
    go(i);
    window.scrollTo(0, 0);
  }
  if (!d) return <p>{error || "Đang tải phòng thử nghiệm…"}</p>;
  const Page = [Budget, Selection, Compact, Run, Evaluate][step];
  return (
    <>
      <header>
        <div className="shell split">
          <div className="brand">
            <span>
              <Layers />
            </span>
            Context Lab
          </div>
          <div className="row">
            <select
              aria-label="Chế độ"
              disabled={busy}
              value={c.live ? "api" : "local"}
              onChange={(e) => set({ live: e.target.value === "api" })}
            >
              <option value="local">● Cục bộ</option>
              <option disabled={!d.ready} value="api">
                OpenAI · {d.ready ? d.model : "chưa có key"}
              </option>
            </select>
            <button
              disabled={busy}
              onClick={() => {
                set(start);
                move(0);
              }}
            >
              <RotateCcw />
              Đặt lại
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        <div className="intro">
          <div>
            <div className="eyebrow">
              CONTEXT MANAGEMENT &nbsp; / &nbsp; LOGIN API
            </div>
            <h1>Khi mã truy cập hết hạn</h1>
            <p>
              Sửa phản hồi đăng nhập mà vẫn giữ hợp đồng API và luồng đăng nhập
              hợp lệ.
            </p>
          </div>
          <div className="status">
            <Terminal />
            POST /login <b>500</b>
            <ArrowRight />
            <strong>401</strong>
          </div>
        </div>
        <nav>
          {steps.map((s, i) => (
            <button
              key={s}
              disabled={busy}
              onClick={() => move(i)}
              aria-current={step === i ? "step" : undefined}
            >
              <span>0{i + 1}</span>
              {s}
            </button>
          ))}
        </nav>
        {c.live && (
          <div className="note">
            Xếp hạng bằng embedding ở bước 2 và chạy ở bước 4–5 sẽ gửi dữ liệu
            mẫu tới API có tính phí. Ngân sách cần chứa cả chỉ dẫn và các lựa
            chọn bản sửa.
          </div>
        )}
        {error && <p className="alert">{error}</p>}
        <div className={"layout " + (step === 4 ? "wide" : "")}>
          <div className="card">
            <fieldset disabled={busy && step !== 4}>
              <Page
                key={step === 4 ? JSON.stringify(c) : step}
                {...{ c, d, set, result, run, busy, setBusy }}
              />
            </fieldset>
            <footer>
              <button
                disabled={step === 0 || busy}
                onClick={() => move(step - 1)}
              >
                <ArrowLeft />
                Quay lại
              </button>
              {step < 4 && (
                <button
                  disabled={busy || !fresh}
                  className="primary"
                  onClick={() => move(step + 1)}
                >
                  {steps[step + 1]}
                  <ArrowRight />
                </button>
              )}
            </footer>
          </div>
          {step !== 4 && <Sidebar {...{ c, d, result }} />}
        </div>
      </main>
    </>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
