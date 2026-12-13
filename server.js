#!/usr/bin/env node
// Bot Chat: use Telegram bots as chat accounts. Local server + web UI in ONE file. No dependencies (Node 18+).
// Run:  node server.js   then open http://localhost:3000
const http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ACC = path.join(__dirname, 'accounts.json');      // accounts: username, password hash, bot token
const DATADIR = path.join(__dirname, 'data');            // chat history per account
const MAX_BODY = 50 * 1024 * 1024;                       // Bot API upload limit
fs.mkdirSync(DATADIR, { recursive: true });
let db = { users: {} };
try { db = JSON.parse(fs.readFileSync(ACC, 'utf8')); } catch {}
const saveDb = () => fs.writeFileSync(ACC, JSON.stringify(db, null, 2), { mode: 0o600 });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cid = v => (/^-?\d+$/.test(String(v)) ? Number(v) : v);

// ---------- Web UI (served at /) ----------
const HTML = [
  "<!doctype html>",
  "<html lang=\"en\" data-theme=\"dark\">",
  "<head>",
  "<meta charset=\"utf-8\">",
  "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">",
  "<title>Bot Chat</title>",
  "<style>",
  ":root{--accent:#5865f2;--fs:15px;--r:8px;--sbw:300px;--danger:#f23f42}",
  "[data-theme=dark]{--c1:#313338;--c2:#2b2d31;--c3:#1e1f22;--inp:#383a40;--hov:#35373c;--tx:#dbdee1;--mu:#949ba4;--hd:#f2f3f5;--ln:#3f4147;--nl:74%;color-scheme:dark}",
  "[data-theme=midnight]{--c1:#0c0c0f;--c2:#060608;--c3:#000;--inp:#17171c;--hov:#15151b;--tx:#d4d6da;--mu:#8a8f98;--hd:#fff;--ln:#1f1f26;--nl:74%;color-scheme:dark}",
  "[data-theme=light]{--c1:#fff;--c2:#f2f3f5;--c3:#e3e5e8;--inp:#ebedef;--hov:#e6e8eb;--tx:#2e3338;--mu:#5c6068;--hd:#060607;--ln:#e0e1e5;--nl:36%;color-scheme:light}",
  "*{box-sizing:border-box}[hidden]{display:none!important}",
  "html,body{height:100%;margin:0}",
  "body{font:var(--fs)/1.4 \"Segoe UI\",system-ui,-apple-system,Roboto,sans-serif;background:var(--c1);color:var(--tx);overflow:hidden}",
  "button,input,textarea,select{font:inherit;color:inherit}",
  "button{cursor:pointer;border:0;background:none}",
  ".i{display:block;flex:none}",
  ".btn{background:var(--accent);color:#fff;border-radius:var(--r);padding:8px 16px;font-weight:600}",
  ".btn:hover{filter:brightness(1.1)}.btn.sec{background:var(--inp);color:var(--tx)}.btn.dng{background:var(--danger)}",
  ".ib{width:32px;height:32px;display:grid;place-items:center;border-radius:6px;color:var(--mu)}",
  ".ib:hover{background:var(--hov);color:var(--hd)}.ib.on{color:var(--hd)}",
  ":focus-visible{outline:2px solid var(--accent);outline-offset:1px}",
  "input[type=text],input[type=password],textarea{background:var(--c3);border:1px solid transparent;border-radius:var(--r);padding:10px 12px;width:100%}",
  "input:focus,textarea:focus{border-color:var(--accent);outline:0}",
  "a{color:var(--accent)}",
  "kbd{background:var(--c3);border:1px solid var(--ln);border-bottom-width:2px;border-radius:5px;padding:0 6px;font:12px/1.6 ui-monospace,Consolas,monospace;color:var(--hd)}",
  ".av{--s:40px;width:var(--s);height:var(--s);border-radius:50%;flex:none;position:relative;overflow:hidden;display:inline-grid;place-items:center;color:#fff;font-weight:600;font-size:calc(var(--s)*.4);user-select:none}",
  ".av img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}",
  "/* auth */",
  "#auth{height:100%;display:grid;place-items:center;padding:20px;background:var(--c3)}",
  ".authcard{width:min(420px,100%);background:var(--c1);border-radius:12px;padding:28px;display:grid;gap:14px;box-shadow:0 8px 40px rgba(0,0,0,.4)}",
  ".authcard h1{margin:0;font-size:24px;text-align:center;color:var(--hd)}",
  ".authcard p{margin:0;color:var(--mu);font-size:14px;text-align:center}",
  ".authcard form{display:grid;gap:12px}",
  ".logo{justify-self:center;width:52px;height:52px;border-radius:16px;background:var(--accent);display:grid;place-items:center;color:#fff}",
  ".tabs{display:grid;grid-template-columns:1fr 1fr;background:var(--c3);border-radius:var(--r);padding:3px}",
  ".tabs button{color:var(--mu);border-radius:calc(var(--r) - 2px);padding:7px;font-weight:600}",
  ".tabs button.on{background:var(--inp);color:var(--hd)}",
  "/* shell */",
  "#app{height:100%;display:grid;grid-template-columns:var(--sbw) 5px 1fr}",
  "aside{background:var(--c2);display:flex;flex-direction:column;min-height:0;min-width:0}",
  ".rz{cursor:col-resize;background:var(--c2);position:relative}",
  ".rz:hover,.rz.drag,.rz:focus-visible{background:var(--accent)}",
  ".sh{padding:10px;border-bottom:1px solid var(--ln);position:relative}",
  ".sh input{background:var(--c3);padding:7px 10px 7px 32px;font-size:14px}",
  ".sh > .i{position:absolute;left:19px;top:19px;color:var(--mu);pointer-events:none}",
  "#list{flex:1;overflow:auto;padding:6px 8px}",
  ".sec{color:var(--mu);font-size:12px;font-weight:600;padding:12px 8px 4px}",
  ".ci{display:flex;gap:10px;align-items:center;padding:6px 8px;border-radius:6px;cursor:pointer;position:relative;color:var(--mu)}",
  ".ci:hover{background:var(--hov);color:var(--tx)}",
  ".ci.on{background:color-mix(in srgb,var(--tx) 14%,transparent);color:var(--hd)}",
  ".ci.unr b{color:var(--hd)}",
  ".cm{min-width:0;flex:1;line-height:1.25}",
  ".cm b{display:block;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".cm small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;opacity:.85}",
  ".ci .mt{color:var(--mu)}",
  ".bd{background:var(--danger);color:#fff;border-radius:9px;min-width:18px;height:18px;padding:0 5px;font-size:12px;font-weight:700;display:grid;place-items:center}",
  ".none{padding:24px 12px;color:var(--mu);text-align:center;font-size:14px}",
  ".me{background:color-mix(in srgb,var(--c3) 60%,var(--c2));padding:8px;display:flex;gap:8px;align-items:center}",
  ".me .cm{line-height:1.2}.me .cm b{color:var(--hd);font-size:14px}.me .cm small{opacity:1}",
  "#app.cmp .cm,#app.cmp .sec,#app.cmp .me .ib:not(.keep){display:none}",
  "mark{background:color-mix(in srgb,var(--accent) 40%,transparent);color:inherit;border-radius:2px}",
  ".msg.pending{opacity:.55}",
  "#sres{max-height:55vh;overflow:auto;margin:-4px -6px}#sres .ci{padding:7px 8px}",
  "#app.cmp .sh{height:57px;padding:0;cursor:pointer;display:flex;align-items:center;justify-content:center}#app.cmp .sh input{display:none}#app.cmp .sh > .i{position:static}#app.cmp .sh:hover .i{color:var(--tx)}",
  "#app.cmp .ci{justify-content:center;padding:6px 0}#app.cmp .bd{position:absolute;right:6px;bottom:2px;font-size:10px;min-width:16px;height:16px}",
  "#app.cmp .me{flex-direction:column;padding:8px 0}",
  "main{display:flex;flex-direction:column;min-height:0;min-width:0;background:var(--c1);position:relative}",
  "header{height:48px;padding:0 12px;border-bottom:1px solid var(--ln);display:flex;gap:8px;align-items:center;flex:none;box-shadow:0 1px 0 rgba(0,0,0,.1)}",
  "header .back{display:none}",
  "#hIc{color:var(--mu);display:flex}",
  "#title{color:var(--hd);font-size:16px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
  ".sep{width:1px;height:22px;background:var(--ln);flex:none}",
  "#sub{color:var(--mu);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}",
  "#nbanner{background:var(--accent);color:#fff;padding:7px 14px;display:flex;gap:12px;align-items:center;font-size:14px}",
  "#nbanner span{flex:1}#nbanner button{background:#fff3;border-radius:6px;padding:3px 12px;color:#fff;font-weight:600}",
  "#msgs{flex:1;overflow:auto;padding:8px 0 16px;display:flex;flex-direction:column}",
  ".welcome{margin:auto;text-align:center;color:var(--mu);max-width:340px;display:grid;gap:8px;justify-items:center}",
  ".welcome b{color:var(--hd);font-size:20px}",
  ".day{display:flex;align-items:center;gap:10px;margin:18px 16px 6px;color:var(--mu);font-size:12px;font-weight:600}",
  ".day::before,.day::after{content:'';flex:1;height:1px;background:var(--ln)}",
  ".svc{display:flex;gap:8px;align-items:center;justify-content:center;color:var(--mu);font-size:13px;margin:8px 0}",
  ".msg{display:grid;grid-template-columns:40px minmax(0,1fr);gap:0 14px;padding:1px 48px 1px 16px;position:relative}",
  ".msg.first{margin-top:16px}",
  ".msg:hover,.msg.hl{background:color-mix(in srgb,var(--tx) 4%,transparent)}",
  ".msg.hl{background:color-mix(in srgb,var(--accent) 22%,transparent)}",
  ".gut{padding-top:2px;display:flex;justify-content:center}",
  ".avb{cursor:pointer;display:flex;height:40px}",
  ".ht{display:none;font-size:11px;color:var(--mu);padding-top:3px}",
  ".msg:hover .ht{display:block}",
  ".hd{display:flex;gap:8px;align-items:baseline}",
  ".nm{font-weight:600;color:hsl(var(--h) 60% var(--nl));cursor:pointer;text-decoration:none}",
  ".nm.self{color:var(--hd);cursor:default}",
  ".nm:hover:not(.self){text-decoration:underline}",
  ".hd time{font-size:12px;color:var(--mu)}",
  ".t{white-space:pre-wrap;overflow-wrap:anywhere}",
  "  .ed{font-size:11px;color:var(--mu);margin-left:4px}",
  "  .stt{display:inline-flex;gap:3px;align-items:center;font-size:11px;color:var(--mu);margin-left:6px;vertical-align:middle;white-space:nowrap}",
  ".rcs{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}.rcs.emp{display:none}.msg.hreact .rcs.emp{display:flex}",
  ".rc{display:inline-flex;gap:4px;align-items:center;background:var(--c2);border:1px solid var(--ln);border-radius:12px;padding:2px 8px;font-size:13px;color:var(--tx)}",
  ".rc.add{display:none;color:var(--mu);padding:2px 6px}.msg.hreact .rc.add{display:inline-flex}.rc.add:hover{color:var(--tx)}",
  ".rc.on{background:color-mix(in srgb,var(--accent) 22%,transparent);border-color:var(--accent)}",
  ".rc span{font-size:12px;color:var(--mu)}",
  ".rpick{position:fixed;display:grid;grid-template-columns:repeat(6,1fr);gap:2px;background:var(--c3);border:1px solid var(--ln);border-radius:10px;padding:6px;box-shadow:0 8px 24px rgba(0,0,0,.45);z-index:60}",
  ".rpick button{width:34px;height:34px;border-radius:8px;font-size:20px;display:grid;place-items:center}",
  ".rpick button:hover{background:var(--hov)}",
  ".poll{margin-top:4px;background:var(--c2);border:1px solid var(--ln);border-radius:var(--r);padding:10px 12px;max-width:420px;display:grid;gap:6px}",
  ".poll>b{color:var(--hd);font-weight:600;overflow-wrap:anywhere}",
  ".pbadge{display:inline-block;background:var(--c3);border:1px solid var(--ln);border-radius:4px;font-size:11px;padding:0 5px;margin-left:6px;color:var(--mu);vertical-align:1px;font-weight:400}",
  ".po{position:relative;display:flex;gap:8px;align-items:center;background:var(--c3);border-radius:5px;overflow:hidden}",
  ".pob{position:absolute;left:0;top:0;bottom:0;background:color-mix(in srgb,var(--accent) 25%,transparent)}",
  ".po span{position:relative;flex:1;min-width:0;overflow-wrap:anywhere;padding:4px 0 4px 8px}",
  ".po small{position:relative;color:var(--mu);padding:4px 8px 4px 0;font-size:12px;white-space:nowrap}",
  ".pof{color:var(--mu);font-size:12px}",
  "button.ed:hover{text-decoration:underline;color:var(--tx)}",
  ".quote{display:flex;gap:8px;align-items:center;font-size:13px;cursor:pointer;margin:2px 0 4px;padding:5px 10px;min-width:0;border-left:3px solid var(--accent);background:color-mix(in srgb,var(--accent) 14%,transparent);border-radius:0 6px 6px 0}",
  ".quote b{color:var(--hd);font-weight:600;flex:none}.quote .qi{color:var(--accent)}.quote span{color:var(--tx);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".quote:hover{background:color-mix(in srgb,var(--accent) 26%,transparent)}",
  ".tools{position:absolute;right:16px;top:-14px;display:none;background:var(--c2);border:1px solid var(--ln);border-radius:8px;padding:2px;box-shadow:0 2px 8px rgba(0,0,0,.25);z-index:2}",
  ".msg:hover .tools{display:flex}",
  ".tools .ib{width:28px;height:28px}.tools .ib.dg:hover{color:var(--danger)}",
  ".att{display:block;margin-top:4px;border-radius:var(--r);overflow:hidden;background:var(--c3);position:relative;cursor:zoom-in;max-width:100%}",
  ".att img,.att video{width:100%;height:100%;object-fit:cover;display:block}",
  ".att .pl{position:absolute;inset:0;display:grid;place-items:center;color:#fff}",
  ".att .pl i{background:#000a;border-radius:50%;width:52px;height:52px;display:grid;place-items:center}",
  ".att .dur{position:absolute;right:6px;bottom:6px;background:#000a;color:#fff;font-size:12px;padding:0 6px;border-radius:4px}",
  ".stk img{width:160px;display:block;margin-top:4px}",
  ".vn{width:220px;height:220px;border-radius:50%;object-fit:cover;display:block;margin-top:4px}",
  "audio{display:block;margin-top:4px;width:min(320px,100%);height:40px}",
  ".file{display:flex;gap:12px;align-items:center;margin-top:4px;background:var(--c2);border:1px solid var(--ln);border-radius:var(--r);padding:10px 12px;max-width:420px}",
  ".file .fi{color:var(--accent)}.file .fn{flex:1;min-width:0;line-height:1.25}",
  ".file b{display:block;font-weight:500;color:var(--accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.file small{color:var(--mu)}",
  ".file .ib{width:28px;height:28px}",
  ".compact .msg.first{margin-top:8px}.compact .t{line-height:1.3}",
  "/* composer */",
  "#up{padding:6px 16px;font-size:13px;color:var(--mu);display:flex;gap:10px;align-items:center}",
  "#up progress{flex:1;height:6px;accent-color:var(--accent)}",
  "#ctxbar{margin:0 16px;background:var(--c2);border-radius:8px 8px 0 0;padding:6px 12px;display:flex;gap:10px;align-items:center;font-size:13px;color:var(--mu)}",
  "#ctxbar span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#ctxbar b{color:var(--hd)}",
  "footer{padding:0 16px 20px;position:relative;flex:none}",
  ".cbox{background:var(--inp);border-radius:var(--r);display:flex;align-items:flex-end;gap:4px;padding:4px 6px}",
  "#ctxbar:not([hidden])+footer .cbox{border-radius:0 0 var(--r) var(--r)}",
  ".cbox textarea{background:none;border:0;resize:none;max-height:40vh;padding:10px 6px;min-height:40px}",
  ".cbox .ib{height:40px;width:40px}",
  ".cbox .ib.go{color:var(--accent)}",
  "#amenu{position:absolute;bottom:64px;left:16px;background:var(--c3);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.4);padding:6px;display:grid;min-width:200px;z-index:5}",
  ".mi{display:flex;gap:10px;align-items:center;text-align:left;padding:8px 10px;border-radius:5px;color:var(--tx);width:100%}",
  ".mi:hover{background:var(--accent);color:#fff}.mi.dng{color:var(--danger)}.mi.dng:hover{background:var(--danger);color:#fff}",
  ".ctx{position:fixed;background:var(--c3);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.45);padding:6px;display:grid;min-width:170px;z-index:60}",
  "/* overlays */",
  "#modal{position:fixed;inset:0;background:#000b;display:grid;place-items:center;z-index:40;padding:16px}",
  ".card{background:var(--c1);border-radius:10px;padding:20px;width:min(440px,100%);display:grid;gap:14px;max-height:92vh;overflow:auto;box-shadow:0 8px 40px rgba(0,0,0,.5)}",
  ".card.wide{width:min(760px,100%)}",
  ".card h3{margin:0;font-size:18px;color:var(--hd)}",
  ".btns{display:flex;gap:8px;justify-content:flex-end}",
  ".prev{display:grid;gap:8px}.prev img{max-width:100%;max-height:260px;border-radius:var(--r);justify-self:center}",
  ".chk{display:flex;gap:8px;align-items:center;cursor:pointer}",
  ".prof{text-align:center;justify-items:center}",
  ".prof small{color:var(--mu)}",
  ".pfbig{background:none;padding:0;border-radius:50%;cursor:zoom-in}",
  ".pgrid{width:100%;max-height:240px;overflow:auto}",
  ".rows{display:grid;gap:12px;text-align:left;width:100%;background:var(--c2);border-radius:var(--r);padding:12px}",
  ".rows div{line-height:1.3;overflow-wrap:anywhere}.rows small{display:block;color:var(--mu);font-size:12px;font-weight:600}",
  ".set{display:grid;grid-template-columns:170px 1fr;gap:20px;min-height:380px}",
  ".set nav{display:grid;gap:2px;align-content:start}",
  ".set nav button{display:flex;gap:8px;align-items:center;padding:8px 10px;border-radius:6px;color:var(--mu);text-align:left}",
  ".set nav button:hover{background:var(--hov);color:var(--tx)}.set nav button.on{background:var(--hov);color:var(--hd)}",
  ".pane{display:grid;gap:16px;align-content:start;min-width:0}",
  ".fld{display:grid;gap:6px}.fld>b,.row2 b{font-weight:600;color:var(--hd);font-size:14px}.row2 small,.fld small{color:var(--mu);display:block;font-size:13px}",
  ".row2{display:flex;justify-content:space-between;gap:16px;align-items:center;cursor:pointer}",
  ".segs{display:flex;background:var(--c3);border-radius:var(--r);padding:3px;gap:2px;flex-wrap:wrap}",
  ".seg{padding:5px 12px;border-radius:calc(var(--r) - 2px);color:var(--mu);font-weight:500}.seg.on{background:var(--inp);color:var(--hd)}",
  ".sw{appearance:none;width:40px;height:22px;border-radius:11px;background:var(--mu);position:relative;flex:none;cursor:pointer;transition:background .15s}",
  ".sw::after{content:'';position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .15s}",
  ".sw:checked{background:var(--accent)}.sw:checked::after{left:21px}",
  "input[type=range]{accent-color:var(--accent);width:100%}",
  ".sws{display:flex;gap:8px;align-items:center;flex-wrap:wrap}",
  ".swc{width:28px;height:28px;border-radius:50%;border:2px solid transparent;outline:2px solid transparent}.swc.on{border-color:var(--c1);outline-color:var(--hd)}",
  "input[type=color]{width:34px;height:28px;border:0;padding:0;background:none;cursor:pointer}",
  ".keys{display:grid;grid-template-columns:auto 1fr;gap:8px 18px;align-items:center}",
  ".keys span:nth-child(odd){white-space:nowrap}",
  ".gtabs{display:flex;gap:4px}",
  ".grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:6px}",
  ".grid button{aspect-ratio:1;background:var(--c3);border-radius:6px;overflow:hidden;position:relative;display:grid;place-items:center;color:var(--mu)}",
  ".grid img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}",
  ".lst{display:grid;gap:2px}.lst a,.lst .li{display:flex;gap:10px;align-items:center;padding:8px;border-radius:6px;color:var(--tx);text-decoration:none}",
  ".lst a:hover{background:var(--hov)}.lst small{color:var(--mu);display:block}.lst .fn{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".ver{background:var(--c2);border-radius:var(--r);padding:8px 12px}.ver small{color:var(--mu);display:block}.ver div{white-space:pre-wrap;overflow-wrap:anywhere}",
  "/* viewer */",
  "#lb{position:fixed;inset:0;background:#000e;z-index:50;display:grid;grid-template-rows:auto 1fr auto;color:#fff}",
  ".lbtop{display:flex;gap:12px;align-items:center;padding:10px 14px;background:linear-gradient(#000a,transparent);z-index:2}",
  "#lbwho{display:flex;gap:10px;align-items:center;flex:1;min-width:0;line-height:1.2}#lbwho small{opacity:.7;display:block}",
  ".lbtop .ib,.lbnav{color:#ddd}.lbtop .ib:hover{background:#fff2;color:#fff}",
  "#lbzoom{font-size:13px;min-width:48px;text-align:center;opacity:.8}",
  "#lbstage{position:relative;overflow:hidden;display:grid;place-items:center;min-height:0}",
  "#lbstage img,#lbstage video{max-width:96%;max-height:100%;object-fit:contain;user-select:none;transition:transform .12s}",
  "#lbstage img{cursor:grab}",
  "#lb.isvid .only-img{display:none}",
  ".lbnav{position:absolute;top:50%;transform:translateY(-50%);width:44px;height:44px;border-radius:50%;background:#0008;display:grid;place-items:center;z-index:3}",
  ".lbnav:hover{background:#000c;color:#fff}.lbnav.p{left:14px}.lbnav.n{right:14px}",
  "#lbcount{text-align:center;padding:10px;font-size:13px;opacity:.75}",
  "#toasts{position:fixed;right:16px;bottom:16px;display:grid;gap:8px;z-index:70;width:min(340px,calc(100% - 32px))}",
  ".toast{background:var(--c3);color:var(--tx);border-left:4px solid var(--accent);border-radius:8px;padding:10px 12px;display:flex;gap:10px;align-items:center;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.4)}",
  ".toast.err{border-color:var(--danger)}.toast.err{cursor:default}",
  ".toast div{line-height:1.25;min-width:0}.toast b{display:block;color:var(--hd)}.toast span{display:block;color:var(--mu);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  "#drop{position:fixed;inset:0;background:color-mix(in srgb,var(--accent) 20%,transparent);border:3px dashed var(--accent);display:grid;place-items:center;font-size:22px;z-index:45;pointer-events:none;color:var(--hd)}",
  "@media (max-width:760px){",
  " #app{grid-template-columns:1fr}.rz{display:none}",
  " #app.chatting aside{display:none}#app:not(.chatting) main{display:none}",
  " header .back{display:grid}.set{grid-template-columns:1fr}.set nav{grid-auto-flow:column;overflow:auto}",
  " .msg{padding-right:16px}",
  "}",
  "@media (prefers-reduced-motion:reduce){*{transition:none!important}}",
  "</style>",
  "</head>",
  "<body>",
  "<section id=\"auth\" hidden>",
  "  <div class=\"authcard\">",
  "    <div class=\"logo\" data-i=\"chat\" data-s=\"28\"></div>",
  "    <h1>Bot Chat</h1>",
  "    <p>Chat as your Telegram bot, with people and groups.</p>",
  "    <div class=\"tabs\"><button type=\"button\" id=\"tIn\" class=\"on\">Sign in</button><button type=\"button\" id=\"tUp\">Sign up</button></div>",
  "    <form id=\"fIn\">",
  "      <input type=\"text\" id=\"inU\" placeholder=\"Username\" autocomplete=\"username\" required>",
  "      <input type=\"password\" id=\"inP\" placeholder=\"Password\" autocomplete=\"current-password\" required>",
  "      <button class=\"btn\">Sign in</button>",
  "    </form>",
  "    <form id=\"fUp\" hidden>",
  "      <input type=\"text\" id=\"upU\" placeholder=\"Choose a username\" autocomplete=\"username\" required>",
  "      <input type=\"password\" id=\"upP\" placeholder=\"Choose a password (6+ characters)\" autocomplete=\"new-password\" required>",
  "      <input type=\"password\" id=\"upT\" placeholder=\"Bot token from @BotFather\" autocomplete=\"off\" required>",
  "      <button class=\"btn\">Create account</button>",
  "    </form>",
  "  </div>",
  "</section>",
  "",
  "<div id=\"app\" hidden>",
  "  <aside>",
  "    <div class=\"sh\" title=\"Search (Ctrl+K)\"><span class=\"i\" data-i=\"search\" data-s=\"16\"></span><input type=\"text\" id=\"q\" placeholder=\"Search chats, messages, people\" autocomplete=\"off\" aria-label=\"Search chats, messages, people\"></div>",
  "    <div id=\"list\"></div>",
  "    <div class=\"me\">",
  "      <span id=\"meav\"></span>",
  "      <div class=\"cm\"><b id=\"meName\"></b><small id=\"meUser\"></small></div>",
  "      <button class=\"ib\" id=\"bBell\" title=\"Notifications on or off\"></button>",
  "      <button class=\"ib keep\" id=\"bSet\" title=\"Settings (Ctrl+,)\" data-i=\"sliders\"></button>",
  "      <button class=\"ib\" id=\"bHelp\" title=\"Keyboard shortcuts (?)\" data-i=\"help\"></button>",
  "      <button class=\"ib\" id=\"out\" title=\"Sign out\" data-i=\"logout\"></button>",
  "    </div>",
  "  </aside>",
  "  <div class=\"rz\" id=\"rz\" role=\"separator\" aria-orientation=\"vertical\" aria-label=\"Resize sidebar\" tabindex=\"0\" title=\"Drag to resize, double-click to reset\"></div>",
  "  <main>",
  "    <div id=\"nbanner\" hidden><span>Turn on desktop notifications to hear about new messages when this tab is in the background.</span><button id=\"nbOn\">Enable</button><button id=\"nbNo\">Not now</button></div>",
  "    <header>",
  "      <button class=\"ib back\" id=\"back\" title=\"Back\" data-i=\"chevL\"></button>",
  "      <button class=\"ib\" id=\"bSide\" title=\"Collapse sidebar (Ctrl+B)\" data-i=\"sidebar\"></button>",
  "      <span id=\"hIc\"></span><b id=\"title\"></b><span class=\"sep\" id=\"hsep\"></span><span id=\"sub\"></span>",
  "      <button class=\"ib\" id=\"bMedia\" title=\"Shared media (Alt+M)\" data-i=\"grid\"></button>",
  "      <button class=\"ib\" id=\"bMute\" title=\"Mute this chat\"></button>",
  "      <button class=\"ib\" id=\"bInfo\" title=\"Chat info (Alt+I)\" data-i=\"info\"></button>",
  "    </header>",
  "    <div id=\"msgs\"></div>",
  "    <div id=\"up\" hidden><span id=\"upT\"></span><progress id=\"upP2\" max=\"1\" value=\"0\"></progress></div>",
  "    <div id=\"ctxbar\" hidden><span id=\"cbT\"></span><button class=\"ib\" id=\"cbX\" title=\"Cancel (Esc)\" data-i=\"x\" data-s=\"16\"></button></div>",
  "    <footer id=\"comp\" hidden>",
  "      <input type=\"file\" id=\"pickM\" accept=\"image/*,video/*\" multiple hidden>",
  "      <input type=\"file\" id=\"pickF\" multiple hidden>",
  "      <div id=\"amenu\" hidden><button class=\"mi\" id=\"aM\"><span data-i=\"image\"></span>Photo or video</button><button class=\"mi\" id=\"aF\"><span data-i=\"file\"></span>File</button><button class=\"mi\" id=\"aP\"><span data-i=\"poll\"></span>Poll</button></div>",
  "      <div class=\"cbox\">",
  "        <button class=\"ib\" id=\"attach\" title=\"Attach (Ctrl+U)\" data-i=\"plus\" data-s=\"22\"></button>",
  "        <textarea id=\"text\" rows=\"1\" placeholder=\"Message\" aria-label=\"Message\"></textarea>",
  "        <button class=\"ib go\" id=\"send\" title=\"Send (Enter)\" data-i=\"send\"></button>",
  "      </div>",
  "    </footer>",
  "  </main>",
  "</div>",
  "",
  "<div id=\"modal\" hidden></div>",
  "<div id=\"lb\" hidden>",
  "  <div class=\"lbtop\">",
  "    <div id=\"lbwho\"></div>",
  "    <span class=\"only-img\" style=\"display:flex;gap:2px\">",
  "      <button class=\"ib\" data-vt=\"zout\" title=\"Zoom out (-)\" data-i=\"zoomOut\"></button><span id=\"lbzoom\">100%</span><button class=\"ib\" data-vt=\"zin\" title=\"Zoom in (+)\" data-i=\"zoomIn\"></button>",
  "      <button class=\"ib\" data-vt=\"fit\" title=\"Fit to screen (0)\" data-i=\"maximize\"></button>",
  "      <button class=\"ib\" data-vt=\"actual\" title=\"Actual size (1)\"><b style=\"font-size:12px\">1:1</b></button>",
  "      <button class=\"ib\" data-vt=\"rot\" title=\"Rotate (R)\" data-i=\"rotate\"></button>",
  "      <button class=\"ib\" data-vt=\"copy\" title=\"Copy image (C)\" data-i=\"copy\"></button>",
  "    </span>",
  "    <button class=\"ib\" data-vt=\"jump\" title=\"Show in chat (J)\" data-i=\"locate\"></button>",
  "    <button class=\"ib\" data-vt=\"grid\" title=\"All media (G)\" data-i=\"grid\"></button>",
  "    <a class=\"ib\" id=\"lbOpen\" target=\"_blank\" rel=\"noopener\" title=\"Open original\" data-i=\"external\" style=\"color:#ddd\"></a>",
  "    <a class=\"ib\" id=\"lbDl\" title=\"Download (D)\" data-i=\"download\" style=\"color:#ddd\"></a>",
  "    <button class=\"ib\" data-vt=\"close\" title=\"Close (Esc)\" data-i=\"x\"></button>",
  "  </div>",
  "  <div id=\"lbstage\"></div>",
  "  <button class=\"lbnav p\" data-vt=\"prev\" title=\"Previous (Left arrow)\" data-i=\"chevL\" data-s=\"26\"></button>",
  "  <button class=\"lbnav n\" data-vt=\"next\" title=\"Next (Right arrow)\" data-i=\"chevR\" data-s=\"26\"></button>",
  "  <div id=\"lbcount\"></div>",
  "</div>",
  "<div id=\"ctx\" class=\"ctx\" hidden></div>",
  "<div id=\"toasts\"></div>",
  "<div id=\"drop\" hidden>Drop files to send</div>",
  "",
  "<script>",
  "const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], enc = encodeURIComponent;",
  "",
  "// ---------- icons (inline SVG) ----------",
  "const I = {",
  "  send:'<line x1=\"22\" y1=\"2\" x2=\"11\" y2=\"13\"/><polygon points=\"22 2 15 22 11 13 2 9 22 2\"/>',",
  "  plus:'<line x1=\"12\" y1=\"5\" x2=\"12\" y2=\"19\"/><line x1=\"5\" y1=\"12\" x2=\"19\" y2=\"12\"/>',",
  "  x:'<line x1=\"18\" y1=\"6\" x2=\"6\" y2=\"18\"/><line x1=\"6\" y1=\"6\" x2=\"18\" y2=\"18\"/>',",
  "  reply:'<polyline points=\"9 14 4 9 9 4\"/><path d=\"M20 20v-7a4 4 0 0 0-4-4H4\"/>',",
  "  trash:'<polyline points=\"3 6 5 6 21 6\"/><path d=\"M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6\"/><path d=\"M10 11v6M14 11v6\"/><path d=\"M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2\"/>',",
  "  edit:'<path d=\"M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z\"/>',",
  "  copy:'<rect x=\"9\" y=\"9\" width=\"13\" height=\"13\" rx=\"2\"/><path d=\"M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1\"/>',",
  "  sliders:'<line x1=\"4\" y1=\"21\" x2=\"4\" y2=\"14\"/><line x1=\"4\" y1=\"10\" x2=\"4\" y2=\"3\"/><line x1=\"12\" y1=\"21\" x2=\"12\" y2=\"12\"/><line x1=\"12\" y1=\"8\" x2=\"12\" y2=\"3\"/><line x1=\"20\" y1=\"21\" x2=\"20\" y2=\"16\"/><line x1=\"20\" y1=\"12\" x2=\"20\" y2=\"3\"/><line x1=\"1\" y1=\"14\" x2=\"7\" y2=\"14\"/><line x1=\"9\" y1=\"8\" x2=\"15\" y2=\"8\"/><line x1=\"17\" y1=\"16\" x2=\"23\" y2=\"16\"/>',",
  "  bell:'<path d=\"M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9\"/><path d=\"M13.73 21a2 2 0 0 1-3.46 0\"/>',",
  "  bellOff:'<path d=\"M13.73 21a2 2 0 0 1-3.46 0\"/><path d=\"M18.63 13A17.89 17.89 0 0 1 18 8\"/><path d=\"M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14\"/><path d=\"M18 8a6 6 0 0 0-9.33-5\"/><line x1=\"1\" y1=\"1\" x2=\"23\" y2=\"23\"/>',",
  "  logout:'<path d=\"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4\"/><polyline points=\"16 17 21 12 16 7\"/><line x1=\"21\" y1=\"12\" x2=\"9\" y2=\"12\"/>',",
  "  search:'<circle cx=\"11\" cy=\"11\" r=\"8\"/><line x1=\"21\" y1=\"21\" x2=\"16.65\" y2=\"16.65\"/>',",
  "  user:'<path d=\"M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2\"/><circle cx=\"12\" cy=\"7\" r=\"4\"/>',",
  "  users:'<path d=\"M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/><path d=\"M23 21v-2a4 4 0 0 0-3-3.87\"/><path d=\"M16 3.13a4 4 0 0 1 0 7.75\"/>',",
  "  channel:'<path d=\"M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1z\"/><path d=\"M16 8a5 5 0 0 1 0 8\"/>',",
  "  file:'<path d=\"M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z\"/><polyline points=\"13 2 13 9 20 9\"/>',",
  "  download:'<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><polyline points=\"7 10 12 15 17 10\"/><line x1=\"12\" y1=\"15\" x2=\"12\" y2=\"3\"/>',",
  "  image:'<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><circle cx=\"8.5\" cy=\"8.5\" r=\"1.5\"/><polyline points=\"21 15 16 10 5 21\"/>',",
  "  chevL:'<polyline points=\"15 18 9 12 15 6\"/>', chevR:'<polyline points=\"9 18 15 12 9 6\"/>',",
  "  zoomIn:'<circle cx=\"11\" cy=\"11\" r=\"8\"/><line x1=\"21\" y1=\"21\" x2=\"16.65\" y2=\"16.65\"/><line x1=\"11\" y1=\"8\" x2=\"11\" y2=\"14\"/><line x1=\"8\" y1=\"11\" x2=\"14\" y2=\"11\"/>',",
  "  zoomOut:'<circle cx=\"11\" cy=\"11\" r=\"8\"/><line x1=\"21\" y1=\"21\" x2=\"16.65\" y2=\"16.65\"/><line x1=\"8\" y1=\"11\" x2=\"14\" y2=\"11\"/>',",
  "  rotate:'<polyline points=\"23 4 23 10 17 10\"/><path d=\"M20.49 15a9 9 0 1 1-2.12-9.36L23 10\"/>',",
  "  maximize:'<path d=\"M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3\"/>',",
  "  external:'<path d=\"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6\"/><polyline points=\"15 3 21 3 21 9\"/><line x1=\"10\" y1=\"14\" x2=\"21\" y2=\"3\"/>',",
  "  grid:'<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\"/>',",
  "  info:'<circle cx=\"12\" cy=\"12\" r=\"10\"/><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"12\"/><line x1=\"12\" y1=\"8\" x2=\"12.01\" y2=\"8\"/>',",
  "  help:'<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3\"/><line x1=\"12\" y1=\"17\" x2=\"12.01\" y2=\"17\"/>',",
  "  play:'<polygon points=\"6 3 20 12 6 21 6 3\" fill=\"currentColor\"/>',",
  "  sidebar:'<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><line x1=\"9\" y1=\"3\" x2=\"9\" y2=\"21\"/>',",
  "  locate:'<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 2v3M12 19v3M2 12h3M19 12h3\"/>',",
  "  clock:'<circle cx=\"12\" cy=\"12\" r=\"10\"/><polyline points=\"12 6 12 12 16 14\"/>',",
  "  check:'<polyline points=\"20 6 9 17 4 12\"/>',",
  "  smile:'<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M8 14s1.5 2 4 2 4-2 4-2\"/><line x1=\"9\" y1=\"9\" x2=\"9.01\" y2=\"9\"/><line x1=\"15\" y1=\"9\" x2=\"15.01\" y2=\"9\"/>',",
  "  poll:'<line x1=\"18\" y1=\"20\" x2=\"18\" y2=\"10\"/><line x1=\"12\" y1=\"20\" x2=\"12\" y2=\"4\"/><line x1=\"6\" y1=\"20\" x2=\"6\" y2=\"14\"/>',",
  "  video:'<polygon points=\"23 7 16 12 23 17 23 7\"/><rect x=\"1\" y=\"5\" width=\"15\" height=\"14\" rx=\"2\"/>',",
  "  palette:'<circle cx=\"13.5\" cy=\"6.5\" r=\"1\"/><circle cx=\"17.5\" cy=\"10.5\" r=\"1\"/><circle cx=\"8.5\" cy=\"7.5\" r=\"1\"/><circle cx=\"6.5\" cy=\"12.5\" r=\"1\"/><path d=\"M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99a1.5 1.5 0 0 1 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9z\"/>',",
  "  keyboard:'<rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"2\"/><path d=\"M6 9h.01M10 9h.01M14 9h.01M18 9h.01M7 15h10\"/>',",
  "  link:'<path d=\"M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71\"/><path d=\"M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71\"/>',",
  "  chat:'<path d=\"M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z\"/>',",
  "  gear:'<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z\"/>',",
  "};",
  "const ic = (n, s = 18) => `<svg class=\"i\" width=\"${s}\" height=\"${s}\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">${I[n]}</svg>`;",
  "const paintIcons = () => $$('[data-i]').forEach(e => { if (!e.firstChild || e.dataset.p !== e.dataset.i) { e.insertAdjacentHTML('afterbegin', ic(e.dataset.i, +e.dataset.s || 18)); e.dataset.p = e.dataset.i; } });",
  "",
  "// ---------- preferences ----------",
  "const DEF = { theme:'dark', accent:'#5865f2', font:15, density:'cozy', radius:8, clock24:false, desktop:true, sound:true, tone:'ping', volume:.5,",
  "  muted:[], gif:true, compress:true, imgSize:400, sbw:300, sbwLast:300 };",
  "let prefs = { ...DEF, ...JSON.parse(localStorage.getItem('prefs') || '{}') };",
  "const savePrefs = () => localStorage.setItem('prefs', JSON.stringify(prefs));",
  "function applyPrefs() {",
  "  const d = document.documentElement;",
  "  d.dataset.theme = prefs.theme === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : prefs.theme;",
  "  d.style.setProperty('--accent', prefs.accent); d.style.setProperty('--fs', prefs.font + 'px'); d.style.setProperty('--r', prefs.radius + 'px');",
  "  document.body.classList.toggle('compact', prefs.density === 'compact');",
  "}",
  "applyPrefs(); matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyPrefs);",
  "",
  "// ---------- state & helpers ----------",
  "let user, me, chats = {}, active = null, msgs = [], replyTo = null, editing = null, es, menuMsg = null;",
  "const esc = s => String(s == null ? '' : s).replace(/[&<>\"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));",
  "const linkify = s => esc(s)",
  "  .replace(/(https?:\\/\\/[^\\s<]+)/g, u => {",
  "    const m = u.match(/^https?:\\/\\/t\\.me\\/(?:c\\/(\\d+)(?:\\/(\\d+))?\\/?|([A-Za-z0-9_]{4,32})\\/?)?(\\?.*)?$/);",
  "    if (m && (m[1] || m[3])) return `<a href=\"${u}\" data-tme=\"${m[1] ? \'c\' + m[1] + (m[2] ? \'/\' + m[2] : \'\') : m[3]}\" target=\"_blank\" rel=\"noopener\">${u}</a>`;",
  "    return `<a href=\"${u}\" target=\"_blank\" rel=\"noopener\">${u}</a>`;",
  "  })",
  "  .replace(/(^|[^\\/\\w])@([A-Za-z0-9_]{5,32})\\b/g, '$1<a href=\"#\" data-tme=\"$2\">@$2</a>');",
  "async function openRef(ref) {",
  "  if (!ref) return;",
  "  let v = ref, mid = null;",
  "  if (/^c\\d+(\\/\\d+)?$/.test(ref)) { const a = ref.slice(1).split(\'/\'); v = \'-100\' + a[0]; mid = a[1] || null; }",
  "  try {",
  "    if (chats[v]) return openChat(v).then(() => mid && jumpTo(mid));",
  "    const { chat } = await j(\'/api/open\', { ref: v });",
  "    chats[chat.id] = chat;",
  "    openChat(chat.id).then(() => mid && jumpTo(mid));",
  "  } catch (x) { toast(x.message); }",
  "}",
  "const hm = d => new Date(d * 1000).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit', hour12: !prefs.clock24});",
  "const hue = s => Math.abs([...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % 360;",
  "const fmt = n => !n ? '' : n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : (n / 1048576).toFixed(1) + ' MB';",
  "const sameDay = (a, b) => new Date(a * 1000).toDateString() === new Date(b * 1000).toDateString();",
  "function dayLabel(d) {",
  "  const t = Date.now() / 1000, x = new Date(d * 1000);",
  "  return sameDay(d, t) ? 'Today' : sameDay(d, t - 86400) ? 'Yesterday' : x.toLocaleDateString([], {day:'numeric', month:'long', year: x.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'});",
  "}",
  "function toast(msg, kind = 'err') {",
  "  const t = document.createElement('div'); t.className = 'toast ' + kind; t.setAttribute('role', 'alert');",
  "  t.innerHTML = `<div><span style=\"color:var(--tx)\">${esc(msg)}</span></div>`; $('#toasts').append(t); setTimeout(() => t.remove(), kind === 'err' ? 6000 : 3000);",
  "}",
  "async function j(url, body) {",
  "  const r = await fetch(url, body === undefined ? {} : { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(body) });",
  "  const d = await r.json().catch(() => ({}));",
  "  if (!r.ok) throw new Error(d.error || r.statusText);",
  "  return d;",
  "}",
  "function av(id, name, size, o = {}) {",
  "  const ini = (String(name || '?').trim().split(/\\s+/).slice(0, 2).map(w => [...w][0]).join('') || '?').toUpperCase();",
  "  return `<span class=\"av\" style=\"--s:${size}px;background:hsl(${hue(id)} 45% 45%)\">${esc(ini)}<img src=\"/api/avatar/${id}?${o.user ? 'u=1&' : ''}${o.big ? 'big=1&' : ''}${o.ts ? 'ts=' + o.ts : ''}\" alt=\"\" loading=\"lazy\" onerror=\"this.remove()\"></span>`;",
  "}",
  "const typeIcon = t => t === 'private' ? 'user' : t === 'channel' ? 'channel' : 'users';",
  "const isPrev = f => ['photo', 'video', 'animation'].includes(f.kind) || (f.kind === 'document' && /^(image|video)\\//.test(f.mime || ''));",
  "const isVid = f => f.kind === 'video' || f.kind === 'animation' || /^video\\//.test(f.mime || '');",
  "",
  "// ---------- auth ----------",
  "const tab = up => { $('#fIn').hidden = up; $('#fUp').hidden = !up; $('#tIn').classList.toggle('on', !up); $('#tUp').classList.toggle('on', up); };",
  "$('#tIn').onclick = () => tab(false); $('#tUp').onclick = () => tab(true);",
  "$('#fIn').onsubmit = async e => { e.preventDefault(); try { enter(await j('/api/signin', {username: $('#inU').value, password: $('#inP').value})); $('#inP').value = ''; } catch (x) { toast(x.message); } };",
  "$('#fUp').onsubmit = async e => { e.preventDefault(); try { enter(await j('/api/signup', {username: $('#upU').value, password: $('#upP').value, token: $('#upT').value})); $('#upP').value = $('#upT').value = ''; } catch (x) { toast(x.message); } };",
  "const signOut = async () => { await j('/api/signout', {}); location.reload(); };",
  "$('#out').onclick = signOut;",
  "",
  "function enter(s) {",
  "  user = s.user; me = s.me; chats = {}; s.chats.forEach(c => chats[c.id] = c); active = null;",
  "  $('#auth').hidden = true; $('#app').hidden = false;",
  "  $('#meav').innerHTML = av(me.id, me.name, 32, {user: true});",
  "  $('#meName').textContent = me.name; $('#meUser').textContent = '@' + me.username;",
  "  setSb(prefs.sbw); leaveChat(true); bellBtn(); banner(); connect();",
  "}",
  "async function init() { paintIcons(); const s = await j('/api/me'); s.user ? enter(s) : ($('#auth').hidden = false); }",
  "",
  "// ---------- notifications ----------",
  "let audioCtx;",
  "addEventListener('pointerdown', () => { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch {} }, { once: true });",
  "const TONES = { ping: [[880, 0, .12]], chime: [[660, 0, .15], [990, .14, .22]], pop: [[320, 0, .07], [480, .05, .09]] };",
  "function playTone() {",
  "  try {",
  "    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume();",
  "    for (const [f, at, len] of TONES[prefs.tone] || TONES.ping) {",
  "      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t0 = audioCtx.currentTime + at;",
  "      o.frequency.value = f; o.connect(g); g.connect(audioCtx.destination);",
  "      g.gain.setValueAtTime(.2 * prefs.volume, t0); g.gain.exponentialRampToValueAtTime(.0005, t0 + len + .12); o.start(t0); o.stop(t0 + len + .15);",
  "    }",
  "  } catch {}",
  "}",
  "const canOS = () => 'Notification' in window;",
  "function bellBtn() {",
  "  const on = prefs.desktop || prefs.sound; const b = $('#bBell');",
  "  b.innerHTML = ic(on ? 'bell' : 'bellOff'); b.classList.toggle('on', on);",
  "}",
  "$('#bBell').onclick = () => { const on = prefs.desktop || prefs.sound; prefs.desktop = prefs.sound = !on; savePrefs(); bellBtn(); banner(); toast(on ? 'Notifications muted' : 'Notifications on', 'ok'); };",
  "function banner() { $('#nbanner').hidden = !(prefs.desktop && canOS() && Notification.permission === 'default' && !sessionStorage.getItem('nb')); }",
  "$('#nbOn').onclick = async () => { await askPerm(); banner(); };",
  "$('#nbNo').onclick = () => { sessionStorage.setItem('nb', '1'); banner(); };",
  "async function askPerm() { if (canOS()) { const p = await Notification.requestPermission(); if (p === 'denied') toast('Notifications are blocked. Allow them from the site settings in your browser address bar.'); } }",
  "function osNotify(title, body, c) {",
  "  if (!canOS() || Notification.permission !== 'granted') return false;",
  "  try { const n = new Notification(title, { body, icon: c ? '/api/avatar/' + c.id : undefined, tag: c ? 'c' + c.id : 'test' }); n.onclick = () => { focus(); if (c) openChat(c.id); n.close(); }; return true; } catch { return false; }",
  "}",
  "const previewText = m => m.text || (m.file ? ({photo:'Photo', video:'Video', voice:'Voice message', sticker:'Sticker', animation:'GIF'}[m.file.kind] || m.file.name) : m.poll ? 'Poll: ' + m.poll.question : '');",
  "function notify(c, m) {",
  "  if (m.out || m.svc || prefs.muted.includes(String(c.id))) return;",
  "  const focused = document.hasFocus() && !document.hidden;",
  "  if (focused && String(c.id) === String(active)) return;",
  "  if (prefs.sound) playTone();",
  "  const title = c.type === 'private' ? c.title : `${m.from} in ${c.title}`;",
  "  if (focused) { // in-app toast",
  "    const t = document.createElement('div'); t.className = 'toast';",
  "    t.innerHTML = `${av(c.id, c.title, 36)}<div><b>${esc(title)}</b><span>${esc(previewText(m))}</span></div>`;",
  "    t.onclick = () => { openChat(c.id); t.remove(); }; $('#toasts').append(t); setTimeout(() => t.remove(), 6000);",
  "  } else if (prefs.desktop) osNotify(title, previewText(m), c);",
  "}",
  "function connect() {",
  "  if (es) es.close();",
  "  es = new EventSource('/api/events');",
  "  es.onmessage = ev => {",
  "    const d = JSON.parse(ev.data);",
  "    if (d.type === 'error') return toast(d.error);",
  "    const c = d.chat, isActive = String(c.id) === String(active);",
  "    if (d.type === 'del') { if (isActive) { msgs = msgs.filter(x => x.id !== d.id); renderMsgs(); } chats[c.id] = c; return renderList(); }",
  "    if (isActive) {",
  "      if (document.hasFocus() && !document.hidden) { c.unread = 0; fetch('/api/chat/' + enc(c.id)); }",
  "      const i = msgs.findIndex(x => x.id === d.msg.id);",
  "      if (i >= 0) msgs[i] = d.msg; else { msgs.push(d.msg); msgs.sort((a, b) => a.date - b.date || (a.id - b.id || 0)); }",
  "      renderMsgs();",
  "    }",
  "    if (d.isNew) notify(c, d.msg);",
  "    chats[c.id] = c; renderList();",
  "  };",
  "}",
  "const markRead = () => { if (active !== null && chats[active] && chats[active].unread) { chats[active].unread = 0; fetch('/api/chat/' + enc(active)); renderList(); } };",
  "document.addEventListener('visibilitychange', () => { if (!document.hidden) markRead(); }); addEventListener('focus', markRead);",
  "setInterval(() => { if (!document.hidden && !$('#app').hidden) $$('.av img').forEach(i => { i.src = i.src.split('&ts=')[0] + '&ts=' + Date.now(); }); }, 30000);",
  "",
  "// ---------- sidebar ----------",
  "function visibleChats(qq) {",
  "  const q = (qq === undefined ? $(\'#q\').value : qq).trim().toLowerCase();",
  "  const l = Object.values(chats).filter(c => !q || c.title.toLowerCase().includes(q) || (c.username || \'\').toLowerCase().includes(q) || String(c.id).includes(q)).sort((a, b) => b.date - a.date);",
  "  return [[\'Direct messages\', c => c.type === \'private\'], [\'Groups\', c => /group/.test(c.type)], [\'Channels\', c => c.type === \'channel\']]",
  "    .map(([n, f]) => [n, l.filter(f)]).filter(s => s[1].length);",
  "}",
  "const flatChats = () => visibleChats().flatMap(s => s[1]);",
  "const hlq = (s, q) => { const e = esc(String(s)), x = esc(q).toLowerCase(); if (!x) return e; const lo = e.toLowerCase(); let i = lo.indexOf(x), out = \'\', f = 0; while (i >= 0) { out += e.slice(f, i) + \'<mark>\' + e.slice(i, i + x.length) + \'</mark>\'; f = i + x.length; i = lo.indexOf(x, f); } return out + e.slice(f); };",
  "function snip(t, q) { const i = t.toLowerCase().indexOf(q.toLowerCase()); if (i < 0) return t.length > 90 ? t.slice(0, 90) + \'…\' : t; const s = Math.max(0, i - 28); return (s ? \'…\' : \'\') + t.slice(s, i + 62) + (i + 62 < t.length ? \'…\' : \'\'); }",
  "function searchMsgs(q) { const ql = q.toLowerCase(), r = []; for (const c of Object.values(chats)) for (const m of c.msgs) if (!m.svc && m.text && m.text.toLowerCase().includes(ql)) r.push({ c, m }); return r.sort((a, b) => b.m.date - a.m.date).slice(0, 20); }",
  "function searchUsers(q) { const seen = new Map(); for (const c of Object.values(chats)) for (const m of c.msgs) { if (m.out || m.svc || !m.fromId || String(m.fromId) === String(me.id)) continue; const k = String(m.fromId); if (!seen.has(k)) seen.set(k, { id: k, name: m.from || \'Unknown\', username: m.fromUser || \'\', chatId: c.id }); } const ql = q.toLowerCase(); return [...seen.values()].filter(u => u.name.toLowerCase().includes(ql) || (\'@\' + u.username).toLowerCase().includes(ql)).slice(0, 10); }",
  "const chatRow = c => `",
  "    <div class=\"ci ${String(c.id) === String(active) ? \'on\' : \'\'} ${c.unread ? \'unr\' : \'\'}\" data-id=\"${esc(c.id)}\" title=\"${esc(c.title)}\">",
  "      ${av(c.id, c.title, 32)}<div class=\"cm\"><b>${esc(c.title)}</b><small>${esc(c.preview || c.type)}</small></div>",
  "      ${prefs.muted.includes(String(c.id)) ? `<span class=\"mt\">${ic(\'bellOff\', 14)}</span>` : \'\'}${c.unread ? `<span class=\"bd\">${c.unread}</span>` : \'\'}",
  "    </div>`;",
  "function searchHTML(q) {",
  "  let h = visibleChats(q).map(([n, l]) => `<div class=\"sec\">${n}</div>` + l.map(chatRow).join(\'\')).join(\'\');",
  "  if (q) {",
  "    const mh = searchMsgs(q), uh = searchUsers(q);",
  "    if (mh.length) h += \'<div class=\"sec\">Messages</div>\' + mh.map(({ c, m }) => `<div class=\"ci\" data-mid=\"${m.id}\" data-cid=\"${esc(c.id)}\" title=\"In ${esc(c.title)}\">${av(c.id, c.title, 32)}<div class=\"cm\"><b>${esc(c.title)}</b><small>${hlq(snip(m.text, q), q)}</small></div></div>`).join(\'\');",
  "    if (uh.length) h += \'<div class=\"sec\">People</div>\' + uh.map(u => `<div class=\"ci\" data-uid=\"${esc(u.id)}\" data-uc=\"${esc(u.chatId)}\">${av(u.id, u.name, 32)}<div class=\"cm\"><b>${hlq(u.name, q)}</b><small>${u.username ? \'@\' + hlq(u.username, q) : \'View profile\'}</small></div></div>`).join(\'\');",
  "  }",
  "  return h || `<p class=\"none\">${q ? \'Nothing found. Messages and people are matched in the history already loaded here.\' : \'No chats yet. Message your bot from Telegram, add it to a group, or type a chat ID or @username above and press Enter.\'}</p>`;",
  "}",
  "function renderList() {",
  "  $(\'#list\').innerHTML = searchHTML($(\'#q\').value.trim());",
  "  const n = Object.values(chats).reduce((a, c) => a + (c.unread || 0), 0);",
  "  document.title = (n ? `(${n}) ` : \'\') + \'Bot Chat\';",
  "}",
  "let qT;",
  "$(\'#q\').oninput = () => { clearTimeout(qT); qT = setTimeout(renderList, 100); };",
  "function goResult(c) { if (!c) return; closeModal(); if (c.dataset.mid) openChat(c.dataset.cid).then(() => jumpTo(c.dataset.mid)); else if (c.dataset.uid) showInfo(c.dataset.uc, c.dataset.uid); else openChat(c.dataset.id); }",
  "$(\'#list\').onclick = e => goResult(e.target.closest(\'.ci\'));",
  "$(\'.sh\').onclick = () => $(\'#app\').classList.contains(\'cmp\') ? openSearch() : $(\'#q\').focus();",
  "function openSearch() {",
  "  openModal(`<h3>Search</h3><input type=\"text\" id=\"sq\" placeholder=\"Chats, messages, people\" autocomplete=\"off\"><div id=\"sres\"></div>`);",
  "  const inp = $(\'#sq\'), res = $(\'#sres\');",
  "  const run = () => { res.innerHTML = searchHTML(inp.value.trim()); };",
  "  inp.oninput = run; run(); inp.focus();",
  "  res.onclick = e => goResult(e.target.closest(\'.ci\'));",
  "  inp.onkeydown = e => { if (e.key === \'Enter\') { const f = res.querySelector(\'.ci\'); if (f) goResult(f); } };",
  "}",
  "$(\'#q\').onkeydown = async e => {",
  "  if (e.key !== \'Enter\') return;",
  "  const l = flatChats(), v = $(\'#q\').value.trim();",
  "  if (!v) return;",
  "  if (l.length) { openChat(l[0].id); $(\'#q\').value = \'\'; renderList(); return; }",
  "  const mh = searchMsgs(v), uh = searchUsers(v);",
  "  if (mh.length) openChat(mh[0].c.id).then(() => jumpTo(mh[0].m.id));",
  "  else if (uh.length) showInfo(uh[0].chatId, uh[0].id);",
  "  else try { const { chat } = await j(\'/api/open\', { ref: v }); chats[chat.id] = chat; $(\'#q\').value = \'\'; openChat(chat.id); } catch (x) { toast(x.message); }",
  "};",
  "// resizable + collapsible sidebar",
  "function setSb(w) {",
  "  w = w < 150 ? 72 : Math.min(Math.max(w, 220), 560); prefs.sbw = w; if (w > 72) prefs.sbwLast = w;",
  "  document.documentElement.style.setProperty('--sbw', w + 'px'); $('#app').classList.toggle('cmp', w <= 72); savePrefs();",
  "}",
  "const toggleSb = () => setSb(prefs.sbw <= 72 ? prefs.sbwLast || 300 : 72);",
  "$('#rz').onpointerdown = e => {",
  "  const rz = $('#rz'); rz.setPointerCapture(e.pointerId); rz.classList.add('drag');",
  "  rz.onpointermove = ev => setSb(ev.clientX);",
  "  rz.onpointerup = () => { rz.classList.remove('drag'); rz.onpointermove = rz.onpointerup = null; };",
  "};",
  "$('#rz').ondblclick = () => setSb(300);",
  "$('#rz').onkeydown = e => { if (e.key === 'ArrowLeft') { e.preventDefault(); setSb(prefs.sbw - 16); } if (e.key === 'ArrowRight') { e.preventDefault(); setSb(prefs.sbw + 16); } };",
  "$('#bSide').onclick = toggleSb;",
  "",
  "// ---------- chat open / leave ----------",
  "async function openChat(id) {",
  "  id = String(id); if (!chats[id]) return;",
  "  try { msgs = (await j('/api/chat/' + enc(id))).msgs; } catch (x) { return toast(x.message); }",
  "  active = id; clearCtx(); chats[id].unread = 0;",
  "  $('#app').classList.add('chatting'); $('#comp').hidden = false;",
  "  $('#text').placeholder = 'Message ' + (chats[id].type === 'private' ? '@' + (chats[id].username || chats[id].title) : chats[id].title);",
  "  headerFor(); renderList(); renderMsgs(true); $('#text').focus();",
  "}",
  "function leaveChat(silent) {",
  "  active = null; clearCtx(); $('#app').classList.remove('chatting'); $('#comp').hidden = true; headerFor(); renderList(); renderMsgs();",
  "}",
  "function headerFor() {",
  "  const c = chats[active], has = !!c;",
  "  ['#bMedia', '#bMute', '#bInfo', '#hsep'].forEach(s => $(s).hidden = !has);",
  "  $('#hIc').innerHTML = has ? `<span style=\"display:flex;align-items:center;gap:6px\">${av(c.id, c.title, 26)}${ic(typeIcon(c.type), 20)}</span>` : ''",
  "  $('#title').textContent = has ? c.title : 'Bot Chat'; $('#sub').textContent = has ? c.type + (c.username ? ' - @' + c.username : '') + ' - ' + c.id : '';",
  "  muteBtn();",
  "}",
  "function muteBtn() { const m = active !== null && prefs.muted.includes(String(active)); $('#bMute').innerHTML = ic(m ? 'bellOff' : 'bell'); $('#bMute').title = m ? 'Unmute this chat' : 'Mute this chat'; $('#bMute').classList.toggle('on', m); }",
  "$('#bMute').onclick = () => { const id = String(active), i = prefs.muted.indexOf(id); i >= 0 ? prefs.muted.splice(i, 1) : prefs.muted.push(id); savePrefs(); muteBtn(); renderList(); };",
  "$('#back').onclick = () => leaveChat();",
  "$('#bInfo').onclick = $('#title').onclick = () => active !== null && showInfo(active);",
  "$('#bMedia').onclick = () => active !== null && showShared('media');",
  "function stepChat(dir, unreadOnly) {",
  "  let l = flatChats(); if (unreadOnly) l = l.filter(c => c.unread || String(c.id) === String(active));",
  "  if (!l.length) return; const i = l.findIndex(c => String(c.id) === String(active));",
  "  openChat(l[(i + dir + l.length) % l.length].id);",
  "}",
  "",
  "// ---------- messages ----------",
  "function mediaHTML(f, m) {",
  "  if (!f) return '';",
  "  const u = '/api/file/' + enc(f.id), W = f.w || 320, H = f.h || 240, mx = prefs.imgSize;",
  "  const k = Math.min(mx / W, mx * .85 / H, 2), w = Math.max(Math.round(W * k), 120);",
  "  const box = inner => `<div class=\"att\" data-lb=\"${m.id}\" style=\"width:${w}px;aspect-ratio:${W}/${H}\">${inner}</div>`;",
  "  if (f.kind === 'photo') return box(`<img src=\"${u}\" loading=\"lazy\" alt=\"\">`);",
  "  if (f.kind === 'sticker') return `<div class=\"stk\"><img src=\"${u}\" loading=\"lazy\" alt=\"\"></div>`;",
  "  if (f.kind === 'animation') return box(prefs.gif ? `<video src=\"${u}\" autoplay loop muted playsinline></video>` : `${f.thumb ? `<img src=\"/api/file/${enc(f.thumb)}\" alt=\"\">` : ''}<span class=\"pl\"><i>${ic('play', 22)}</i></span>`);",
  "  if (f.kind === 'video') return box(`${f.thumb ? `<img src=\"/api/file/${enc(f.thumb)}\" alt=\"\">` : ''}<span class=\"pl\"><i>${ic('play', 22)}</i></span>${f.dur ? `<span class=\"dur\">${Math.floor(f.dur / 60)}:${String(f.dur % 60).padStart(2, '0')}</span>` : ''}`);",
  "  if (f.kind === 'video_note') return `<video class=\"vn\" src=\"${u}\" controls preload=\"metadata\" playsinline></video>`;",
  "  if (f.kind === 'voice' || f.kind === 'audio') return `<audio src=\"${u}\" controls preload=\"none\"></audio>`;",
  "  return `<div class=\"file\"><span class=\"fi\">${ic(isPrev(f) ? 'image' : 'file', 28)}</span><div class=\"fn\"><b>${esc(f.name)}</b><small>${fmt(f.size)}</small></div>",
  "    ${isPrev(f) ? `<button class=\"ib\" data-lb=\"${m.id}\" title=\"Preview\">${ic('maximize', 16)}</button>` : ''}<a class=\"ib\" href=\"${u}?dl=1&name=${enc(f.name)}\" title=\"Download\">${ic('download', 16)}</a></div>`;",
  "}",
  "function pollHTML(p) {",
  "  const total = p.total || 0;",
  "  return `<div class=\"poll\"><b>${esc(p.question)}</b>${p.closed ? '<span class=\"pbadge\">Closed</span>' : ''}${p.multiple ? '<span class=\"pbadge\">Multiple</span>' : ''}${!p.anonymous ? '<span class=\"pbadge\">Public</span>' : ''}`",
  "    + p.options.map(o => { const pct = total ? Math.round(o.votes * 100 / total) : 0;",
  "      return `<div class=\"po\"><div class=\"pob\" style=\"width:${pct}%\"></div><span>${esc(o.text)}</span><small>${pct}%${o.votes ? ' - ' + o.votes : ''}</small></div>`; }).join('')",
  "    + `<small class=\"pof\">${total} vote${total === 1 ? '' : 's'}${p.closed ? ' - final results' : ''}</small></div>`;",
  "}",
  "function msgHTML(m, first) {",
  "  const uid = m.out ? me.id : m.fromId, name = m.out ? me.name : m.from;",
  "  const edTag = m.edited ? (m.edits && m.edits.length ? `<button class=\"ed\" data-ed=\"${m.id}\" title=\"Show earlier versions\">(edited)</button>` : '<span class=\"ed\">(edited)</span>') : '';",
  "  const quote = m.reply ? `<div class=\"quote\" data-go=\"${m.reply.id}\"><span class=\"qi\">${ic('reply', 14)}</span><b>${esc(m.reply.from || 'Message')}</b><span>${esc((m.reply.text || '').slice(0, 100))}</span></div>` : '';",
  "  const head = first ? `<div class=\"hd\"><a class=\"nm ${m.out ? 'self' : ''}\" ${m.out || !uid ? '' : `data-u=\"${uid}\"`} style=\"--h:${hue(uid)}\">${esc(name || 'Unknown')}</a><time>${hm(m.date)}</time></div>` : '';",
  "  const gut = first ? `<a class=\"avb\" ${uid ? `data-u=\"${uid}\"` : ''}>${av(uid, name, 40, {user: true})}</a>` : `<time class=\"ht\">${hm(m.date)}</time>`;",
  "  const tools = `<div class=\"tools\"><button class=\"ib\" data-act=\"reply\" title=\"Reply\">${ic('reply', 16)}</button>${m.out && m.text ? `<button class=\"ib\" data-act=\"edit\" title=\"Edit\">${ic('edit', 16)}</button>` : ''}${m.text ? `<button class=\"ib\" data-act=\"copy\" title=\"Copy text\">${ic('copy', 16)}</button>` : ''}<button class=\"ib dg\" data-act=\"del\" title=\"Delete\">${ic('trash', 16)}</button></div>`;",
  "  const stat = m.out ? `<span class=\"stt\" title=\"Sent to Telegram\">${ic('check', 12)}</span>` : '';",
  "  const rcs = m.svc ? '' : `<div class=\"rcs${(m.reactions || []).length ? \'\' : \' emp\'}\">${(m.reactions || []).map(r => `<button class=\"rc${r.me ? ' on' : ''}\" data-rc=\"${esc(r.emoji)}\" title=\"${r.count} reaction${r.count > 1 ? 's' : ''}\">${r.emoji}${r.count > 1 ? `<span>${r.count}</span>` : ''}</button>`).join('')}<button class=\"rc add\" data-act=\"react\" title=\"Add reaction\">${ic('smile', 14)}</button></div>`;",
  "  return `<div class=\"msg ${first ? 'first' : ''}${m.pending ? ' pending' : ''}\" data-id=\"${m.id}\"><div class=\"gut\">${gut}</div><div>${head}${quote}${m.text ? `<div class=\"t\">${linkify(m.text)}${edTag}${stat}</div>` : ''}${mediaHTML(m.file, m)}${!m.text && (edTag || stat) ? `<div>${edTag}${stat}</div>` : ''}${m.poll ? pollHTML(m.poll) : ''}${rcs}</div>${tools}</div>`;",
  "}",
  "function renderMsgs(jump) {",
  "  const box = $('#msgs');",
  "  if (active === null) { box.innerHTML = `<div class=\"welcome\"><span style=\"color:var(--accent)\">${ic('chat', 44)}</span><b>Pick a conversation</b><span>Choose a chat on the left, or press <kbd>Ctrl</kbd> <kbd>K</kbd> to search. Press <kbd>?</kbd> for all shortcuts.</span></div>`; return; }",
  "  const stick = jump || box.scrollHeight - box.scrollTop - box.clientHeight < 160, prevTop = box.scrollTop;",
  "  let html = '', prev = null;",
  "  msgs.forEach(m => {",
  "    if (!prev || !sameDay(prev.date, m.date)) html += `<div class=\"day\">${dayLabel(m.date)}</div>`;",
  "    if (m.svc) html += `<div class=\"svc\">${esc(m.text)}</div>`;",
  "    else html += msgHTML(m, !(prev && !prev.svc && prev.out === m.out && prev.fromId === m.fromId && m.date - prev.date < 420 && sameDay(prev.date, m.date) && !m.reply));",
  "    prev = m;",
  "  });",
  "  box.innerHTML = html || `<div class=\"welcome\"><b>No messages yet</b><span>Messages that arrive while the server is running are saved here.</span></div>`;",
  "  box.scrollTop = stick ? box.scrollHeight : prevTop;",
  "}",
  "const msgById = id => msgs.find(x => x.id == id);",
  "function jumpTo(id) { const r = document.querySelector(`.msg[data-id=\"${id}\"]`); if (r) { r.scrollIntoView({block: 'center', behavior: 'smooth'}); r.classList.add('hl'); setTimeout(() => r.classList.remove('hl'), 1500); } }",
  "async function doAct(a, m) {",
  "  if (!m) return;",
  "  if (a === 'reply') setCtx('reply', m);",
  "  if (a === 'react') showPicker(m);",
  "  if (a === 'edit') setCtx('edit', m);",
  "  if (a === 'copy') navigator.clipboard.writeText(m.text).then(() => toast('Copied', 'ok'), () => {});",
  "  if (a === 'del' && confirm('Delete this message?')) try { await j('/api/delete', {chat_id: active, message_id: m.id}); } catch (x) { toast(x.message); }",
  "}",
  "const RCE = ['\u{1F44D}','\u{1F44E}','\u2764','\u{1F525}','\u{1F970}','\u{1F44F}','\u{1F601}','\u{1F914}','\u{1F631}','\u{1F389}','\u{1F64F}','\u{1F440}'];",
  "let rpick = null;",
  "function showPicker(m) {",
  "  closePicker();",
  "  const el = document.querySelector(`.msg[data-id=\"${m.id}\"]`);",
  "  rpick = document.createElement('div');",
  "  rpick.className = 'rpick';",
  "  rpick.innerHTML = RCE.map(e => `<button data-re=\"${e}\" title=\"React ${e}\">${e}</button>`).join('');",
  "  document.body.appendChild(rpick);",
  "  const r = el ? el.getBoundingClientRect() : { left: innerWidth / 2 - 100, top: innerHeight / 2, bottom: innerHeight / 2 + 40 };",
  "  rpick.style.left = Math.min(Math.max(8, r.left), innerWidth - rpick.offsetWidth - 8) + 'px';",
  "  rpick.style.top = (r.top < rpick.offsetHeight + 80 ? r.bottom + 6 : r.top - rpick.offsetHeight - 6) + 'px';",
  "  rpick.onclick = e => { const b = e.target.closest('[data-re]'); if (b) { closePicker(); toggleReact(m, b.dataset.re); } };",
  "  setTimeout(() => document.addEventListener('mousedown', pickOutside), 0);",
  "}",
  "const pickOutside = e => { if (rpick && !rpick.contains(e.target)) closePicker(); };",
  "function closePicker() { if (rpick) { rpick.remove(); rpick = null; document.removeEventListener('mousedown', pickOutside); } }",
  "async function toggleReact(m, emoji) {",
  "  if (!m || !emoji) return;",
  "  const mine = (m.reactions || []).some(r => r.me && r.emoji === emoji);",
  "  try {",
  "    await j('/api/react', { chat_id: active, message_id: m.id, emoji: mine ? '' : emoji });",
  "    const rs = (m.reactions || []).map(r => ({ ...r }));",
  "    const prev = rs.find(r => r.me);",
  "    if (prev) { prev.me = false; prev.count--; }",
  "    if (!mine) { const e = rs.find(r => r.emoji === emoji); if (e) { e.me = true; e.count++; } else rs.push({ emoji, count: 1, me: true }); }",
  "    m.reactions = rs.filter(r => r.count > 0);",
  "    renderMsgs(false);",
  "  } catch (x) { toast(x.message); }",
  "}",
  "$('#msgs').onclick = e => {",
  "  const act = e.target.closest('[data-act]'), lb = e.target.closest('[data-lb]'), u = e.target.closest('[data-u]'), g = e.target.closest('[data-go]'), ed = e.target.closest('[data-ed]'), rc = e.target.closest('[data-rc]'), tm = e.target.closest('[data-tme]');",
  "  if (act) doAct(act.dataset.act, msgById(act.closest('.msg').dataset.id));",
  "  else if (rc) toggleReact(msgById(rc.closest('.msg').dataset.id), rc.dataset.rc);",
  "  else if (tm) { e.preventDefault(); openRef(tm.dataset.tme); }",
  "  else if (lb) openViewer(lb.dataset.lb);",
  "  else if (u) showInfo(active, u.dataset.u);",
  "  else if (g) jumpTo(g.dataset.go);",
  "  else if (ed) showEdits(ed.dataset.ed);",
  "};",
  "$('#msgs').ondblclick = e => { const r = e.target.closest('.msg'); if (r && !e.target.closest('a,button,video,audio,.att,.file')) setCtx('reply', msgById(r.dataset.id)); };",
  "let ctxActions = {};",
  "function openCtx(html, x, y) {",
  "  ctxActions = {};",
  "  const c = $(\'#ctx\');",
  "  c.innerHTML = html; c.hidden = false;",
  "  c.style.left = Math.max(8, Math.min(x, innerWidth - c.offsetWidth - 8)) + \'px\';",
  "  c.style.top = Math.max(8, Math.min(y, innerHeight - c.offsetHeight - 8)) + \'px\';",
  "}",
  "const ctxBtn = (icon, label, fn, cls) => { const k = \'x\' + Object.keys(ctxActions).length; ctxActions[k] = fn; return `<button class=\"mi ${cls || \'\'}\" data-x=\"${k}\">${ic(icon, 16)}${label}</button>`; };",
  "function msgMenu(m, x, y) {",
  "  if (!m) return;",
  "  menuMsg = m;",
  "  openCtx(`<button class=\"mi\" data-a=\"reply\">${ic(\'reply\', 16)}Reply</button><button class=\"mi\" data-a=\"react\">${ic(\'smile\', 16)}React</button>${m.out && m.text ? `<button class=\"mi\" data-a=\"edit\">${ic(\'edit\', 16)}Edit message</button>` : \'\'}${m.text ? `<button class=\"mi\" data-a=\"copy\">${ic(\'copy\', 16)}Copy text</button>` : \'\'}${m.file ? `<a class=\"mi\" style=\"text-decoration:none\" href=\"/api/file/${enc(m.file.id)}?dl=1&name=${enc(m.file.name)}\">${ic(\'download\', 16)}Download</a>` : \'\'}${!m.out && m.fromId ? ctxBtn(\'user\', \'View profile\', () => showInfo(active, m.fromId)) : \'\'}<button class=\"mi dng\" data-a=\"del\">${ic(\'trash\', 16)}Delete message</button>`, x, y);",
  "}",
  "function chatMenu(c, x, y) {",
  "  const id = String(c.id), muted = prefs.muted.includes(id);",
  "  openCtx(ctxBtn(\'reply\', \'Open chat\', () => openChat(c.id)) + (c.unread ? ctxBtn(\'check\', \'Mark as read\', () => { c.unread = 0; fetch(\'/api/chat/\' + enc(c.id)); renderList(); }) : \'\') + ctxBtn(muted ? \'bell\' : \'bellOff\', muted ? \'Unmute\' : \'Mute\', () => { const i = prefs.muted.indexOf(id); i >= 0 ? prefs.muted.splice(i, 1) : prefs.muted.push(id); savePrefs(); muteBtn(); renderList(); }) + ctxBtn(\'user\', \'Info\', () => showInfo(c.id)) + ctxBtn(\'copy\', \'Copy chat ID\', () => navigator.clipboard.writeText(id).then(() => toast(\'Copied\', \'ok\'), () => {})), x, y);",
  "}",
  "const userMenu = (uid, x, y) => openCtx(ctxBtn(\'user\', \'View profile\', () => showInfo(active, uid)) + ctxBtn(\'copy\', \'Copy user ID\', () => navigator.clipboard.writeText(String(uid)).then(() => toast(\'Copied\', \'ok\'), () => {})), x, y);",
  "$(\'#msgs\').oncontextmenu = e => {",
  "  const r = e.target.closest(\'.msg\'); if (!r) return; e.preventDefault();",
  "  const m = msgById(r.dataset.id), ab = e.target.closest(\'.avb\');",
  "  if (ab && m && !m.out && m.fromId) return userMenu(m.fromId, e.clientX, e.clientY);",
  "  msgMenu(m, e.clientX, e.clientY);",
  "};",
  "$(\'#list\').oncontextmenu = e => { const r = e.target.closest(\'.ci\'); if (!r || !r.dataset.id || !chats[r.dataset.id]) return; e.preventDefault(); chatMenu(chats[r.dataset.id], e.clientX, e.clientY); };",
  "$(\'#title\').oncontextmenu = e => {",
  "  e.preventDefault(); if (active === null) return;",
  "  const id = String(active), muted = prefs.muted.includes(id);",
  "  openCtx(ctxBtn(\'user\', \'Chat info\', () => showInfo(active)) + ctxBtn(\'image\', \'Shared media\', () => showShared(\'media\')) + ctxBtn(muted ? \'bell\' : \'bellOff\', muted ? \'Unmute\' : \'Mute\', () => { const i = prefs.muted.indexOf(id); i >= 0 ? prefs.muted.splice(i, 1) : prefs.muted.push(id); savePrefs(); muteBtn(); renderList(); }), e.clientX, e.clientY);",
  "};",
  "$(\'#ctx\').onclick = e => { const b = e.target.closest(\'[data-a],[data-x]\'); $(\'#ctx\').hidden = true; if (!b) return; if (b.dataset.a) doAct(b.dataset.a, menuMsg); else if (ctxActions[b.dataset.x]) ctxActions[b.dataset.x](); };",
  "let lpTimer = null, lpFired = false;",
  "function bindLongPress(el, fn) {",
  "  el.addEventListener(\'touchstart\', e => { if (e.touches.length !== 1) return; const t = e.touches[0]; lpFired = false; lpTimer = setTimeout(() => { lpTimer = null; lpFired = true; fn(t.clientX, t.clientY); }, 500); }, { passive: true });",
  "  const cancel = () => { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } };",
  "  el.addEventListener(\'touchmove\', cancel, { passive: true }); el.addEventListener(\'touchend\', cancel); el.addEventListener(\'touchcancel\', cancel);",
  "}",
  "document.addEventListener(\'click\', e => { if (lpFired) { lpFired = false; e.stopPropagation(); e.preventDefault(); } }, true);",
  "bindLongPress($(\'#msgs\'), (x, y) => { const el = document.elementFromPoint(x, y); if (!el) return; const r = el.closest(\'.msg\'); if (!r) return; const m = msgById(r.dataset.id), ab = el.closest(\'.avb\'); if (ab && m && !m.out && m.fromId) userMenu(m.fromId, x, y); else msgMenu(m, x, y); });",
  "bindLongPress($(\'#list\'), (x, y) => { const el = document.elementFromPoint(x, y); const r = el && el.closest(\'.ci\'); if (r && r.dataset.id && chats[r.dataset.id]) chatMenu(chats[r.dataset.id], x, y); });",
