/* ============================================================
   Dactylo：フランス語（B2〜C2）のタイピング。お題は data.js。
   ほかのサイトやライブラリには何も頼らない（このフォルダの4つのファイルだけで動く）。

   しくみ
   ・開くと最初のお題がもう出ている。そのまま打ちはじめると計測が始まり、制限時間のあいだ、お題を次々に打つ
   ・お題や打ち方の選択と説明は「設定」、級のめやすとランキングは「記録」のボタンの先にある
   ・打ち方は3つ：見て打つ → 聞いて打つ（つづりを隠す） → 思い出して打つ（訳だけ）
   ・アクサンは「文字のあとに記号」で打つ（é＝e → '）。é をそのまま打ってもよい
   ・まちがえたお題は次から出やすくなり、結果の画面でまちがえた文字を見直せる
   ・スコアは「正しく打てた数 − ミスの数」。1分あたりの点で F〜SSS の級がつき、設定ごとに上位10回がランキングに残る
   ・音声は端末のフランス語の読み上げ（Web Speech API）。声がない端末では音声なしで動く
   ・打鍵音・行末のベル・残り5秒の音・結果の音楽は、その場で合成する（音のファイルは持たない）
   ・アクサンの1打目を打ったあとは、Backspace（delete）で打つ前に戻せる

   記録はこの端末の中だけ（localStorage の dactylo_v1）。どこにも送らない。
   ============================================================ */
