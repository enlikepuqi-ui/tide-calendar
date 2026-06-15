import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";

/* ============================================================
   潮汐历 · 秘海潮汐 & 无限循环 年度大事记
   - 月历即时显示（放大版，多日事件横跨整周，超量自动折叠）
   - 社团 / 生活 双线分类
   - 每日工作记录（打样、拍照、上新…）
   - 月历 / 年度大事记 双视图
   - 导出年度小报（一张可分享的竖版海报）
   - 数据本地持久化 + 导入导出 JSON 备份
   ============================================================ */

const STORE_KEY = "mihaichaoxi:tide-calendar:v1";
const MAX_LANES = 3; // 月历里每周最多平铺几条事件，多的折叠

const CATS = {
  club: { label: "社团", color: "#0E7C7B", soft: "#DCEFEE" },
  life: { label: "生活", color: "#DD7A52", soft: "#F8E5DC" },
};
const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const MONTHS = ["1月","2月","3月","4月","5月","6月","7月","8月","9月","10月","11月","12月"];

const pad = (n) => String(n).padStart(2, "0");
const keyOf = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
const parseKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (dt, n) => { const x = new Date(dt); x.setDate(x.getDate() + n); return x; };
const colOf = (dt) => (dt.getDay() + 6) % 7;
const prettyRange = (s, e) => {
  if (s === e) { const d = parseKey(s); return `${d.getMonth() + 1}月${d.getDate()}日`; }
  const a = parseKey(s), b = parseKey(e);
  const days = Math.round((b - a) / 86400000) + 1;
  return `${a.getMonth() + 1}.${a.getDate()} – ${b.getMonth() + 1}.${b.getDate()} · ${days}天`;
};
const uid = () => Math.random().toString(36).slice(2, 9);

const SEED = {
  events: [
    { id: "s1", title: "日本旅游（例大祭出摊）", category: "life", start: "2025-05-03", end: "2025-05-13", note: "东京 · 富士宫 · 静冈 · 关西，11天" },
    { id: "s2", title: "琪露诺苹果发售", category: "club", start: "2025-01-21", end: "2025-01-21", note: "早期爆款" },
  ],
  logs: {},
};