"let hrT = null, hrEl = null;",
"$(\'#msgs\').addEventListener(\'pointerover\', e => { if (e.pointerType !== \'mouse\') return; const r = e.target.closest(\'.msg\'); if (!r || r === hrEl) return; clearTimeout(hrT); if (hrEl) hrEl.classList.remove(\'hreact\'); hrEl = r; hrT = setTimeout(() => { if (hrEl) hrEl.classList.add(\'hreact\'); }, 3000); });",
"$(\'#msgs\').addEventListener(\'pointerout\', e => { if (e.pointerType !== \'mouse\') return; const r = e.target.closest(\'.msg\'); if (r && r === hrEl && !r.contains(e.relatedTarget)) { clearTimeout(hrT); hrEl.classList.remove(\'hreact\'); hrEl = null; } });",
  "addEventListener('click', e => { if (!e.target.closest('#ctx')) $('#ctx').hidden = true; if (!e.target.closest('#amenu,#attach')) $('#amenu').hidden = true; });",
  "",
  "// reply / edit bar",
  "function setCtx(mode, m) {",
  "  clearCtx(); if (!m) return;",
  "  if (mode === 'reply') { replyTo = m; $('#cbT').innerHTML = `Replying to <b>${esc(m.out ? 'yourself' : m.from || 'message')}</b>`; }",
  "  else { editing = m; $('#cbT').innerHTML = `Editing message`; $('#text').value = m.text; $('#text').dispatchEvent(new Event('input')); }",
  "  $('#ctxbar').hidden = false; $('#text').focus();",
  "}",
  "function clearCtx() { if (editing) { $('#text').value = ''; $('#text').dispatchEvent(new Event('input')); } replyTo = editing = null; $('#ctxbar').hidden = true; }",
  "$('#cbX').onclick = clearCtx;",
  "",
  "// ---------- profile + history dialogs ----------",
  "function openModal(html, cls = '') {",
  "  const mo = $('#modal'); mo.hidden = false; mo.innerHTML = `<div class=\"card ${cls}\" role=\"dialog\" aria-modal=\"true\">${html}</div>`;",
  "  mo.onmousedown = e => { if (e.target === mo) closeModal(); }; paintIcons(); return mo.firstChild;",
  "}",
  "function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }",
  "async function showInfo(chat, userId) {",
  "  openModal('<small style=\"color:var(--mu)\">Loading...</small>');",
  "  try {",
  "    const d = await j(`/api/info?chat=${enc(chat)}${userId ? '&user=' + userId : ''}`);",
  "    const id = userId || chat, kind = d.kind === 'user' ? (d.bot ? 'Bot' : 'User') : d.kind;",
  "    const rows = [d.username && ['@' + d.username, 'Username'], d.bio && [d.bio, d.kind === 'user' || d.kind === 'private' ? 'Bio' : 'Description'],",
  "      d.members && [d.members, 'Members'], d.status && [d.title ? d.status + ' - ' + d.title : d.status, 'Role in this chat'], [d.id || id, 'ID'], d.invite && [d.invite, 'Invite link']].filter(Boolean);",
  "    const canMsg = userId && chats[userId];",
  "    let photos = [];",
  "    try { photos = (await j('/api/photos?user=' + enc(id))).photos || []; } catch {}",
  "    const big96 = av(id, d.name, 96, {big: true, user: !!userId, ts: Date.now()});",
  "    const avHtml = photos.length ? `<button class=\"pfbig\" data-pf=\"0\" title=\"View profile photos\">${big96}</button>` : big96;",
  "    const mo = openModal(`${avHtml}<h3>${esc(d.name || 'Unknown')}</h3><small>${esc(kind)}</small>",
  "      <div class=\"rows\">${rows.map(r => `<div>${linkify(String(r[0]))}<small>${r[1]}</small></div>`).join('')}</div>",
  "      ${photos.length ? `<small>Profile photos (${photos.length})</small><div class=\"grid pgrid\">${photos.map((p, i) => `<button data-pf=\"${i + 1}\" title=\"Profile photo ${i + 1}\"><img loading=\"lazy\" src=\"/api/file/${enc(p.small || p.large)}\" alt=\"\"></button>`).join('')}</div>` : ''}",
  "      <div class=\"btns\" style=\"justify-self:stretch\">${canMsg ? '<button class=\"btn\" id=\"msgU\">Message</button>' : ''}<button class=\"btn sec\" id=\"cl\">Close</button></div>`, 'prof');",
  "    $('#cl').onclick = closeModal; if (canMsg) $('#msgU').onclick = () => { closeModal(); openChat(userId); };",
  "    mo.querySelectorAll('[data-pf]').forEach(b => b.onclick = () => openPfpViewer(id, d.name, photos, +b.dataset.pf));",
  "  } catch (x) { closeModal(); toast(x.message); }",
  "}",
  "function showEdits(id) {",
  "  const m = msgById(id); if (!m) return;",
  "  const v = (t, at, label) => `<div class=\"ver\"><small>${label} - ${dayLabel(at)} ${hm(at)}</small><div>${esc(t || '(no text)')}</div></div>`;",
  "  openModal(`<h3>Edit history</h3>${(m.edits || []).map(e => v(e.text, e.at, 'Earlier version')).join('')}${v(m.text, m.editedAt || m.date, 'Current version')}<div class=\"btns\"><button class=\"btn sec\" id=\"cl\">Close</button></div>`);",
  "  $('#cl').onclick = closeModal;",
  "}",
  "function showShared(tabName) {",
  "  const items = msgs.filter(m => m.file && isPrev(m.file)), files = msgs.filter(m => m.file && !isPrev(m.file) && !['sticker', 'voice', 'video_note'].includes(m.file.kind)),",
  "    links = msgs.flatMap(m => (m.text.match(/https?:\\/\\/[^\\s<]+/g) || []).map(u => ({u, m})));",
  "  const tabs = [['media', 'Media', items.length], ['files', 'Files', files.length], ['links', 'Links', links.length]];",
  "  let body = '';",
  "  if (tabName === 'media') body = items.length ? `<div class=\"grid\">${items.slice().reverse().map(m => `<button data-lb=\"${m.id}\" title=\"${esc(m.file.name)}\">${isVid(m.file) && !m.file.thumb ? ic('video', 28) : `<img loading=\"lazy\" src=\"/api/file/${enc(m.file.thumb || m.file.id)}\" alt=\"\">`}</button>`).join('')}</div>` : '<p class=\"none\">No photos or videos in this chat yet.</p>';",
  "  if (tabName === 'files') body = files.length ? `<div class=\"lst\">${files.slice().reverse().map(m => `<a href=\"/api/file/${enc(m.file.id)}?dl=1&name=${enc(m.file.name)}\">${ic('file', 22)}<span class=\"fn\">${esc(m.file.name)}<small>${fmt(m.file.size)} - ${dayLabel(m.date)}</small></span>${ic('download', 16)}</a>`).join('')}</div>` : '<p class=\"none\">No files in this chat yet.</p>';",
  "  if (tabName === 'links') body = links.length ? `<div class=\"lst\">${links.slice().reverse().map(x => `<a href=\"${esc(x.u)}\" target=\"_blank\" rel=\"noopener\">${ic('link', 20)}<span class=\"fn\">${esc(x.u)}<small>${dayLabel(x.m.date)}</small></span></a>`).join('')}</div>` : '<p class=\"none\">No links in this chat yet.</p>';",
  "  const c = openModal(`<h3>Shared in ${esc(chats[active].title)}</h3><div class=\"segs\">${tabs.map(([k, l, n]) => `<button class=\"seg ${k === tabName ? 'on' : ''}\" data-t=\"${k}\">${l} (${n})</button>`).join('')}</div>${body}<div class=\"btns\"><button class=\"btn sec\" id=\"cl\">Close</button></div>`, 'wide');",
  "  c.onclick = e => { const t = e.target.closest('[data-t]'), lb = e.target.closest('[data-lb]'); if (t) showShared(t.dataset.t); if (lb) openViewer(lb.dataset.lb); };",
  "  $('#cl').onclick = closeModal;",
  "}",
  "",
  "// ---------- media viewer ----------",
  "const vw = { items: [], i: 0, s: 1, r: 0, tx: 0, ty: 0 };",
  "const lbOpen = () => !$('#lb').hidden;",
  "function openViewer(mid) {",
  "  vw.pfp = false;",
  "  vw.items = msgs.filter(m => m.file && isPrev(m.file)).map(m => ({ mid: m.id, f: m.file, from: m.out ? me.name : m.from, fromId: m.out ? me.id : m.fromId, date: m.date }));",
  "  vw.i = vw.items.findIndex(x => x.mid == mid); if (vw.i < 0) return;",
  "  $('#lb').hidden = false; showItem();",
  "}",
  "function openPfpViewer(uid, name, photos, i) {",
  "  vw.pfp = true;",
  "  vw.items = photos.map(p => ({ f: { kind: 'photo', id: p.large, name: 'profile photo.jpg' }, from: name, fromId: uid, date: 0 }));",
  "  vw.i = i; $('#lb').hidden = false; showItem();",
  "}",
  "function showItem() {",
  "  const it = vw.items[vw.i], f = it.f, u = '/api/file/' + enc(f.id);",
  "  vw.s = 1; vw.r = 0; vw.tx = vw.ty = 0;",
  "  $('#lb').classList.toggle('isvid', isVid(f));",
  "  $('#lbstage').innerHTML = isVid(f) ? `<video src=\"${u}\" controls autoplay playsinline></video>` : `<img src=\"${u}\" alt=\"\" draggable=\"false\">`;",
  "  $('#lbwho').innerHTML = `${av(it.fromId, it.from, 34, {user: true})}<div><b>${esc(it.from || 'Unknown')}</b><small>${it.date ? dayLabel(it.date) + ' at ' + hm(it.date) : 'Profile photo'}</small></div>`;",
  "  $('#lbcount').textContent = `${vw.i + 1} of ${vw.items.length}  -  ${f.name}${f.size ? '  -  ' + fmt(f.size) : ''}`;",
  "  document.querySelectorAll('#lb [data-vt=jump],#lb [data-vt=grid]').forEach(b => b.hidden = !!vw.pfp);",
  "  $('#lbOpen').href = u; $('#lbDl').href = `${u}?dl=1&name=${enc(f.name)}`;",
  "  document.querySelector('.lbnav.p').hidden = vw.items.length < 2; document.querySelector('.lbnav.n').hidden = vw.items.length < 2;",
  "  const img = $('#lbstage img'); if (img) img.onload = applyT; applyT();",
  "  [vw.i - 1, vw.i + 1].forEach(k => { const o = vw.items[k]; if (o && !isVid(o.f)) new Image().src = '/api/file/' + enc(o.f.id); });",
  "}",
  "function applyT() {",
  "  const img = $('#lbstage img'); if (!img) return;",
  "  img.style.transform = `translate(${vw.tx}px,${vw.ty}px) rotate(${vw.r}deg) scale(${vw.s})`;",
  "  img.style.cursor = vw.s > 1 ? 'grab' : 'zoom-in';",
  "  $('#lbzoom').textContent = img.naturalWidth && img.clientWidth ? Math.round(vw.s * img.clientWidth / img.naturalWidth * 100) + '%' : Math.round(vw.s * 100) + '%';",
  "}",
  "function zoom(f) { vw.s = Math.min(8, Math.max(.2, vw.s * f)); if (vw.s <= 1) vw.tx = vw.ty = 0; applyT(); }",
  "function viewer(a) {",
  "  const img = $('#lbstage img');",
  "  if (a === 'close') { $('#lb').hidden = true; $('#lbstage').innerHTML = ''; }",
  "  else if (a === 'next') { vw.i = (vw.i + 1) % vw.items.length; showItem(); }",
  "  else if (a === 'prev') { vw.i = (vw.i - 1 + vw.items.length) % vw.items.length; showItem(); }",
  "  else if (a === 'zin') zoom(1.25); else if (a === 'zout') zoom(1 / 1.25);",
  "  else if (a === 'fit') { vw.s = 1; vw.tx = vw.ty = 0; applyT(); }",
  "  else if (a === 'actual' && img) { vw.s = img.naturalWidth / img.clientWidth; vw.tx = vw.ty = 0; applyT(); }",
  "  else if (a === 'rot') { vw.r = (vw.r + 90) % 360; applyT(); }",
  "  else if (a === 'copy' && img) { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0);",
  "    c.toBlob(async b => { try { await navigator.clipboard.write([new ClipboardItem({'image/png': b})]); toast('Image copied', 'ok'); } catch { toast('Your browser did not allow copying the image'); } }); }",
  "  else if (a === 'jump') { if (vw.pfp) return; const id = vw.items[vw.i].mid; viewer('close'); closeModal(); jumpTo(id); }",
  "  else if (a === 'grid') { if (vw.pfp) return; viewer('close'); showShared('media'); }",
  "  else if (a === 'dl') $('#lbDl').click();",
  "}",
  "$('#lb').onclick = e => { const b = e.target.closest('[data-vt]'); if (b) viewer(b.dataset.vt); else if (e.target.id === 'lbstage') viewer('close'); };",
  "$('#lbstage').addEventListener('wheel', e => { if ($('#lbstage img')) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); } }, { passive: false });",
  "$('#lbstage').ondblclick = e => { if (e.target.tagName === 'IMG') { vw.s = vw.s > 1 ? 1 : 2.5; vw.tx = vw.ty = 0; applyT(); } };",
  "let drag = null;",
  "$('#lbstage').onpointerdown = e => { if (e.target.tagName === 'IMG' && vw.s > 1) { drag = { x: e.clientX - vw.tx, y: e.clientY - vw.ty }; $('#lbstage').setPointerCapture(e.pointerId); } };",
  "$('#lbstage').onpointermove = e => { if (drag) { vw.tx = e.clientX - drag.x; vw.ty = e.clientY - drag.y; applyT(); } };",
  "$('#lbstage').onpointerup = () => drag = null;",
  "",
  "// ---------- composer / uploads ----------",
  "$('#attach').onclick = () => $('#amenu').hidden = !$('#amenu').hidden;",
  "$('#aM').onclick = () => { $('#amenu').hidden = true; $('#pickM').click(); };",
  "$('#aF').onclick = () => { $('#amenu').hidden = true; $('#pickF').click(); };",
  "$('#aP').onclick = () => { $('#amenu').hidden = true; showPoll(); };",
  "function showPoll() {",
  "  const opt = i => `<input type=\"text\" placeholder=\"Option ${i + 1}\">`;",
  "  openModal(`<h3>New poll</h3>",
  "    <div class=\"fld\"><b>Question</b><input type=\"text\" id=\"plQ\"></div>",
  "    <div class=\"fld\"><b>Options</b><div id=\"plOs\" style=\"display:grid;gap:6px\">${opt(0)}${opt(1)}</div></div>",
  "    <label class=\"chk\"><input type=\"checkbox\" class=\"sw\" id=\"plM\"> Multiple answers</label>",
  "    <div class=\"btns\"><button class=\"btn sec\" id=\"plAdd\">Add option</button><button class=\"btn\" id=\"plGo\">Send</button></div>`);",
  "  $('#plAdd').onclick = () => { const os = $$('#plOs input'); if (os.length < 10) $('#plOs').insertAdjacentHTML('beforeend', opt(os.length)); };",
  "  $('#plGo').onclick = async () => {",
  "    const q = $(\'#plQ\').value.trim(), os = $$(\'#plOs input\').map(i => i.value.trim()).filter(Boolean), multiple = $(\'#plM\').checked;",
  "    if (!q || os.length < 2) return toast('A question and at least 2 options are needed');",
  "    closeModal();",
  "    try { await j('/api/poll', { chat_id: active, question: q, options: os, multiple }); } catch (x) { toast(x.message); }",
  "  };",
  "}",
  "$('#pickM').onchange = e => { askSend([...e.target.files], prefs.compress); e.target.value = ''; };",
  "$('#pickF').onchange = e => { askSend([...e.target.files], false); e.target.value = ''; };",
  "document.addEventListener('paste', e => {",
  "  const f = [...(e.clipboardData?.files || [])]; if (!f.length || active === null) return; e.preventDefault();",
  "  askSend(f.map(x => /^image\\.\\w+$/.test(x.name) ? new File([x], 'pasted-' + Date.now() + '.png', {type: x.type}) : x), prefs.compress);",
  "});",
  "let dragN = 0;",
  "addEventListener('dragenter', e => { if (e.dataTransfer.types.includes('Files') && active !== null) { dragN++; $('#drop').hidden = false; } });",
  "addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('#drop').hidden = true; } });",
  "addEventListener('dragover', e => e.preventDefault());",
  "addEventListener('drop', e => { e.preventDefault(); dragN = 0; $('#drop').hidden = true; if (active !== null) { const f = [...e.dataTransfer.files]; askSend(f, prefs.compress && f.every(x => x.type.startsWith('image/'))); } });",
  "",
  "function askSend(files, compress) {",
  "  if (!files.length || active === null) return;",
  "  const media = files.some(f => /^(image|video)\\//.test(f.type)), urls = files.map(f => f.type.startsWith('image/') ? URL.createObjectURL(f) : null);",
  "  openModal(`<h3 id=\"smT\"></h3><div class=\"prev\" id=\"smP\"></div>",
  "    ${media ? `<label class=\"chk\"><input type=\"checkbox\" class=\"sw\" id=\"smC\" ${compress ? 'checked' : ''}> Compress images and videos</label>` : ''}",
  "    <textarea id=\"smCap\" rows=\"2\" placeholder=\"Add a caption\"></textarea>",
  "    <div class=\"btns\"><button class=\"btn sec\" id=\"smX\">Cancel</button><button class=\"btn\" id=\"smGo\">Send</button></div>`);",
  "  $('#smCap').value = $('#text').value;",
  "  const draw = () => {",
  "    const c = media ? $('#smC').checked : false, n = files.length;",
  "    $('#smT').textContent = n > 1 ? `Send ${n} ${c ? 'items' : 'files'}` : c && urls[0] ? 'Send image' : c ? 'Send video' : 'Send file';",
  "    $('#smP').innerHTML = files.slice(0, 4).map((f, i) => c && urls[i] ? `<img src=\"${urls[i]}\" alt=\"\">` :",
  "      `<div class=\"file\"><span class=\"fi\">${ic('file', 26)}</span><div class=\"fn\"><b>${esc(f.name)}</b><small>${fmt(f.size)}</small></div></div>`).join('') + (n > 4 ? `<small style=\"color:var(--mu)\">and ${n - 4} more</small>` : '');",
  "  };",
  "  draw(); if (media) $('#smC').onchange = draw;",
  "  $('#smX').onclick = closeModal;",
  "  $('#smGo').onclick = () => { const cap = $('#smCap').value.trim(), c = media ? $('#smC').checked : false; closeModal(); $('#text').value = ''; $('#text').dispatchEvent(new Event('input')); uploadAll(files, cap, c); };",
  "  $('#smCap').focus();",
  "}",
  "function xhr(url, file, onp) {",
  "  return new Promise((ok, no) => {",
  "    const x = new XMLHttpRequest(); x.open('POST', url); x.setRequestHeader('content-type', file.type || 'application/octet-stream');",
  "    x.upload.onprogress = e => e.lengthComputable && onp(e.loaded / e.total);",
  "    x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch {} x.status < 300 ? ok() : no(new Error(d.error || 'Upload failed')); };",
  "    x.onerror = () => no(new Error('Could not reach the local server')); x.send(file);",
  "  });",
  "}",
  "async function uploadAll(files, cap, compress) {",
  "  const chat = active, rid = replyTo && replyTo.id; clearCtx(); $('#up').hidden = false;",
  "  try {",
  "    for (const [i, f] of files.entries()) {",
  "      $('#upT').textContent = `Sending ${f.name}${files.length > 1 ? ` (${i + 1} of ${files.length})` : ''}`;",
  "      await xhr(`/api/upload?chat_id=${enc(chat)}&name=${enc(f.name)}&caption=${enc(i ? '' : cap)}&compress=${compress ? 1 : 0}&reply_to=${i ? '' : rid || ''}`, f, p => $('#upP2').value = p);",
  "    }",
  "  } catch (x) { toast(x.message); }",
  "  $('#up').hidden = true; $('#upP2').value = 0;",
  "}",
  "async function send() {",
  "  const text = $(\'#text\').value.trim(); if (!text || active === null) return;",
  "  const ed = editing, rid = replyTo && replyTo.id, chat = active; $(\'#text\').value = \'\'; $(\'#text\').dispatchEvent(new Event(\'input\')); replyTo = editing = null; $(\'#ctxbar\').hidden = true;",
  "  if (ed) {",
  "    try { await j(\'/api/edit\', { chat_id: chat, message_id: ed.id, text }); }",
  "    catch (x) { toast(x.message); $(\'#text\').value = text; $(\'#text\').dispatchEvent(new Event(\'input\')); }",
  "    return;",
  "  }",
  "  const tmp = { id: \'p\' + Date.now() + Math.random().toString(36).slice(2, 6), date: Math.floor(Date.now() / 1000), out: true, svc: false, text, pending: true, from: \'You\', fromId: me.id };",
  "  if (rid) { const rm = msgs.find(x => x.id == rid); if (rm) tmp.reply = { id: rm.id, from: rm.out ? \'You\' : rm.from, text: rm.text || (rm.file ? \'[\' + rm.file.kind + \']\' : \'\') }; }",
  "  msgs.push(tmp); renderMsgs(true);",
  "  try {",
  "    await j(\'/api/send\', { chat_id: chat, text, reply_to: rid });",
  "    msgs = msgs.filter(x => x.id !== tmp.id); renderMsgs();",
  "  } catch (x) {",
  "    msgs = msgs.filter(x => x.id !== tmp.id); renderMsgs();",
  "    toast(x.message); $(\'#text\').value = text; $(\'#text\').dispatchEvent(new Event(\'input\'));",
  "  }",
  "}",
  "$('#send').onclick = send;",
  "$('#text').onkeydown = e => {",
  "  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }",
  "  if (e.key === 'ArrowUp' && !$('#text').value) { const m = [...msgs].reverse().find(x => x.out && x.text && !x.svc); if (m) { e.preventDefault(); setCtx('edit', m); } }",
  "};",
  "$('#text').oninput = e => { e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, innerHeight * .4) + 'px'; };",
  "",
  "// ---------- settings ----------",
  "const ACCENTS = ['#5865f2', '#3ba55d', '#eb459e', '#f0883e', '#ed4245', '#1abc9c', '#9b59b6', '#faa61a'];",
  "const kb = (...a) => a.map(x => `<kbd>${x}</kbd>`).join(' + ');",
  "const KEYS = [",
  "  [kb('Esc'), 'Close the open dialog or viewer, cancel a reply or edit, or leave the chat'],",
  "  [kb('?'), 'Show this list of shortcuts'], [kb('Ctrl', 'K') + ' / ' + kb('Ctrl', 'F'), 'Search chats, messages and people'],",
  "  [kb('Alt', 'Up') + ' / ' + kb('Alt', 'Down'), 'Previous or next chat'],",
  "  [kb('Alt', 'Shift', 'Up') + ' / ' + kb('Down'), 'Previous or next chat with unread messages'],",
  "  [kb('Ctrl', 'B'), 'Collapse or expand the sidebar'], [kb('Ctrl', ','), 'Open settings'],",
  "  [kb('Alt', 'I'), 'Chat or group info'], [kb('Alt', 'M'), 'Shared media, files and links'], [kb('Ctrl', 'U'), 'Attach files'],",
  "  [kb('Enter') + ' / ' + kb('Shift', 'Enter'), 'Send / new line'],",
  "  [kb('Up'), 'In an empty message box: edit your last message'],",
  "  ['t.me links and @mentions', 'Open the linked chat or profile in the app'],",
  "  [\'Right-click / long-press\', \'Menu on messages, avatars, chats and the chat title\'],",
  "  [kb('Left') + ' / ' + kb('Right'), 'In the viewer: previous or next photo or video'],",
  "  [kb('+') + ' ' + kb('-') + ' ' + kb('0') + ' ' + kb('1'), 'In the viewer: zoom in, zoom out, fit to screen, actual size'],",
  "  [kb('R') + ' ' + kb('C') + ' ' + kb('D'), 'In the viewer: rotate, copy image, download'],",
  "  [kb('J') + ' ' + kb('G'), 'In the viewer: show in chat, all media'], [kb('Space'), 'In the viewer: play or pause video'],",
  "];",
  "const keysHTML = () => `<div class=\"keys\">${KEYS.map(([k, d]) => `<span>${k}</span><span>${d}</span>`).join('')}</div>`;",
  "function settingsPane(t) {",
  "  const seg = (k, opts) => `<div class=\"segs\">${opts.map(([v, l]) => `<button type=\"button\" class=\"seg ${prefs[k] === v ? 'on' : ''}\" data-set=\"${k}\" data-v=\"${v}\">${l}</button>`).join('')}</div>`;",
  "  const sw = (k, l, d = '') => `<label class=\"row2\"><span><b>${l}</b>${d ? `<small>${d}</small>` : ''}</span><input type=\"checkbox\" class=\"sw\" data-p=\"${k}\" ${prefs[k] ? 'checked' : ''}></label>`;",
  "  const rng = (k, l, min, max, unit) => `<div class=\"fld\"><b>${l}: <span id=\"v_${k}\">${prefs[k]}${unit}</span></b><input type=\"range\" min=\"${min}\" max=\"${max}\" value=\"${prefs[k]}\" data-p=\"${k}\" data-u=\"${unit}\"></div>`;",
  "  if (t === 'appearance') return `<div class=\"fld\"><b>Theme</b>${seg('theme', [['dark', 'Dark'], ['midnight', 'Midnight'], ['light', 'Light'], ['auto', 'Match system']])}</div>",
  "    <div class=\"fld\"><b>Accent color</b><div class=\"sws\">${ACCENTS.map(c => `<button class=\"swc ${prefs.accent === c ? 'on' : ''}\" style=\"background:${c}\" data-set=\"accent\" data-v=\"${c}\" title=\"${c}\" aria-label=\"Accent ${c}\"></button>`).join('')}<input type=\"color\" value=\"${prefs.accent}\" data-p=\"accent\" aria-label=\"Custom accent color\"></div></div>",
  "    ${rng('font', 'Text size', 12, 20, 'px')}${rng('radius', 'Corner roundness', 0, 16, 'px')}",
  "    <div class=\"fld\"><b>Message spacing</b>${seg('density', [['cozy', 'Cozy'], ['compact', 'Compact']])}</div>",
  "    ${sw('clock24', '24-hour clock')}",
  "    <div class=\"fld\"><b>Sidebar</b><div class=\"btns\" style=\"justify-content:flex-start\"><button class=\"btn sec\" data-act2=\"sb300\">Reset width</button><button class=\"btn sec\" data-act2=\"sbtoggle\">Collapse or expand</button></div></div>`;",
  "  if (t === 'notifications') {",
  "    const perm = !canOS() ? 'Not supported in this browser' : { granted: 'Allowed', denied: 'Blocked in browser settings', default: 'Not asked yet' }[Notification.permission];",
  "    return `${sw('desktop', 'Desktop notifications', 'Shown when this tab is in the background. Browser permission: <b>' + perm + '</b>')}",
  "      ${canOS() && Notification.permission === 'default' ? '<div><button class=\"btn\" data-act2=\"perm\">Allow notifications</button></div>' : ''}",
  "      ${sw('sound', 'Notification sound')}<div class=\"fld\"><b>Sound</b>${seg('tone', [['ping', 'Ping'], ['chime', 'Chime'], ['pop', 'Pop']])}</div>",
  "      <div class=\"fld\"><b>Volume</b><input type=\"range\" min=\"0\" max=\"1\" step=\".05\" value=\"${prefs.volume}\" data-p=\"volume\"></div>",
  "      <div class=\"btns\" style=\"justify-content:flex-start\"><button class=\"btn sec\" data-act2=\"test\">Send a test notification</button></div>",
  "      <div class=\"fld\"><b>Muted chats</b><small>${prefs.muted.length ? prefs.muted.map(id => esc(chats[id] ? chats[id].title : id)).join(', ') : 'None. Use the bell in a chat header to mute it.'}</small>${prefs.muted.length ? '<div><button class=\"btn sec\" data-act2=\"unmute\">Unmute all</button></div>' : ''}</div>`;",
  "  }",
  "  if (t === 'media') return `${sw('gif', 'Autoplay GIFs and animations')}${sw('compress', 'Compress images by default', 'You can still change it in each send dialog')}",
  "    <div class=\"fld\"><b>Image size in chat</b>${seg('imgSize', [[260, 'Small'], [400, 'Medium'], [560, 'Large']])}</div>`;",
  "  if (t === 'keys') return keysHTML();",
  "  return `<div class=\"fld\"><b>Signed in as ${esc(user)}</b><small>Bot: ${esc(me.name)} (@${esc(me.username)})</small></div><div><button class=\"btn dng\" data-act2=\"out\">Sign out</button></div>`;",
  "}",
  "function showSettings(t = 'appearance') {",
  "  const nav = [['appearance', 'Appearance', 'palette'], ['notifications', 'Notifications', 'bell'], ['media', 'Media', 'image'], ['keys', 'Keyboard', 'keyboard'], ['account', 'Account', 'user']];",
  "  const c = openModal(`<h3>Settings</h3><div class=\"set\"><nav>${nav.map(([k, l, i]) => `<button class=\"${k === t ? 'on' : ''}\" data-tab=\"${k}\">${ic(i, 16)}${l}</button>`).join('')}</nav><div class=\"pane\">${settingsPane(t)}</div></div><div class=\"btns\"><button class=\"btn sec\" id=\"cl\">Close</button></div>`, 'wide');",
  "  $('#cl').onclick = closeModal;",
  "  const setPref = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); bellBtn(); if (['clock24', 'density', 'imgSize', 'gif'].includes(k)) renderMsgs(); if (k === 'desktop') banner(); };",
  "  c.onclick = async e => {",
  "    const tb = e.target.closest('[data-tab]'), st = e.target.closest('[data-set]'), a2 = e.target.closest('[data-act2]');",
  "    if (tb) return showSettings(tb.dataset.tab);",
  "    if (st) { setPref(st.dataset.set, /^\\d+$/.test(st.dataset.v) ? +st.dataset.v : st.dataset.v); if (st.dataset.set === 'tone') playTone(); return showSettings(t); }",
  "    if (a2) {",
  "      const a = a2.dataset.act2;",
  "      if (a === 'sb300') setSb(300); if (a === 'sbtoggle') toggleSb(); if (a === 'out') signOut();",
  "      if (a === 'unmute') { prefs.muted = []; savePrefs(); renderList(); muteBtn(); showSettings(t); }",
  "      if (a === 'perm') { await askPerm(); showSettings(t); banner(); }",
  "      if (a === 'test') { if (prefs.sound) playTone(); if (!osNotify('Bot Chat', 'Notifications are working.')) toast(!canOS() ? 'This browser does not support desktop notifications' : Notification.permission === 'granted' ? 'Could not show the notification' : 'Allow notifications first, then try again'); }",
  "    }",
  "  };",
  "  c.oninput = c.onchange = e => {",
  "    const p = e.target.dataset.p; if (!p) return;",
  "    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value;",
  "    setPref(p, v); const l = $('#v_' + p); if (l) l.textContent = v + (e.target.dataset.u || '');",
  "    if (e.type === 'change' && (p === 'desktop' || p === 'accent')) showSettings(t);",
  "    if (e.type === 'change' && p === 'desktop' && v && canOS() && Notification.permission === 'default') askPerm().then(() => showSettings(t));",
  "  };",
  "}",
  "$('#bSet').onclick = () => showSettings();",
  "$('#bHelp').onclick = () => { openModal(`<h3>Keyboard shortcuts</h3>${keysHTML()}<div class=\"btns\"><button class=\"btn sec\" id=\"cl\">Close</button></div>`, 'wide'); $('#cl').onclick = closeModal; };",
  "",
  "// ---------- keyboard ----------",
  "addEventListener('keydown', e => {",
  "  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName), mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();",
  "  if ($('#app').hidden) return;",
  "  if (lbOpen()) {",
  "    const map = { escape: 'close', arrowright: 'next', arrowleft: 'prev', '+': 'zin', '=': 'zin', '-': 'zout', '0': 'fit', '1': 'actual', r: 'rot', c: 'copy', d: 'dl', j: 'jump', g: 'grid' };",
  "    if (k === ' ') { const v = $('#lbstage video'); if (v) { e.preventDefault(); v.paused ? v.play() : v.pause(); } return; }",
  "    if (map[k] && !mod) { e.preventDefault(); viewer(map[k]); } return;",
  "  }",
  "  if (k === 'escape') {",
  "    if (!$('#ctx').hidden) $('#ctx').hidden = true;",
  "    else if (!$('#amenu').hidden) $('#amenu').hidden = true;",
  "    else if (rpick) closePicker();",
  "    else if (!$('#modal').hidden) closeModal();",
  "    else if (editing || replyTo) clearCtx();",
  "    else if (document.activeElement === $('#q') && $('#q').value) { $('#q').value = ''; renderList(); }",
  "    else if (active !== null) { if (typing) document.activeElement.blur(); leaveChat(); }",
  "    return;",
  "  }",
  "  if (mod && (k === \'k\' || k === \'f\')) { e.preventDefault(); if ($(\'#app\').classList.contains(\'cmp\')) openSearch(); else { $(\'#q\').focus(); $(\'#q\').select(); } }",
  "  else if (mod && e.key === ',') { e.preventDefault(); showSettings(); }",
  "  else if (mod && k === 'b') { e.preventDefault(); toggleSb(); }",
  "  else if (mod && k === 'u' && active !== null) { e.preventDefault(); $('#pickF').click(); }",
  "  else if (mod && e.key === '/') { e.preventDefault(); $('#bHelp').click(); }",
  "  else if (e.altKey && (k === 'arrowup' || k === 'arrowdown')) { e.preventDefault(); stepChat(k === 'arrowup' ? -1 : 1, e.shiftKey); }",
  "  else if (e.altKey && k === 'i' && active !== null) { e.preventDefault(); showInfo(active); }",
  "  else if (e.altKey && k === 'm' && active !== null) { e.preventDefault(); showShared('media'); }",
  "  else if (!typing && !mod && e.key === '?') { e.preventDefault(); $('#bHelp').click(); }",
  "});",
  "",
  "init().catch(e => { $('#auth').hidden = false; toast(e.message); });",
  "</script>",
  "</body>",
  "</html>",
  ""
].join('\n');