(function(){
"use strict";

/* ---------- 文字とキーの対応（ここから step まではブラウザなしでも動く。テスト用に書き出す） ---------- */
const MARK={"é":"e'","è":"e`","ê":"e^","ë":'e"',"à":"a`","â":"a^","ä":'a"',"î":"i^","ï":'i"',"ô":"o^","ö":'o"',
  "ù":"u`","û":"u^","ü":'u"',"ÿ":'y"',"ç":"c,","œ":"oe","æ":"ae"};
/* 見た目がちがうだけの文字（スマホが勝手に変える引用符・フランス語のせまい空白など）は同じものとして扱う */
const SAME={"’":"'","‘":"'","ʼ":"'","´":"'","“":'"',"”":'"',"«":'"',"»":'"',
  " ":" "," ":" "," ":" ","–":"-","—":"-","‐":"-","‑":"-"};
const JP=/[　-ヿ㐀-鿿＀-￯]/;   // 日本語入力のままになっているときの文字
function isLetter(ch){return /\p{L}/u.test(ch);}
function normIn(ch){return (SAME[ch]||ch).toLowerCase();}
/* お題を「打つ単位」に分ける。easy＝アクサンを省略して打てる（é は e だけでよい） */
function makeUnits(fr,easy){
  return Array.from(String(fr).normalize("NFC")).map(ch=>{
    const lc=normIn(ch),m=MARK[lc];
    if(m){
      const g=easy?m.replace(/['`^",]/g,""):m;
      return {ch,seqs:[lc,g],guide:g,letter:true,acc:true};
    }
    return {ch,seqs:[lc],guide:lc,letter:isLetter(ch),acc:false};
  });
}
/* 1打を進める。c＝{U:単位の列, pos:いまの単位, pre:その単位で打ち終えた分} */
function step(c,ch){
  const u=c.U[c.pos];
  if(!u)return {ok:false};
  const nx=c.pre+ch;
  if(u.seqs.indexOf(nx)>=0){c.pos++;c.pre="";return {ok:true,unit:true,end:c.pos>=c.U.length};}
  if(u.seqs.some(s=>s.indexOf(nx)===0)){c.pre=nx;return {ok:true,unit:false,end:false};}
  return {ok:false};
}
if(typeof document==="undefined"){module.exports={makeUnits,step,normIn,MARK};return;}

/* ---------- お題 ---------- */
const LV=[{k:"all",t:"すべて"},{k:"B2",t:"B2"},{k:"C1",t:"C1"},{k:"C2",t:"C2"}];
const KINDS=[
  {k:"phr",t:"例文",d:"接続法・譲歩・倒置など上級の構文を使った書き下ろしの文です。構文は大まじめですが、中身は猫や靴下や月曜日の話です。打つ画面には訳だけが出て、レベルと文法の要点は結果の画面で見られます。",sc:LV},
  {k:"loc",t:"表現",d:"接続の言い回しや熟語。短いので、まず手を慣らすのに向いています。レベルは結果の画面で見られます。",sc:LV},
  {k:"prov",t:"ことわざ",d:"作者のない言い伝え。打つ画面には直訳が出て、対応する日本語のことわざは結果の画面で見られます。",sc:[{k:"all",t:"すべて"}]},
  {k:"cit",t:"名句",d:"著作権の保護期間が終わった作家の一節。出典は結果の画面で見られます。",
    sc:[{k:"all",t:"すべて"},{k:"a",t:"16世紀まで"},{k:"b",t:"17世紀"},{k:"c",t:"18世紀"},{k:"d",t:"19世紀〜"}]}
];
const MODES=[
  {k:"see",t:"見て打つ",d:"フランス語と訳を見ながら写します。まずはここから始めてください。"},
  {k:"hear",t:"聞いて打つ",d:"フランス語は隠れます。読み上げと訳をたよりに、つづりを思い出しながら打ちます。3回まちがえると、その文字が見えます。"},
  {k:"recall",t:"思い出して打つ",d:"訳だけを見て打ちます。打ち終えると読み上げが流れて、答え合わせになります。3回まちがえると、その文字が見えます。"}
];
const DURS=[60,120,180];
const ITEMS=((window.DACTYLO_DATA||{}).items||[]).map(it=>Object.assign({id:it.k+":"+it.fr},it));
function kindOf(k){return KINDS.find(x=>x.k===k)||KINDS[0];}
function pool(o){return ITEMS.filter(it=>it.k===o.kind&&(o.scope==="all"||it.sc===o.scope));}
function tagOf(it){
  const lv=(it.k==="loc"||it.k==="phr")?it.sc:"";
  return [lv,it.note].filter(Boolean).join(" · ");
}

/* ---------- 記録（この端末の中だけ） ---------- */
const $=id=>document.getElementById(id);
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));}
const KEY="dactylo_v1";
let S=null;
function load(){
  let s=null;try{s=JSON.parse(localStorage.getItem(KEY));}catch(e){}
  s=s||{};
  s.opt=Object.assign({kind:"phr",scope:"all",mode:"see",dur:60,acc:1,voice:1,se:1},s.opt||{});
  s.best=s.best||{};s.it=s.it||{};s.rank=s.rank||{};
  Object.keys(s.best).forEach(k=>{if(!s.rank[k])s.rank[k]=[Object.assign({},s.best[k])];});   // ランキングができる前の自己ベストを1位として引き継ぐ
  s.tot=Object.assign({plays:0,keys:0,miss:0,items:0,sec:0},s.tot||{});
  return s;
}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}}
function bestKey(o){return [o.kind,o.scope,o.mode,o.dur,o.acc?1:0].join("|");}
function today(){const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function fixOpt(strict){
  const o=S.opt;
  if(!KINDS.some(x=>x.k===o.kind))o.kind=KINDS[0].k;
  if(!kindOf(o.kind).sc.some(x=>x.k===o.scope))o.scope="all";
  if(!MODES.some(x=>x.k===o.mode))o.mode="see";
  if(DURS.indexOf(o.dur)<0)o.dur=60;
  if(strict&&o.mode==="hear"&&!frVoice())o.mode="see";   // 声の一覧は遅れて届くことがあるので、始めるときにだけ確かめる
}

/* ---------- 級とランキング ---------- */
/* 級は「1分あたりのスコア」で決める。つづりを隠す打ち方は遅くなるぶん、基準を下げる */
const GRADES=[{g:"SSS",min:460},{g:"SS",min:390},{g:"S",min:320},{g:"A",min:260},{g:"B",min:200},{g:"C",min:150},{g:"D",min:100},{g:"E",min:50},{g:"F",min:0}];
const EASE={see:1,hear:.75,recall:.65};
function need(i,o){return Math.ceil(GRADES[i].min*(EASE[o.mode]||1)*o.dur/60);}   // この設定で i 番目の級に届くスコア
function gradeIx(score,o){for(let i=0;i<GRADES.length;i++)if(score>=need(i,o))return i;return GRADES.length-1;}
function isTop(i){return i>=0&&i<=2;}   // S 級から上
const RANK_MAX=10;

/* ---------- 音：フランス語の読み上げ（端末の声）と、打鍵音などの効果音（その場で合成する） ---------- */
function frVoice(){
  try{
    const v=speechSynthesis.getVoices().filter(x=>/^fr/i.test(x.lang));
    v.sort((a,b)=>(/fr[-_]FR/i.test(b.lang)?1:0)-(/fr[-_]FR/i.test(a.lang)?1:0));
    return v[0]||null;
  }catch(e){return null;}
}
function hush(){try{if(window.speechSynthesis)speechSynthesis.cancel();}catch(e){}}
function say(it,force){
  if(!it||(!S.opt.voice&&!force))return;
  try{
    const v=frVoice();if(!v)return;
    const u=new SpeechSynthesisUtterance(it.fr);u.voice=v;u.lang=v.lang;u.rate=.92;
    speechSynthesis.cancel();speechSynthesis.speak(u);
  }catch(e){}
}
let actx=null,out=null,nz=null,mus=[];
/* 音の出口はひとつにまとめる。速く打って音が重なっても割れないように、大きすぎる山だけをなだらかに丸める
   （コンプレッサーは反応が遅く、打鍵音のような一瞬の音を小さくしてしまうので使わない） */
function wake(){
  try{
    if(!actx){
      const A=window.AudioContext||window.webkitAudioContext;
      if(A){
        actx=new A();
        const sh=actx.createWaveShaper(),cv=new Float32Array(2049);
        for(let i=0;i<cv.length;i++)cv[i]=Math.tanh((i/1024-1)*2)/Math.tanh(2);
        sh.curve=cv;
        out=actx.createGain();out.gain.value=.6;out.connect(sh);sh.connect(actx.destination);
      }
    }
    if(actx&&actx.state!=="running"){const p=actx.resume();if(p&&p.catch)p.catch(()=>{});}
  }catch(e){}
}
function sound(){return !!(S.opt.se&&actx&&out);}
/* 短く減衰する音（打楽器のような鳴り方）。f2 を渡すと、その高さへ下がりながら鳴る */
function tone(f,at,dur,type,vol,f2){
  const o=actx.createOscillator(),g=actx.createGain();
  o.type=type;o.frequency.setValueAtTime(f,at);
  if(f2)o.frequency.exponentialRampToValueAtTime(f2,at+dur*.7);
  g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(vol,at+.004);g.gain.exponentialRampToValueAtTime(.001,at+dur);
  o.connect(g);g.connect(out);o.start(at);o.stop(at+dur+.02);
}
function noise(){
  if(nz)return nz;
  const n=Math.floor(actx.sampleRate*.3);nz=actx.createBuffer(1,n,actx.sampleRate);
  const a=nz.getChannelData(0);for(let i=0;i<n;i++)a[i]=Math.random()*2-1;
  return nz;
}
function burst(at,dur,type,freq,q,vol){
  const s=actx.createBufferSource(),f=actx.createBiquadFilter(),g=actx.createGain();
  s.buffer=noise();f.type=type;f.frequency.value=freq;f.Q.value=q;
  g.gain.setValueAtTime(vol,at);g.gain.exponentialRampToValueAtTime(.0001,at+dur);
  s.connect(f);f.connect(g);g.connect(out);s.start(at,Math.random()*.1);s.stop(at+dur+.01);
}
/* 打鍵音「カシャ」：キーが当たる一瞬の音（カ）＋こすれる高い音（シャ）。軽い音にとどめ、低い音は入れない（低い音を足すと「どこどこ」と重くなる）。
   1打ごとに少しだけ高さを変える。VOL は音の出口（out）で上がるぶんを打ち消す係数 */
const VOL=.8;
function clack(space){
  if(!sound())return;
  try{
    const t=actx.currentTime,v=.9+Math.random()*.2;
    burst(t,.022,"bandpass",(space?1500:2600)*v,1.4,(space?.5:.42)*VOL);
    burst(t+.012,.05,"highpass",5200*v,.7,.1*VOL);
  }catch(e){}
}
/* ミスの音：低く短い音をひとつ */
function blip(){
  if(!sound())return;
  try{
    const t=actx.currentTime,o=actx.createOscillator(),g=actx.createGain();
    o.type="sine";o.frequency.value=196;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.12*VOL,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+.07);
    o.connect(g);g.connect(out);o.start(t);o.stop(t+.09);
  }catch(e){}
}
/* 1題を打ち終えたときの、タイプライターの行末のベル。打鍵音より目立たない大きさにする */
function bell(){if(sound()){try{const t=actx.currentTime+.04;tone(2093,t,.6,"sine",.07);tone(3136,t,.35,"sine",.028);}catch(e){}}}
/* 残り5秒からの、1秒ごとの小さな音 */
function pip(last){if(sound()){try{tone(last?1318.5:880,actx.currentTime,last?.3:.09,"triangle",.09);}catch(e){}}}