async function loadData() {
  try { if (window.storage?.get) { const r = await window.storage.get(STORE_KEY); return r ? JSON.parse(r.value) : null; } } catch (e) {}
  try { const raw = window.localStorage.getItem(STORE_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}
async function saveData(data) {
  const val = JSON.stringify(data);
  try { if (window.storage?.set) { await window.storage.set(STORE_KEY, val); return; } } catch (e) {}
  try { window.localStorage.setItem(STORE_KEY, val); } catch (e) {}
}

const CSS = `
:root{
  --bg:#E9EFEF; --ink:#123330; --muted:#5E7472; --surface:#FFFFFF;
  --line:#D6E0DF; --line-soft:#E6ECEB;
  --club:#0E7C7B; --club-soft:#DCEFEE;
  --life:#DD7A52; --life-soft:#F8E5DC;
  --today:#46A9D6; --today-soft:#D9EFF8;
  --shadow:0 1px 2px rgba(18,51,48,.06), 0 8px 24px rgba(18,51,48,.06);
}
*{box-sizing:border-box}
.tc{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei","Noto Sans SC","Segoe UI",sans-serif;
  color:var(--ink); background:var(--bg); min-height:100vh; padding:18px; line-height:1.45;}
.tc button{font-family:inherit; cursor:pointer; border:none; background:none; color:inherit;}
.tc button:focus-visible{outline:2px solid var(--today); outline-offset:2px; border-radius:6px;}
.tc input,.tc textarea{font-family:inherit; color:var(--ink);}

.wrap{max-width:1180px; margin:0 auto;}
.head{display:flex; align-items:baseline; gap:12px; flex-wrap:wrap; margin-bottom:14px;}
.title{font-size:23px; font-weight:800; letter-spacing:.5px;}
.title .wave{color:var(--club);}
.sub{font-size:13px; color:var(--muted);}

.bar{display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:14px;}
.nav{display:flex; align-items:center; gap:2px; background:var(--surface); border:1px solid var(--line); border-radius:12px; padding:4px; box-shadow:var(--shadow);}
.nav .ym{min-width:120px; text-align:center; font-weight:700; font-size:15px; padding:0 6px;}
.iconbtn{width:30px; height:30px; border-radius:8px; display:grid; place-items:center; font-size:16px; color:var(--muted);}
.iconbtn:hover{background:var(--line-soft); color:var(--ink);}
.pill{padding:6px 12px; border-radius:10px; font-size:13px; font-weight:600; background:var(--surface); border:1px solid var(--line); box-shadow:var(--shadow); color:var(--muted);}
.pill:hover{color:var(--ink);}
.pill.accent{background:var(--club); color:#fff; border-color:var(--club);}
.pill.accent:hover{filter:brightness(1.06); color:#fff;}
.seg{display:flex; background:var(--surface); border:1px solid var(--line); border-radius:12px; padding:3px; box-shadow:var(--shadow);}
.seg button{padding:6px 12px; border-radius:9px; font-size:13px; font-weight:600; color:var(--muted);}
.seg button.on{background:var(--ink); color:#fff;}
.seg.cat button.on[data-c="club"]{background:var(--club);}
.seg.cat button.on[data-c="life"]{background:var(--life);}
.grow{flex:1}

.layout{display:grid; grid-template-columns:1fr 300px; gap:16px; align-items:start;}
@media(max-width:820px){ .layout{grid-template-columns:1fr;} }

.card{background:var(--surface); border:1px solid var(--line); border-radius:16px; box-shadow:var(--shadow); overflow:hidden;}

/* 月历（放大版） */
.cal-head{display:grid; grid-template-columns:repeat(7,1fr); border-bottom:1px solid var(--line);}
.cal-head span{padding:11px 0; text-align:center; font-size:12.5px; font-weight:700; color:var(--muted);}
.cal-head span.we{color:var(--life);}
.week{position:relative; border-bottom:1px solid var(--line-soft);}
.week:last-child{border-bottom:none;}
.daynums{display:grid; grid-template-columns:repeat(7,1fr);}
.daynum{position:relative; padding:9px 9px 2px; min-height:56px; text-align:right; border-left:1px solid var(--line-soft); cursor:pointer; user-select:none;}
.daynum:first-child{border-left:none;}
.daynum:hover{background:var(--line-soft);}
.daynum.out .n{color:#B7C4C2;}
.daynum.sel{background:var(--today-soft);}
.daynum .n{font-size:14px; font-weight:600;}
.daynum.today .n{background:var(--today); color:#fff; border-radius:50%; padding:1px 6px; display:inline-block; min-width:23px; text-align:center;}
.logdot{position:absolute; left:9px; top:11px; display:flex; align-items:center; gap:3px; font-size:10px; color:var(--life); font-weight:700;}
.logdot i{width:6px; height:6px; border-radius:50%; background:var(--life); display:inline-block;}
.lanes{position:relative; padding:1px 4px 6px;}
.evbar{position:absolute; height:20px; border-radius:6px; font-size:11.5px; font-weight:600; line-height:20px; padding:0 8px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; cursor:pointer; color:#fff;}
.evbar:hover{filter:brightness(1.07);}
.evbar.club{background:var(--club);} .evbar.life{background:var(--life);}
.evbar.cl{border-top-left-radius:0; border-bottom-left-radius:0;}
.evbar.cr{border-top-right-radius:0; border-bottom-right-radius:0;}
.evmore{position:absolute; right:4px; height:18px; line-height:18px; padding:0 8px; border-radius:5px; font-size:11px; font-weight:700; color:var(--muted); background:var(--line-soft); cursor:pointer;}
.evmore:hover{background:#d6e0df; color:var(--ink);}

/* 侧栏 */
.side{display:flex; flex-direction:column; gap:14px;}
.panel{padding:14px 15px;}
.panel h3{margin:0 0 2px; font-size:15px; font-weight:800;}
.panel .date-sub{font-size:12px; color:var(--muted); margin-bottom:12px;}
.sec-label{font-size:11px; font-weight:800; letter-spacing:1px; color:var(--muted); margin:14px 0 7px;}
.sec-label:first-of-type{margin-top:4px;}
.ev-item{display:flex; gap:8px; align-items:flex-start; padding:8px 9px; border-radius:10px; background:var(--line-soft); margin-bottom:6px; cursor:pointer;}
.ev-item:hover{background:#dde8e7;}
.ev-dot{width:8px; height:8px; border-radius:3px; margin-top:5px; flex:none;}
.ev-item .t{font-size:13px; font-weight:600;}
.ev-item .m{font-size:11px; color:var(--muted); margin-top:1px;}
.empty{font-size:12px; color:var(--muted); padding:6px 2px;}
.log-row{display:flex; gap:8px; align-items:flex-start; padding:6px 2px; border-bottom:1px dashed var(--line-soft);}
.log-row .lt{flex:1; font-size:13px;}
.log-row .x{color:#B7C4C2; font-size:14px; padding:0 4px;}
.log-row .x:hover{color:var(--life);}
.log-add{display:flex; gap:6px; margin-top:8px;}
.log-add input{flex:1; border:1px solid var(--line); border-radius:9px; padding:7px 9px; font-size:13px; background:#fff;}
.log-add input:focus{outline:none; border-color:var(--club);}
.addbtn{width:100%; margin-top:10px; padding:9px; border-radius:11px; border:1px dashed var(--club); color:var(--club); font-weight:700; font-size:13px; background:var(--club-soft);}
.addbtn:hover{background:#cfeae8;}
.btn-primary{background:var(--club); color:#fff; font-weight:700;}

.stats{display:grid; grid-template-columns:repeat(3,1fr); gap:1px; background:var(--line); border-radius:14px; overflow:hidden; border:1px solid var(--line);}
.stat{background:var(--surface); padding:12px 8px; text-align:center;}
.stat .v{font-size:20px; font-weight:800;}
.stat .k{font-size:11px; color:var(--muted); margin-top:2px;}
.stat .v.club{color:var(--club);} .stat .v.life{color:var(--life);}

.timeline{padding:8px 16px 18px;}
.tl-month{margin-top:14px;}
.tl-month .mh{font-size:12px; font-weight:800; color:var(--muted); letter-spacing:1px; padding:8px 0; border-bottom:1px solid var(--line-soft);}
.tl-item{display:flex; gap:12px; padding:10px 2px; border-bottom:1px solid var(--line-soft); cursor:pointer;}
.tl-item:hover{background:var(--line-soft);}
.tl-date{width:78px; flex:none; font-size:12px; color:var(--muted); font-weight:600; padding-top:2px;}
.tl-body{flex:1;}
.tl-body .t{font-size:14px; font-weight:600;}
.tl-body .n{font-size:12px; color:var(--muted); margin-top:1px;}
.tag{display:inline-block; font-size:10px; font-weight:700; padding:1px 7px; border-radius:6px; margin-left:8px; vertical-align:middle;}
.tag.club{background:var(--club-soft); color:var(--club);} .tag.life{background:var(--life-soft); color:var(--life);}

.modal-bg{position:fixed; inset:0; background:rgba(18,51,48,.34); display:grid; place-items:center; padding:18px; z-index:50;}
.modal{width:100%; max-width:400px; background:var(--surface); border-radius:18px; box-shadow:0 20px 60px rgba(0,0,0,.25); padding:20px;}
.modal h3{margin:0 0 16px; font-size:17px; font-weight:800;}
.field{margin-bottom:12px;}
.field label{display:block; font-size:12px; font-weight:700; color:var(--muted); margin-bottom:5px;}
.field input,.field textarea{width:100%; border:1px solid var(--line); border-radius:10px; padding:9px 11px; font-size:14px; background:#fff;}
.field input:focus,.field textarea:focus{outline:none; border-color:var(--club);}
.field textarea{resize:vertical; min-height:54px;}
.row2{display:flex; gap:10px;} .row2 .field{flex:1;}
.cat-pick{display:flex; gap:8px;}
.cat-pick button{flex:1; padding:9px; border-radius:10px; border:1.5px solid var(--line); font-weight:700; font-size:13px; color:var(--muted);}
.cat-pick button.on[data-c="club"]{border-color:var(--club); background:var(--club-soft); color:var(--club);}
.cat-pick button.on[data-c="life"]{border-color:var(--life); background:var(--life-soft); color:var(--life);}
.modal-actions{display:flex; gap:8px; margin-top:18px; align-items:center;}
.modal-actions .del{color:var(--life); font-weight:600; font-size:13px;}
.modal-actions .spacer{flex:1;}
.modal-actions button.ghost{padding:9px 16px; border-radius:10px; border:1px solid var(--line); color:var(--muted); font-weight:600;}
.modal-actions button.save{padding:9px 20px; border-radius:10px; background:var(--club); color:#fff; font-weight:700;}
`;

export default function TideCalendar() {
  const today = useMemo(() => new Date(), []);
  const todayKey = keyOf(today);

  const [data, setData] = useState({ events: [], logs: {} });
  const [ready, setReady] = useState(false);
  const firstLoad = useRef(true);

  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [view, setView] = useState("cal");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(todayKey);
  const [modal, setModal] = useState(null);
  const [logDraft, setLogDraft] = useState("");
  const fileRef = useRef(null);

  useEffect(() => { (async () => { const l = await loadData(); setData(l && l.events ? l : SEED); setReady(true); })(); }, []);
  useEffect(() => { if (!ready) return; if (firstLoad.current) { firstLoad.current = false; return; } saveData(data); }, [data, ready]);

  const filteredEvents = useMemo(() => data.events.filter((e) => filter === "all" || e.category === filter), [data.events, filter]);

  const weeks = useMemo(() => {
    const first = new Date(year, month - 1, 1);
    const start = addDays(first, -colOf(first));
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i);
      cells.push({ date: d, key: keyOf(d), inMonth: d.getMonth() === month - 1, isToday: keyOf(d) === todayKey });
    }
    const rows = [];
    for (let w = 0; w < 6; w++) rows.push(cells.slice(w * 7, w * 7 + 7));
    return rows;
  }, [year, month, todayKey]);

  const barsForWeek = useCallback((cells) => {
    const wsK = cells[0].key, weK = cells[6].key;
    const segs = [];
    for (const ev of filteredEvents) {
      if (ev.end < wsK || ev.start > weK) continue;
      const sK = ev.start < wsK ? wsK : ev.start;
      const eK = ev.end > weK ? weK : ev.end;
      segs.push({ ev, sc: cells.findIndex((c) => c.key === sK), ec: cells.findIndex((c) => c.key === eK), cl: ev.start < sK, cr: ev.end > eK });
    }
    segs.sort((a, b) => a.sc - b.sc || (b.ec - b.sc) - (a.ec - a.sc));
    const lanes = [];
    for (const s of segs) {
      let placed = false;
      for (let i = 0; i < lanes.length; i++) {
        if (lanes[i].every((o) => s.ec < o.sc || s.sc > o.ec)) { lanes[i].push(s); s.lane = i; placed = true; break; }
      }
      if (!placed) { s.lane = lanes.length; lanes.push([s]); }
    }
    const visible = segs.filter((s) => s.lane < MAX_LANES);
    const hidden = segs.length - visible.length;
    const rows = Math.min(lanes.length, MAX_LANES) + (hidden > 0 ? 1 : 0);
    return { visible, hidden, rows };
  }, [filteredEvents]);

  const saveEvent = (ev) => {
    let { start, end } = ev; if (!end) end = start; if (end < start) [start, end] = [end, start];
    const clean = { ...ev, start, end, title: ev.title.trim() };
    setData((d) => {
      const exists = d.events.some((e) => e.id === clean.id);
      return { ...d, events: exists ? d.events.map((e) => (e.id === clean.id ? clean : e)) : [...d.events, clean] };
    });
    setModal(null);
  };
  const deleteEvent = (id) => { setData((d) => ({ ...d, events: d.events.filter((e) => e.id !== id) })); setModal(null); };
  const addLog = (k, text) => {
    const t = text.trim(); if (!t) return;
    setData((d) => { const list = d.logs[k] ? [...d.logs[k]] : []; list.push({ id: uid(), text: t }); return { ...d, logs: { ...d.logs, [k]: list } }; });
    setLogDraft("");
  };
  const deleteLog = (k, id) => {
    setData((d) => { const list = (d.logs[k] || []).filter((l) => l.id !== id); const logs = { ...d.logs }; if (list.length) logs[k] = list; else delete logs[k]; return { ...d, logs }; });
  };
  const goToday = () => { setYear(today.getFullYear()); setMonth(today.getMonth() + 1); setSelected(todayKey); };
  const stepMonth = (dir) => { let m = month + dir, y = year; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } setMonth(m); setYear(y); };

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `潮汐历备份_${todayKey}.json`; a.click(); URL.revokeObjectURL(a.href);
  };
  const importJSON = (file) => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const inc = JSON.parse(r.result); if (!inc.events) throw new Error("bad");
        setData((d) => {
          const map = new Map(d.events.map((e) => [e.id, e])); for (const e of inc.events) map.set(e.id, e);
          const logs = { ...d.logs };
          for (const [k, list] of Object.entries(inc.logs || {})) {
            const seen = new Set((logs[k] || []).map((l) => l.text)); const merged = [...(logs[k] || [])];
            for (const l of list) if (!seen.has(l.text)) merged.push({ id: l.id || uid(), text: l.text });
            logs[k] = merged;
          }
          return { events: [...map.values()], logs };
        });
      } catch (e) { alert("导入失败：文件不是有效的潮汐历备份。"); }
    };
    r.readAsText(file);
  };

  const exportReport = () => generateReport(data, year);

  const selDate = parseKey(selected);
  const selEvents = data.events.filter((e) => e.start <= selected && e.end >= selected).filter((e) => filter === "all" || e.category === filter);
  const selLogs = data.logs[selected] || [];

  const stats = useMemo(() => {
    const p = `${year}-`;
    const ev = data.events.filter((e) => e.start.startsWith(p) || e.end.startsWith(p));
    const logDays = Object.keys(data.logs).filter((k) => k.startsWith(p)).length;
    return { total: ev.length, club: ev.filter((e) => e.category === "club").length, life: ev.filter((e) => e.category === "life").length, logDays };
  }, [data, year]);

  const timeline = useMemo(() => {
    const p = `${year}-`;
    const ev = filteredEvents.filter((e) => e.start.startsWith(p) || e.end.startsWith(p)).sort((a, b) => a.start.localeCompare(b.start));
    const byMonth = {}; ev.forEach((e) => { const m = Number(e.start.slice(5, 7)); (byMonth[m] ||= []).push(e); });
    return byMonth;
  }, [filteredEvents, year]);

  if (!ready) return <div className="tc"><style>{CSS}</style><div className="wrap" style={{ padding: 40, color: "var(--muted)" }}>正在打捞记录…</div></div>;

  return (
    <div className="tc">
      <style>{CSS}</style>
      <div className="wrap">
        <div className="head">
          <div className="title"><span className="wave">潮汐</span>历</div>
          <div className="sub">秘海潮汐 × 无限循环 · 社团与生活，一年的潮起潮落</div>
        </div>

        <div className="bar">
          <div className="nav">
            <button className="iconbtn" onClick={() => stepMonth(-1)} aria-label="上个月">‹</button>
            <div className="ym">{year}年 {MONTHS[month - 1]}</div>
            <button className="iconbtn" onClick={() => stepMonth(1)} aria-label="下个月">›</button>
          </div>
          <button className="pill" onClick={goToday}>今天</button>
          <div className="seg">
            <button className={view === "cal" ? "on" : ""} onClick={() => setView("cal")}>月历</button>
            <button className={view === "timeline" ? "on" : ""} onClick={() => setView("timeline")}>年度大事记</button>
          </div>
          <div className="seg cat">
            {["all", "club", "life"].map((c) => (
              <button key={c} data-c={c} className={filter === c ? "on" : ""} onClick={() => setFilter(c)}>{c === "all" ? "全部" : CATS[c].label}</button>
            ))}
          </div>
          <div className="grow" />
          <button className="pill accent" onClick={exportReport}>年度小报</button>
          <button className="pill" onClick={exportJSON}>导出</button>
          <button className="pill" onClick={() => fileRef.current?.click()}>导入</button>
          <input ref={fileRef} type="file" accept="application/json" style={{ display: "none" }}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) importJSON(f); e.target.value = ""; }} />
        </div>

        <div className="layout">
          <div className="card">
            {view === "cal" ? (
              <>
                <div className="cal-head">{WEEKDAYS.map((w, i) => (<span key={w} className={i >= 5 ? "we" : ""}>{w}</span>))}</div>
                {weeks.map((cells, wi) => {
                  const { visible, hidden, rows } = barsForWeek(cells);
                  return (
                    <div className="week" key={wi}>
                      <div className="daynums">
                        {cells.map((c) => {
                          const logs = data.logs[c.key];
                          return (
                            <div key={c.key}
                              className={["daynum", c.inMonth ? "" : "out", c.isToday ? "today" : "", c.key === selected ? "sel" : ""].join(" ")}
                              onClick={() => setSelected(c.key)}>
                              {logs && logs.length > 0 && (<span className="logdot"><i />{logs.length}</span>)}
                              <span className="n">{c.date.getDate()}</span>
                            </div>
                          );
                        })}
                      </div>
                      <div className="lanes" style={{ minHeight: rows ? rows * 24 + 4 : 8 }}>
                        {visible.map((s, i) => (
                          <div key={i}
                            className={["evbar", s.ev.category, s.cl ? "cl" : "", s.cr ? "cr" : ""].join(" ")}
                            style={{ left: `${(s.sc / 7) * 100}%`, width: `calc(${((s.ec - s.sc + 1) / 7) * 100}% - 5px)`, top: s.lane * 24 }}
                            onClick={(e) => { e.stopPropagation(); setModal({ mode: "edit", event: { ...s.ev } }); }}
                            title={s.ev.title}>{s.ev.title}</div>
                        ))}
                        {hidden > 0 && (
                          <div className="evmore" style={{ top: MAX_LANES * 24 }} onClick={() => setView("timeline")}>＋{hidden} 个</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </>
            ) : (
              <div className="timeline">
                {Object.keys(timeline).length === 0 ? (
                  <div className="empty" style={{ padding: "24px 2px" }}>{year} 年还没有大事件。切到月历点一下日期就能添加。</div>
                ) : (
                  Object.entries(timeline).map(([m, evs]) => (
                    <div className="tl-month" key={m}>
                      <div className="mh">{m} 月</div>
                      {evs.map((e) => (
                        <div className="tl-item" key={e.id} onClick={() => setModal({ mode: "edit", event: { ...e } })}>
                          <div className="tl-date">{prettyRange(e.start, e.end)}</div>
                          <div className="tl-body">
                            <div className="t">{e.title}<span className={`tag ${e.category}`}>{CATS[e.category].label}</span></div>
                            {e.note && <div className="n">{e.note}</div>}
                          </div>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="side">
            <div className="card panel">
              <h3>{selDate.getMonth() + 1}月{selDate.getDate()}日 · 周{WEEKDAYS[colOf(selDate)]}</h3>
              <div className="date-sub">{selected === todayKey ? "就是今天" : selected}</div>

              <div className="sec-label">大事件</div>
              {selEvents.length === 0 ? (<div className="empty">这天还没有事件。</div>) : (
                selEvents.map((e) => (
                  <div className="ev-item" key={e.id} onClick={() => setModal({ mode: "edit", event: { ...e } })}>
                    <span className="ev-dot" style={{ background: CATS[e.category].color }} />
                    <div>
                      <div className="t">{e.title}</div>
                      <div className="m">{CATS[e.category].label} · {prettyRange(e.start, e.end)}{e.note ? ` · ${e.note}` : ""}</div>
                    </div>
                  </div>
                ))
              )}
              <button className="addbtn" onClick={() => setModal({ mode: "add", event: { id: uid(), title: "", category: "club", start: selected, end: selected, note: "" } })}>+ 添加事件</button>

              <div className="sec-label">当日工作记录</div>
              {selLogs.length === 0 ? (<div className="empty">还没记录。打样、拍照、上新…随手记一笔。</div>) : (
                selLogs.map((l) => (
                  <div className="log-row" key={l.id}>
                    <span style={{ color: "var(--life)", fontWeight: 700 }}>·</span>
                    <span className="lt">{l.text}</span>
                    <button className="x" onClick={() => deleteLog(selected, l.id)} aria-label="删除">×</button>
                  </div>
                ))
              )}
              <div className="log-add">
                <input value={logDraft} placeholder="例：大妖精苹果打样成功"
                  onChange={(e) => setLogDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") addLog(selected, logDraft); }} />
                <button className="pill btn-primary" onClick={() => addLog(selected, logDraft)}>记一笔</button>
              </div>
            </div>

            <div className="stats">
              <div className="stat"><div className="v">{stats.total}</div><div className="k">{year}年大事件</div></div>
              <div className="stat"><div className="v club">{stats.club}</div><div className="k">社团</div></div>
              <div className="stat"><div className="v life">{stats.life}</div><div className="k">生活</div></div>
            </div>
            <div className="stats" style={{ gridTemplateColumns: "1fr" }}>
              <div className="stat"><div className="v">{stats.logDays}</div><div className="k">{year}年有工作记录的天数</div></div>
            </div>
          </div>
        </div>
      </div>

      {modal && (<EventModal modal={modal} onClose={() => setModal(null)} onSave={saveEvent} onDelete={deleteEvent} />)}
    </div>
  );
}

function EventModal({ modal, onClose, onSave, onDelete }) {
  const [ev, setEv] = useState(modal.event);
  const set = (k, v) => setEv((e) => ({ ...e, [k]: v }));
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{modal.mode === "add" ? "添加事件" : "编辑事件"}</h3>
        <div className="field"><label>事件名称</label>
          <input value={ev.title} autoFocus placeholder="例：琪露诺苹果发售 / 去日本旅游" onChange={(e) => set("title", e.target.value)} /></div>
        <div className="field"><label>归类</label>
          <div className="cat-pick">{["club", "life"].map((c) => (
            <button key={c} data-c={c} className={ev.category === c ? "on" : ""} onClick={() => set("category", c)}>{CATS[c].label}</button>
          ))}</div></div>
        <div className="row2">
          <div className="field"><label>开始</label><input type="date" value={ev.start} onChange={(e) => set("start", e.target.value)} /></div>
          <div className="field"><label>结束（单日可留空）</label><input type="date" value={ev.end} onChange={(e) => set("end", e.target.value)} /></div>
        </div>
        <div className="field"><label>备注（可选）</label>
          <textarea value={ev.note} placeholder="地点、规格、复盘…" onChange={(e) => set("note", e.target.value)} /></div>
        <div className="modal-actions">
          {modal.mode === "edit" && <button className="del" onClick={() => onDelete(ev.id)}>删除</button>}
          <div className="spacer" />
          <button className="ghost" onClick={onClose}>取消</button>
          <button className="save" onClick={() => ev.title.trim() && onSave(ev)}>保存</button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   年度小报：用 canvas 画一张竖版海报并下载 PNG
   ============================================================ */
function generateReport(data, year) {
  try {
    const C = { ink: "#123330", muted: "#5E7472", bg: "#F4F7F6", line: "#E2EAE9",
      club: "#0E7C7B", clubSoft: "#DCEFEE", life: "#DD7A52", lifeSoft: "#F8E5DC", white: "#FFFFFF" };
    const FONT = (w, s) => `${w} ${s}px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif`;
    const W = 840, PADX = 56;
    const p = `${year}-`;
    const evs = data.events.filter((e) => e.start.startsWith(p) || e.end.startsWith(p)).sort((a, b) => a.start.localeCompare(b.start));
    const evByMonth = {}; evs.forEach((e) => { const m = Number(e.start.slice(5, 7)); (evByMonth[m] ||= []).push(e); });
    const logEntries = Object.entries(data.logs).filter(([k]) => k.startsWith(p)).sort((a, b) => a[0].localeCompare(b[0]));
    const logCount = logEntries.reduce((s, [, l]) => s + l.length, 0);
    const logByMonth = {}; logEntries.forEach(([k, list]) => { const m = Number(k.slice(5, 7)); (logByMonth[m] ||= []).push(...list.map((l) => ({ day: Number(k.slice(8, 10)), text: l.text }))); });
    const clubN = evs.filter((e) => e.category === "club").length, lifeN = evs.filter((e) => e.category === "life").length;

    const meas = document.createElement("canvas").getContext("2d");
    const wrap = (text, font, maxW) => {
      meas.font = font; const lines = []; let line = "";
      for (const ch of String(text)) { if (meas.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; } else line += ch; }
      if (line) lines.push(line); return lines;
    };

    // 组装绘制块（先算高度）
    const blocks = []; const contentW = W - PADX * 2;
    blocks.push({ h: 250, kind: "header" });
    blocks.push({ h: 96, kind: "stats" });
    blocks.push({ h: 30, kind: "sectionTitle", text: "年度大事记" });
    if (evs.length === 0) blocks.push({ h: 40, kind: "empty", text: "这一年还没有记录大事件。" });
    for (const m of Object.keys(evByMonth).map(Number).sort((a, b) => a - b)) {
      blocks.push({ h: 40, kind: "monthHead", text: `${m} 月` });
      for (const e of evByMonth[m]) {
        const lines = wrap(e.title, FONT(600, 17), contentW - 130);
        blocks.push({ h: 14 + lines.length * 24 + (e.note ? 20 : 0), kind: "event", e, lines });
      }
    }
    blocks.push({ h: 36, kind: "sectionTitle", text: `工作日志 · 全年 ${logCount} 笔` });
    if (logCount === 0) blocks.push({ h: 40, kind: "empty", text: "这一年还没有工作记录。" });
    for (const m of Object.keys(logByMonth).map(Number).sort((a, b) => a - b)) {
      blocks.push({ h: 34, kind: "logMonthHead", text: `${m} 月 · ${logByMonth[m].length} 笔` });
      for (const it of logByMonth[m]) {
        const lines = wrap(it.text, FONT(400, 14), contentW - 60);
        blocks.push({ h: 8 + lines.length * 22, kind: "log", it, lines });
      }
    }
    blocks.push({ h: 70, kind: "footer" });

    const totalH = blocks.reduce((s, b) => s + b.h, 0);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cv = document.createElement("canvas");
    cv.width = W * dpr; cv.height = totalH * dpr;
    const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr);
    ctx.textBaseline = "alphabetic";

    // 背景
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, totalH);

    let y = 0;
    for (const b of blocks) {
      if (b.kind === "header") {
        // 潮汐青色 header 带
        ctx.fillStyle = C.club; ctx.fillRect(0, 0, W, b.h);
        ctx.fillStyle = "rgba(255,255,255,0.10)";
        for (let i = 0; i < 3; i++) {
          ctx.beginPath(); const yy = b.h - 60 + i * 22;
          ctx.moveTo(0, yy);
          for (let x = 0; x <= W; x += 60) ctx.quadraticCurveTo(x + 15, yy - 12, x + 30, yy), ctx.quadraticCurveTo(x + 45, yy + 12, x + 60, yy);
          ctx.lineTo(W, b.h); ctx.lineTo(0, b.h); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.font = FONT(700, 14);
        ctx.fillText("秘海潮汐 × 无限循环  MIHAI CHAOXI", PADX, 60);
        ctx.fillStyle = C.white; ctx.font = FONT(800, 92);
        const yearW = ctx.measureText(String(year)).width;
        ctx.fillText(String(year), PADX, 152);
        ctx.font = FONT(700, 30); ctx.fillText("年度大事记", PADX + yearW + 18, 152);
        ctx.font = FONT(500, 15); ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.fillText("社团与生活，一年的潮起潮落", PADX, 188);
      } else if (b.kind === "stats") {
        const items = [[evs.length, "大事件"], [clubN, "社团"], [lifeN, "生活"], [logCount, "工作记录"]];
        const gap = 12, bw = (contentW - gap * 3) / 4, by = y + 12, bh = b.h - 24;
        items.forEach((it, i) => {
          const bx = PADX + i * (bw + gap);
          ctx.fillStyle = C.white; roundRect(ctx, bx, by, bw, bh, 12); ctx.fill();
          ctx.fillStyle = i === 1 ? C.club : i === 2 ? C.life : C.ink; ctx.font = FONT(800, 30); ctx.textAlign = "center";
          ctx.fillText(String(it[0]), bx + bw / 2, by + 38);
          ctx.fillStyle = C.muted; ctx.font = FONT(600, 12); ctx.fillText(it[1], bx + bw / 2, by + 58);
          ctx.textAlign = "left";
        });
      } else if (b.kind === "sectionTitle") {
        ctx.fillStyle = C.ink; ctx.font = FONT(800, 18); ctx.fillText(b.text, PADX, y + 24);
        ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(PADX, y + b.h - 2); ctx.lineTo(W - PADX, y + b.h - 2); ctx.stroke();
      } else if (b.kind === "monthHead") {
        ctx.fillStyle = C.club; ctx.beginPath(); ctx.arc(PADX + 4, y + 22, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = C.muted; ctx.font = FONT(800, 13); ctx.fillText(b.text, PADX + 18, y + 27);
      } else if (b.kind === "event") {
        const cx = PADX + 6, cy = y + 8;
        ctx.fillStyle = b.e.category === "club" ? C.club : C.life; roundRect(ctx, cx, cy, 4, b.lines.length * 24 + 2, 2); ctx.fill();
        ctx.fillStyle = C.muted; ctx.font = FONT(600, 13);
        ctx.fillText(prettyRange(b.e.start, b.e.end), W - PADX - 118, y + 24);
        ctx.fillStyle = C.ink; ctx.font = FONT(600, 17);
        b.lines.forEach((ln, i) => ctx.fillText(ln, PADX + 22, y + 24 + i * 24));
        if (b.e.note) { ctx.fillStyle = C.muted; ctx.font = FONT(400, 13); ctx.fillText(b.e.note, PADX + 22, y + 24 + b.lines.length * 24); }
      } else if (b.kind === "logMonthHead") {
        ctx.fillStyle = C.life; ctx.font = FONT(800, 12); ctx.fillText(b.text, PADX, y + 24);
      } else if (b.kind === "log") {
        ctx.fillStyle = C.muted; ctx.font = FONT(700, 12); ctx.fillText(`${b.it.day}日`, PADX, y + 19);
        ctx.fillStyle = C.ink; ctx.font = FONT(400, 14);
        b.lines.forEach((ln, i) => ctx.fillText(ln, PADX + 40, y + 19 + i * 22));
      } else if (b.kind === "empty") {
        ctx.fillStyle = C.muted; ctx.font = FONT(400, 14); ctx.fillText(b.text, PADX, y + 24);
      } else if (b.kind === "footer") {
        ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(PADX, y + 18); ctx.lineTo(W - PADX, y + 18); ctx.stroke();
        ctx.fillStyle = C.muted; ctx.font = FONT(500, 12);
        ctx.fillText(`潮汐历 · 导出于 ${keyOf(new Date())}`, PADX, y + 44);
      }
      y += b.h;
    }

    cv.toBlob((blob) => {
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
      a.download = `${year}_潮汐年度小报.png`; a.click(); URL.revokeObjectURL(a.href);
    }, "image/png");
  } catch (err) { alert("生成小报失败了，再试一次试试。"); }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
