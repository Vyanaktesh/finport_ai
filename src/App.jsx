import { useState, useEffect, useCallback } from "react";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";

// ─── API BASE URL ─────────────────────────────────────────────────────────────
const API = "http://localhost:5000/api";

// ─── ASSET CLASS COLORS ───────────────────────────────────────────────────────
const CLASS_COLORS = {
  "Equity":       "#e8c547",
  "ETF":          "#5b8af0",
  "Fixed Income": "#6ee7b7",
  "Crypto":       "#f97316",
  "Commodity":    "#a78bfa",
  "Real Estate":  "#f472b6",
  "Money Market": "#34d399",
  "Alternative":  "#fb7185",
  "Options":      "#a3e635",
  "Mutual Fund":  "#38bdf8",
};

// ─── HELPERS ──────────────────────────────────────────────────────────────────
const fmt    = (n) => n == null ? "$0" : n >= 1e6 ? `$${(n/1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n/1e3).toFixed(1)}K` : `$${Number(n).toFixed(2)}`;
const fmtNum = (n) => n != null ? Number(n).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}) : "0.00";
const riskColor = { Conservative:"#6ee7b7", Moderate:"#e8c547", Aggressive:"#f97316" };
const sevColor  = { Low:"#6ee7b7", Medium:"#e8c547", High:"#f97316", Critical:"#ef4444" };
const typeColor = { Buy:"#6ee7b7", Sell:"#f97316", Deposit:"#5b8af0", Withdrawal:"#ef4444", Dividend:"#e8c547", Fee:"#9ca3af", Dep:"#5b8af0", Div:"#e8c547" };

// ─── CUSTOM HOOK: useFetch ────────────────────────────────────────────────────
function useFetch(url) {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(null);

  const load = useCallback(() => {
    if (!url) return;
    setLoading(true);
    setError(null);
    fetch(url)
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(d => { setData(d); setLoading(false); })
      .catch(e => { setError(e.message); setLoading(false); });
  }, [url]);

  useEffect(() => { load(); }, [load]);
  return { data, loading, error, reload: load };
}

// ─── UI PRIMITIVES ────────────────────────────────────────────────────────────
function Badge({ label, color }) {
  return (
    <span style={{
      background:`${color}22`, color, border:`1px solid ${color}44`,
      borderRadius:4, padding:"2px 8px", fontSize:11, fontWeight:600,
      letterSpacing:"0.04em", whiteSpace:"nowrap", display:"inline-block",
    }}>{label}</span>
  );
}

function KpiCard({ label, value, sub, accent }) {
  return (
    <div style={{
      background:"#111318", border:"1px solid #1f232e", borderRadius:12,
      padding:"20px 24px", display:"flex", flexDirection:"column", gap:6,
      borderTop:`3px solid ${accent}`,
    }}>
      <div style={{ fontSize:11, color:"#6b7280", letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:"monospace" }}>{label}</div>
      <div style={{ fontSize:28, fontWeight:700, color:"#f0f0f0", lineHeight:1 }}>{value}</div>
      {sub && <div style={{ fontSize:12, color:"#9ca3af" }}>{sub}</div>}
    </div>
  );
}

function SectionTitle({ title, sub }) {
  return (
    <div style={{ marginBottom:16 }}>
      <h2 style={{ margin:0, fontSize:16, fontWeight:700, color:"#f0f0f0" }}>{title}</h2>
      {sub && <p style={{ margin:"4px 0 0", fontSize:12, color:"#6b7280" }}>{sub}</p>}
    </div>
  );
}

function Card({ children, style }) {
  return (
    <div style={{ background:"#111318", border:"1px solid #1f232e", borderRadius:12, padding:24, ...style }}>
      {children}
    </div>
  );
}

function TH({ children }) {
  return (
    <th style={{ padding:"12px 14px", textAlign:"left", fontSize:11, color:"#6b7280",
                 letterSpacing:"0.08em", textTransform:"uppercase", fontFamily:"monospace", whiteSpace:"nowrap" }}>
      {children}
    </th>
  );
}