/* ---------- 結果の音楽（このアプリのために作った短い曲。級が高いほど長く、華やかになる） ---------- */
/* 音は [高さ（MIDI番号）, 始まり（拍）, 長さ（拍）]。1拍は 0.15 秒 */
const BEAT=.15;
const TUNES=[
  /* 0：F〜D級。短く、上を向いて終わる */
  {mel:[[76,0,1],[79,1,1],[84,2,3]],pad:[[[60,64,67],0,5]],bass:[[48,0,5]],end:5},
  /* 1：C・B級。ひと節と終止 */
  {mel:[[72,0,1],[76,1,1],[79,2,1],[84,3,2],[81,5,1],[83,6,1],[84,7,4]],
   pad:[[[60,64,67],0,5],[[53,57,60],5,1],[[55,59,62],6,1],[[48,55,60,64,67],7,4]],bass:[[48,0,5],[41,5,1],[43,6,1],[48,7,4]],end:11},
  /* 2：A級から上。ふた節 */
  {mel:[[72,0,1],[76,1,1],[79,2,1],[84,3,2],[79,5,1],[81,6,1],[83,7,1],[84,8,1.5],[86,9.5,.5],[88,10,2],[86,12,1],[83,13,1],[84,14,5]],
   pad:[[[60,64,67],0,6],[[59,62,67],6,2],[[53,57,60],8,2],[[55,60,64],10,2],[[55,59,62],12,2],[[48,55,60,64,67],14,5]],
   bass:[[48,0,3],[48,3,3],[43,6,2],[41,8,2],[43,10,2],[43,12,2],[48,14,5]],end:19}
];
/* のびる音（旋律・和音・低音用）。あとで止められるように覚えておく */
const MUSIC_VOL=.5;   // 軽い打鍵音に合わせて聞いているところへ、曲だけが大きく鳴らないようにする
function note(m,at,dur,type,v0){
  const o=actx.createOscillator(),g=actx.createGain(),hold=at+Math.max(.03,dur*.65),vol=v0*MUSIC_VOL;
  o.type=type;o.frequency.value=440*Math.pow(2,(m-69)/12);
  g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(vol,at+.015);
  g.gain.setValueAtTime(vol,hold);g.gain.exponentialRampToValueAtTime(.0001,at+dur+.18);
  o.connect(g);g.connect(out);o.start(at);o.stop(at+dur+.2);
  mus.push(o);
}
function stopMusic(){mus.forEach(o=>{try{o.stop();}catch(e){}});mus=[];}
function music(gi,best){
  if(!sound())return;
  try{
    stopMusic();
    const T=TUNES[gi<=3?2:gi<=5?1:0],t=actx.currentTime+.12,top=isTop(gi);
    T.mel.forEach(n=>{
      note(n[0],t+n[1]*BEAT,n[2]*BEAT,"triangle",.3);
      note(n[0],t+n[1]*BEAT,n[2]*BEAT,"square",.035);
      if(top)note(n[0]+12,t+n[1]*BEAT,n[2]*BEAT,"sine",.1);        // S級から上は、1オクターブ上を重ねる
    });
    T.pad.forEach(c=>c[0].forEach(m=>note(m,t+c[1]*BEAT,c[2]*BEAT,"sine",.075)));
    T.bass.forEach(n=>note(n[0],t+n[1]*BEAT,n[2]*BEAT,"triangle",.2));
    let e=T.end;
    if(top){[84,88,91,96,100].forEach((m,i)=>note(m,t+(T.end-4+i*.5)*BEAT,.5*BEAT,"sine",.13));}   // 終わりの和音の上で駆け上がる
    if(best){[91,96].forEach((m,i)=>note(m,t+(e+.5+i)*BEAT,(i?3:1)*BEAT,"triangle",.2));}          // 自己ベスト：最後にもう二音
  }catch(e){}
}

/* ---------- ゲームの進行 ---------- */
let view="ready";      // ready＝お題を出して最初のキーを待つ（開いたときの画面） / play＝計測中 / result＝結果 / setup＝設定 / records＝記録
let G=null,inp=null,inPrev="",composing=false,ticker=0,imeTimer=0,missTimer=0;
const coarse=!!(window.matchMedia&&matchMedia("(pointer:coarse)").matches);