// ---------- Telegram transport (https module, IPv4, retries: avoids "fetch failed") ----------
const agent = new https.Agent({ keepAlive: false, family: 4 });
const RETRY = new Set(['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ECONNREFUSED', 'EPIPE', 'ENOTFOUND', 'ECONNABORTED', 'EHOSTUNREACH', 'ENETUNREACH']);
function once(p, { headers, body, timeout = 30000 }) {
  return new Promise((resolve, reject) => {
    const r = https.request({ host: 'api.telegram.org', path: p, method: body ? 'POST' : 'GET', headers, agent, timeout }, resp => {
      const c = []; resp.on('data', d => c.push(d));
      resp.on('end', () => resolve({ status: resp.statusCode, body: Buffer.concat(c) })); resp.on('error', reject);
    });
    r.on('timeout', () => r.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
    r.on('error', reject); r.end(body);
  });
}
async function tg(p, opts = {}) {
  let last;
  for (let i = 0; i < 3; i++) {
    try { return await once(p, opts); } catch (e) { last = e; if (!RETRY.has(e.code)) break; await sleep(600 * (i + 1)); }
  }
  throw new Error(`Can't reach Telegram (${last.code || last.message}). Check your connection, VPN or proxy.`);
}
function parse(r) {
  let j; try { j = JSON.parse(r.body); } catch { throw new Error('Bad response from Telegram (HTTP ' + r.status + ')'); }
  if (!j.ok) throw Object.assign(new Error(j.description || 'Telegram error'), { tg: j.error_code });
  return j.result;
}
async function api(s, method, params = {}) {
  const body = Buffer.from(JSON.stringify(params));
  return parse(await tg(`/bot${s.token}/${method}`, { headers: { 'content-type': 'application/json', 'content-length': body.length }, body, timeout: method === 'getUpdates' ? 45000 : 30000 }));
}
async function apiForm(s, method, fields, files) {
  const b = '----bc' + crypto.randomBytes(12).toString('hex'), parts = [];
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  for (const f of files) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${f.field}"; filename="${f.name.replace(/["\r\n]/g, '_')}"\r\nContent-Type: ${f.type}\r\n\r\n`), f.buf, Buffer.from('\r\n'));
  parts.push(Buffer.from(`--${b}--\r\n`));
  const body = Buffer.concat(parts);
  return parse(await tg(`/bot${s.token}/${method}`, { headers: { 'content-type': 'multipart/form-data; boundary=' + b, 'content-length': body.length }, body, timeout: 180000 }));
}

const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm',
  mp3: 'audio/mpeg', oga: 'audio/ogg', ogg: 'audio/ogg', m4a: 'audio/mp4', pdf: 'application/pdf', txt: 'text/plain' };
const fcache = new Map(); let fsize = 0;
async function getFileBuf(s, fid) {
  if (fcache.has(fid)) return fcache.get(fid);
  const f = await api(s, 'getFile', { file_id: fid });
  const r = await tg(`/file/bot${s.token}/${f.file_path}`, { timeout: 120000 });
  if (r.status !== 200) throw new Error('Download failed (HTTP ' + r.status + ')');
  const e = { buf: r.body, type: MIME[f.file_path.split('.').pop().toLowerCase()] || 'application/octet-stream' };
  fcache.set(fid, e); fsize += e.buf.length;
  while (fsize > 80 * 1024 * 1024) { const k = fcache.keys().next().value; fsize -= fcache.get(k).buf.length; fcache.delete(k); }
  return e;
}
async function avatarFid(s, id, big, isU) {
  let fid;
  if (!isU) { const ph = (await api(s, 'getChat', { chat_id: +id })).photo; fid = ph && (big ? ph.big_file_id : ph.small_file_id); }
  if (!fid && +id > 0) { const sz = (await api(s, 'getUserProfilePhotos', { user_id: +id, limit: 1 })).photos[0]; fid = sz && (big ? sz[sz.length - 1] : sz[0]).file_id; }
  return fid;
}

// ---------- Per-account sessions & chat store ----------
const S = new Map(), sessions = new Map();
for (const [sid, v] of Object.entries(db.sessions = db.sessions || {})) if (db.users[v.user] && Date.now() - v.created < 30 * 24 * 3600e3) sessions.set(sid, v.user); else delete db.sessions[sid];
function boot(u) {
  const s = { user: u, token: db.users[u].token, me: db.users[u].me, offset: 0, gen: 0, chats: {}, clients: new Set(), av: new Map(), file: path.join(DATADIR, u + '.json') };
  try { s.chats = JSON.parse(fs.readFileSync(s.file, 'utf8')).chats || {}; } catch {}
  if (!fs.existsSync(s.file) && Object.keys(db.users).length === 1) try { s.chats = JSON.parse(fs.readFileSync(path.join(__dirname, 'data.json'), 'utf8')).chats || {}; } catch {}
  S.set(u, s); startPoll(s); return s;
}
const saveChats = s => { clearTimeout(s.st); s.st = setTimeout(() => fs.writeFile(s.file, JSON.stringify({ chats: s.chats }), () => {}), 500); };
const broadcast = (s, o) => s.clients.forEach(r => r.write(`data: ${JSON.stringify(o)}\n\n`));
setInterval(() => S.forEach(s => s.clients.forEach(r => r.write(': ping\n\n'))), 25000);

const fullName = u => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : '');
function mediaOf(m) {
  if (m.photo) { const p = m.photo[m.photo.length - 1]; return { kind: 'photo', id: p.file_id, name: 'photo.jpg', w: p.width, h: p.height, size: p.file_size, thumb: (m.photo[1] || m.photo[0]).file_id }; }
  if (m.sticker) { const x = m.sticker, plain = !x.is_animated && !x.is_video;
    return { kind: plain ? 'sticker' : 'document', id: x.file_id, name: 'sticker' + (x.is_animated ? '.tgs' : x.is_video ? '.webm' : '.webp'), w: x.width, h: x.height }; }
  for (const k of ['document', 'video', 'audio', 'voice', 'animation', 'video_note']) if (m[k]) {
    const x = m[k], t = x.thumbnail || x.thumb;
    return { kind: k, id: x.file_id, name: x.file_name || k, mime: x.mime_type || '', size: x.file_size, w: x.width || x.length, h: x.height || x.length, dur: x.duration, thumb: t && t.file_id };
  }
}
function norm(m, out) {
  const f = m.from, r = m.reply_to_message, file = mediaOf(m);
  let text = m.text || m.caption || '', svc = false;
  if (m.new_chat_members) { text = m.new_chat_members.map(fullName).join(', ') + ' joined'; svc = true; }
  else if (m.left_chat_member) { text = fullName(m.left_chat_member) + ' left'; svc = true; }
  else if (m.new_chat_title) { text = 'Chat renamed to "' + m.new_chat_title + '"'; svc = true; }
  else if (m.pinned_message) { text = 'A message was pinned'; svc = true; }
  const poll = m.poll ? { id: m.poll.id, question: m.poll.question, closed: !!m.poll.is_closed, multiple: !!m.poll.allows_multiple_answers, anonymous: !!m.poll.is_anonymous, total: m.poll.total_voter_count || 0, options: (m.poll.options || []).map(o => ({ text: o.text, votes: o.voter_count || 0 })) } : undefined;
  if (!text && !file && !poll) text = '[' + (['location', 'contact', 'dice', 'venue', 'game', 'invoice'].find(k => m[k]) || 'unsupported message') + ']';
  const rf = r && mediaOf(r);
  return { id: m.message_id, date: m.date, out, svc, text, file, poll, edited: !!m.edit_date, reactions: (m.reactions || []).map(r => r.type && r.type.emoji ? { emoji: r.type.emoji, count: r.total_count || 1, me: !!r.is_chosen } : null).filter(Boolean),
    from: out ? 'You' : f ? fullName(f) : (m.sender_chat && m.sender_chat.title) || m.author_signature || '',
    fromId: f ? f.id : m.sender_chat ? m.sender_chat.id : 0, fromUser: f && f.username,
    reply: r ? { id: r.message_id, from: r.from ? fullName(r.from) : (r.sender_chat && r.sender_chat.title) || '', text: r.text || r.caption || (rf ? '[' + rf.kind + ']' : '') } : undefined };
}
function upsertChat(s, ch) {
  const id = String(ch.id), title = ch.title || fullName(ch) || ch.username || id;
  return (s.chats[id] = Object.assign(s.chats[id] || { id, msgs: [], unread: 0 }, { title, type: ch.type, username: ch.username }));
}
const PV = { photo: 'Photo', video: 'Video', voice: 'Voice message', sticker: 'Sticker', animation: 'GIF', video_note: 'Video message', audio: 'Audio' };
function summary(c) {
  const l = c.msgs[c.msgs.length - 1];
  const pv = l ? (l.out ? 'You: ' : '') + (l.text || (l.file ? PV[l.file.kind] || l.file.name : l.poll ? 'Poll: ' + l.poll.question : '')) : '';
  return { id: c.id, title: c.title, type: c.type, username: c.username, unread: c.unread, date: l ? l.date : 0, preview: pv };
}
function ingest(s, m, out) {
  const c = upsertChat(s, m.chat), n = norm(m, out), i = c.msgs.findIndex(x => x.id === n.id);
  let isNew = false;
  if (i >= 0) { // edited message: keep the previous versions
    const o = c.msgs[i];
    n.edits = o.edits || [];
    if (o.text !== n.text) n.edits = [...n.edits, { text: o.text, at: o.editedAt || o.date }];
    n.editedAt = m.edit_date || o.editedAt; c.msgs[i] = n;
  } else {
    n.editedAt = m.edit_date; isNew = !n.edited;
    const j = n.edited ? c.msgs.findIndex(x => x.date > n.date) : -1; // an edit of a message we never saw: place it by date
    if (j >= 0) c.msgs.splice(j, 0, n); else c.msgs.push(n);
    if (isNew && !out) c.unread++;
    if (c.msgs.length > 2000) c.msgs.shift();
  }
  saveChats(s); broadcast(s, { type: 'msg', chat: summary(c), msg: n, isNew });
}
function reactUpdate(s, ru, full) {
  const c = s.chats[String(ru.chat.id)]; if (!c) return;
  const m = c.msgs.find(x => x.id === ru.message_id); if (!m) return;
  if (full) {
    m.reactions = (ru.reactions || []).map(r => r.type && r.type.emoji ? { emoji: r.type.emoji, count: r.total_count || 1, me: !!r.is_chosen } : null).filter(Boolean);
  } else {
    const actor = ru.user || ru.actor_chat, isMe = !!(actor && String(actor.id) === String(s.me.id));
    const old = new Set((ru.old_reaction || []).map(r => r.emoji).filter(Boolean));
    const add = new Set((ru.new_reaction || []).map(r => r.emoji).filter(Boolean));
    const rs = new Map((m.reactions || []).map(r => [r.emoji, { ...r }]));
    old.forEach(e => { if (!add.has(e)) { const r = rs.get(e); if (r) { r.count--; if (isMe) r.me = false; if (r.count <= 0) rs.delete(e); } } });
    add.forEach(e => { if (!old.has(e)) { const r = rs.get(e); if (r) { r.count++; if (isMe) r.me = true; } else rs.set(e, { emoji: e, count: 1, me: isMe }); } });
    m.reactions = [...rs.values()];
  }
  saveChats(s); broadcast(s, { type: 'msg', chat: summary(c), msg: m });
}
function pollUpdate(s, p) {
  for (const c of Object.values(s.chats)) {
    const m = c.msgs.find(x => x.poll && x.poll.id === p.id);
    if (!m) continue;
    m.poll = { id: p.id, question: p.question, closed: !!p.is_closed, multiple: !!p.allows_multiple_answers, anonymous: !!p.is_anonymous, total: p.total_voter_count || 0, options: (p.options || []).map(o => ({ text: o.text, votes: o.voter_count || 0 })) };
    saveChats(s); broadcast(s, { type: 'msg', chat: summary(c), msg: m });
    return;
  }
}
function pollAnswer(s, pa) {
  const uid = pa.user && pa.user.id; if (!uid) return;
  for (const c of Object.values(s.chats)) {
    const m = c.msgs.find(x => x.poll && x.poll.id === pa.poll_id);
    if (!m) continue;
    const p = m.poll;
    p.voters = p.voters || {};
    const prev = p.voters[uid] || [];
    prev.forEach(oi => { const o = p.options[oi]; if (o && o.votes > 0) o.votes--; });
    (pa.option_ids || []).forEach(oi => { const o = p.options[oi]; if (o) o.votes++; });
    p.voters[uid] = pa.option_ids || [];
    p.total = Object.keys(p.voters).length;
    saveChats(s); broadcast(s, { type: 'msg', chat: summary(c), msg: m });
    return;
  }
}
async function startPoll(s) {
  const my = ++s.gen;
  try { await api(s, 'deleteWebhook'); } catch {}
  while (my === s.gen) {
    try {
      const ups = await api(s, 'getUpdates', { offset: s.offset, timeout: 25, allowed_updates: ['message', 'edited_message', 'channel_post', 'edited_channel_post', 'message_reaction', 'message_reaction_count', 'poll', 'poll_answer'] });
      if (my !== s.gen) return;
      for (const u of ups) { s.offset = u.update_id + 1; const m = u.message || u.edited_message || u.channel_post || u.edited_channel_post; if (m) ingest(s, m, false); else if (u.message_reaction_count) reactUpdate(s, u.message_reaction_count, true); else if (u.message_reaction) reactUpdate(s, u.message_reaction, false); else if (u.poll) pollUpdate(s, u.poll); else if (u.poll_answer) pollAnswer(s, u.poll_answer); }
    } catch (e) {
      if (s.lastErr !== e.message || Date.now() - s.lastErrT > 30000) { s.lastErr = e.message; s.lastErrT = Date.now(); broadcast(s, { type: 'error', error: e.message }); }
      await sleep(e.tg === 401 ? 30000 : 3000);
    }
  }
}

// ---------- Sending ----------
async function upload(s, q, buf, type) {
  const name = q.get('name') || 'file', cap = q.get('caption') || '', rep = q.get('reply_to'), media = q.get('compress') === '1';
  const fields = { chat_id: q.get('chat_id') };
  if (cap) fields.caption = cap;
  if (rep) fields.reply_parameters = JSON.stringify({ message_id: +rep, allow_sending_without_reply: true });
  let method = 'sendDocument', field = 'document';
  if (media && /^image\/(jpeg|png|webp)$/.test(type) && buf.length < 10 * 1024 * 1024) { method = 'sendPhoto'; field = 'photo'; }
  else if (media && type === 'image/gif') { method = 'sendAnimation'; field = 'animation'; }
  else if (media && type === 'video/mp4') { method = 'sendVideo'; field = 'video'; fields.supports_streaming = 'true'; }
  else if (media && /^audio\/(mpeg|mp4|x-m4a)$/.test(type)) { method = 'sendAudio'; field = 'audio'; }
  try { return await apiForm(s, method, fields, [{ field, name, type, buf }]); }
  catch (e) { // e.g. photo too large / bad dimensions: send it as a file instead
    if (method === 'sendDocument' || e.tg !== 400) throw e;
    return apiForm(s, 'sendDocument', fields, [{ field: 'document', name, type, buf }]);
  }
}
async function info(s, chat, user) {
  const o = {};
  if (user) {
    o.kind = 'user'; o.id = user;
    try { const c = await api(s, 'getChat', { chat_id: cid(user) }); o.name = c.title || fullName(c); o.username = c.username; o.bio = c.bio || c.description; } catch {}
    try { const mb = await api(s, 'getChatMember', { chat_id: cid(chat), user_id: cid(user) }); o.status = mb.status; o.bot = mb.user.is_bot; o.title = mb.custom_title;
      if (!o.name) { o.name = fullName(mb.user); o.username = mb.user.username; } } catch {}
    if (!o.name) { const x = ((s.chats[chat] || {}).msgs || []).find(m => String(m.fromId) === String(user)); if (x) { o.name = x.from; o.username = x.fromUser; } }
  } else {
    const c = await api(s, 'getChat', { chat_id: cid(chat) });
    Object.assign(o, { kind: c.type, id: c.id, name: c.title || fullName(c), username: c.username, bio: c.bio || c.description, invite: c.invite_link });
    if (c.type !== 'private') try { o.members = await api(s, 'getChatMemberCount', { chat_id: c.id }); } catch {}
  }
  return o;
}

// ---------- Accounts ----------
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 64);
const cookie = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(a => a[0]));
function signIn(res, u) {
  const sid = crypto.randomBytes(24).toString('hex'); sessions.set(sid, u);
  db.sessions[sid] = { user: u, created: Date.now() };
  saveDb();
  res.setHeader('set-cookie', `sid=${sid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000`);
}
const state = s => ({ user: s.user, me: s.me, chats: Object.values(s.chats).map(summary) });

// ---------- HTTP ----------
const readBody = req => new Promise((res, rej) => {
  const b = []; let n = 0;
  req.on('data', d => { n += d.length; if (n > MAX_BODY) { rej(new Error('File too large (50 MB max)')); req.destroy(); } else b.push(d); });
  req.on('end', () => res(Buffer.concat(b))); req.on('error', rej);
});
const json = (res, o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
const bad = msg => Object.assign(new Error(msg), { code400: true });

const flush = () => S.forEach(s => { try { fs.writeFileSync(s.file, JSON.stringify({ chats: s.chats })); } catch {} });
['SIGINT', 'SIGTERM'].forEach(sg => process.on(sg, () => { flush(); process.exit(); })); process.on('exit', flush);

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), p = url.pathname, q = url.searchParams;
  try {
    if (p === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(HTML); }
    const sid = cookie(req).sid, s = S.get(sessions.get(sid));
    if (p === '/api/me') return json(res, s ? state(s) : { user: null });
    if (p === '/api/signup' && req.method === 'POST') {
      const b = JSON.parse(await readBody(req)), u = String(b.username || '').trim().toLowerCase(), pw = String(b.password || ''), t = String(b.token || '').trim();
      if (!/^[a-z0-9_.-]{3,32}$/.test(u)) throw bad('Username must be 3-32 characters: letters, numbers, _ . -');
      if (pw.length < 6) throw bad('Password must be at least 6 characters');
      if (db.users[u]) throw bad('That username is taken');
      if (Object.values(db.users).some(x => x.token === t)) throw bad('This bot is already linked to another account');
      let me; try { me = await api({ token: t }, 'getMe'); } catch (e) { throw bad(e.tg === 401 ? 'Invalid bot token' : e.message); }
      const salt = crypto.randomBytes(16).toString('hex');
      db.users[u] = { salt, hash: hashPw(pw, salt).toString('hex'), token: t, me: { id: me.id, username: me.username, name: me.first_name }, created: Date.now() };
      saveDb(); signIn(res, u); return json(res, state(boot(u)));
    }
    if (p === '/api/signin' && req.method === 'POST') {
      const b = JSON.parse(await readBody(req)), u = String(b.username || '').trim().toLowerCase(), rec = db.users[u];
      const ok = rec && crypto.timingSafeEqual(hashPw(String(b.password || ''), rec.salt), Buffer.from(rec.hash, 'hex'));
      if (!ok) { await sleep(500); return json(res, { error: 'Wrong username or password' }, 401); }
      signIn(res, u); return json(res, state(S.get(u) || boot(u)));
    }
    if (p === '/api/signout') { sessions.delete(sid); if (sid && db.sessions[sid]) { delete db.sessions[sid]; saveDb(); } res.setHeader('set-cookie', 'sid=; Max-Age=0; Path=/'); return json(res, {}); }
    if (!s) return json(res, { error: 'Please sign in' }, 401);

    let m;
    if (p === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
      res.write('\n'); s.clients.add(res); return req.on('close', () => s.clients.delete(res));
    }
    if ((m = p.match(/^\/api\/chat\/(.+)$/))) {
      const c = s.chats[decodeURIComponent(m[1])]; if (!c) throw bad('Unknown chat');
      c.unread = 0; saveChats(s); return json(res, { msgs: c.msgs });
    }
    if (p === '/api/open' && req.method === 'POST') {
      const { ref } = JSON.parse(await readBody(req));
      const c = upsertChat(s, await api(s, 'getChat', { chat_id: cid(String(ref).trim()) })); saveChats(s);
      return json(res, { chat: summary(c) });
    }
    if (p === '/api/send' && req.method === 'POST') {
      const { chat_id, text, reply_to } = JSON.parse(await readBody(req));
      const prm = { chat_id: cid(chat_id), text };
      if (reply_to) prm.reply_parameters = { message_id: reply_to, allow_sending_without_reply: true };
      ingest(s, await api(s, 'sendMessage', prm), true); return json(res, { ok: true });
    }
    if (p === '/api/upload' && req.method === 'POST') {
      const buf = await readBody(req);
      ingest(s, await upload(s, q, buf, req.headers['content-type'] || 'application/octet-stream'), true); return json(res, { ok: true });
    }
    if (p === '/api/delete' && req.method === 'POST') {
      const { chat_id, message_id } = JSON.parse(await readBody(req));
      await api(s, 'deleteMessage', { chat_id: cid(chat_id), message_id });
      const c = s.chats[chat_id]; if (c) { c.msgs = c.msgs.filter(x => x.id !== message_id); saveChats(s); broadcast(s, { type: 'del', chat: summary(c), id: message_id }); }
      return json(res, { ok: true });
    }
    if (p === '/api/edit' && req.method === 'POST') {
      const { chat_id, message_id, text } = JSON.parse(await readBody(req));
      const old = (s.chats[chat_id] || { msgs: [] }).msgs.find(x => x.id === message_id);
      const r = old && old.file ? await api(s, 'editMessageCaption', { chat_id: cid(chat_id), message_id, caption: text })
                                : await api(s, 'editMessageText', { chat_id: cid(chat_id), message_id, text });
      if (r && r.message_id) ingest(s, r, true);
      return json(res, { ok: true });
    }
    if (p === '/api/info') return json(res, await info(s, q.get('chat'), q.get('user')));
    if (p === '/api/photos') {
      const uid = cid(q.get('user') || '');
      if (!(typeof uid === 'number' && uid > 0)) return json(res, { total: 0, photos: [] });
      const r = await api(s, 'getUserProfilePhotos', { user_id: uid, limit: 100 });
      return json(res, { total: r.total_count, photos: r.photos.map(sz => ({ small: sz[0].file_id, large: sz[sz.length - 1].file_id })) });
    }
    if (p === '/api/react' && req.method === 'POST') {
      const { chat_id, message_id, emoji } = JSON.parse(await readBody(req));
      try { await api(s, 'setMessageReaction', { chat_id: cid(chat_id), message_id, reaction: emoji ? [{ type: 'emoji', emoji }] : [] }); } catch (e) { throw bad('Reaction failed - Telegram only lets the bot react and see reactions in chats where it is an admin (never in 1:1 chats). ' + e.message); }
      const c = s.chats[chat_id], mm = c && c.msgs.find(x => x.id === message_id);
      if (mm) {
        const rs = new Map((mm.reactions || []).map(r => [r.emoji, { ...r }]));
        const prev = [...rs.values()].find(r => r.me);
        if (prev) { prev.me = false; prev.count--; if (prev.count <= 0) rs.delete(prev.emoji); }
        if (emoji) { const r = rs.get(emoji); if (r) { r.me = true; r.count++; } else rs.set(emoji, { emoji, count: 1, me: true }); }
        mm.reactions = [...rs.values()];
        saveChats(s); broadcast(s, { type: 'msg', chat: summary(c), msg: mm });
      }
      return json(res, { ok: true });
    }
    if (p === '/api/poll' && req.method === 'POST') {
      const { chat_id, question, options, multiple } = JSON.parse(await readBody(req));
      const opts = (Array.isArray(options) ? options : []).map(o => String(o || '').trim()).filter(Boolean).slice(0, 10);
      const q = String(question || '').trim();
      if (!q) throw bad('The poll needs a question');
      if (opts.length < 2) throw bad('A poll needs at least 2 options');
      const prm = { chat_id: cid(chat_id), question: q, options: opts };
      if (multiple) prm.allows_multiple_answers = true;
      ingest(s, await api(s, 'sendPoll', prm), true);
      return json(res, { ok: true });
    }
    if ((m = p.match(/^\/api\/avatar\/(-?\d+)$/))) {
      const id = m[1], big = q.get('big') === '1', isU = q.get('u') === '1', key = id + (big ? 'b' : 's') + (isU ? 'u' : '');
      let e = s.av.get(key);
      if (!e || Date.now() - e.t > (e.buf ? 30e3 : 600e3)) {
        if (!e) e = { t: 0, buf: null, fid: null };
        try {
          const fid = await avatarFid(s, id, big, isU);
          if (fid !== e.fid) {
            if (fid) { const f = await getFileBuf(s, fid); e.buf = f.buf; e.type = f.type; }
            else { e.buf = null; }
            e.fid = fid;
          }
          e.t = Date.now();
        } catch {}
        s.av.set(key, e);
      }
      if (!e.buf) { res.writeHead(404, { 'cache-control': 'private, max-age=30' }); return res.end(); }
      res.writeHead(200, { 'content-type': e.type, 'cache-control': 'private, max-age=60' }); return res.end(e.buf);
    }
    if ((m = p.match(/^\/api\/file\/(.+)$/))) {
      const { buf, type } = await getFileBuf(s, decodeURIComponent(m[1]));
      const h = { 'content-type': type, 'cache-control': 'private, max-age=86400', 'accept-ranges': 'bytes' };
      if (q.get('dl')) h['content-disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(q.get('name') || 'file')}`;
      const rg = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
      if (rg) {
        const a = rg[1] ? +rg[1] : 0, b = Math.min(rg[2] ? +rg[2] : buf.length - 1, buf.length - 1);
        res.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${buf.length}`, 'content-length': b - a + 1 }); return res.end(buf.subarray(a, b + 1));
      }
      res.writeHead(200, { ...h, 'content-length': buf.length }); return res.end(buf);
    }
    json(res, { error: 'Not found' }, 404);
  } catch (e) { json(res, { error: e.message }, 400); }
}).listen(PORT, '127.0.0.1', () => {
  Object.keys(db.users).forEach(boot);
  console.log(`Open http://localhost:${PORT}  (${Object.keys(db.users).length} account(s) polling)`);
});