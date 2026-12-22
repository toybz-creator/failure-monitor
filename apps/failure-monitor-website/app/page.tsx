'use client';
import { useState } from 'react';

const example = 'failureMonitor.track({\n  code: "PAYMENT_ERROR",\n  threshold: { count: 3, window: "10m" },\n  owner: { accountId: "jira-account-id" }\n});';
const githubUrl = 'https://github.com/toybz-creator/failure-monitor';
const npmUrl = 'https://www.npmjs.com/package/@toybz/failure-monitor';
type Status = 'To Do' | 'In Progress' | 'Fixed';
type Ticket = { id: number; status: Status; count: number };
const causes = ['Provider timeout', 'HTTP 403', 'HTTP 500'];

function SignalArt() {
  return <svg className="signal-art" viewBox="0 0 600 390" role="img" aria-label="Illustration of three failure signals converging into one Jira ticket">
    <defs>
      <linearGradient id="hot" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffb247"/><stop offset="1" stopColor="#f34b32"/></linearGradient>
      <pattern id="grid" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" fill="none" stroke="#40312b" strokeWidth="1"/></pattern>
      <filter id="glow"><feGaussianBlur stdDeviation="5"/></filter>
    </defs>
    <rect width="600" height="390" rx="20" fill="#211916"/>
    <rect width="600" height="390" rx="20" fill="url(#grid)" opacity=".65"/>
    <g fill="none" stroke="url(#hot)" strokeWidth="2.5">
      <path d="M166 95H216Q242 95 242 125V160Q242 190 276 190H310"/>
      <path d="M166 190H310"/>
      <path d="M166 285H216Q242 285 242 255V220Q242 190 276 190H310"/>
      <path d="M378 190H425"/>
    </g>
    {['TIMEOUT','HTTP 403','HTTP 500'].map((label,i)=><g key={label} transform={'translate(25 '+(65+i*95)+')'}>
      <rect width="142" height="60" rx="10" fill="#34251f" stroke="#a54a2a"/>
      <circle cx="20" cy="30" r="5" fill="#ff783b"/><text x="34" y="35" fill="#ffe4ce" fontSize="13" fontFamily="monospace">{label}</text>
    </g>)}
    <circle cx="344" cy="190" r="37" fill="#ff6535" opacity=".4" filter="url(#glow)"/>
    <rect x="310" y="156" width="68" height="68" rx="18" fill="url(#hot)"/>
    <path d="M329 191l10 10 21-25" stroke="#261813" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
    <rect x="425" y="141" width="151" height="98" rx="12" fill="#34251f" stroke="#ff8140"/>
    <text x="441" y="167" fill="#ff9a50" fontSize="12" fontFamily="monospace">JIRA ISSUE</text>
    <path d="M441 182h110m-110 12h88m-88 12h60" stroke="#bb8170" strokeWidth="4" strokeLinecap="round"/>
    <text x="310" y="254" fill="#ffab68" fontSize="11" fontFamily="monospace">QUALIFIED</text>
  </svg>;
}