function buildQueue(avoid){
  const q=pool(S.opt).map(it=>{
    const r=S.it[it.id];
    return {it,p:Math.random()+(r?Math.min(r.w||0,3)*.45:.35)};   // まだ打っていないお題と、前にまちがえたお題を先に
  }).sort((a,b)=>b.p-a.p).map(x=>x.it);
  if(avoid&&q.length>1&&q[0].id===avoid)q.push(q.shift());
  return q;
}
function newCur(it){return {it,U:makeUnits(it.fr,!S.opt.acc),pos:0,pre:"",um:0,miss:0,hints:0};}
/* お題を出して、最初のキーを待つ。user＝ボタンやキーから呼ばれたとき（ページを開いた直後は、音と声の用意がまだできない） */
function startGame(user){
  fixOpt(!!user);
  clearInterval(ticker);
  if(!pool(S.opt).length){view="setup";G=null;render();return;}
  if(user)wake();
  stopMusic();
  const q=buildQueue();
  G={o:Object.assign({},S.opt),q,qi:0,cur:newCur(q[0]),keys:0,miss:0,hints:0,done:0,combo:0,maxCombo:0,t0:0,left:S.opt.dur*1000,log:[],missCh:{},best:S.best[bestKey(S.opt)]||null};
  view="ready";
  render();
  if(user||!coarse)focusIn();     // スマホでは、開いた直後はキーボードを出さない（お題の枠をタップすると出る）
  showItem();
}
function openPage(v){clearInterval(ticker);hush();stopMusic();G=null;view=v;render();}
function nextItem(){return G.q[G.qi+1]||null;}
function showItem(){
  paintStage();
  if(G.o.mode!=="recall")say(G.cur.it);      // 見て打つ・聞いて打つ：お題が出たときに読み上げる
}
function startClock(){
  view="play";G.t0=performance.now();
  const st=$("stage"),sec=$("sec");if(st)st.classList.remove("wait");if(sec)sec.classList.remove("wait");
  document.body.classList.add("on");
  ticker=setInterval(tick,100);
}
function tick(){
  if(view!=="play")return;
  G.left=G.o.dur*1000-(performance.now()-G.t0);
  if(G.left<=0){G.left=0;finish();return;}
  const sec=Math.ceil(G.left/1000);
  if(sec!==G.sec){G.sec=sec;if(sec<=5)pip(sec===1);}
  paintClock();
}
function logCur(complete){
  const c=G.cur;
  if(!complete&&!c.pos&&!c.miss)return;      // 出ただけで1打もしていないお題は数えない
  G.log.push({it:c.it,U:c.U,pos:c.pos,complete,miss:c.miss,hints:c.hints});
}
function feed(raw){
  if(view!=="ready"&&view!=="play")return;
  if(JP.test(raw))return imeWarn();
  const ch=normIn(raw);
  if(!ch||ch.length!==1||ch<" ")return;
  if(view==="ready")startClock();
  const c=G.cur,u=c.U[c.pos],r=step(c,ch);
  if(!r.ok){
    G.miss++;c.miss++;c.um++;u.ms=true;G.combo=0;
    const k=u.ch.toLowerCase();G.missCh[k]=(G.missCh[k]||0)+1;
    if(G.o.mode!=="see"&&u.letter&&!u.show&&c.um>=3){u.show=true;u.hint=true;c.hints++;G.hints++;}
    blip();flashMiss();paintStage();
    return;
  }
  G.keys++;G.combo++;
  if(G.combo>G.maxCombo)G.maxCombo=G.combo;
  clack(ch===" ");
  if(r.unit)c.um=0;
  if(r.end){
    G.done++;logCur(true);bell();
    const r0=S.it[c.it.id]||{n:0,w:0};
    r0.n++;r0.w=(c.miss||c.hints)?Math.min(3,(r0.w||0)+1):Math.max(0,(r0.w||0)-1);
    S.it[c.it.id]=r0;
    if(G.o.mode==="recall")say(c.it);        // 思い出して打つ：打ち終えたら読み上げで答え合わせ
    G.qi++;
    if(G.qi>=G.q.length){G.q=buildQueue(c.it.id);G.qi=0;}
    G.cur=newCur(G.q[G.qi]);
    showItem();
    return;
  }
  paintStage();
}
function hint(){
  if((view!=="ready"&&view!=="play")||G.o.mode==="see")return;
  const c=G.cur,u=c.U[c.pos];
  if(!u||u.show||!u.letter)return;
  u.show=true;u.hint=true;c.hints++;G.hints++;
  paintStage();
}
function replay(){if((view==="ready"||view==="play")&&G.o.mode!=="recall")say(G.cur.it,true);}   // 思い出して打つ では、読み上げは打ち終えてから
/* アクサンの1打目（é の e など）を打ったあとで、打つ前に戻す。戻したぶんは打鍵数から引く（戻して打ち直すだけでは点が増えないように） */
function back(){
  if(view!=="ready"&&view!=="play")return;
  const c=G.cur,n=c.pre.length;
  if(!n)return;
  c.pre="";G.keys=Math.max(0,G.keys-n);G.combo=Math.max(0,G.combo-n);
  paintStage();
}
function quit(){hush();startGame(true);}     // 途中でやめたら、新しいお題を出して待つ
function finish(){
  clearInterval(ticker);
  logCur(false);
  const o=G.o,score=Math.max(0,G.keys-G.miss),k=bestKey(o),prev=S.best[k]||null;
  G.score=score;G.prev=prev;G.isBest=!prev||score>prev.s;
  G.gi=gradeIx(score,o);G.prevGi=prev?gradeIx(prev.s,o):GRADES.length;
  if(G.isBest&&score>0)S.best[k]={s:score,k:G.keys,m:G.miss,d:today()};
  /* ランキング：この設定の上位10回。同点なら先に出した記録が上 */
  G.pos=0;G.entry=null;G.had=(S.rank[k]||[]).length;
  if(score>0){
    const e={s:score,k:G.keys,m:G.miss,c:G.maxCombo,d:today()},L=(S.rank[k]||[]).concat([e]);
    L.sort((a,b)=>b.s-a.s);
    const p=L.indexOf(e);
    S.rank[k]=L.slice(0,RANK_MAX);
    if(p<RANK_MAX){G.pos=p+1;G.entry=e;}
  }
  const c=G.cur;
  if(c.miss||c.hints){const r0=S.it[c.it.id]||{n:0,w:0};r0.w=Math.min(3,(r0.w||0)+1);S.it[c.it.id]=r0;}   // 途中で時間切れになったお題も、まちがえていたら覚えておく
  S.tot.plays++;S.tot.keys+=G.keys;S.tot.miss+=G.miss;S.tot.items+=G.done;S.tot.sec+=o.dur;
  save();
  view="result";
  music(G.gi,G.isBest&&score>0);
  render();
}