function Spinner() {
  return (
    <div style={{ display:"flex", alignItems:"center", justifyContent:"center", padding:60, color:"#6b7280", fontSize:13 }}>
      <div style={{ width:20, height:20, border:"2px solid #1f232e", borderTop:"2px solid #e8c547",
                    borderRadius:"50%", animation:"spin 0.8s linear infinite", marginRight:10 }} />
      Loading from database...
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

function ErrMsg({ msg }) {
  return (
    <div style={{ padding:24, color:"#ef4444", fontSize:13, background:"#ef444411",
                  border:"1px solid #ef444433", borderRadius:8 }}>
      ❌ Error: {msg} — Is the server running? (<code>npm run server</code>)
    </div>
  );
}

// ─── DASHBOARD VIEW ───────────────────────────────────────────────────────────
function DashboardView() {
  const { data: kpis,     loading: l1, error: e1 } = useFetch(`${API}/dashboard/kpis`);
  const { data: trend,    loading: l2, error: e2 } = useFetch(`${API}/dashboard/aum-trend`);
  const { data: alloc,    loading: l3, error: e3 } = useFetch(`${API}/dashboard/allocation`);
  const { data: advisors, loading: l4, error: e4 } = useFetch(`${API}/dashboard/advisors`);
  const { data: alerts,   loading: l5, error: e5 } = useFetch(`${API}/alerts`);

  const activeAlerts = alerts ? alerts.filter(a => !a.resolved) : [];

  // Add colors to allocation data
  const allocWithColors = alloc ? alloc.map(d => ({
    ...d,
    color: CLASS_COLORS[d.name] || "#9ca3af",
  })) : [];

  // Format trend data for chart
  const trendFormatted = trend ? trend.map(d => ({
    month: d.month?.slice(0,3) || d.month,
    aum:   parseFloat((d.aum / 1000).toFixed(2)), // convert to $K for display
  })) : [];

  if (e1 || e2 || e3 || e4 || e5) return <ErrMsg msg={e1||e2||e3||e4||e5} />;

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:24 }}>

      {/* KPI Row */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:16 }}>
        {l1 ? <Spinner /> : <>
          <KpiCard label="Total AUM"      value={fmt(kpis?.totalAUM)}   sub={`${kpis?.activeAlerts} active alerts`} accent="#e8c547" />
          <KpiCard label="Unrealized P&L" value={fmt(kpis?.totalPnl)}   sub="Across all portfolios"                accent="#6ee7b7" />
          <KpiCard label="Active Alerts"  value={kpis?.activeAlerts}    sub={`${kpis?.criticalAlerts} critical`}   accent="#f97316" />
          <KpiCard label="Avg Return"     value={`${kpis?.avgReturn}%`} sub="Weighted average"                     accent="#5b8af0" />
        </>}
      </div>

      {/* AUM Trend + Allocation */}
      <div style={{ display:"grid", gridTemplateColumns:"2fr 1fr", gap:16 }}>
        <Card>
          <SectionTitle title="AUM Growth" sub="Transaction volume over time · $K" />
          {l2 ? <Spinner /> : (
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={trendFormatted}>
                <defs>
                  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#e8c547" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#e8c547" stopOpacity={0}   />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f232e" />
                <XAxis dataKey="month" tick={{fill:"#6b7280",fontSize:11}} axisLine={false} tickLine={false} />
                <YAxis tick={{fill:"#6b7280",fontSize:11}} axisLine={false} tickLine={false} tickFormatter={v=>`$${v}K`} />
                <Tooltip contentStyle={{background:"#0d0f14",border:"1px solid #1f232e",borderRadius:8,color:"#f0f0f0",fontSize:12}}
                         formatter={v=>[`$${v}K`,"Volume"]} />
                <Area type="monotone" dataKey="aum" stroke="#e8c547" strokeWidth={2} fill="url(#g1)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card>
          <SectionTitle title="Asset Allocation" sub="By class" />
          {l3 ? <Spinner /> : (
            <>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={allocWithColors} cx="50%" cy="50%" innerRadius={50} outerRadius={75} dataKey="value" paddingAngle={3}>
                    {allocWithColors.map((d,i) => <Cell key={i} fill={d.color} />)}
                  </Pie>
                  <Tooltip contentStyle={{background:"#0d0f14",border:"1px solid #1f232e",borderRadius:8,color:"#f0f0f0",fontSize:12}}
                           formatter={v=>[`$${Number(v).toLocaleString()}`]} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ display:"flex", flexWrap:"wrap", gap:"6px 12px" }}>
                {allocWithColors.map(d => (
                  <div key={d.name} style={{ display:"flex", alignItems:"center", gap:5, fontSize:11, color:"#9ca3af" }}>
                    <div style={{ width:8, height:8, borderRadius:2, background:d.color }} />
                    {d.name} {d.pct}%
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Advisor AUM + Alerts */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16 }}>
        <Card>
          <SectionTitle title="Advisor AUM" sub="$K under management (live from DB)" />
          {l4 ? <Spinner /> : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={advisors} layout="vertical" barSize={11}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f232e" horizontal={false} />
                <XAxis type="number" tick={{fill:"#6b7280",fontSize:10}} axisLine={false} tickLine={false} tickFormatter={v=>`$${v}K`} />
                <YAxis type="category" dataKey="name" tick={{fill:"#9ca3af",fontSize:10}} axisLine={false} tickLine={false} width={105} />
                <Tooltip contentStyle={{background:"#0d0f14",border:"1px solid #1f232e",borderRadius:8,color:"#f0f0f0",fontSize:12}}
                         formatter={v=>[`$${v}K`,"AUM"]} />
                <Bar dataKey="aum" fill="#5b8af0" radius={[0,4,4,0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card>
          <SectionTitle title="Active Alerts" sub="Unresolved — live from DB" />
          {l5 ? <Spinner /> : (
            <div style={{ display:"flex", flexDirection:"column", gap:10, maxHeight:220, overflowY:"auto" }}>
              {activeAlerts.slice(0,6).map(a => (
                <div key={a.id} style={{ display:"flex", gap:10, alignItems:"flex-start", paddingBottom:10, borderBottom:"1px solid #1f232e" }}>
                  <div style={{ width:6, height:6, borderRadius:"50%", background:sevColor[a.severity], marginTop:5, flexShrink:0 }} />
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:8 }}>
                      <span style={{ fontSize:12, fontWeight:600, color:"#f0f0f0" }}>{a.type}</span>
                      <Badge label={a.severity} color={sevColor[a.severity]} />
                    </div>
                    <div style={{ fontSize:11, color:"#6b7280", marginTop:2 }}>{a.client} - {a.time}</div>
                    <div style={{ fontSize:11, color:"#9ca3af", marginTop:2, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{a.msg}</div>
                  </div>
                </div>
              ))}
              {activeAlerts.length === 0 && (
                <div style={{ color:"#6b7280", textAlign:"center", padding:30 }}>No active alerts</div>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

// ─── CLIENTS VIEW ─────────────────────────────────────────────────────────────
function ClientsView({ onSelect }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // Debounce search so we don't hit API on every keystroke
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  const params = new URLSearchParams();
  if (filter !== "All") params.set("risk", filter);
  if (debouncedSearch)  params.set("search", debouncedSearch);

  const { data: clients, loading, error } = useFetch(`${API}/clients?${params}`);

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
      <div style={{ display:"flex", gap:12, alignItems:"center" }}>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search clients or advisors..."
          style={{ flex:1, background:"#111318", border:"1px solid #1f232e", borderRadius:8,
                   padding:"8px 14px", color:"#f0f0f0", fontSize:13, outline:"none", fontFamily:"inherit" }} />
        {["All","Conservative","Moderate","Aggressive"].map(r => (
          <button key={r} onClick={()=>setFilter(r)} style={{
            background: filter===r ? "#e8c547" : "#111318",
            color:      filter===r ? "#0d0f14"  : "#9ca3af",
            border:"1px solid #1f232e", borderRadius:6, padding:"6px 14px",
            cursor:"pointer", fontSize:12, fontWeight:600, fontFamily:"inherit",
          }}>{r}</button>
        ))}
      </div>

      {error   && <ErrMsg msg={error} />}
      {loading && <Spinner />}
      {!loading && !error && (
        <Card style={{ padding:0, overflow:"hidden" }}>
          <table style={{ width:"100%", borderCollapse:"collapse" }}>
            <thead>
              <tr style={{ borderBottom:"1px solid #1f232e" }}>
                <TH>Client</TH><TH>Advisor</TH><TH>Risk</TH><TH>Accounts</TH><TH>AUM</TH><TH>P&L</TH><TH>KYC</TH><TH></TH>
              </tr>
            </thead>
            <tbody>
              {(clients||[]).map((c,i) => (
                <tr key={c.id} style={{ borderBottom:"1px solid #1a1d27", background:i%2===0?"transparent":"#0d0f1422" }}>
                  <td style={{ padding:"12px 14px", fontWeight:600, color:"#f0f0f0", fontSize:13 }}>{c.name}</td>
                  <td style={{ padding:"12px 14px", color:"#9ca3af", fontSize:12 }}>{c.advisor}</td>
                  <td style={{ padding:"12px 14px" }}><Badge label={c.risk} color={riskColor[c.risk]} /></td>
                  <td style={{ padding:"12px 14px", color:"#9ca3af", fontSize:13, textAlign:"center" }}>{c.accounts}</td>
                  <td style={{ padding:"12px 14px", color:"#f0f0f0", fontSize:13, fontFamily:"monospace" }}>{fmt(c.aum)}</td>
                  <td style={{ padding:"12px 14px", fontFamily:"monospace", fontSize:13, color:c.pnl>=0?"#6ee7b7":"#ef4444" }}>
                    {c.pnl>=0?"+":""}{fmt(c.pnl)}
                  </td>
                  <td style={{ padding:"12px 14px" }}><Badge label={c.kyc?"Verified":"Pending"} color={c.kyc?"#6ee7b7":"#f97316"} /></td>
                  <td style={{ padding:"12px 14px" }}>
                    <button onClick={()=>onSelect(c)} style={{
                      background:"transparent", border:"1px solid #1f232e", color:"#9ca3af",
                      borderRadius:6, padding:"4px 10px", cursor:"pointer", fontSize:11, fontFamily:"inherit",
                    }}>View</button>
                  </td>
                </tr>
              ))}
              {(clients||[]).length === 0 && (
                <tr><td colSpan={8} style={{ padding:40, textAlign:"center", color:"#6b7280" }}>No clients found</td></tr>
              )}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

// ─── CLIENT DETAIL ────────────────────────────────────────────────────────────
function ClientDetailView({ client, onBack }) {
  const { data: detail,   loading: l1, error: e1 } = useFetch(`${API}/clients/${client.id}`);
  const { data: holdings, loading: l2, error: e2 } = useFetch(`${API}/clients/${client.id}/holdings`);

  const totalMV  = holdings ? holdings.reduce((s,h) => s + Number(h.market_value), 0) : 0;
  const totalPnl = holdings ? holdings.reduce((s,h) => s + Number(h.pnl), 0) : 0;
  const info     = detail || client;

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
      <button onClick={onBack} style={{ background:"transparent", border:"none", color:"#6b7280",
        cursor:"pointer", fontSize:13, textAlign:"left", padding:0, fontFamily:"inherit" }}>
        ← Back to Clients
      </button>

      <div style={{ display:"flex", gap:16, alignItems:"flex-start" }}>
        <div style={{ width:56, height:56, borderRadius:12, background:"#e8c54722", display:"flex",
                      alignItems:"center", justifyContent:"center", fontSize:20, fontWeight:700, color:"#e8c547", flexShrink:0 }}>
          {info.name?.split(" ").map(n=>n[0]).join("")}
        </div>
        <div>
          <h2 style={{ margin:0, fontSize:22, fontWeight:700, color:"#f0f0f0" }}>{info.name}</h2>
          <div style={{ fontSize:13, color:"#6b7280", marginTop:4 }}>
            Advisor: {info.advisor} {info.specialty ? `· ${info.specialty}` : ""}
          </div>
          {info.email && <div style={{ fontSize:12, color:"#6b7280", marginTop:2 }}>{info.email} {info.phone ? `· ${info.phone}` : ""}</div>}
          <div style={{ display:"flex", gap:8, marginTop:8 }}>
            <Badge label={info.risk} color={riskColor[info.risk]} />
            <Badge label={info.kyc?"KYC Verified":"KYC Pending"} color={info.kyc?"#6ee7b7":"#f97316"} />
            {info.country && <Badge label={info.country} color="#5b8af0" />}
          </div>
        </div>
      </div>

      {(e1||e2) && <ErrMsg msg={e1||e2} />}

      <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:16 }}>
        <KpiCard label="Total AUM"      value={fmt(info.aum)}   accent="#e8c547" />
        <KpiCard label="Unrealized P&L" value={fmt(totalPnl)}   sub={info.aum ? `${(totalPnl/info.aum*100).toFixed(1)}% return` : ""} accent="#6ee7b7" />
        <KpiCard label="Risk Profile"   value={info.risk}       accent={riskColor[info.risk]} />
      </div>

      <Card>
        <SectionTitle title="Portfolio Holdings" sub="Live positions from database" />
        {l2 ? <Spinner /> : (
          <table style={{ width:"100%", borderCollapse:"collapse" }}>
            <thead>
              <tr style={{ borderBottom:"1px solid #1f232e" }}>
                <TH>Ticker</TH><TH>Name</TH><TH>Class</TH><TH>Qty</TH><TH>Cost</TH><TH>Price</TH><TH>Mkt Value</TH><TH>P&L</TH><TH>Return</TH>
              </tr>
            </thead>
            <tbody>
              {(holdings||[]).map((h,i) => {
                const col = CLASS_COLORS[h.cls] || "#9ca3af";
                return (
                  <tr key={h.ticker+i} style={{ borderBottom:"1px solid #1a1d27" }}>
                    <td style={{ padding:"10px 12px", color:"#e8c547", fontWeight:700, fontFamily:"monospace" }}>{h.ticker}</td>
                    <td style={{ padding:"10px 12px", color:"#f0f0f0", fontSize:12 }}>{h.name}</td>
                    <td style={{ padding:"10px 12px" }}><Badge label={h.cls} color={col} /></td>
                    <td style={{ padding:"10px 12px", color:"#9ca3af", fontFamily:"monospace", fontSize:12 }}>{h.qty}</td>
                    <td style={{ padding:"10px 12px", color:"#9ca3af", fontFamily:"monospace", fontSize:12 }}>${fmtNum(h.cost)}</td>
                    <td style={{ padding:"10px 12px", color:"#f0f0f0", fontFamily:"monospace", fontSize:12 }}>${fmtNum(h.price)}</td>
                    <td style={{ padding:"10px 12px", color:"#f0f0f0", fontFamily:"monospace", fontSize:12, fontWeight:600 }}>{fmt(h.market_value)}</td>
                    <td style={{ padding:"10px 12px", fontFamily:"monospace", fontSize:12, fontWeight:700, color:h.pnl>=0?"#6ee7b7":"#ef4444" }}>
                      {h.pnl>=0?"+":""}{fmt(Math.abs(h.pnl))}
                    </td>
                    <td style={{ padding:"10px 12px", fontFamily:"monospace", fontSize:12, fontWeight:700, color:h.pnl_pct>=0?"#6ee7b7":"#ef4444" }}>
                      {h.pnl_pct>=0?"+":""}{Number(h.pnl_pct).toFixed(2)}%
                    </td>
                  </tr>
                );
              })}
              {(holdings||[]).length === 0 && (
                <tr><td colSpan={9} style={{ padding:30, textAlign:"center", color:"#6b7280" }}>No holdings found</td></tr>
              )}
            </tbody>
          </table>
        )}
        <div style={{ marginTop:12, paddingTop:12, borderTop:"1px solid #1f232e", textAlign:"right", fontSize:13, color:"#6b7280" }}>
          Total Market Value: <span style={{ color:"#e8c547", fontWeight:700, marginLeft:6 }}>{fmt(totalMV)}</span>
        </div>
      </Card>
    </div>
  );
}

// ─── HOLDINGS VIEW ────────────────────────────────────────────────────────────
function HoldingsView() {
  const [sort, setSort] = useState("mv");
  const { data: holdings, loading, error } = useFetch(`${API}/holdings`);

  const sorted   = holdings ? [...holdings].sort((a,b) =>
    sort==="mv" ? Number(b.market_value)-Number(a.market_value) : Number(b.pnl)-Number(a.pnl)
  ) : [];
  const totalMV  = holdings ? holdings.reduce((s,h)=>s+Number(h.market_value),0) : 0;
  const totalPnl = holdings ? holdings.reduce((s,h)=>s+Number(h.pnl),0) : 0;

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
      <div style={{ display:"flex", gap:12 }}>
        <KpiCard label="Total Market Value"   value={fmt(totalMV)}          sub="All portfolios" accent="#e8c547" />
        <KpiCard label="Total Unrealized P&L" value={fmt(totalPnl)}         sub="Since cost"     accent="#6ee7b7" />
        <KpiCard label="Positions"            value={holdings?.length ?? 0} sub="All portfolios" accent="#5b8af0" />
      </div>

      <div style={{ display:"flex", gap:8, alignItems:"center" }}>
        <span style={{ color:"#6b7280", fontSize:12 }}>Sort by:</span>
        {[["mv","Market Value"],["pnl","P&L"]].map(([k,l]) => (
          <button key={k} onClick={()=>setSort(k)} style={{
            background: sort===k?"#e8c547":"#111318", color:sort===k?"#0d0f14":"#9ca3af",
            border:"1px solid #1f232e", borderRadius:6, padding:"5px 12px",
            cursor:"pointer", fontSize:12, fontWeight:600, fontFamily:"inherit",
          }}>{l}</button>
        ))}
      </div>

      {error   && <ErrMsg msg={error} />}
      {loading && <Spinner />}
      {!loading && !error && (
        <Card style={{ padding:0, overflow:"hidden" }}>
          <table style={{ width:"100%", borderCollapse:"collapse" }}>
            <thead>
              <tr style={{ borderBottom:"1px solid #1f232e" }}>
                <TH>Ticker</TH><TH>Security</TH><TH>Class</TH><TH>Portfolio</TH>
                <TH>Qty</TH><TH>Avg Cost</TH><TH>Price</TH><TH>Mkt Value</TH><TH>P&L</TH><TH>Return</TH>
              </tr>
            </thead>
            <tbody>
              {sorted.map((h,i) => {
                const col = CLASS_COLORS[h.cls] || "#9ca3af";
                return (
                  <tr key={h.ticker+i} style={{ borderBottom:"1px solid #1a1d27", background:i%2===0?"transparent":"#0d0f1422" }}>
                    <td style={{ padding:"11px 14px", fontWeight:700, color:"#e8c547", fontFamily:"monospace", fontSize:13 }}>{h.ticker}</td>
                    <td style={{ padding:"11px 14px", color:"#f0f0f0", fontSize:12 }}>{h.name}</td>
                    <td style={{ padding:"11px 14px" }}><Badge label={h.cls} color={col} /></td>
                    <td style={{ padding:"11px 14px", color:"#6b7280", fontSize:11 }}>{h.portfolio}</td>
                    <td style={{ padding:"11px 14px", color:"#9ca3af", fontFamily:"monospace", fontSize:12 }}>{h.qty}</td>
                    <td style={{ padding:"11px 14px", color:"#9ca3af", fontFamily:"monospace", fontSize:12 }}>${fmtNum(h.cost)}</td>
                    <td style={{ padding:"11px 14px", color:"#f0f0f0", fontFamily:"monospace", fontSize:12 }}>${fmtNum(h.price)}</td>
                    <td style={{ padding:"11px 14px", color:"#f0f0f0", fontFamily:"monospace", fontSize:12, fontWeight:600 }}>{fmt(h.market_value)}</td>
                    <td style={{ padding:"11px 14px", fontFamily:"monospace", fontSize:12, fontWeight:600, color:h.pnl>=0?"#6ee7b7":"#ef4444" }}>
                      {h.pnl>=0?"+":""}{fmt(Math.abs(h.pnl))}
                    </td>
                    <td style={{ padding:"11px 14px", fontFamily:"monospace", fontSize:12, fontWeight:700, color:h.pnl_pct>=0?"#6ee7b7":"#ef4444" }}>
                      {h.pnl_pct>=0?"+":""}{Number(h.pnl_pct).toFixed(2)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

// ─── TRANSACTIONS VIEW ────────────────────────────────────────────────────────
function TransactionsView() {
  const { data: transactions, loading, error } = useFetch(`${API}/transactions`);

  const totalFees   = transactions ? transactions.reduce((s,t)=>s+Number(t.fees),0) : 0;
  const totalVolume = transactions ? transactions.reduce((s,t)=>s+Number(t.total),0) : 0;

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
      <div style={{ display:"flex", gap:12 }}>
        <KpiCard label="Total Volume" value={fmt(totalVolume)} sub="All transactions"        accent="#e8c547" />
        <KpiCard label="Total Fees"   value={fmt(totalFees)}   sub="Commissions collected"   accent="#f97316" />
        <KpiCard label="Transactions" value={transactions?.length ?? 0} sub="Records loaded" accent="#5b8af0" />
      </div>

      <SectionTitle title="Transaction Ledger" sub="All account activity — live from database" />
      {error   && <ErrMsg msg={error} />}
      {loading && <Spinner />}
      {!loading && !error && (
        <Card style={{ padding:0, overflow:"hidden" }}>
          <table style={{ width:"100%", borderCollapse:"collapse" }}>
            <thead>
              <tr style={{ borderBottom:"1px solid #1f232e" }}>
                <TH>ID</TH><TH>Date</TH><TH>Client</TH><TH>Ticker</TH><TH>Type</TH><TH>Qty</TH><TH>Price</TH><TH>Total</TH><TH>Fees</TH>
              </tr>
            </thead>
            <tbody>
              {(transactions||[]).map((t,i) => (
                <tr key={t.id} style={{ borderBottom:"1px solid #1a1d27", background:i%2===0?"transparent":"#0d0f1422" }}>
                  <td style={{ padding:"11px 14px", color:"#6b7280", fontFamily:"monospace", fontSize:11 }}>#{t.id}</td>
                  <td style={{ padding:"11px 14px", color:"#9ca3af", fontSize:12 }}>{t.date}</td>
                  <td style={{ padding:"11px 14px", color:"#f0f0f0", fontSize:12, fontWeight:600 }}>{t.client}</td>
                  <td style={{ padding:"11px 14px", color:"#e8c547", fontFamily:"monospace", fontWeight:700, fontSize:13 }}>{t.ticker}</td>
                  <td style={{ padding:"11px 14px" }}><Badge label={t.type} color={typeColor[t.type]||"#9ca3af"} /></td>
                  <td style={{ padding:"11px 14px", color:"#9ca3af", fontFamily:"monospace", fontSize:12 }}>{t.qty ?? "—"}</td>
                  <td style={{ padding:"11px 14px", color:"#9ca3af", fontFamily:"monospace", fontSize:12 }}>{t.price ? `$${fmtNum(t.price)}` : "—"}</td>
                  <td style={{ padding:"11px 14px", color:"#f0f0f0", fontFamily:"monospace", fontSize:12, fontWeight:600 }}>${fmtNum(t.total)}</td>
                  <td style={{ padding:"11px 14px", color:t.fees>0?"#f97316":"#6b7280", fontFamily:"monospace", fontSize:12 }}>${fmtNum(t.fees)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

// ─── ALERTS VIEW ──────────────────────────────────────────────────────────────
function AlertsView() {
  const { data, loading, error, reload } = useFetch(`${API}/alerts`);
  const [resolving, setResolving] = useState(null);

  const items    = data || [];
  const active   = items.filter(a => !a.resolved);
  const resolved = items.filter(a =>  a.resolved);

  const resolveAlert = async (id) => {
    setResolving(id);
    try {
      await fetch(`${API}/alerts/${id}/resolve`, { method:"PATCH" });
      reload(); // refresh from DB
    } catch(e) {
      alert("Failed to resolve alert: " + e.message);
    }
    setResolving(null);
  };

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
      <div style={{ display:"flex", gap:12 }}>
        {[["Critical", items.filter(a=>a.severity==="Critical").length, "#ef4444"],
          ["High",     items.filter(a=>a.severity==="High").length,     "#f97316"],
          ["Medium",   items.filter(a=>a.severity==="Medium").length,   "#e8c547"],
          ["Resolved", resolved.length,                                  "#6ee7b7"]].map(([l,v,c]) => (
          <KpiCard key={l} label={l} value={v} accent={c} />
        ))}
      </div>

      {error   && <ErrMsg msg={error} />}
      {loading && <Spinner />}

      {!loading && !error && (
        <>
          <SectionTitle title="Active Alerts" sub="AI-generated risk signals — live from database" />
          <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
            {active.map(a => (
              <Card key={a.id} style={{ padding:"16px 20px", display:"flex", alignItems:"center", gap:16, borderLeft:`3px solid ${sevColor[a.severity]}` }}>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ display:"flex", gap:10, alignItems:"center", marginBottom:4 }}>
                    <span style={{ fontWeight:700, color:"#f0f0f0" }}>{a.type}</span>
                    <Badge label={a.severity} color={sevColor[a.severity]} />
                  </div>
                  <div style={{ fontSize:12, color:"#9ca3af" }}>{a.msg}</div>
                  <div style={{ fontSize:11, color:"#6b7280", marginTop:4 }}>{a.client} - {a.time}</div>
                </div>
                <button
                  onClick={() => resolveAlert(a.id)}
                  disabled={resolving === a.id}
                  style={{
                    background:"transparent", border:"1px solid #1f232e",
                    color: resolving===a.id ? "#e8c547" : "#6b7280",
                    borderRadius:6, padding:"6px 14px", cursor:"pointer",
                    fontSize:12, fontFamily:"inherit", whiteSpace:"nowrap",
                  }}>
                  {resolving===a.id ? "Saving..." : "Mark Resolved"}
                </button>
              </Card>
            ))}
            {active.length===0 && (
              <div style={{ color:"#6b7280", textAlign:"center", padding:40, fontSize:14 }}>✅ All alerts resolved</div>
            )}
          </div>

          {resolved.length > 0 && (
            <>
              <SectionTitle title="Resolved" sub="Cleared alerts" />
              <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                {resolved.map(a => (
                  <Card key={a.id} style={{ padding:"12px 20px", opacity:0.5, display:"flex", alignItems:"center", gap:16 }}>
                    <span style={{ fontSize:12, color:"#6ee7b7" }}>✓</span>
                    <span style={{ fontSize:12, color:"#6b7280" }}>{a.type} — {a.client} — {a.msg}</span>
                  </Card>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

// ─── AI INSIGHTS VIEW ────────────────────────────────────────────────────────
function AIInsightsView() {
  const [aiResults, setAiResults] = useState({});
  const [loading,   setLoading]   = useState({});
  const [aiStatus,  setAiStatus]  = useState(null);

  useEffect(() => {
    fetch(`${API}/ai/health`)
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(() => setAiStatus("online"))
      .catch(() => setAiStatus("offline"));
  }, []);

  const runAI = async (endpoint) => {
    setLoading(prev => ({ ...prev, [endpoint]: true }));
    try {
      const res  = await fetch(`${API}/ai/${endpoint}`, { method: "POST" });
      const data = await res.json();
      setAiResults(prev => ({ ...prev, [endpoint]: data }));
    } catch (err) {
      setAiResults(prev => ({ ...prev, [endpoint]: { error: err.message } }));
    }
    setLoading(prev => ({ ...prev, [endpoint]: false }));
  };

  const models = [
    {
      key:     "anomalies",
      title:   "🔍 Anomaly Detection",
      desc:    "Isolation Forest scans all transactions for unusual patterns and flags outliers.",
      accent:  "#ef4444",
      result:  aiResults.anomalies,
      summary: d => d.error ? `❌ ${d.error}` : `✅ ${d.anomalies_detected} anomalies found in ${d.total_transactions} transactions — IDs: ${d.flagged_ids?.join(", ")}`,
    },
    {
      key:     "rebalance",
      title:   "⚖️ Smart Rebalancing",
      desc:    "Compares current allocations to targets and flags portfolios that have drifted.",
      accent:  "#e8c547",
      result:  aiResults.rebalance,
      summary: d => d.error ? `❌ ${d.error}` : `✅ ${d.portfolios_flagged} of ${d.portfolios_analysed} portfolios need rebalancing`,
    },
    {
      key:     "forecast",
      title:   "📈 Price Forecast",
      desc:    "Linear extrapolation model predicts next price movement for all 15 securities.",
      accent:  "#5b8af0",
      result:  aiResults.forecast,
      summary: d => d.error ? `❌ ${d.error}` : `✅ ${d.securities_analysed} securities — ${d.up_count} UP · ${d.flat_count} FLAT · ${d.down_count} DOWN`,
    },
    {
      key:     "sentiment",
      title:   "💬 Sentiment Analysis",
      desc:    "Keyword-based sentiment scoring per security. BERT-ready pipeline.",
      accent:  "#c084fc",
      result:  aiResults.sentiment,
      summary: d => d.error ? `❌ ${d.error}` : `✅ ${d.securities_analysed} securities — ${d.positive} positive · ${d.neutral} neutral · ${d.negative} negative`,
    },
  ];

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:24 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
        <div>
          <h2 style={{ margin:0, fontSize:20, fontWeight:700, color:"#f0f0f0" }}>🤖 AI Insights</h2>
          <p style={{ margin:"4px 0 0", fontSize:12, color:"#6b7280" }}>
            Run ML models against live portfolio data — results written back to the database
          </p>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
          <div style={{ width:8, height:8, borderRadius:"50%", background: aiStatus==="online" ? "#6ee7b7" : aiStatus==="offline" ? "#ef4444" : "#6b7280" }} />
          <span style={{ fontSize:12, color:"#6b7280" }}>
            {aiStatus === "online" ? "AI Server ● Online" : aiStatus === "offline" ? "AI Server ● Offline — run uvicorn ai_server:app --port 8000" : "AI Server ● Checking..."}
          </span>
        </div>
      </div>

      {aiStatus === "offline" && (
        <div style={{ background:"#ef444411", border:"1px solid #ef444433", borderRadius:8, padding:"14px 18px", fontSize:13, color:"#ef4444" }}>
          ⚠️ AI server is not running. Start it with:{" "}
          <code style={{ background:"#ef444422", padding:"2px 6px", borderRadius:4 }}>uvicorn ai_server:app --port 8000 --reload</code>
        </div>
      )}

      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16 }}>
        {models.map(m => (
          <Card key={m.key} style={{ borderTop:`3px solid ${m.accent}`, display:"flex", flexDirection:"column", gap:12 }}>
            <div>
              <div style={{ fontSize:15, fontWeight:700, color:"#f0f0f0", marginBottom:6 }}>{m.title}</div>
              <div style={{ fontSize:12, color:"#6b7280", lineHeight:1.5 }}>{m.desc}</div>
            </div>
            <button
              onClick={() => runAI(m.key)}
              disabled={loading[m.key] || aiStatus === "offline"}
              style={{
                background:   loading[m.key] ? "#1f232e" : m.accent,
                color:        loading[m.key] ? "#6b7280" : "#0d0f14",
                border:       "none",
                padding:      "9px 16px",
                borderRadius: 8,
                cursor:       loading[m.key] || aiStatus==="offline" ? "not-allowed" : "pointer",
                fontSize:     13,
                fontWeight:   700,
                fontFamily:   "inherit",
                transition:   "all 0.15s",
              }}>
              {loading[m.key] ? "⏳ Running..." : "Run Model"}
            </button>
            {m.result && (
              <div style={{
                background:   m.result.error ? "#ef444411" : "#6ee7b711",
                border:       `1px solid ${m.result.error ? "#ef444433" : "#6ee7b733"}`,
                borderRadius: 8,
                padding:      "10px 14px",
                fontSize:     12,
                color:        m.result.error ? "#ef4444" : "#6ee7b7",
                lineHeight:   1.5,
              }}>
                {m.summary(m.result)}
              </div>
            )}
          </Card>
        ))}
      </div>

      <div style={{ display:"flex", justifyContent:"center" }}>
        <button
          onClick={() => { runAI("anomalies"); runAI("rebalance"); runAI("forecast"); runAI("sentiment"); }}
          disabled={aiStatus === "offline"}
          style={{
            background:   aiStatus==="offline" ? "#1f232e" : "#e8c547",
            color:        aiStatus==="offline" ? "#6b7280"  : "#0d0f14",
            border:       "none",
            padding:      "12px 32px",
            borderRadius: 10,
            cursor:       aiStatus==="offline" ? "not-allowed" : "pointer",
            fontSize:     14,
            fontWeight:   700,
            fontFamily:   "inherit",
          }}>
          🚀 Run All 4 Models
        </button>
      </div>

      <Card style={{ padding:"14px 20px" }}>
        <div style={{ fontSize:11, color:"#6b7280", lineHeight:1.8 }}>
          <strong style={{ color:"#9ca3af" }}>How it works:</strong> Each model reads live data from MySQL,
          runs analysis, and writes results back to the <code>Alert</code> or <code>Rebalance_Log</code> tables.
          Results appear automatically in the <strong style={{ color:"#e8c547" }}>Alerts</strong> tab after running.
          &nbsp;·&nbsp; Models: Isolation Forest · Linear Extrapolation (LSTM-ready) · Keyword Sentiment (BERT-ready)
        </div>
      </Card>
    </div>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
const NAV = [
  { id:"dashboard",    label:"Dashboard"      },
  { id:"clients",      label:"Clients"        },
  { id:"holdings",     label:"Holdings"       },
  { id:"transactions", label:"Transactions"   },
  { id:"alerts",       label:"Alerts"         },
  { id:"ai",           label:"🤖 AI Insights" },
];

function App() {
  const [view, setView]     = useState("dashboard");
  const [selClient, setSel] = useState(null);

  return (
    <div style={{ display:"flex", minHeight:"100vh", background:"#0d0f14", color:"#f0f0f0", fontFamily:"sans-serif" }}>

      {/* Sidebar */}
      <aside style={{ width:220, background:"#0a0c10", borderRight:"1px solid #1f232e",
                      display:"flex", flexDirection:"column", padding:"24px 0",
                      flexShrink:0, position:"sticky", top:0, height:"100vh" }}>
        <div style={{ padding:"0 24px 28px" }}>
          <div style={{ fontSize:11, color:"#6b7280", letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:"monospace", marginBottom:4 }}>FinPort</div>
          <div style={{ fontSize:20, fontWeight:800, color:"#e8c547", lineHeight:1.2 }}>Portfolio<br/>Manager</div>
        </div>
        <nav style={{ flex:1 }}>
          {NAV.map(n => {
            const on = view===n.id || (view==="client-detail" && n.id==="clients");
            return (
              <button key={n.id} onClick={()=>{ setView(n.id); setSel(null); }} style={{
                width:"100%", textAlign:"left", padding:"10px 24px",
                background:  on ? "#e8c54714" : "transparent",
                color:       on ? "#e8c547"   : "#6b7280",
                border:      "none",
                borderLeft:  on ? "2px solid #e8c547" : "2px solid transparent",
                cursor:"pointer", fontSize:13, fontWeight:600, fontFamily:"sans-serif",
                transition:"all 0.15s",
              }}>{n.label}</button>
            );
          })}
        </nav>
        <div style={{ padding:"20px 24px", borderTop:"1px solid #1f232e" }}>
          <div style={{ fontSize:11, color:"#6b7280" }}>Connected to</div>
          <div style={{ fontSize:13, fontWeight:600, color:"#f0f0f0", marginTop:2 }}>MySQL · finport</div>
          <div style={{ fontSize:11, color:"#6ee7b7", marginTop:2 }}>● Live Data</div>
        </div>
      </aside>

      {/* Main */}
      <main style={{ flex:1, padding:32, minWidth:0, overflowY:"auto" }}>
        <div style={{ maxWidth:1200, margin:"0 auto" }}>
          {view==="dashboard"     && <DashboardView />}
          {view==="clients"       && <ClientsView onSelect={c=>{ setSel(c); setView("client-detail"); }} />}
          {view==="client-detail" && selClient && <ClientDetailView client={selClient} onBack={()=>{ setSel(null); setView("clients"); }} />}
          {view==="holdings"      && <HoldingsView />}
          {view==="transactions"  && <TransactionsView />}
          {view==="alerts"        && <AlertsView />}
          {view==="ai"            && <AIInsightsView />}
        </div>
      </main>
    </div>
  );
}

export default App;