export default function Home() {
  const [count,setCount] = useState(0);
  const [tickets,setTickets] = useState<Ticket[]>([]);
  const [log,setLog] = useState<string[]>(['Demo ready. Capture failures to begin.']);
  const [copied,setCopied] = useState(false);
  function capture() {
    const next = count+1;
    const cause = causes[count % causes.length];
    if(next < 3) {setCount(next);setLog(l=>[cause+' captured · '+next+'/3',...l]);return;}
    const current = tickets[tickets.length-1];
    if(current && current.status !== 'Fixed') {
      setTickets(t=>t.map((v,i)=>i===t.length-1 ? {...v,count:v.count+3} : v));
      setLog(l=>['Qualified report matched FM-'+current.id+' · no duplicate',...l]);
    } else {
      setTickets(t=>[...t,{id:t.length+1,status:'To Do',count:3}]);
      setLog(l=>['Qualified report created FM-'+(tickets.length+1),...l]);
    }
    setCount(0);
  }
  function status(id:number, value:Status) {
    setTickets(t=>t.map(v=>v.id===id ? {...v,status:value} : v));
    setLog(l=>['FM-'+id+' moved to '+value,...l]);
  }
  return <>
    <header><nav className="nav wrap">
      <a className="brand" href="#"><span className="logo">✳</span> Failure Monitor</a>
      <div className="navlinks"><a href="#workflow">Workflow</a><a href="#demo">Live demo</a><a href="#quickstart">Quick start</a><a href={githubUrl}>GitHub</a><a href={npmUrl}>npm</a></div>
      <a className="smallbutton" href="#demo">Try the demo ↗</a>
    </nav></header>
    <main>
      <section className="hero wrap">
        <div className="hero-copy"><div className="eyebrow"><span className="dot"/> CONFLUENCEBRIDGE / DEVELOPER TOOLS</div>
          <h1>From recurring failure to <em>actionable Jira work.</em></h1>
          <p>Capture failures once. Group related errors, avoid duplicate tickets and give your team the evidence to investigate.</p>
          <div className="actions"><a className="primary" href="#demo">Explore the demo ↗</a><a className="secondary" href="#quickstart">View SDK setup ↓</a></div>
        </div>
        <div className="art"><SignalArt/><div className="art-caption"><span>01 / SIGNAL FLOW</span><span>SDK → FORGE → JIRA</span></div></div>
      </section>
      <section id="workflow" className="section wrap">
        <div className="eyebrow">HOW IT WORKS</div><h2>One code. A clearer investigation.</h2>
        <div className="steps">{[
          ['01','Register a code','Group timeouts, HTTP errors and other failures under a meaningful code.'],
          ['02','Qualify the signal','Count distinct executions within your configured time window.'],
          ['03','Create or reuse','Jira receives an investigation with evidence and checks for an active issue.']
        ].map(([n,title,body])=><article key={n}><span className="number">{n}</span><h3>{title}</h3><p>{body}</p></article>)}</div>
      </section>
      <section id="demo" className="demo-section"><div className="wrap section">
        <div className="eyebrow">INTERACTIVE DEMO / SYNTHETIC DATA</div><h2>Try the failure lifecycle.</h2>
        <p>Capture three failures to qualify a report. Move the ticket to Fixed, then capture three more to see a new episode.</p>
        <div className="demo-grid">
          <div className="panel"><div className="panel-head"><span className="dot"/> Payment worker</div>
            <div className="metric">{count}<small> / 3 failures</small></div>
            <div className="progress"><span style={{width:(count/3*100)+'%'}}/></div>
            <button className="primary" onClick={capture}>Capture failure +</button>
            <button className="reset" onClick={()=>{setCount(0);setTickets([]);setLog(['Demo reset.']);}}>Reset demo</button>
          </div>
          <div className="panel"><div className="panel-head">Jira issue preview</div>
            {tickets.length===0 ? <p className="empty">No ticket yet. Capture three failures to create one.</p> :
              [...tickets].reverse().map(t=><div className="ticket" key={t.id}>
                <span className="tag">FM-{t.id}</span><span className="code-tag">PAYMENT_ERROR</span>
                <h3>Payment failures recurring</h3><p>{t.count} observed failures</p>
                <label>Status <select value={t.status} onChange={e=>status(t.id,e.target.value as Status)}>
                  <option>To Do</option><option>In Progress</option><option>Fixed</option>
                </select></label>
              </div>)}
          </div>
        </div>
        <div className="activity" aria-live="polite"><strong>Activity</strong>{log.slice(0,5).map((entry,i)=><div key={i}>{entry}</div>)}</div>
        <p className="fine">This browser demo simulates the workflow locally. It does not create Jira issues.</p>
      </div></section>
      <section id="quickstart" className="section wrap"><div className="eyebrow">DEVELOPER QUICK START</div>
        <div className="quick"><div><h2>Configure once. Capture anywhere.</h2><p><a href={'https://developer.atlassian.com/console/install/7eb2ae95-584d-4363-ab4f-c75f16005955?signature=AYABeGeUPNeXZbkq%2FKpwNmGkWnkAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbQzG9DF%2F3Ya3AX7mdMYLAQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNidTCPqmDly%2FKf8QQIBEIA7A8HYzGWNo91AIL%2B6yNKQDmEn39e%2FM2L0OBOLfvjBq3eAK0RErNtusGMy%2BtkGfcOEavQ8yK2M8zw%2BU%2FcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGHaswS6aFuT9yX9AL%2BbFxjAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMJAJ%2FBH9UhwCGPf6bAgEQgDue9VNCLKZz0pMVSaGyMy4LCyejgbcY8tufPNSrm%2B0lAN6yIYImWrKMLePvJ60g1ykAiuywHwoFx4ZYFgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaCjmsJo3lc7rjMQXiwwTL4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyN5vgskpvQtGs8SrQCARCAO6GtNKRUo5MMuNGcSc720pbh0%2Bj1ANeb7w2e8XOIZ74vzscOI%2BXH%2F2xwYtCqblvLPmbCp96Mw9vc8E8UAgAAAAAMAAAQAAAAAAAAAAAAAAAAAJP6kyrwCeMlYttnp3UrCAz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJyhnzIcrh7WxYiR7e7J%2B0RnqGZfPLarbHvoCd7QbsXm2GMN8eb8zeNZ5%2FFCLPq8wo7C1gNFpe9zsftalKePGlxQpI%3D&product=jira'}>Install Failure Monitor for Jira</a>, then initialize the SDK at startup, register a failure code in your feature module and capture errors where they occur.</p></div>
          <div className="code"><button onClick={async()=>{try {await navigator.clipboard.writeText(example);setCopied(true);setTimeout(()=>setCopied(false),1800);} catch {setCopied(false);}}}>{copied?'Copied':'Copy'}</button><pre>{example}</pre></div>
        </div>
      </section>
    </main>
    <footer><div className="wrap"><span>✳ Failure Monitor · ConfluenceBridge</span><span className="footer-links"><a href={githubUrl}>GitHub</a><a href={npmUrl}>npm package</a><a href="#quickstart">SDK quick start ↑</a></span></div></footer>
  </>;
}