/* ---------- 入力 ---------- */
/* パソコンは keydown、スマホ・タブレットは見えない入力欄に入った文字で受ける */
function focusIn(){try{if(inp)inp.focus({preventScroll:true});}catch(e){}}
function imeWarn(){
  const el=$("ime");if(!el)return;
  el.classList.add("on");clearTimeout(imeTimer);imeTimer=setTimeout(()=>el.classList.remove("on"),2600);
}
function flashMiss(){
  const st=$("stage");if(!st)return;
  st.classList.add("miss");clearTimeout(missTimer);missTimer=setTimeout(()=>st.classList.remove("miss"),140);
}
function onKey(e){
  const ae=document.activeElement,onCtl=!!(ae&&ae!==inp&&/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(ae.tagName));
  if(view==="setup"||view==="records"||view==="result"){
    if((e.key==="Enter"&&!onCtl&&!e.isComposing)||e.key==="Escape"){e.preventDefault();startGame(true);}
    return;
  }
  if(e.key==="Escape"){e.preventDefault();if(view==="play")quit();return;}
  if(e.key==="Tab"){e.preventDefault();hint();return;}
  if(e.key==="Enter"){e.preventDefault();replay();return;}
  if(e.key==="Process"){imeWarn();return;}
  if(e.key==="Backspace"||e.key==="Delete"){e.preventDefault();back();return;}
  if(e.key==="Unidentified"||e.key==="Dead"||e.keyCode===229||e.isComposing)return;   // 入力欄のほうで受ける
  const altGr=e.getModifierState&&e.getModifierState("AltGraph");
  if((e.ctrlKey||e.metaKey||e.altKey)&&!altGr)return;
  if(e.key.length===1){e.preventDefault();wake();feed(e.key);}
}
function onInput(){
  const v=inp.value;
  wake();
  if(v.indexOf(inPrev)===0)Array.from(v.slice(inPrev.length)).forEach(feed);
  inPrev=v;
  if(!composing&&v.length){inp.value="";inPrev="";}
}

/* ---------- 画面 ---------- */
function show(ch){return ch==="'"?"’":ch;}   // 表示はフランス語の組版に合わせてアポストロフを ’ にする（打つのは '）
function chips(name,list,cur,off){
  return '<div class="chips" role="group">'+list.map(x=>{
    const on=String(x.k)===String(cur),dis=off&&off(x);
    return '<button type="button" class="chip'+(on?" on":"")+'" data-set="'+name+'" data-v="'+esc(x.k)+'" aria-pressed="'+on+'"'+(dis?" disabled":"")+'>'+esc(x.t)+'</button>';
  }).join("")+'</div>';
}
function setupHTML(){
  const o=S.opt,kd=kindOf(o.kind),n=pool(o).length,b=S.best[bestKey(o)],md=MODES.find(m=>m.k===o.mode)||MODES[0],voice=!!frVoice();
  return '<section class="setup">'+
    '<div class="head"><div class="cfg">設定</div><button type="button" class="quit" id="back">もどる<small>Esc</small></button></div>'+
    '<p class="lead">制限時間のあいだ、出てくるフランス語を次々に打っていきます。お題は B2 から C2 の表現・構文と、ことわざ、古典の名句です。訳を見ながら何度も打つうちに、言い回しが手になじんできます。</p>'+
    '<div class="row"><div class="lab">お題</div><div class="ctl">'+chips("kind",KINDS,o.kind)+'<p class="sub">'+esc(kd.d)+'</p></div></div>'+
    (kd.sc.length>1?'<div class="row"><div class="lab">'+(o.kind==="cit"?"時代":"レベル")+'</div><div class="ctl">'+chips("scope",kd.sc,o.scope)+'<p class="sub">'+n+' 題</p></div></div>':
      '<div class="row"><div class="lab">題数</div><div class="ctl"><p class="sub solo">'+n+' 題</p></div></div>')+
    '<div class="row"><div class="lab">打ち方</div><div class="ctl">'+chips("mode",MODES,o.mode,x=>x.k==="hear"&&!voice)+
      '<p class="sub">'+esc(md.d)+(voice?"":'<br><span class="warn">この端末にはフランス語の読み上げの声が入っていないため、「聞いて打つ」は選べません。ほかの打ち方は音声なしで使えます。</span>')+'</p></div></div>'+
    '<div class="row"><div class="lab">時間</div><div class="ctl">'+chips("dur",DURS.map(d=>({k:d,t:d+" 秒"})),o.dur)+'</div></div>'+
    '<div class="row"><div class="lab">アクサン</div><div class="ctl">'+chips("acc",[{k:1,t:"打つ"},{k:0,t:"省略する"}],o.acc?1:0)+
      '<p class="sub">'+(o.acc?"é は e のあとに ' を打ちます。どのアクサンかを自分で選ぶことになるので、つづりが正確に身につきます。":"é は e だけで進みます。キーボードに慣れるまでの設定です。")+'</p></div></div>'+
    '<div class="row"><div class="lab">音</div><div class="ctl"><div class="chips">'+
      '<button type="button" class="chip'+(o.voice&&voice?" on":"")+'" data-tog="voice" aria-pressed="'+!!(o.voice&&voice)+'"'+(voice?"":" disabled")+'>フランス語の読み上げ</button>'+
      '<button type="button" class="chip'+(o.se?" on":"")+'" data-tog="se" aria-pressed="'+!!o.se+'">打鍵音と音楽</button></div></div></div>'+
    (o.acc?'<table class="acc"><caption>アクサンの打ち方（文字のあとに記号）</caption>'+
      '<tr><td class="fr">é</td><td><kbd>e</kbd><kbd>\'</kbd></td><td class="fr">è à ù</td><td><kbd>e</kbd><kbd>`</kbd></td></tr>'+
      '<tr><td class="fr">ê â î ô û</td><td><kbd>e</kbd><kbd>^</kbd></td><td class="fr">ë ï ü</td><td><kbd>e</kbd><kbd>"</kbd></td></tr>'+
      '<tr><td class="fr">ç</td><td><kbd>c</kbd><kbd>,</kbd></td><td class="fr">œ</td><td><kbd>o</kbd><kbd>e</kbd></td></tr></table>'+
      '<p class="note">日本語キーボードでは <kbd>\'</kbd> は Shift＋7、<kbd>`</kbd> は Shift＋@、<kbd>"</kbd> は Shift＋2 です。記号をまちがえたときは、delete（Backspace）で1打目の前に戻って打ち直せます。フランス語配列などで é をそのまま打ってもかまいません。大文字と小文字は区別しません。? ! : ; の前の空白も、表示のとおりに打ちます。</p>':
      '<p class="note">大文字と小文字は区別しません。é などをそのまま打ってもかまいません。? ! : ; の前の空白も、表示のとおりに打ちます。</p>')+
    '<div class="start"><div class="best">'+esc(cfgText(o,true))+'<small>'+n+' 題</small></div>'+
      '<button type="button" class="go" id="go"'+(n?"":" disabled")+'>この設定で打つ<small>Enter</small></button></div>'+
    '<p class="note">例文はこのアプリのための書き下ろしです。名句は著作権の保護期間が終わった作家のものに限り、訳は自前でつけています。記録とランキングはこの端末の中だけに残ります。</p>'+
  '</section>';
}
/* 記録：いまの設定での自己ベスト、級のめやす、ランキング */
function recordsHTML(){
  const o=S.opt,b=S.best[bestKey(o)],bi=b?gradeIx(b.s,o):-1,rk=rankHTML(o,null);
  return '<section class="records">'+
    '<div class="head"><div class="cfg">記録 · '+esc(cfgText(o,true))+'</div><button type="button" class="quit" id="back">もどる<small>Esc</small></button></div>'+
    '<div class="start"><div class="best">'+(b?'自己ベスト <b>'+b.s+'</b> 点 · <b class="g'+(isTop(bi)?" top":"")+'">'+GRADES[bi].g+'</b> 級':'この設定ではまだ記録がありません')+
      (S.tot.plays?'<small>これまでに '+S.tot.keys.toLocaleString()+' 打 · '+S.tot.items.toLocaleString()+' 題</small>':"")+'</div></div>'+
    '<div class="block"><div class="lab">級のめやす</div>'+
      '<p class="note">それぞれの級に届くスコアです。'+
        (b?(bi>0?'いまは '+GRADES[bi].g+' 級で、'+GRADES[bi-1].g+' 級まであと '+(need(bi-1,o)-b.s)+' 点です。':'いまは最高位の SSS 級です。'):"")+'</p>'+
      ladderHTML(o,bi)+'</div>'+
    '<div class="block"><div class="lab">ランキング</div>'+
      (rk?'<p class="note">この設定で、この端末に残っている上位 '+RANK_MAX+' 回です。</p>'+rk:'<p class="note">まだ記録がありません。</p>')+'</div>'+
    '<p class="note">ほかのお題や打ち方の記録は、「設定」で切り替えると見られます。</p>'+
  '</section>';
}
/* 級のはしご：F から SSS まで、この設定で要るスコアを並べる。gi＝いまの級（なければ -1） */
function ladderHTML(o,gi){
  return '<ol class="ladder">'+GRADES.map((x,i)=>GRADES.length-1-i).map(i=>
    '<li class="'+(i===gi?"on":gi>=0&&i>gi?"got":"")+'"><b>'+GRADES[i].g+'</b><small>'+need(i,o)+'</small></li>').join("")+'</ol>';
}
function rankHTML(o,now){
  const L=S.rank[bestKey(o)]||[];
  if(!L.length)return "";
  return '<table class="rank"><thead><tr><th>順位</th><th>級</th><th>スコア</th><th class="hm">速度</th><th>正確さ</th><th>日付</th></tr></thead><tbody>'+
    L.map((e,i)=>{
      const t=e.k+e.m,gi=gradeIx(e.s,o);
      return '<tr'+(e===now?' class="now"':"")+'><td>'+(i+1)+' 位'+(e===now?'<i>今回</i>':"")+'</td>'+
        '<td class="g'+(isTop(gi)?" top":"")+'">'+GRADES[gi].g+'</td><td class="sc">'+e.s+'</td>'+
        '<td class="hm">'+(e.k/o.dur).toFixed(1)+' 打/秒</td><td>'+(t?Math.round(e.k/t*1000)/10:0)+' %</td><td>'+esc(e.d||"")+'</td></tr>';
    }).join("")+'</tbody></table>';
}
/* いまの設定を1行で。noScope＝レベル（時代）を入れない：打つ画面にはレベルを出さない */
function cfgText(o,withDur,noScope){
  const kd=kindOf(o.kind),sc=kd.sc.find(x=>x.k===o.scope),md=MODES.find(m=>m.k===o.mode);
  return [kd.t,!noScope&&kd.sc.length>1&&sc?sc.t:"",md.t,withDur?o.dur+" 秒":""].filter(Boolean).join(" · ");
}
function stageHTML(){
  const o=G.o,voice=!!frVoice();
  return '<section class="play wait" id="sec">'+
    '<div class="head"><div class="cfg">'+esc(cfgText(o,true,true))+(G.best?' · 自己ベスト '+G.best.s+' 点':"")+'</div>'+
      '<div class="menu"><button type="button" class="quit" id="rec">記録</button><button type="button" class="quit" id="set">設定</button></div>'+
      '<button type="button" class="quit" id="quit">やめる<small>Esc</small></button></div>'+
    '<div class="stats live">'+
      '<div class="st"><span>ペース</span><b id="sGrade" class="g">–</b><i>級</i></div>'+
      '<div class="st"><span>スコア</span><b id="sScore">0</b></div>'+
      '<div class="st"><span>ミス</span><b id="sMiss" class="bad">0</b></div>'+
      '<div class="st hm"><span>速度</span><b id="sSpd">0.0</b><i>打/秒</i></div>'+
      '<div class="st"><span>連続</span><b id="sCombo">0</b><i>打</i></div>'+
      '<div class="st hm"><span>完了</span><b id="sDone">0</b><i>題</i></div></div>'+
    '<div class="clock" id="clock"><div class="bar"><i id="bar"></i></div><div class="left"><b id="left">'+o.dur+'</b> 秒</div></div>'+
    '<div class="stage wait" id="stage">'+
      '<div class="ja" id="ja"></div>'+
      '<div class="frx" id="fr" lang="fr"></div>'+
      '<div class="key" id="key"></div>'+
      '<div class="waitmsg"><b>スタート！</b><small>'+(coarse?"ここをタップして打ちはじめる":"このまま打ちはじめる")+'</small></div>'+
      '<div class="ime" id="ime">日本語入力がオンになっています。半角英数に切り替えてください。</div>'+
      '<input id="in" class="in" type="text" inputmode="text" lang="fr" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-label="ここにフランス語を打つ">'+
    '</div>'+
    '<div class="nextrow"><span>次</span><div id="next"></div></div>'+
    '<div class="tools">'+
      (o.mode!=="recall"&&voice?'<button type="button" class="tool" id="re">もう一度聞く<small>Enter</small></button>':"")+
      (o.mode!=="see"?'<button type="button" class="tool" id="hint">1文字見る<small>Tab</small></button>':"")+
    '</div></section>';
}
function unitText(u,cur,done,c,mode){
  if(cur&&c.pre)return u.ch===u.ch.toUpperCase()&&u.ch!==u.ch.toLowerCase()?c.pre.toUpperCase():c.pre;
  return (done||mode==="see"||!u.letter||u.show)?show(u.ch):"";
}
function paintStage(){
  const c=G.cur,it=c.it,mode=G.o.mode,fr=$("fr");
  if(!fr)return;
  if(fr.dataset.id!==G.done+"/"+it.id){
    let h="",open=false;
    c.U.forEach((u,i)=>{
      if(u.ch===" "){
        /* 空白は前の語といっしょにしておく（折り返しで空白が行の頭に来ないように）。
           ? ! : ; の前の空白では折り返さない（フランス語の組版） */
        const nx=c.U[i+1],glue=nx&&/[?!:;]/.test(nx.ch);
        h+=(open?"":'<span class="w">')+'<span class="u sp" data-i="'+i+'"> </span>'+(glue?"":"</span>");open=!!glue;return;
      }
      if(!open){h+='<span class="w">';open=true;}
      h+='<span class="u" data-i="'+i+'"></span>';
    });
    fr.innerHTML=h+(open?"</span>":"");fr.dataset.id=G.done+"/"+it.id;
    const n=c.U.length;fr.className="frx"+(n>95?" xl":n>60?" l":n>30?" m":"");
    $("ja").textContent=it.ja;
    const nx=nextItem(),ne=$("next");
    ne.textContent=nx?(mode==="see"?nx.fr.replace(/'/g,"’"):nx.ja):"";ne.lang=mode==="see"?"fr":"ja";ne.className=mode==="see"?"fr":"";
  }
  const sp=fr.querySelectorAll(".u");
  for(let i=0;i<sp.length;i++){
    const u=c.U[i],el=sp[i],cur=i===c.pos,done=i<c.pos;
    if(u.ch!==" "){
      const t=unitText(u,cur,done,c,mode);
      if(el.textContent!==t)el.textContent=t;
    }
    el.className="u"+(u.ch===" "?" sp":"")+(done?" ok":cur?" cur":"")+(cur&&c.pre?" pend":"")+
      (u.ms?" ms":"")+(u.hint?" hn":"")+((!done&&!(cur&&c.pre)&&mode!=="see"&&u.letter&&!u.show)?" mk":"");
  }
  /* アクサンのキー：いま打つ文字が2打のときだけ出す（隠している文字では出さない） */
  const u=c.U[c.pos];
  let kh="";
  if(u&&u.guide.length>1&&(mode==="see"||u.show)){
    kh='<span class="fr">'+esc(u.ch)+'</span> ＝ '+Array.from(u.guide).map((g,i)=>'<kbd class="'+(i<c.pre.length?"hit":"")+'">'+esc(g)+'</kbd>').join(" → ")+
      (c.pre&&!coarse?'<span class="soft undo">打ち直すときは <kbd>delete</kbd></span>':"");
  }else if(u&&c.pre&&u.acc&&mode!=="see"){
    kh='<span class="soft">この文字にはアクサンがつきます'+(coarse?"":'（打ち直すときは <kbd>delete</kbd>）')+'</span>';
  }
  $("key").innerHTML=kh;
  $("sScore").textContent=Math.max(0,G.keys-G.miss);$("sMiss").textContent=G.miss;$("sDone").textContent=G.done;$("sCombo").textContent=G.combo;
  paintClock();
}
function paintClock(){
  const el=$("left");if(!el)return;
  const used=G.o.dur*1000-G.left;
  el.textContent=Math.ceil(G.left/1000);
  $("bar").style.width=Math.max(0,G.left/(G.o.dur*10)).toFixed(1)+"%";
  $("sSpd").textContent=used>300?(G.keys/(used/1000)).toFixed(1):"0.0";
  /* いまのペースで最後まで打ったときの級。始めの5秒はぶれが大きいので出さない */
  const gi=used>=5000?gradeIx(Math.max(0,G.keys-G.miss)/used*G.o.dur*1000,G.o):-1,ge=$("sGrade");
  ge.textContent=gi<0?"–":GRADES[gi].g;ge.classList.toggle("top",isTop(gi));
  $("clock").classList.toggle("low",G.left<=5000&&view==="play");
}
function rowFr(e){
  return e.U.map((u,i)=>{
    const cls=((i>=e.pos?"un":"")+(u.ms?" ms":"")+(u.hint?" hn":"")).trim();
    return cls?'<span class="'+cls+'">'+esc(show(u.ch))+'</span>':esc(show(u.ch));
  }).join("");
}
function resultHTML(){
  const o=G.o,total=G.keys+G.miss,acc=total?Math.round(G.keys/total*1000)/10:0;
  const bad=Object.keys(G.missCh).map(c=>({c,n:G.missCh[c]})).sort((a,b)=>b.n-a.n).slice(0,6);
  const again=G.log.filter(e=>e.miss||e.hints).length,voice=!!frVoice();
  const gi=G.gi,feats=[];
  if(G.isBest&&G.score>0)feats.push(G.prev?"自己ベスト更新（これまで "+G.prev.s+" 点）":"はじめての記録");
  if(G.prev&&gi<G.prevGi)feats.push(GRADES[gi].g+" 級に昇級");
  if(G.pos&&G.had)feats.push("ランキング "+G.pos+" 位");
  let nx=gi>0?'次の <b>'+GRADES[gi-1].g+'</b> 級まで あと <b>'+(need(gi-1,o)-G.score)+'</b> 点':'最高位の <b>SSS</b> 級です';
  if(!G.isBest&&G.prev)nx+='<small>'+(G.prev.s>G.score?'自己ベスト '+G.prev.s+' 点まで あと '+(G.prev.s-G.score)+' 点':'自己ベスト '+G.prev.s+' 点に並びました')+'</small>';
  let h='<section class="result">'+
    '<div class="cfg">'+esc(cfgText(o,true))+'</div>'+
    '<div class="verdict">'+
      '<div class="gd'+(isTop(gi)?" top":"")+'"><span>判定</span><b>'+GRADES[gi].g+'<small>級</small></b></div>'+
      '<div><span>スコア</span><b>'+G.score+'</b></div></div>'+
    (feats.length?'<p class="feats">'+feats.map(x=>'<em>'+esc(x)+'</em>').join("")+'</p>':"")+
    '<p class="nextg">'+nx+'</p>'+
    ladderHTML(o,gi)+
    '<div class="stats res">'+
      '<div class="st"><span>打鍵数</span><b>'+G.keys+'</b></div>'+
      '<div class="st"><span>ミス</span><b class="bad">'+G.miss+'</b></div>'+
      '<div class="st"><span>速度</span><b>'+(G.keys/o.dur).toFixed(1)+'</b><i>打/秒</i></div>'+
      '<div class="st"><span>正確さ</span><b>'+acc+'</b><i>%</i></div>'+
      '<div class="st"><span>最長の連続</span><b>'+G.maxCombo+'</b><i>打</i></div>'+
      '<div class="st"><span>完了</span><b>'+G.done+'</b><i>題</i></div></div>'+
    '<p class="note">スコアは「正しく打てた数 − ミスの数」で、級は1分あたりのスコアで決まります'+(o.mode==="see"?"":"（つづりを隠す打ち方では、基準を下げてあります）")+'。'+(G.hints?"見せてもらった文字は "+G.hints+" 個でした。":"")+'</p>';
  const rk=rankHTML(o,G.entry);
  if(rk){
    const L=S.rank[bestKey(o)];
    h+='<div class="block"><div class="lab">ランキング</div><p class="note">この設定で、この端末に残っている上位 '+RANK_MAX+' 回です。'+
      (G.score>0&&!G.pos?'今回は入りませんでした（'+RANK_MAX+' 位は '+L[L.length-1].s+' 点）。':"")+'</p>'+rk+'</div>';
  }
  if(bad.length){
    h+='<div class="block"><div class="lab">まちがえやすかった文字</div><div class="badlist">'+bad.map(x=>{
      const m=MARK[x.c];
      return '<span><b class="fr">'+(x.c===" "?"空白":esc(show(x.c)))+'</b>'+(m&&o.acc?'<i>'+Array.from(m).map(g=>'<kbd>'+esc(g)+'</kbd>').join("")+'</i>':"")+'<small>×'+x.n+'</small></span>';
    }).join("")+'</div></div>';
  }
  if(G.log.length){
    h+='<div class="block"><div class="lab">今回打ったお題</div><p class="note">'+(again?'赤い文字はまちがえたところです。'+again+' 題は次から出やすくなります。':"ひとつもまちがえませんでした。")+'</p><ol class="log">'+
      G.log.map((e,i)=>{const tg=tagOf(e.it);return '<li>'+
        '<div class="fr" lang="fr">'+rowFr(e)+'</div><div class="ja">'+esc(e.it.ja)+'</div>'+
        '<div class="meta">'+(tg?'<span>'+esc(tg)+'</span>':"")+(voice?'<button type="button" class="spk" data-say="'+i+'">聞く</button>':"")+'</div></li>';}).join("")+'</ol></div>';
  }
  h+='<div class="end"><button type="button" class="go" id="again">もう一度<small>Enter</small></button>'+
    '<button type="button" class="alt" id="set">設定</button></div></section>';
  return h;
}
function render(){
  const app=$("app");if(!app)return;
  document.body.classList.toggle("on",view==="play");     // せまい画面では、打っているあいだ題字をたたむ
  if(view==="setup"){fixOpt();app.innerHTML=setupHTML();inp=null;}
  else if(view==="records"){app.innerHTML=recordsHTML();inp=null;}
  else if(view==="result"){app.innerHTML=resultHTML();inp=null;}
  else{
    app.innerHTML=stageHTML();
    inp=$("in");inPrev="";composing=false;
    inp.addEventListener("input",onInput);
    inp.addEventListener("beforeinput",e=>{if(e.inputType&&e.inputType.indexOf("delete")===0)back();});   // スマホのキーボードの削除キー
    inp.addEventListener("compositionstart",()=>{composing=true;});
    inp.addEventListener("compositionend",()=>{composing=false;inp.value="";inPrev="";});
  }
  try{window.scrollTo(0,0);}catch(e){}
}
function onClick(e){
  const t=e.target.closest?e.target.closest("button"):null;
  if(!t){if((view==="ready"||view==="play")&&e.target.closest&&e.target.closest("#stage")){wake();focusIn();if(coarse)document.body.classList.add("on");}return;}
  if(t.dataset.set){
    const k=t.dataset.set,v=t.dataset.v;
    S.opt[k]=(k==="dur"||k==="acc")?Number(v):v;
    fixOpt();save();render();return;
  }
  if(t.dataset.tog){S.opt[t.dataset.tog]=S.opt[t.dataset.tog]?0:1;save();render();return;}
  if(t.dataset.say!=null){const e2=G&&G.log[Number(t.dataset.say)];if(e2)say(e2.it,true);return;}
  if(t.id==="go"||t.id==="again"||t.id==="back"){startGame(true);return;}
  if(t.id==="quit"){quit();return;}
  if(t.id==="set"){openPage("setup");return;}
  if(t.id==="rec"){openPage("records");return;}
  if(t.id==="re"){replay();focusIn();return;}
  if(t.id==="hint"){hint();focusIn();return;}
}

function init(){
  S=load();
  document.addEventListener("keydown",onKey);
  document.addEventListener("click",onClick);
  /* 声の一覧は遅れて届く。設定の画面なら作り直し、まだ打ちはじめていないなら「もう一度聞く」のボタンを出し直す */
  try{if(window.speechSynthesis)speechSynthesis.onvoiceschanged=()=>{
    if(view==="setup")render();
    else if(view==="ready"&&G&&!G.keys&&!G.miss){const f=inp&&document.activeElement===inp;render();if(f)focusIn();paintStage();}
  };}catch(e){}
  startGame(false);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
window.DACTYLO={get items(){return ITEMS;},get game(){return G;},get view(){return view;},feed,makeUnits,step};
})();
