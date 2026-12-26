(()=>{
const root=document.getElementById('page-submissions');
const navBadge=document.getElementById('subNavBadge');
if(!root)return;

const STAGES=[
 {id:'drafting',       label:'写作中',    bg:'#eef2f6', fg:'#4b6275', step:0},
 {id:'ready',label:'待投稿',bg:'#e2f4f4',fg:'#16746b',step:0},
 {id:'submitted',      label:'已投稿',    bg:'#e6f0ff', fg:'#2557c4', step:1},
 {id:'under_review',   label:'外审中',    bg:'#eae8ff', fg:'#5243c2', step:2},
 {id:'major_revision', label:'大修',      bg:'#fff1e0', fg:'#c45d10', step:3},
 {id:'minor_revision', label:'小修',      bg:'#e0f6ef', fg:'#0f7a5a', step:3},
 {id:'accepted',       label:'已录用',    bg:'#ddf5e8', fg:'#127848', step:4},
 {id:'rejected',       label:'已拒稿', bg:'#fdeaea', fg:'#c23838', step:-1}
];
const STAGE_MAP=Object.fromEntries(STAGES.map(s=>[s.id,s]));
const PIPE_STEPS=['筹备','已投稿','外审中','返修','录用'];

const ELSEVIER_STATUS={
 0:'Submitted to Journal',
 1:'Submitted to Journal',
 2:'With Editor',
 3:'Under Review',
 4:'Required Reviews Complete',
 5:'Decision in Process',
 6:'Revise',
 7:'Revision Submitted',
 8:'Completed',
 23:'Under Review'
};
function elsevierStatusText(code){
 return ELSEVIER_STATUS[Number(code)]||(`Status #${code}`);
}
function mapElsevierToStage(code,curStage){
 const n=Number(code);
 if(n===0||n===1||n===2)return curStage==='major_revision'||curStage==='minor_revision'?curStage:'submitted';
 if(n===3||n===4||n===23)return 'under_review';
 if(n===6)return curStage==='minor_revision'?'minor_revision':'major_revision';
 return curStage||'under_review';
}
function fmtTsDate(ts){
 if(!ts)return '';
 const ms=ts>1e12?ts:ts*1000;
 const d=new Date(ms);
 if(isNaN(d.getTime()))return '';
 return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
function fmtTsTime(ts){
 if(!ts)return '—';
 const ms=ts>1e12?ts:ts*1000;
 const d=new Date(ms);
 return isNaN(d.getTime())?'—':d.toLocaleString('zh-CN',{hour12:false});
}
function extractUuid(raw){
 const m=String(raw||'').match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
 return m?m[0].toLowerCase():'';
}
function extractWechatUrl(raw){
 const m=String(raw||'').match(/https:\/\/webapps\.elsevier\.cn\/st-wechat\/[^\s"'<>]+/i);
 return m?m[0]:'';
}
function parseCnDate(s){
 const m=String(s||'').match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})/);
 if(!m)return '';
 return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
}
function mapWechatStatusToStage(status,curStage){
 const s=String(status||'').toLowerCase();
 if(s.includes('accept'))return 'accepted';
 if(s.includes('reject'))return 'rejected';
 if(s.includes('major'))return 'major_revision';
 if(s.includes('minor'))return 'minor_revision';
 if(s.includes('revise')||s.includes('revision'))return curStage==='minor_revision'?'minor_revision':'major_revision';
 if(s.includes('review')||s.includes('decision')||s.includes('complete'))return 'under_review';
 if(s.includes('editor')||s.includes('submit'))return 'submitted';
 return curStage||'under_review';
}

const todayStr=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
const esc=s=>String(s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));

function daysLeft(dateStr){
 if(!dateStr||!/^\d{4}-\d\d-\d\d$/.test(dateStr))return null;
 const target=new Date(dateStr+'T00:00:00').getTime();
 const now=new Date(todayStr()+'T00:00:00').getTime();
 return Math.round((target-now)/86400000);
}
function fmtCountdown(dateStr,stage){
 if(!dateStr||stage==='accepted'||stage==='rejected')return null;
 const d=daysLeft(dateStr);
 if(d===null)return null;
 if(d<0)return {text:`已逾期 ${-d} 天`,cls:'urgent'};
 if(d===0)return {text:'今天截止',cls:'urgent'};
 if(d<=7)return {text:`剩 ${d} 天`,cls:'urgent'};
 if(d<=21)return {text:`剩 ${d} 天`,cls:'warn'};
 return {text:`剩 ${d} 天`,cls:'ok'};
}

const library=[
["第一级：综合顶刊","Nature","1区Top","48–50","综合科学天花板。要求工作能改变领域认知，通常需要机制、材料体系、反应路径、系统验证同时突破。",100,null,{"topics":["综合与化学"]}],
[null,"Science","1区Top","44–46","对“概念突破”要求极高，强调普适科学意义。光热 CO₂RR 若涉及新物理机制、新能量利用范式，有机会。",99,null,{"topics":["综合与化学"]}],
[null,"Cell","1区Top","40+","更偏交叉科学与重大能源环境问题。纯催化不容易，需要能源、生物、环境交叉意义。",97,null,{"topics":["综合与化学"]}],
["第二级：Nature / Cell 大子刊、能源催化天花板","Nature Energy","1区Top","60+","能源领域绝对顶刊。光热 CO₂RR 极其对口，但要求“能源意义”远大于单纯性能提升。",98,null,{"topics":["能源与燃料"]}],
[null,"Nature Catalysis","1区Top","40+","催化方向最高平台之一。强调机制深度、活性位点、催化规律与普适性。",96,null,{"topics":["催化与转化"]}],
[null,"Nature Materials","1区Top","38+","更强调材料本身突破，例如新型光热平台、界面电子结构革命性设计。",96,null,{"topics":["材料与储能"]}],
[null,"Joule","1区Top","35+","Cell Press 能源旗舰。偏能源系统与太阳燃料，适合高能效光热 CO₂ 转化。",91,null,{"topics":["能源与燃料"]}],
[null,"Energy & Environmental Science","1区Top","30+","光催化/光热 CO₂RR 最核心期刊之一。圈内认可度极高。",88,null,{"topics":["能源与燃料","催化与转化","环境与资源"]}],
[null,"Chem","1区Top","19–20","Cell 化学旗舰。强调化学逻辑、催化机制与材料设计统一。",88,null,{"topics":["综合与化学"]}],
[null,"Materials Today","1区Top","20+","材料领域声誉极高，对新型催化材料体系较友好。",86,null,{"topics":["材料与储能"]}],
[null,"Chemical Society Reviews","1区Top","35+","综述天花板，通常需要团队已有长期积累。",94,null,{"topics":["综合与化学"]}],
[null,"Nature Reviews Chemistry","1区Top","50+","顶级综述刊，不适合作为常规研究论文目标。",96,null,{"topics":["综合与化学"]}],
["第三级：小子刊 / 好一区 / 强材料能源化学","Advanced Materials (AM)","1区Top","26+","材料领域顶刊，对光热材料与界面设计非常友好。",84,null,{"topics":["材料与储能"]}],
[null,"Advanced Energy Materials (AEM)","1区Top","26+","光热 CO₂RR 高度匹配，是能源材料方向核心目标刊。",82,null,{"topics":["能源与燃料","材料与储能"]}],
[null,"Advanced Functional Materials (AFM)","1区Top","18–19","强调功能调控、界面、电荷行为。",76,null,{"topics":["材料与储能"]}],
[null,"ACS Energy Letters","1区Top","18+","能源快报顶刊，适合高亮点短文。",78,null,{"topics":["能源与燃料","材料与储能"]}],
[null,"JACS","1区Top","15–16","化学界绝对核心期刊，机制要求极高。",93,null,{"topics":["综合与化学"]}],
[null,"Angewandte Chemie","1区Top","16+","声誉极高，偏概念创新与化学逻辑。",92,null,{"topics":["综合与化学"]}],
[null,"Nature Communications","1区Top","15–16","综合强刊，完整故事型文章非常适合。",82,null,{"topics":["综合与化学"]}],
[null,"Matter","1区Top","17+","Cell 材料旗舰，适合材料与能源结合工作。",77,null,{"topics":["材料与储能"]}],
[null,"Science Advances","1区Top","13–14","综合强刊，适合跨学科能源催化。",78,null,{"topics":["综合与化学"]}],
[null,"CCS Chemistry","1区Top","8–10","中国化学会旗舰，国际声誉快速上升。",70,null,{"topics":["综合与化学"]}],
[null,"Nature Synthesis","1区Top","15+","若涉及 C1/C2 产物定向催化与合成逻辑，匹配度高。",85,null,{"topics":["综合与化学"]}],
[null,"National Science Review","1区Top","18–20","国内综合顶刊，认可度很高。",82,null,{"topics":["综合与化学"]}],
[null,"Science Bulletin","1区Top","18+","国内综合强刊，能源催化文章较多。",75,null,{"topics":["综合与化学"]}],
[null,"Nano-Micro Letters","1区Top","25+","纳米能源材料领域近年极强。",70,null,{"topics":["材料与储能"]}],
[null,"ACS Nano","1区Top","15–16","纳米结构与等离激元光热方向非常匹配。",76,null,{"topics":["材料与储能"]}],
[null,"Nano Letters","2区Top","9–10","声誉明显高于 IF，适合机制型短文。",52,"校正：2025中科院大类为材料科学2区Top；来源: https://www.ablesci.com/journal/detail?id=r0O8xD",{"topics":["材料与储能"]}],
[null,"Advanced Science","1区Top","14–16","Wiley OA 强刊，发文量大但认可度仍高。",68,null,{"topics":["材料与储能","综合与化学"]}],
["第四级：普通一区 / 稳健高水平目标","ACS Catalysis","1区Top","13+","催化方向核心期刊，圈内认可度极高。",74,"核验：2025中科院大类为化学1区Top；来源: https://www.ablesci.com/journal/detail?id=DMLO65",{"topics":["催化与转化"]}],
[null,"Applied Catalysis B: Environmental","1区Top","20+","环境能源催化顶级应用刊。光热 CO₂RR 极其对口。",78,"核验：2025中科院大类为化学1区Top；来源: https://www.ablesci.com/journal/detail?id=0pWRNr",{"topics":["催化与转化","环境与资源"]}],
[null,"Chemical Engineering Journal (CEJ)","1区Top","13+","工程与应用导向强刊。",62,"核验：2025中科院大类为材料科学1区Top；来源: https://www.ablesci.com/journal/detail?id=w5g8JD",{"topics":["化工与分离"]}],
[null,"Nano Energy","2区Top","16–17","光热、太阳燃料、纳米能源材料非常匹配。",50,"校正：2025中科院大类为材料科学2区Top；来源: https://www.ablesci.com/journal/detail?id=DGWMWD",{"topics":["能源与燃料","材料与储能"]}],
[null,"Small","2区Top","13+","纳米与功能材料方向强刊。",40,"校正：2025中科院大类为材料科学2区Top；来源: https://www.ablesci.com/journal/detail?id=pq49Lr",{"topics":["材料与储能"]}],
[null,"Small Methods","2区","10–11","偏原位表征、器件与方法学创新。",36,"校正：2025中科院大类为材料科学2区；来源: https://www.ablesci.com/journal/detail?id=5VMLWp",{"topics":["材料与储能"]}],
[null,"Journal of Materials Chemistry A","2区","9–10","能源材料经典期刊，方向高度对口。",45,"校正：2025中科院大类为材料科学2区；来源: https://www.ablesci.com/journal/detail?id=pqOAPD",{"topics":["材料与储能"]}],
[null,"Green Chemistry","1区Top","9–10","绿色转化与可持续 CO₂ 利用。",57,null,{"topics":["催化与转化","环境与资源"]}],
[null,"Chemical Science","1区Top","7–8","RSC旗舰，机制型文章很合适。",65,null,{"topics":["综合与化学"]}],
[null,"Chem Catalysis","1区Top","11–12","Cell 催化子刊，近年上升很快。",69,null,{"topics":["催化与转化"]}],
[null,"Journal of Catalysis","1区Top","7–8","老牌催化经典刊，更看重催化科学本身。",65,"校正：2025中科院大类为化学1区Top；来源: https://www.ablesci.com/journal/detail?id=DlNm0p",{"topics":["催化与转化"]}],
[null,"Journal of Energy Chemistry","1区Top","13–14","国内能源化学核心强刊。",60,"校正：2025中科院大类为化学1区Top；来源: https://www.ablesci.com/journal/detail?id=pPYMB5",{"topics":["能源与燃料","催化与转化"]}],
[null,"EES Catalysis","待核","8.1","面向能源与环境催化。未查到 2025 年中科院大类分区，保留待核。",55,null,{"topics":["催化与转化"],"category":"","zoneUrl":"https://www.ablesci.com/journal/detail?id=52QYyp","ifUrl":"https://www.rsc.org/news/royal-society-of-chemistry-journal-citation-reports-released","official":"https://www.rsc.org/publishing/journals/ees-catalysis"}],
[null,"Environmental Science & Technology","1区Top","10–11","若涉及碳循环、环境评价非常合适。",70,null,{"topics":["环境与资源"]}],
[null,"ACS Central Science","1区Top","18+","ACS综合旗舰，难度很高。",88,null,{"topics":["综合与化学"]}],
[null,"JACS Au","1区Top","8–9","JACS OA 子刊，认可度不错。",60,null,{"topics":["综合与化学"]}],
[null,"Carbon","2区Top","10–11","碳材料与吸附催化经典期刊。",38,"校正：2025中科院大类为材料科学2区Top；来源: https://www.ablesci.com/journal/detail?id=Q5yj3D",{"topics":["碳捕集与吸附","材料与储能"],"keywords":"多孔碳 活性炭"}],
[null,"Green Energy & Environment","1区Top","13–14","国内能源环境方向上升较快。",52,"校正：2025中科院大类为工程技术1区Top；来源: https://sci.justscience.cn/details.html?id=13084&sci=1",{"topics":["能源与燃料","催化与转化","环境与资源"]}],
[null,"Carbon Energy","1区Top","18–20","碳能源材料方向近年非常强势。",55,"核验：2025中科院大类为材料科学1区Top；来源: https://www.ablesci.com/journal/detail?id=DG6Rv5",{"topics":["能源与燃料","材料与储能"]}],
[null,"Small Science","2区","10+","新兴材料综合刊，成长很快。",34,"校正：2025中科院大类为材料科学2区；来源: https://www.letpub.com.cn/index.php?journalid=39816&page=journalapp&view=detail&xuanxiangk_id=2",{"topics":["材料与储能"]}],
["第五级：好二区 / 命中率与质量平衡","ACS Applied Materials & Interfaces","2区Top","8–9","应用材料大刊，认可度很高。",42,"核验：2025中科院大类为材料科学2区Top；来源: https://www.ablesci.com/journal/detail?id=95EBBD",{"topics":["材料与储能"]}],
[null,"ACS Sustainable Chemistry & Engineering","1区Top","7–8","可持续催化与绿色工程方向主流刊。",56,"校正：2025中科院大类为化学1区Top；来源: https://www.iikx.com/sci/medcine/37816.html",{"topics":["催化与转化","化工与分离","环境与资源"]}],
[null,"ChemSusChem","2区","7–8","可持续能源化学经典刊。",32,"核验：2025中科院大类为化学2区；来源: https://www.ablesci.com/journal/detail?id=npBKzr",{"topics":["能源与燃料","催化与转化"]}],
[null,"Journal of CO₂ Utilization","2区","7–8","CO₂ 转化方向专属核心期刊。",34,"核验：2025中科院大类为工程技术2区；来源: https://www.ablesci.com/journal/detail?id=5KA8jD",{"topics":["碳捕集与吸附","催化与转化"],"keywords":"CO2 二氧化碳"}],
[null,"Applied Surface Science","2区","6–7","表面电子结构与缺陷工程方向对口。",32,"核验：2025中科院大类为材料科学2区；来源: https://www.ablesci.com/journal/detail?id=XDZOOr",{"topics":["材料与储能"]}],
[null,"Materials Today Chemistry","2区Top","8+","材料化学应用方向。",35,"校正：2025中科院大类为化学2区Top；来源: https://www.ablesci.com/journal/detail?id=52z7x5",{"topics":["材料与储能"]}],
[null,"Journal of Environmental Chemical Engineering","2区","7–8","环境与应用导向较强。",27,"核验：2025中科院大类为工程技术2区；来源: https://www.ablesci.com/journal/detail?id=pKBywD",{"topics":["碳捕集与吸附","化工与分离","环境与资源"]}],
[null,"Environmental Science: Nano","3区","7–8","纳米环境能源交叉方向。",0,"校正：2025中科院大类为环境科学与生态学3区；按“三区=0”标准置0；来源: https://www.ablesci.com/journal/detail?id=rA14er",{"topics":["环境与资源"]}],
[null,"Science China Chemistry","1区Top","9–10","国内高水平综合化学刊。",56,"校正：2025中科院大类为化学1区Top；来源: https://www.iikx.com/sci/chemistry/16970.html",{"topics":["综合与化学"]}],
[null,"Science China Materials","1区Top","8–9","材料方向认可度不错。",54,"校正：2025中科院大类为材料科学1区Top；来源: https://www.ablesci.com/journal/detail?id=rA1bEr",{"topics":["材料与储能"]}],
[null,"Chinese Journal of Catalysis","1区Top","9–10","催化学报，国内催化圈认可度很高。",60,"校正：2025中科院大类为化学1区Top；来源: https://www.ablesci.com/journal/detail?id=BDa825",{"topics":["催化与转化"]}],
[null,"Chinese Chemical Letters","1区Top","8–9","快报类期刊，速度快。",50,"校正：2025中科院大类为化学1区Top；来源: https://www.ablesci.com/journal/detail?id=95EvqD",{"topics":["综合与化学"]}],
[null,"Acta Physico-Chimica Sinica","2区","9–10","物化学报近年提升明显。",35,"校正：2025中科院大类为化学2区；来源: https://www.ablesci.com/journal/detail?id=2r7VYD",{"topics":["综合与化学"]}],
[null,"Solar RRL","3区","6–7","太阳燃料与光催化方向较合适。",0,"校正：2025中科院大类为材料科学3区；按“三区=0”标准置0；来源: https://www.iikx.com/sci/technology/37826.html",{"topics":["能源与燃料","材料与储能"]}],
[null,"ACS Applied Energy Materials","3区","5–6","能源应用材料方向。",0,"校正：2025中科院大类为材料科学3区；按“三区=0”标准置0；来源: https://www.ablesci.com/journal/detail?id=p36JOr",{"topics":["能源与燃料","材料与储能"]}],
["第六级：普通二区 / 保底但仍不差","Catalysis Science & Technology","3区","4–5","RSC 催化核心刊，方向非常对口。",0,"校正：2025中科院大类为化学3区；按“三区=0”标准置0；来源: https://www.ablesci.com/journal/detail?id=DlaYPr",{"topics":["催化与转化"]}],
[null,"ChemCatChem","3区","4–5","欧洲催化经典刊，口碑稳定。",0,"校正：2025中科院大类为化学3区；按“三区=0”标准置0；来源: https://www.ablesci.com/journal/detail?id=W5O3Q5",{"topics":["催化与转化"]}],
[null,"Sustainable Energy & Fuels","4区","4–5","RSC 能源燃料期刊。",0,"校正：2025中科院大类为材料科学4区；按“三区/四区=0”标准置0；来源: https://www.ablesci.com/journal/detail?id=5KA6er",{"topics":["能源与燃料","催化与转化"]}],
[null,"Molecular Catalysis","3区","4–5","偏催化机制与材料。",0,"校正：2025中科院大类为化学3区；按“三区=0”标准置0；来源: https://www.ablesci.com/journal/detail?id=DYY1VD",{"topics":["催化与转化"]}],
[null,"Fuel","2区","6–7","若涉及燃料化学品生成，可考虑。",36,null,{"topics":["生物质与热解","碳捕集与吸附","能源与燃料"],"keywords":"生物质 热解 燃料"}],
[null,"International Journal of Hydrogen Energy","2区",7,"若涉及制氢耦合体系可投稿。",30,"核验：2025中科院大类为材料科学2区；来源: https://www.ablesci.com/journal/detail?id=W5O0mr",{"topics":["能源与燃料","催化与转化"]}],
[null,"Catalysis Today","2区","5–6","老牌催化期刊，专题较多。",22,"核验：2025中科院大类为化学2区；来源: https://www.ablesci.com/journal/detail?id=npBJxp",{"topics":["催化与转化"]}],
[null,"Reaction Chemistry & Engineering","3区","4–5","偏动力学、反应器与工程强化。",0,"校正：2025中科院大类为化学3区；按“三区=0”标准置0；来源: https://www.iikx.com/sci/other/19562.html",{"topics":["催化与转化","化工与分离"]}],
[null,"Applied Energy","1区Top","11.0","能源系统与工程应用",null,null,{"topics":["能源与燃料"],"category":"工程技术","zoneUrl":"https://www.sci365.cn/journals/applied-energy-03062619/","ifUrl":"https://www.sci365.cn/journals/applied-energy-03062619/","official":"https://www.sciencedirect.com/journal/applied-energy"}],
[null,"Energy","1区Top","9.4","能源转换与系统分析",null,null,{"topics":["能源与燃料"],"category":"工程技术","zoneUrl":"https://www.sci365.cn/journals/energy-03605442/","ifUrl":"https://www.sci365.cn/journals/energy-03605442/","official":"https://www.sciencedirect.com/journal/energy"}],
[null,"Energy Conversion and Management","1区Top","10.9","能量转换、效率与过程优化",null,null,{"topics":["能源与燃料"],"category":"工程技术","zoneUrl":"https://www.sci365.cn/journals/energy-conversion-and-management-01968904/","ifUrl":"https://www.sci365.cn/journals/energy-conversion-and-management-01968904/","official":"https://www.sciencedirect.com/journal/energy-conversion-and-management"}],
[null,"Applied Catalysis A: General","2区","4.8","多相催化与构效关系",null,null,{"topics":["催化与转化"],"category":"化学","zoneUrl":"https://www.sci365.cn/journals/applied-catalysis-a-general-0926860X/","ifUrl":"https://www.sci365.cn/journals/applied-catalysis-a-general-0926860X/","official":"https://www.sciencedirect.com/journal/applied-catalysis-a-general"}],
[null,"Catalysis Letters","4区","2.4","催化反应与机理",null,null,{"topics":["催化与转化"],"category":"化学","zoneUrl":"https://www.scholay.com/journal/2785/catalysis-letters","ifUrl":"https://www.scholay.com/journal/2785/catalysis-letters","official":"https://link.springer.com/journal/10562"}],
[null,"Industrial & Engineering Chemistry Research","3区","3.9","反应工程、过程设计与放大",null,null,{"topics":["化工与分离"],"category":"工程技术","zoneUrl":"https://www.sci365.cn/journals/industrial-engineering-chemistry-research-08885885/","ifUrl":"https://www.sci365.cn/journals/industrial-engineering-chemistry-research-08885885/","official":"https://pubs.acs.org/journal/iecred"}],
[null,"Journal of Power Sources","3区","7.9","电池、燃料电池与储能材料",null,null,{"topics":["能源与燃料","材料与储能"],"category":"材料科学","zoneUrl":"https://www.sci365.cn/journals/journal-of-power-sources-03787753/","ifUrl":"https://www.sci365.cn/journals/journal-of-power-sources-03787753/","official":"https://www.sciencedirect.com/journal/journal-of-power-sources"}],
[null,"Renewable Energy","1区Top","9.1","可再生能源利用与太阳能转换",null,null,{"topics":["能源与燃料"],"category":"工程技术","zoneUrl":"https://www.sci365.cn/journals/renewable-energy-09601481/","ifUrl":"https://www.sci365.cn/journals/renewable-energy-09601481/","official":"https://www.sciencedirect.com/journal/renewable-energy"}],
[null,"Journal of Colloid and Interface Science","1区Top","9.7","胶体、表面与金属氧化物界面",null,null,{"topics":["碳捕集与吸附","材料与储能"],"category":"化学","zoneUrl":"https://www.sci365.cn/journals/journal-of-colloid-and-interface-science-00219797/","ifUrl":"https://www.sci365.cn/journals/journal-of-colloid-and-interface-science-00219797/","official":"https://www.sciencedirect.com/journal/journal-of-colloid-and-interface-science"}],
[null,"Applied Catalysis B: Environment and Energy","1区Top","21.1","环境与能源催化。此刊由 Applied Catalysis B: Environmental 更名。",null,null,{"topics":["催化与转化","环境与资源"],"category":"化学","zoneUrl":"https://www.sci365.cn/journals/applied-catalysis-b-environment-and-energy-09263373/","ifUrl":"https://www.sci365.cn/journals/applied-catalysis-b-environment-and-energy-09263373/","official":"https://www.sciencedirect.com/journal/applied-catalysis-b-environment-and-energy"}],
[null,"Computational Materials Science","3区","3.3","计算材料与数据驱动建模",null,null,{"topics":["材料与储能","机器学习与计算"],"category":"材料科学","zoneUrl":"https://www.sci365.cn/journals/computational-materials-science-09270256/","ifUrl":"https://www.sci365.cn/journals/computational-materials-science-09270256/","official":"https://www.sciencedirect.com/journal/computational-materials-science","keywords":"机器学习 计算材料"}],
[null,"Digital Discovery","2区","5.6","数字化化学、机器学习与可复现的数据驱动发现流程。",null,null,{"topics":["机器学习与计算"],"category":"计算机科学","zoneUrl":"https://www.ablesci.com/journal/detail?id=5jaK3p","ifUrl":"https://blogs.rsc.org/dd/2026/04/15/q2-2026-news/","official":"https://www.rsc.org/publishing/journals/digital-discovery","keywords":"人工智能 AI"}],
[null,"Journal of Chemical Information and Modeling","2区Top","5.3","化学信息与预测模型",null,null,{"topics":["机器学习与计算"],"category":"化学","zoneUrl":"https://www.sci365.cn/journals/journal-of-chemical-information-and-modeling-15499596/","ifUrl":"https://www.sci365.cn/journals/journal-of-chemical-information-and-modeling-15499596/","official":"https://pubs.acs.org/journal/jcisd8","keywords":"机器学习 化学信息学"}],
[null,"Journal of the Energy Institute","2区","6.2","涵盖燃料燃烧、低碳能源转化、生物质利用和工业余热回收。",null,null,{"topics":["生物质与热解","能源与燃料"],"category":"工程技术","official":"https://www.sciencedirect.com/journal/journal-of-the-energy-institute","zoneUrl":"https://www.ais.cn/journal/database/5276","ifUrl":"https://topj.lib.whu.edu.cn/show.asp?cat=sci&id=5607","added":true,"keywords":"JEI 生物质 燃料"}],
[null,"Journal of Analytical and Applied Pyrolysis","2区Top","6.2","关注热解反应机理、动力学、产物表征及热解工艺的新应用。",null,null,{"topics":["生物质与热解"],"category":"化学","official":"https://www.sciencedirect.com/journal/journal-of-analytical-and-applied-pyrolysis","zoneUrl":"https://www.ais.cn/journal/database/4108","ifUrl":"https://topj.lib.whu.edu.cn/show.asp?cat=sci&id=5846","added":true,"keywords":"生物质 热解 pyrolysis"}],
[null,"Carbon Capture Science & Technology","2区","10.5","关注二氧化碳捕集、提纯、利用与封存中的材料、机理及过程。",null,null,{"topics":["碳捕集与吸附","化工与分离","环境与资源"],"category":"环境科学与生态学","official":"https://www.sciencedirect.com/journal/carbon-capture-science-and-technology","zoneUrl":"https://www.ais.cn/journal/database/47639","ifUrl":"https://scholar2.pusan.ac.kr/journals/019f8e81-56ae-7304-b079-0a9ef9055374","added":true,"keywords":"CCUS CCS CO2 二氧化碳"}],
[null,"Fuel Processing Technology","2区Top","7.7","涵盖清洁燃料加工、先进碳材料制备及氢、氨等燃料的转化。",null,null,{"topics":["生物质与热解","能源与燃料","催化与转化"],"category":"工程技术","official":"https://www.sciencedirect.com/journal/fuel-processing-technology","zoneUrl":"https://www.ais.cn/journal/database/2947","ifUrl":"https://topj.lib.whu.edu.cn/show.asp?cat=sci&id=5836","added":true,"keywords":"生物质 热解"}],
[null,"Biomass and Bioenergy","2区","5.8","关注生物质原料向能源与材料的转化及其经济、环境效益。",null,null,{"topics":["生物质与热解","能源与燃料"],"category":"生物学","official":"https://www.sciencedirect.com/journal/biomass-and-bioenergy","zoneUrl":"https://www.ais.cn/journal/database/1158","ifUrl":"https://topj.lib.whu.edu.cn/show.asp?cat=sci&id=5613","added":true,"keywords":"生物质能"}],
[null,"Bioresource Technology","1区Top","9.0","关注生物资源的生化与热化学转化、废物资源化和工艺放大。",null,null,{"topics":["生物质与热解","环境与资源"],"category":"环境科学与生态学","official":"https://www.sciencedirect.com/journal/bioresource-technology","zoneUrl":"https://www.ais.cn/journal/database/1192","ifUrl":"https://scholar2.pusan.ac.kr/en/journals/019f8e79-ba56-7ece-a5c4-646877ecae4d","added":true,"keywords":"生物质 废弃物"}],
[null,"Journal of Cleaner Production","1区Top","10.0","关注清洁生产、资源效率、污染预防及生产过程的可持续性评价。",null,null,{"topics":["环境与资源"],"category":"环境科学与生态学","official":"https://www.sciencedirect.com/journal/journal-of-cleaner-production","zoneUrl":"https://www.ais.cn/journal/database/4297","ifUrl":"https://topj.lib.whu.edu.cn/show.asp?cat=sci&id=6375","added":true}],
[null,"Energy Reports","3区","5.1","侧重能源系统、可再生能源转换与集成，单一化工过程需核对收稿范围。",null,null,{"topics":["能源与燃料"],"category":"工程技术","official":"https://www.sciencedirect.com/journal/energy-reports","zoneUrl":"https://www.ais.cn/journal/database/10288","ifUrl":"https://scholar2.pusan.ac.kr/journals/019f8e7b-8f67-7074-b23f-2059df589f83","added":true}],
[null,"Biomass Conversion and Biorefinery","4区","4.1","关注生物质转化与生物炼制工艺的技术、化学、环境和系统分析。",null,null,{"topics":["生物质与热解"],"category":"工程技术","official":"https://link.springer.com/journal/13399","zoneUrl":"https://www.ais.cn/journal/database/10132","ifUrl":"https://upm.scimarina.org/cat/ipublic/source/2857936","added":true,"keywords":"生物质 生物炼制"}],
[null,"Separation and Purification Technology","2区Top","9.0","聚焦气液分离、吸附提纯和碳捕集，强调分离方法或原理的改进。",null,null,{"topics":["碳捕集与吸附","化工与分离"],"category":"工程技术","official":"https://www.sciencedirect.com/journal/separation-and-purification-technology","zoneUrl":"https://www.ablesci.com/journal/detail?id=rRQNyD","ifUrl":"https://www.sci365.cn/journals/separation-and-purification-technology-13835866/","added":true,"keywords":"CO2 分离 吸附"}],
[null,"Chemical Engineering Science","2区","4.3","研究反应工程、传热传质及多相流，适合有机理或模型创新的工作。",null,null,{"topics":["化工与分离"],"category":"工程技术","official":"https://www.sciencedirect.com/journal/chemical-engineering-science","zoneUrl":"https://www.ablesci.com/journal/detail?id=PrzdO5","ifUrl":"https://www.sci365.cn/journals/chemical-engineering-science-00092509/","added":true}],
[null,"Process Safety and Environmental Protection","2区Top","7.8","面向工业过程安全和污染防控，重视工艺设计与工程实践。",null,null,{"topics":["化工与分离","环境与资源"],"category":"环境科学与生态学","official":"https://www.sciencedirect.com/journal/process-safety-and-environmental-protection","zoneUrl":"https://www.ablesci.com/journal/detail?id=5Vvdk5","ifUrl":"https://www.sci365.cn/journals/process-safety-and-environmental-protection-09575820/","added":true}],
[null,"Journal of Hazardous Materials","1区Top","11.3","关注环境污染物的危害及治理，强调真实环境条件下的风险与效果。",null,null,{"topics":["碳捕集与吸附","环境与资源"],"category":"环境科学与生态学","official":"https://www.sciencedirect.com/journal/journal-of-hazardous-materials","zoneUrl":"https://www.ablesci.com/journal/detail?id=DY7Nvp","ifUrl":"https://www.sci365.cn/journals/journal-of-hazardous-materials-03043894/","added":true,"keywords":"污染物去除 吸附"}],
[null,"International Journal of Greenhouse Gas Control","3区","5.2","聚焦二氧化碳捕集、运输、利用和封存技术及其减排效果。",null,null,{"topics":["碳捕集与吸附","化工与分离","环境与资源"],"category":"工程技术","official":"https://www.sciencedirect.com/journal/international-journal-of-greenhouse-gas-control","zoneUrl":"https://www.ablesci.com/journal/detail?id=pP3aPr","ifUrl":"https://www.sci365.cn/journals/international-journal-of-greenhouse-gas-control-17505836/","added":true,"keywords":"二氧化碳 CO2 CCUS"}],
[null,"Microporous and Mesoporous Materials","3区","4.7","研究微孔和介孔材料，强调孔结构如何影响吸附、分离及催化性能。",null,null,{"topics":["碳捕集与吸附","化工与分离","材料与储能"],"category":"材料科学","official":"https://www.sciencedirect.com/journal/microporous-and-mesoporous-materials","zoneUrl":"https://www.ablesci.com/journal/detail?id=5xWxnp","ifUrl":"https://www.sci365.cn/journals/microporous-and-mesoporous-materials-13871811/","added":true,"keywords":"多孔材料 微孔 介孔 活性炭"}],
[null,"Journal of Environmental Management","2区Top","8.4","关注废物管理、资源回收和污染治理，强调环境管理与决策意义。",null,null,{"topics":["环境与资源"],"category":"环境科学与生态学","official":"https://www.sciencedirect.com/journal/journal-of-environmental-management","zoneUrl":"https://www.ablesci.com/journal/detail?id=5gbjOp","ifUrl":"https://www.sci365.cn/journals/journal-of-environmental-management-03014797/","added":true}],
[null,"Carbon Resources Conversion","2区","7.5","关注生物质、有机废物及二氧化碳向燃料、化学品与材料的转化。",null,null,{"topics":["生物质与热解","碳捕集与吸附","能源与燃料","催化与转化"],"category":"环境科学与生态学","official":"https://www.sciencedirect.com/journal/carbon-resources-conversion","zoneUrl":"https://www.ablesci.com/journal/detail?id=pqd2Ar","ifUrl":"https://www.sci365.cn/journals/carbon-resources-conversion-25889133/","added":true,"keywords":"碳材料 生物质"}],
[null,"Journal of Energy Storage","2区","9.8","储能材料与器件、系统集成、储能建模及电网应用。",null,null,{"topics":["能源与燃料","材料与储能"],"category":"工程技术","official":"https://www.sciencedirect.com/journal/journal-of-energy-storage","zoneUrl":"https://www.ablesci.com/journal/detail?id=DG6QW5","ifUrl":"https://www.sci-ei.com/journal/journal-of-energy-storage.html","added":true}],
[null,"Electrochimica Acta","2区","5.6","电化学反应机理、电极界面、电催化和电化学储能。",null,null,{"topics":["材料与储能","综合与化学"],"category":"化学","official":"https://www.sciencedirect.com/journal/electrochimica-acta","zoneUrl":"https://www.ablesci.com/journal/detail?id=rwqJ15","ifUrl":"https://www.bioxbio.com/journal/ELECTROCHIM-ACTA","added":true}],
[null,"Journal of Alloys and Compounds","2区","6.3","合金与固态化合物的制备、结构表征及物性关联。",null,null,{"topics":["材料与储能"],"category":"材料科学","official":"https://www.sciencedirect.com/journal/journal-of-alloys-and-compounds","zoneUrl":"https://www.ablesci.com/journal/detail?id=DY7Yop","ifUrl":"https://www.bioxbio.com/journal/J-ALLOY-COMPD","added":true}],
[null,"Energy and AI","2区","9.6","机器学习在能源材料筛选、性能预测与能源系统优化中的应用。",null,null,{"topics":["能源与燃料","机器学习与计算"],"category":"工程技术","official":"https://www.sciencedirect.com/journal/energy-and-ai","zoneUrl":"https://www.ablesci.com/journal/detail?id=59g7Wr","ifUrl":"https://www.sci-ei.com/journal/energy-and-ai.html","added":true,"keywords":"人工智能 机器学习 ML"}],
[null,"Applied Thermal Engineering","2区Top","6.9","热能利用、储热、传热强化和热工设备的设计与验证。",null,null,{"topics":["能源与燃料","化工与分离"],"category":"工程技术","official":"https://www.sciencedirect.com/journal/applied-thermal-engineering","zoneUrl":"https://www.ablesci.com/journal/detail?id=0pWyND","ifUrl":"https://www.bioxbio.com/journal/APPL-THERM-ENG","added":true}],
[null,"Renewable and Sustainable Energy Reviews","1区Top","16.3","以可再生能源和可持续能源的综述、评述与系统性分析为主。",null,null,{"topics":["能源与燃料","环境与资源"],"category":"工程技术","official":"https://www.sciencedirect.com/journal/renewable-and-sustainable-energy-reviews","zoneUrl":"https://www.ablesci.com/journal/detail?id=pLMwG5","ifUrl":"https://www.bioxbio.com/journal/RENEW-SUST-ENERG-REV","added":true}],
[null,"Materials & Design","2区","7.9","材料设计与制备、微观结构和性能关系及实验与模拟结合。",null,null,{"topics":["材料与储能"],"category":"材料科学","official":"https://www.sciencedirect.com/journal/materials-and-design","zoneUrl":"https://www.ablesci.com/journal/detail?id=5x4wN5","ifUrl":"https://www.bioxbio.com/journal/MATER-DESIGN","added":true}],
[null,"Chemical Engineering and Processing - Process Intensification","3区","3.9","化工过程强化、反应器及分离设备设计、传热传质与能效优化。",null,null,{"topics":["化工与分离"],"category":"工程技术","official":"https://www.sciencedirect.com/journal/chemical-engineering-and-processing-process-intensification","zoneUrl":"https://www.ablesci.com/journal/detail?id=K59BxD","ifUrl":"https://www.bioxbio.com/journal/CHEM-ENG-PROCESS","added":true}],
[null,"Energy & Fuels","3区","5.3","燃料化学、热解与气化、生物质利用和低碳能源转化。",null,null,{"topics":["生物质与热解","能源与燃料"],"category":"工程技术","official":"https://pubs.acs.org/journals/enfuem/index.html","zoneUrl":"https://www.ablesci.com/journal/detail?id=DYQ9vD","ifUrl":"https://www.bioxbio.com/journal/ENERG-FUEL","added":true,"keywords":"燃料 热解"}],
[null,"Biochar","1区Top","13.5","生物炭制备与改性、土壤固碳、污染物吸附及水处理。",null,null,{"topics":["生物质与热解","碳捕集与吸附","环境与资源"],"category":"环境科学与生态学","official":"https://link.springer.com/journal/42773","zoneUrl":"https://www.ablesci.com/journal/detail?id=rAv8Op","ifUrl":"https://www.sci-ei.com/journal/biochar.html","added":true,"keywords":"生物炭 生物质炭 活性炭 biochar"}],
[null,"Industrial Crops and Products","1区Top","6.2","聚焦非食用、非饲用工业作物的生产、加工及高附加值产品开发。",null,null,{"topics":["生物质与热解","环境与资源"],"category":"农林科学","official":"https://www.sciencedirect.com/journal/industrial-crops-and-products","zoneUrl":"https://www.ablesci.com/journal/detail?id=5xxKX5","ifUrl":"https://www.sci365.cn/journals/industrial-crops-and-products-09266690/","added":true,"keywords":"生物质 农林废弃物"}],
[null,"Waste Management","2区Top","7.1","研究固体废物的源头减量、处理、资源回收和最终处置。",null,null,{"topics":["生物质与热解","环境与资源"],"category":"环境科学与生态学","official":"https://www.sciencedirect.com/journal/waste-management","zoneUrl":"https://www.ablesci.com/journal/detail?id=pob0Wr","ifUrl":"https://www.sci365.cn/journals/waste-management-0956053X/","added":true}],
[null,"Computers & Chemical Engineering","2区","3.9","研究化工过程建模、仿真与优化，强调计算方法和系统工程创新。",null,null,{"topics":["化工与分离","机器学习与计算"],"category":"工程技术","official":"https://www.sciencedirect.com/journal/computers-and-chemical-engineering","zoneUrl":"https://www.ablesci.com/journal/detail?id=5dggzp","ifUrl":"https://www.sci365.cn/journals/computers-chemical-engineering-00981354/","added":true,"keywords":"机器学习 过程模拟"}]
];
const journalSearchKey=n=>String(n||'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g,'');
const keyJ=n=>window.JournalCovers?.key(n)||journalSearchKey(n);
const journalRows=new Map(library.map(r=>[journalSearchKey(r[1]),r]));
const journalAliases=new Map(library.map(r=>[window.JournalCovers?.find(r[1]),r]).filter(([cover])=>cover));
const lookup=n=>journalRows.get(journalSearchKey(n))||journalAliases.get(window.JournalCovers?.find(n));
// Research topics aid discovery. CAS placement comes only from the dated division column.
const topicsJ=[...new Set(library.flatMap(r=>r[7].topics))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
const indexJ=library.map((r,i)=>{
 const meta=r[7],name=journalSearchKey(r[1]),cover=window.JournalCovers?.find(r[1]);
 const acronym=journalSearchKey(r[1].split(/[^a-zA-Z]+/).map(x=>x[0]).join(''));
 const fields=[cover?.issn,meta.keywords,meta.category,...meta.topics,r[4]].filter(Boolean).map(journalSearchKey);
 return {r,i,name,acronym,fields};
});
function selectJ(raw,zone,metric,topic){
 const exact=lookup(raw),whole=journalSearchKey(raw);
 const words=raw.trim().split(/[\s，,；;]+/).map(journalSearchKey).filter(Boolean);
 const matches=[];
 for(const {r,i,name,acronym,fields} of indexJ){
   const meta=r[7],f=parseFloat(r[3]);
   if(zone&&!r[2].includes(zone))continue;
   if(topic&&(topic==='added'?!meta.added:!meta.topics.includes(topic)))continue;
   if(metric&&(metric==='?'?!isNaN(f):!(f>=+metric&&(+metric===20||f<+metric+5))))continue;
   let rank=0;
   if(whole&&r!==exact){
     if(name.startsWith(whole))rank=1;
     else if(name.includes(whole)||acronym===whole)rank=2;
     else if(words.every(k=>name.includes(k)||acronym===k||fields.some(v=>v.includes(k))))rank=3;
     else continue;
   }
   matches.push({r,i,rank});
 }
 return matches.sort((a,b)=>a.rank-b.rank||a.i-b.i);
}
function coverJ(name){
 const cover=window.JournalCovers?.find(name);
 return cover?`<img class="jp-cover" src="${esc(cover.src)}" width="32" height="44" alt="" loading="lazy" draggable="false">`:'';
}
const journalOptions=library.map(r=>'<option value="'+esc(r[1])+'">'+esc(r[2])+' · IF '+esc(r[3])+'</option>').join('');
function infoJ(n){
 const r=lookup(n);
 if(!r)return '<small>自定义期刊</small>';
 const m=r[7],i=library.indexOf(r);
 const ref=(key,label)=>m[key]?`<button type="button" class="sb-link" data-j-ref="${key}" data-j-row="${i}">${label} ↗</button>`:'';
 const summary=[m.category,r[2],'IF '+r[3],r[5]!=null?r[5]+' 分':''].filter(Boolean).join(' · ');
 const refs=[ref('official','期刊主页'),ref('zoneUrl',m.zoneUrl===m.ifUrl?'分区与 IF 来源':'分区来源'),
   m.ifUrl!==m.zoneUrl?ref('ifUrl','IF 来源'):''].filter(Boolean).join('');
 return `<details class="jp-info"><summary>${esc(summary)}</summary>
   <div>${esc(r[4])}</div>${r[6]?`<small>${esc(r[6])}</small>`:''}
   ${refs?`<div class="jp-refs">${refs}</div>`:''}</details>`;
}
root.addEventListener('click',e=>{
 const b=e.target.closest('[data-j-ref]');
 if(!b)return;
 e.preventDefault();e.stopPropagation();
 const key=b.dataset.jRef;
 if(!['official','zoneUrl','ifUrl'].includes(key))return;
 const url=library[Number(b.dataset.jRow)]?.[7]?.[key];
 if(url?.startsWith('https://'))window.api.shell.openExternal(url);
},true);
const rejectedJ=it=>[...new Set([...(it.history||[]),it].filter(h=>h.stage==='rejected'&&h.journal).map(h=>h.journal))];
const expandedPlans=new Map();
function planJ(it){
 const a=it.targets||[],bad=rejectedJ(it),ended=it.stage==='accepted',rej=it.stage==='rejected';
 const past=bad.filter(n=>keyJ(n)!==keyJ(it.journal));
 const rows=[...past.map(n=>({n,old:true})),...(it.journal?[{n:it.journal,cur:true}]:[]),...a.map((n,i)=>({n,i}))];
 const editable=['drafting','ready'].includes(it.stage)&&!it.manuscriptId&&!it.submittedAt&&!it.elsevierUuid&&!it.portalUrl&&!it.elsevierWechatUrl&&!it.deadline;
 const expanded=expandedPlans.get(it.id)??(['drafting','ready','rejected'].includes(it.stage));
 return `<details id="jPlan" ${expanded?'open':''}>
 <style>
 #jPlan .jr{display:flex;gap:10px;align-items:center;border-radius:10px;padding:9px;margin:4px 0;background:#f6f9fc}
 #jPlan .jr.active{background:#eaf4ff;box-shadow:inset 3px 0 #3285ed}
 #jPlan .jr.past{background:#fff5f4;color:#97544b}
 #jPlan .num{border-radius:50%;width:26px;line-height:26px;text-align:center;flex:none;background:#dfeaf4;color:#365673}
 #jPlan .active .num{background:#237ae1;color:white}
 #jPlan .jr button{padding:4px 8px;font-size:12px}
 #jPlan .tools{display:flex;flex-wrap:wrap;gap:4px;justify-content:end;max-width:38%}
 #jPlan summary{cursor:pointer}
 </style>
 <summary><strong>投稿顺序 · ${rows.length} 本</strong>
  ${a.length&&!ended?`<span class="sb-name">下一投 · ${esc(a[0])}</span>`:''}
  <button class="sb-link" id="jOpen" type="button">＋ 添加期刊</button>
 </summary>
 ${rows.map(({n,old,cur,i},k)=>{
 const failed=old||cur&&rej, next=i===0&&!ended, focus=cur&&!rej||next&&(rej||!it.journal);
 const label=failed?'已拒稿':cur?STAGE_MAP[it.stage]?.label:ended?'未投':next?(it.journal?'下一投':'首投'):'备选';
 return `<div class="jr ${failed?'past':focus?'active':''}"><b class="num">${k+1}</b>
 ${coverJ(n)}
 <div style="flex:1;min-width:0;overflow-wrap:anywhere"><div><b style="font-size:14px">${esc(n)}</b>　<strong style="color:${failed?'#b74438':cur?'#1368bd':next?'#08796d':'#778b9b'};white-space:nowrap">${esc(label)}</strong></div>${infoJ(n)}</div>
 <div class="tools">
 ${next&&(rej||!it.journal)?'<button class="btn btn-primary" data-pick="0">'+(rej?'转投这本':'设为首投')+'</button>':''}
 ${cur&&editable&&a.length?'<button class="btn" data-swap="1" title="与下一本交换顺序">↓</button>':''}
 ${i!==undefined&&!ended?`${i>0?'<button class="btn" data-up="'+i+'" title="上移">↑</button>':it.journal&&editable?'<button class="btn" data-swap="1" title="设为首投">↑</button>':''}${i<a.length-1?'<button class="btn" data-down="'+i+'" title="下移">↓</button>':''}<button class="btn" data-drop="${i}" title="移出计划">移除</button>`:''}
 </div></div>`;
 }).join('')}
 ${!rows.length?'<p>按意向添加 3–5 本期刊，第一本优先投稿。</p>':''}
 <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;color:#718699;margin-top:7px"><small>中科院 2025 · IF 2024 · 表内评分</small><button class="btn" id="jPast">补录拒稿</button></div>
 <div id="jChooser" ${rows.length?'hidden':''}><div style="display:flex;gap:6px;margin:10px 0;flex-wrap:wrap"><input class="sb-select" style="flex:1;min-width:140px" id="jName" placeholder="搜索 ${library.length} 本期刊或输入新刊名"><button class="btn" id="jAdd">加入末尾</button></div><div id="jPreview"></div></div></details>`;
}
function bindJ(it){
 const a=[...(it.targets||[])],input=q('#jName');
 pickerJ(input,input.parentElement);input.oninput=()=>q('#jPreview').innerHTML=input.value?infoJ(input.value):'';
 q('#jPlan').ontoggle=e=>{if(e.target.isConnected)expandedPlans.set(it.id,e.target.open)};
 q('#jPlan').onclick=async e=>{
 const b=e.target.closest('button');if(!b)return;
 const d=b.dataset,n=input.value.trim(),name=lookup(n)?.[1]||n;
 let patch={targets:a};
 if(b.id==='jOpen'){e.preventDefault();q('#jPlan').open=true;q('#jChooser').hidden=false;input.focus();return}
 if('swap'in d){const journal=a[0];a[0]=it.journal;patch.journal=journal;patch.impactFactor=String(lookup(journal)?.[3]??'');}
 else if('up'in d){let i=+d.up;[a[i-1],a[i]]=[a[i],a[i-1]]}
 else if('down'in d){let i=+d.down;[a[i+1],a[i]]=[a[i],a[i+1]]}
 else if(b.id==='jPast'){
  detailTab='timeline';renderDetail();q('#tlStage').value='rejected';q('#tlJournal').value=name;q('#tlDate').focus();return;
 }else if(b.id==='jAdd'){
  if(!name||[it.journal,...a].some(v=>keyJ(v)===keyJ(name))){input.setCustomValidity(name?'已是当前或候选期刊':'请填写刊名');input.reportValidity();input.setCustomValidity('');return}
  a.push(name);
 }else if('move'in d)a.unshift(...a.splice(+d.move,1));
 else if('drop'in d)return recycleSubmission(it,'targets',Number(d.drop));
 else if('pick'in d){
  const journal=a[+d.pick];
  if(!confirm('将 '+journal+' 设为待投稿目标？原投稿历史和审稿意见保留，当前稿号、日期及追踪链接将清空。'))return;
  a.splice(+d.pick,1);
  patch={targets:a,journal,stage:'ready',impactFactor:String(lookup(journal)?.[3]??''),submittedAt:'',deadline:'',manuscriptId:'',portalUrl:'',elsevierUuid:'',elsevierWechatUrl:'',elsevierData:null,elsevierSyncedAt:null,history:[...(it.history||[]),{id:uid(),date:todayStr(),stage:'ready',journal,note:'设为投稿目标'+(it.journal?'（原期刊：'+it.journal+'）':'')}]};
 }else return;
 await saveItem(it,patch);renderDetail();
 if(b.id==='jAdd'&&a.length+(it.journal?1:0)<5){q('#jChooser').hidden=false;q('#jName').focus()}
 };
}

root.innerHTML=`<style>
.jp{grid-column:1/-1;margin:0 0 6px;min-width:0}
.jp select,.jpList{background:white;color:#23435c;border:1px solid #cadde9;border-radius:8px;padding:6px 9px;font:13px "Microsoft YaHei"}
.jpList{max-height:min(210px,28vh);overflow-y:auto;overscroll-behavior:contain;margin-top:5px}
.jpList small{color:#567388}
.jpList button{display:flex;justify-content:space-between;gap:8px;width:100%;padding:8px 4px;text-align:left;background:white;border:0;border-bottom:1px solid #edf2f7;color:inherit;cursor:pointer;flex-wrap:wrap}
.jpList button:hover,.jpList button:focus{background:#ebf5ff;color:#086bcc}
.jpList span{color:#476784}
.jp-cover{display:block;object-fit:contain;background:white;flex:none;border-radius:2px;box-shadow:0 1px 4px #14314a26}
.jpList button[data-j]{display:grid;align-items:center;grid-template-columns:auto minmax(0,1fr) auto}
.jpList button[data-j] b{grid-column:2;overflow-wrap:anywhere}
.jpList button[data-j] span{text-align:right}
.jpList button[data-j] b small{display:block;line-height:1.5;margin-top:4px;font-size:12px;font-weight:400;color:#607889}
.jpList button[data-j] b em{font-size:11px;font-weight:500;background:#e2f4ef;color:#14645b;margin-right:7px;border-radius:5px;padding:1px 5px;font-style:normal}
.jp select{min-width:0;max-width:100%}
.jp-info{overflow-wrap:anywhere;color:#405973;font-size:13px;line-height:1.65}
.jp-info summary{color:#2475b8;cursor:pointer}
.jp-refs{display:flex;gap:4px 11px;flex-wrap:wrap}
.jp-refs button.sb-link{padding:2px 0;font-size:12px}
@media(max-width:1200px){.jpList button[data-j]{grid-template-columns:auto minmax(0,1fr);row-gap:2px}.jpList .jp-cover{grid-row:span 2}.jpList button[data-j] span{grid-column:2;text-align:left}}
#sbDialog{max-height:92vh;overflow:auto;box-sizing:border-box}

#page-submissions .sb-shell{width:100%;max-width:1540px;margin:0 auto;display:flex;flex-direction:column;gap:14px}
#page-submissions .sb-seg{display:inline-flex;background:#e4edf2;padding:3px;border-radius:9px;gap:2px;flex-wrap:wrap}
#page-submissions .sb-seg button{border:0;background:transparent;padding:5px 11px;border-radius:6px;font-weight:600;color:#4a6577;font-size:12.5px;cursor:pointer}
#page-submissions .sb-seg button.active{background:#fff;color:#10574d;box-shadow:0 1px 4px #12283e1f}
#page-submissions .sb-main{display:grid;grid-template-columns:minmax(290px,360px) minmax(0,1fr);gap:14px;align-items:start}
#page-submissions .sb-panel{background:#fff;border:1px solid #e2ebf0;border-radius:14px;padding:15px 17px;box-shadow:0 2px 10px #12283e06}
#page-submissions .sb-search{width:100%;border:1px solid #d5e1e8;border-radius:8px;padding:7px 10px;font:inherit;font-size:13px;margin-bottom:10px;box-sizing:border-box}
#page-submissions .sb-list{display:flex;flex-direction:column;gap:8px;max-height:calc(100vh - 300px);overflow:auto;padding-right:2px}
#page-submissions .sb-item{border:1px solid #e5eef3;border-radius:11px;padding:11px 13px;cursor:pointer;transition:all .15s;background:#fff}
#page-submissions .sb-item:hover{background:#f5faf9;border-color:#c6dce4}
#page-submissions .sb-item.active{background:#f0f6ff;border-color:#2e66d4;box-shadow:0 2px 10px #2e66d418}
#page-submissions .sb-item-title{font-weight:700;font-size:14px;color:#142f42;line-height:1.4;margin-bottom:5px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#page-submissions .sb-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;color:#547081}
#page-submissions .sb-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:99px;font-size:11.5px;font-weight:700}
#page-submissions .sb-due{display:inline-flex;align-items:center;padding:1px 7px;border-radius:99px;font-size:11px;font-weight:700}
#page-submissions .sb-due.urgent{background:#fdeaea;color:#c23838}
#page-submissions .sb-due.warn{background:#fff4e2;color:#b8600b}
#page-submissions .sb-due.ok{background:#e7f4ef;color:#146c50}
#page-submissions .sb-mini-prog{height:5px;background:#edf3f7;border-radius:99px;overflow:hidden;margin-top:7px}
#page-submissions .sb-mini-prog i{display:block;height:100%;background:#1b9e77;border-radius:99px}

/* Detail pane */
#page-submissions .sb-detail-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid #edf3f6}
#page-submissions .sb-detail-title{font-size:18px;font-weight:700;color:#102a3c;margin:0 0 6px;line-height:1.4}
#page-submissions .sb-detail-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
#page-submissions .sb-select{border:1px solid #cbd9df;border-radius:8px;padding:5px 9px;background:#fff;color:#18374b;font:inherit;font-size:13px;cursor:pointer}
#page-submissions .sb-pipe{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:12px 0 14px}
#page-submissions .sb-step{text-align:center;font-size:12px;color:#78909f;padding:6px 4px;border-radius:8px;background:#f2f6f9;font-weight:600}
#page-submissions .sb-step.done{background:#e2f4ee;color:#126e51}
#page-submissions .sb-step.cur{background:#2e66d4;color:#fff}
#page-submissions .sb-step.rej{background:#fdeaea;color:#c23838}
#page-submissions .sb-els-card{background:linear-gradient(135deg,#f5f9ff 0%,#f7fbfa 100%);border:1px solid #d5e4f5;border-radius:11px;padding:12px 14px;margin:0 0 14px}
#page-submissions .sb-els-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px}
#page-submissions .sb-els-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
#page-submissions .sb-els-stat{background:#fff;border:1px solid #e1ebf4;border-radius:8px;padding:8px 10px}
#page-submissions .sb-els-stat span{display:block;font-size:11.5px;color:#5c7587}
#page-submissions .sb-els-stat b{display:block;font-size:17px;color:#102a3c;margin-top:2px}
#page-submissions .sb-els-pill{display:inline-flex;align-items:center;padding:1px 7px;border-radius:99px;font-size:11px;font-weight:600;background:#e8f2ff;color:#1f58c7}

/* Comments checklist */
#page-submissions .sb-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:12px 0 10px}
#page-submissions .sb-c-list{display:flex;flex-direction:column;gap:10px}
#page-submissions .sb-c-card{border:1px solid #e4edf2;border-radius:11px;padding:11px 13px;background:#fbfdfe}
#page-submissions .sb-c-card.done{opacity:0.68;background:#f6faf8}
#page-submissions .sb-c-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}
#page-submissions .sb-c-head input[type=checkbox]{width:16px;height:16px;cursor:pointer;accent-color:#1b9e77}
#page-submissions .sb-c-text{font-size:13.5px;color:#18374b;line-height:1.6;margin:4px 0 8px;white-space:pre-wrap}
#page-submissions .sb-c-card.done .sb-c-text{text-decoration:line-through;color:#627b8c}
#page-submissions .sb-c-edit{display:grid;grid-template-columns:1fr 180px;gap:8px}
#page-submissions .sb-c-edit textarea,#page-submissions .sb-c-edit input{border:1px solid #d7e3ea;border-radius:7px;padding:6px 8px;font:inherit;font-size:12.5px;background:#fff;color:#18374b;box-sizing:border-box;width:100%}
#page-submissions .sb-c-edit textarea{resize:vertical;min-height:42px}
#page-submissions .sb-c-del{margin-left:auto;border:0;background:transparent;color:#8aa0ae;cursor:pointer;font-size:12px;padding:2px 6px;border-radius:5px}
#page-submissions .sb-c-del:hover{background:#fdeaea;color:#c23838}

/* Timeline */
#page-submissions .sb-tl{display:flex;flex-direction:column;gap:10px;margin-top:10px;padding-left:14px;border-left:2px solid #dbe7ee}
#page-submissions .sb-tl-item{position:relative;padding:8px 12px;background:#f7fafc;border-radius:9px;border:1px solid #e5eef3}
#page-submissions .sb-tl-item::before{content:'';position:absolute;left:-21px;top:14px;width:10px;height:10px;border-radius:50%;background:#2e66d4;border:2px solid #fff;box-shadow:0 0 0 1px #cbd9e2}

/* Dialog */
#sbDialog,#sbBatchDialog{margin:auto;width:min(620px,92vw);padding:22px 24px;border:0;border-radius:16px;background:#fff;color:#18374b;box-shadow:0 24px 80px #10243740;font:14px/1.6 Microsoft YaHei}
#sbDialog::backdrop,#sbBatchDialog::backdrop{background:#10243766}
.sb-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px;margin:12px 0}
.sb-form-full{grid-column:1 / -1}
.sb-field label{display:block;font-size:12px;color:#547081;margin-bottom:3px;font-weight:600}
.sb-field input,.sb-field select,.sb-field textarea{width:100%;box-sizing:border-box;border:1px solid #cbd9df;border-radius:8px;padding:7px 9px;font:inherit;font-size:13.5px;color:#18374b;background:#fff}
.sb-field textarea{min-height:70px;resize:vertical}
.sb-dlg-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}

@media (min-width:1700px){
 #page-submissions .sb-shell{max-width:1660px}
 #page-submissions .sb-main{grid-template-columns:390px minmax(0,1fr)}
}
@media (max-width:960px){
 #page-submissions .sb-c-edit{grid-template-columns:1fr}
}
</style>

<div class="sb-shell">
 <header class="page-head sb-head">
  <div>
   <h1>投稿追踪</h1>
   <p class="page-sub" id="sbSub">管理论文投稿状态、返修倒计时与审稿人逐条回复</p>
  </div>
  <div class="head-actions sb-actions">
   <button class="btn" type="button" id="sbBinBtn" title="恢复投稿、审稿意见、时间线记录或备选期刊">回收站</button>
   <button class="btn" type="button" id="sbSyncAllBtn" title="同步全部已绑定 Elsevier 链接的论文">↻ 同步 Elsevier</button>
   <button class="btn btn-primary" type="button" id="sbNewBtn">＋ 新增论文</button>
  </div>
 </header>

 <div id="sbKpis">
  <div id="sbFilterSeg" role="group" aria-label="按投稿状态筛选">
   <button type="button" data-f="all" class="active">全部 <b></b></button>
   <button type="button" data-f="active">在投 / 外审 <b></b></button>
   <button type="button" data-f="revision">返修中 <b></b></button>
   <button type="button" data-f="accepted">已录用 <b></b></button>
   <button type="button" data-f="other">写作 / 待投 / 拒稿 <b></b></button>
  </div>
  <button type="button" id="sbNextDue" hidden></button>
 </div>

 <div class="sb-main">
  <div class="sb-panel sb-rail">
   <input type="search" id="sbSearch" class="sb-search" aria-label="搜索投稿" placeholder="搜标题、期刊、稿号或科研条目">
   <div class="sb-list" id="sbList"></div>
  </div>
  <div class="sb-panel" id="sbDetail" aria-label="投稿详情"></div>
 </div>
</div>

<dialog id="sbDialog">
 <b style="font-size:18px" id="sbDlgTitle">新增论文记录</b>
 <form id="sbForm">
  <input type="hidden" id="sbEditId">
  <div class="sb-form-grid">
   <div class="sb-field sb-form-full"><label for="fTitle">论文标题 *</label><input id="fTitle" required autofocus placeholder="填写论文标题"></div>
   <div class="sb-field sb-form-full"><label for="fPmLink">关联科研条目（可选）</label><select id="fPmLink"><option value="">不关联</option></select></div>
   <div class="sb-field sb-form-full">
    <label for="fElsUuid">Elsevier 追踪链接（微信版或国际版）</label>
    <div style="display:flex;gap:6px">
     <input id="fElsUuid" placeholder="粘贴 webapps.elsevier.cn/st-wechat/... 或 track.authorhub.elsevier.com/?uuid=...">
     <button class="btn" type="button" id="fElsFetchBtn" style="white-space:nowrap">自动读取</button>
    </div>
    <small id="fElsHint" style="font-size:11.5px;color:#547081;display:block;margin-top:3px"></small>
   </div>
   <div class="sb-field"><label>目标期刊（写作中可留空）</label><datalist id="jNames">${journalOptions}</datalist><input id="fJournal" list="jNames" placeholder="输入刊名或点下方筛选"></div>
   <div class="sb-field"><label>当前状态</label><select id="fStage"></select></div>
   <div class="sb-field"><label>稿号（Manuscript ID）</label><input id="fMsId" placeholder="如 NCOMMS-26-12345"></div>
   <div class="sb-field"><label>影响因子 / 分区</label><input id="fIf" placeholder="如 IF 14.7 · Q1"></div>
   <div class="sb-field"><label>投稿日期</label><input type="date" id="fSubDate"></div>
   <div class="sb-field"><label>返修 / 目标截止日期</label><input type="date" id="fDeadline"></div>
   <div class="sb-field sb-form-full"><label for="fUrl">投稿系统链接</label><input id="fUrl" placeholder="https://mts-ncomms.nature.com/..."></div>
   <div class="sb-field sb-form-full"><label>备注</label><textarea id="fNotes" placeholder="编辑姓名、共同作者分工、转投备选期刊等…"></textarea></div>
  </div>
  <div class="sb-dlg-foot">
   <button class="btn" type="button" id="sbDlgCancel">取消</button>
   <button class="btn btn-primary" type="submit">保存</button>
  </div>
 </form>
</dialog>

<dialog id="sbBatchDialog">
 <b style="font-size:17px">批量导入审稿意见</b>
 <p style="font-size:12.5px;color:#547081;margin:4px 0 10px">粘贴审稿邮件正文，系统会按编号（1. / 2. / Comment 1）或空行自动拆分为逐条 Checklist。</p>
 <div class="sb-form-grid">
  <div class="sb-field"><label>审稿人</label><input id="bReviewer" value="Reviewer #1" placeholder="Reviewer #1 / Editor"></div>
  <div class="sb-field"><label>默认级别</label><select id="bSev"><option value="major">Major</option><option value="minor">Minor</option><option value="editor">Editor</option></select></div>
  <div class="sb-field sb-form-full"><label>审稿意见文本</label><textarea id="bText" style="min-height:170px" placeholder="1. The authors should clarify...&#10;&#10;2. Figure 3 lacks error bars..."></textarea></div>
 </div>
 <div class="sb-dlg-foot">
  <button class="btn" type="button" id="sbBatchCancel">取消</button>
  <button class="btn btn-primary" type="button" id="sbBatchOk">拆分并导入</button>
 </div>
</dialog>`;

const q=s=>root.querySelector(s);
const dlg=q('#sbDialog'),batchDlg=q('#sbBatchDialog');
function pickerJ(input,host){
 input.removeAttribute('list');input.autocomplete='off';
 input.placeholder='搜索刊名、缩写或方向，如热解、吸附';
 const wrap=document.createElement('div');wrap.className='jp';
 wrap.innerHTML=`<div style="display:flex;gap:6px;flex-wrap:wrap">
 <select aria-label="研究方向"><option value="">全部方向</option><option value="added">本次新增 · ${library.filter(r=>r[7].added).length}</option>${topicsJ.map(t=>`<option>${esc(t)}</option>`).join('')}</select>
 <select aria-label="中科院分区"><option value="">全部分区</option><option>1区</option><option>2区</option><option>3区</option><option>4区</option><option>Top</option><option>待核</option></select>
 <select aria-label="影响因子"><option value="">全部 IF</option><option value="0">IF ＜5</option><option value="5">5 ≤ IF ＜10</option><option value="10">10 ≤ IF ＜15</option><option value="15">15 ≤ IF ＜20</option><option value="20">IF ≥20</option><option value="?">IF 待核</option></select>
 <button class="btn" type="button" aria-expanded="false"></button></div><div hidden class="jpList"></div>`;
 host.after(wrap);
 const [topic,zone,metric]=wrap.querySelectorAll('select'), toggle=wrap.querySelector('button'),list=wrap.lastElementChild;
 function paint(show=true){
 const rows=selectJ(input.value,zone.value,metric.value,topic.value);
 list.hidden=!show;toggle.setAttribute('aria-expanded',show);toggle.textContent=rows.length+' 本 '+(show?'▴':'▾');
 if(!show){list.replaceChildren();return}
 list.innerHTML='<small>中科院 2025 大类 · IF 2024（区间按下限筛选）</small>'+ (rows.map(({r,i})=>`<button type="button" data-j="${i}" title="${esc(r[4])}">${coverJ(r[1])}<b>${esc(r[1])}<small>${r[7].added?'<em>新增</em>':''}${esc(r[7].topics.join(' · '))}</small></b><span>${esc(r[2])} · IF ${esc(r[3])}</span></button>`).join('')||'<p>无匹配期刊，请调整筛选或直接填写刊名。</p>');
 list.scrollTop=0;
 }
 toggle.onclick=()=>paint(list.hidden);topic.onchange=zone.onchange=metric.onchange=()=>paint();
 input.addEventListener('input',()=>paint());input.addEventListener('click',()=>paint());
 list.onclick=e=>{const b=e.target.closest('[data-j]');if(!b)return;const r=library[b.dataset.j];input.value=r[1];input.dispatchEvent(new Event('change'));if(input.oninput)input.oninput();paint(false)};
 wrap.onkeydown=input.onkeydown=e=>{if(e.key==='Escape'&&!list.hidden){e.preventDefault();paint(false)}};
 host.parentElement.addEventListener('focusout',e=>{if(e.relatedTarget&&!wrap.contains(e.relatedTarget)&&e.relatedTarget!==input)paint(false)});
 input.resetPicker=()=>{topic.value=zone.value=metric.value='';paint(false)};paint(false);
}
pickerJ(q('#fJournal'),q('#fStage').parentElement);

q('#fStage').innerHTML=STAGES.map(s=>`<option value="${s.id}">${s.label}</option>`).join('');

let items=[];
let earnedSubmissionIds=new Set();
// Keep the existing linkedPmId storage shape. Only the navigation APIs use a namespaced key.
function entryId(p){return p.source==='pm'?p.id:p.key}
function projectKey(it){
 if(!it)return '';
 if(typeof App.submissionProject==='function')return App.submissionProject(it)||'';
 const id=it.linkedPmId;
 return it.projectKey||(!id?'':id.startsWith('project:')?id:'pm:'+id);
}
function linkedId(it){
 const key=projectKey(it);
 return key.startsWith('pm:')?key.slice(3):key;
}
function linkPatch(it,id){
 if(it&&linkedId(it)===id)return {};
 return {linkedPmId:id,...(it?.projectKey?{projectKey:''}:{})};
}
function entryOptions(id){
 const missing=id&&!pmList.some(p=>entryId(p)===id);
 return '<option value="">不关联</option>'+
  (missing?'<option value="'+esc(id)+'">原条目不可用（保留关联）</option>':'')+
  pmList.map(p=>`<option value="${esc(entryId(p))}">${esc(p.name)}${p.archived?'（归档）':''} · ${esc(p.folder||'未设置文件夹')}</option>`).join('');
}
let projects=new Map(),reviewBySubmission=new Map();
function collectReviews(rows){
 const byId=new Map();
 for(const r of rows){
  if(!r?.submissionId)continue;
  const info=byId.get(r.submissionId)||{count:0,last:r};
  ++info.count;
  if(Number(r.round)>Number(info.last.round))info.last=r;
  byId.set(r.submissionId,info);
 }
 for(const info of byId.values()){
  const entries=Array.isArray(info.last.entries)?info.last.entries:[];
  const p=App.revisionProgress?.(info.last);
  info.done=p?.done??entries.filter(e=>e.done).length;
  info.total=p?.total??entries.length;
  info.number=Number(info.last.round)||info.count;
  info.nextId=p?.next?.id;
  info.hint=String(p?.next?.comment||'');
 }
 return byId;
}
function folderLine(it){
 const p=projects.get(projectKey(it)),id=linkedId(it);
 const rev=reviewBySubmission?.get(it.id);
 const hint=rev?(rev.total?`第 ${rev.number} 轮 · 已完成 ${rev.done}/${rev.total} 条`:`第 ${rev.number} 轮 · 待添加意见`):
  reviewBySubmission===null?'返修进度暂不可用':it.comments?.length?`可导入 ${it.comments.length} 条审稿意见`:'新建返修轮次';
 return `<div class="sb-links">
  <section class="sb-project-link">
   <div class="sb-link-title"><strong>科研条目</strong><div class="sb-link-buttons">
    <button class="sb-link" type="button" id="sbBind" hidden>保存关联</button>
    ${p?'<button class="sb-link" type="button" id="sbEntry">查看条目 →</button>':''}
    ${p?.folder?'<button class="sb-link" type="button" id="sbFolder" title="'+esc(p.folder)+'">打开文件夹</button>':''}
   </div></div>
   <select aria-label="关联科研条目" class="sb-select" id="sbFolderSel" title="${esc(p?.name||'选择关联的科研条目')}">${entryOptions(id)}</select>
  </section>
  <button type="button" id="sbRevisionsBtn" title="${esc(rev?.hint?'下一条待处理意见 · '+rev.hint.slice(0,160):'按轮次整理审稿意见并生成回复信')}">
   <span class="sb-link-title"><strong>返修工作台</strong><span>${rev?'共 '+rev.count+' 轮 ':''}→</span></span>
   <span class="sb-round-status">${hint}</span>
   ${rev?.total?`<span class="sb-mini-prog"><i style="width:${100*rev.done/rev.total}%"></i></span>`:''}
  </button>
 </div>`;
}
function bindFolder(it){
 const sel=q('#sbFolderSel'),save=q('#sbBind'),id=linkedId(it);
 sel.value=id;
 sel.onchange=()=>{save.hidden=sel.value===id;for(const el of [q('#sbEntry'),q('#sbFolder')])if(el)el.hidden=!save.hidden};
 save.onclick=async()=>{
  save.disabled=sel.disabled=true;
  try{await saveItem(it,linkPatch(it,sel.value));renderDetail()}
  catch(e){save.disabled=sel.disabled=false;App.toast(e.message,'error')}
 };
 const p=projects.get(projectKey(it));
 if(q('#sbEntry'))q('#sbEntry').onclick=async()=>{await App.openProject(p.key)};
 if(q('#sbFolder'))q('#sbFolder').onclick=async()=>{try{const r=await window.api.pm.openFolder(p.key);if(!r.ok)alert(r.error||'无法打开文件夹')}catch(e){alert(e.message)}};
}
function showPapers(box,p){
 window.api.store.list('submissions').then(rows=>{
 if(!box.isConnected)return;
 const linked=rows.filter(x=>projectKey(x)===p.key);
 box.innerHTML=`<section class="pm-card paper-panel">
   <header><strong>投稿追踪</strong><span class="paper-count">${linked.length}</span>
     <button type="button" id="pmNewPaper">＋ 新增论文</button>
   </header>
   ${linked.map((x,i)=>{
     const st=STAGE_MAP[x.stage];
     return `<button type="button" class="paper-link" data-paper="${i}">
       <svg class="paper-doc" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h4"/></svg>
       <span class="paper-copy"><span class="paper-name">${esc(x.title||'未命名论文')}</span><span class="paper-journal">${esc(x.journal||'未定刊')}</span></span>
       <span class="paper-stage" style="background:${st?.bg||'#eef2f6'};color:${st?.fg||'#4b6275'}">${esc(st?.label||'待确认')}</span>
       <svg class="paper-arrow" aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m7 4 6 6-6 6"/></svg>
     </button>`;
   }).join('')}
 </section>`;
 box.onclick=async e=>{
  const b=e.target.closest('button');if(!b)return;
  const x=linked[b.dataset.paper];
  if(x)return openRecord(x.id);
  if(await App.navigate('submissions'))newForProject(p.key);
 };
 }).catch(()=>{box.textContent='投稿记录读取失败'});
}
let pmList=[];
let selectedId=null;
let filterMode='all';
let searchKey='';
let detailTab='comments';
let reviewerFilter='all';
let onlyUndone=false;

async function loadData(includeProjects=true){
 const store=window.api.store;
 const [rows,entries,rounds,achievements]=await Promise.all([
  store.list('submissions'),
  includeProjects?window.ResearchRecords.list(store).catch(()=>[]):null,
  includeProjects?store.list('revisions').catch(()=>null):null,
  includeProjects?store.list('achievements').catch(()=>[]):null
 ]);
 items=rows;
 if(includeProjects){
  pmList=entries;
  projects=new Map(entries.map(p=>[p.key,p]));
  reviewBySubmission=rounds?collectReviews(rounds):null;
  earnedSubmissionIds=new Set((achievements||[]).filter(a=>a.submissionId&&!a.deletedAt).map(a=>a.submissionId));
 }
 items.sort((a,b)=>{
  const pa=(a.stage==='major_revision'||a.stage==='minor_revision')?0:(a.stage==='under_review'||a.stage==='submitted'?1:2);
  const pb=(b.stage==='major_revision'||b.stage==='minor_revision')?0:(b.stage==='under_review'||b.stage==='submitted'?1:2);
  if(pa!==pb)return pa-pb;
  return String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||''));
 });
 updateNavBadge();
}

function updateNavBadge(){
 if(!navBadge)return;
 const rev=items.filter(x=>x.stage==='major_revision'||x.stage==='minor_revision').length;
 const act=items.filter(x=>x.stage==='submitted'||x.stage==='under_review').length;
 if(rev>0)navBadge.textContent=`返修 ${rev}`;
 else if(act>0)navBadge.textContent=`在投 ${act}`;
 else if(items.length>0)navBadge.textContent=`${items.length} 篇`;
 else navBadge.textContent='PAPER';
}

function stageGroup(it){
 switch(it.stage){
  case 'submitted':case 'under_review':return 'active';
  case 'major_revision':case 'minor_revision':return 'revision';
  case 'accepted':return 'accepted';
  default:return 'other';
 }
}
function filterItems(){
 return items.filter(it=>{
  if(filterMode!=='all'&&stageGroup(it)!==filterMode)return false;
  return !searchKey||[it.title,it.journal,it.manuscriptId,projects.get(projectKey(it))?.name,
    ...it.targets||[],...rejectedJ(it)].join(' ').toLowerCase().includes(searchKey);
 });
}
function renderKpis(){
 const counts={all:items.length,active:0,revision:0,accepted:0,other:0};
 let next=null,total=0,done=0,linked=0;
 for(const it of items){
  const group=stageGroup(it);
  counts[group]++;
  if(group==='revision'&&fmtCountdown(it.deadline,it.stage)&&(!next||it.deadline<next.deadline))next=it;
  if(projects.has(projectKey(it)))linked++;
  for(const c of it.comments||[]){total++;if(c.done)done++}
 }
 q('#sbSub').textContent=items.length?`跟踪 ${items.length} 篇 · 已关联科研条目 ${linked} 篇${total?' · 投稿意见已完成 '+done+'/'+total+' 条':''}`:'从写作、选刊到返修，集中管理论文进度';
 q('#sbFilterSeg').querySelectorAll('[data-f]').forEach(b=>{
  const active=b.dataset.f===filterMode;
  b.classList.toggle('active',active);
  b.setAttribute('aria-pressed',String(active));
  b.querySelector('b').textContent=counts[b.dataset.f];
 });
 const btn=q('#sbNextDue');
 btn.hidden=!next;
 if(next){
  const due=fmtCountdown(next.deadline,next.stage);
  btn.textContent='返修 · '+due.text+' →';
  btn.title=next.title+' · '+next.deadline;
  btn.className=due.cls;
  btn.onclick=()=>open(next.id);
 }
}
function resetDetail(){
 reviewerFilter='all';onlyUndone=false;detailTab='comments';
 q('#sbDetail').scrollTop=0;
}
function renderList(){
 const list=filterItems();
 if(!list.some(x=>x.id===selectedId)){
  selectedId=list[0]?.id||null;
  resetDetail();
 }
 const el=q('#sbList');
 if(!list.length){
  el.innerHTML=items.length?'<div class="sb-empty">没有匹配的投稿记录<button type="button" class="sb-link" id="sbReset">清除筛选</button></div>':'<div class="sb-empty">尚无投稿记录</div>';
  return;
 }
 el.innerHTML=list.map(it=>{
  const st=STAGE_MAP[it.stage]||STAGES[0];
  const due=fmtCountdown(it.deadline,it.stage);
  const p=projects.get(projectKey(it));
  const r=reviewBySubmission?.get(it.id);
  const cs=it.comments||[];
  const done=r?r.done:cs.filter(c=>c.done).length,total=r?r.total:cs.length;
  const progress=r?`第 ${r.number} 轮${total?' · '+done+'/'+total:''}`:total?`意见 ${done}/${total}`:'';
  const rs=it.elsevierData?.ReviewSummary;
  const elsTag=rs?`<span class="sb-els-pill" title="Elsevier 审稿进度">审稿 ${esc(rs.ReviewsCompleted??'0')}/${esc(rs.ReviewInvitationsAccepted??'0')} (邀${esc(rs.ReviewInvitationsSent??'0')})</span>`:'';
  const selected=it.id===selectedId;
  return `<button type="button" class="sb-item${selected?' active':''}" data-id="${esc(it.id)}" aria-current="${selected}" title="${esc(it.title)}">
   <span class="sb-item-title">${esc(it.title)}</span>
   <span class="sb-meta">
    <span class="sb-badge" style="background:${st.bg};color:${st.fg}">${st.label}</span>
    <span class="sb-name">${esc(it.journal||'未定刊')}</span>
    ${due?`<span class="sb-due ${due.cls}">${due.text}</span>`:''}
   </span>
   ${p||progress||elsTag?`<span class="sb-meta sb-card-extra">
    ${p?`<span class="sb-name" title="科研条目 · ${esc(p.name)}">${esc(p.name)}</span>`:''}
    ${elsTag}${progress?`<span class="sb-progress-text">${progress}</span>`:''}
   </span>`:''}
   ${total?`<span class="sb-mini-prog"><i style="width:${100*done/total}%"></i></span>`:''}
  </button>`;
 }).join('');
}

function renderDetail(){
 const box=q('#sbDetail');
 const it=items.find(x=>x.id===selectedId);
 if(!it){
  box.innerHTML=items.length?'<div class="sb-empty">调整状态筛选或搜索词，即可查看其他论文。</div>':
   '<div class="sb-empty sb-start"><strong>开始追踪第一篇论文</strong><span>只需填写论文标题，投稿后可再补充期刊和稿号。</span><button id="sbStart" type="button" class="btn btn-primary">新增论文</button></div>';
  if(q('#sbStart'))q('#sbStart').onclick=()=>openEditDialog(null);
  return;
 }
 const st=STAGE_MAP[it.stage]||STAGES[0];
 const due=fmtCountdown(it.deadline,it.stage);
 const cs=it.comments||[];
 const doneCnt=cs.filter(c=>c.done).length;
 const reviewers=[...new Set(cs.map(c=>c.reviewer||'Reviewer #1'))];
 if(reviewerFilter!=='all'&&!reviewers.includes(reviewerFilter))reviewerFilter='all';

 const pipeHtml=PIPE_STEPS.map((label,idx)=>{
  let cls='sb-step';
  if(it.stage==='rejected')cls+=idx===0?' done':(idx===1?' rej':'');
  else if(idx<st.step)cls+=' done';
  else if(idx===st.step)cls+=' cur';
  return `<div class="${cls}">${label}</div>`;
 }).join('');

 let elsCardHtml='';
 if(it.elsevierUuid||it.elsevierWechatUrl){
  const isWx=!it.elsevierUuid&&!!it.elsevierWechatUrl;
  const ed=it.elsevierData||{};
  const rs=ed.ReviewSummary||{};
  const statusTxt=ed.StatusText||(ed.Status!==undefined?elsevierStatusText(ed.Status):'待首次同步');
  const revNo=ed.LatestRevisionNumber!==undefined?`轮次 R${ed.LatestRevisionNumber} · `:'';
  const updTxt=ed.UpdatedText||(ed.LastUpdated?fmtTsTime(ed.LastUpdated):'—');
  elsCardHtml=`<div class="sb-els-card">
   <div class="sb-els-top">
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
     <b style="font-size:13.5px;color:#17479e">${isWx?'Elsevier 微信版追踪':'Elsevier 实时追踪'}</b>
     <span class="sb-els-pill">${esc(statusTxt)}</span>
     <span style="font-size:12px;color:#547081">${revNo}官方更新：${esc(updTxt)}</span>
    </div>
    <div style="display:flex;gap:6px">
     <button class="btn" type="button" id="sbSyncOneBtn" style="padding:3px 10px;font-size:12px">${isWx?'↻ 打开验证并同步':'↻ 立即同步'}</button>
     <button class="btn" type="button" id="sbOpenElsBtn" style="padding:3px 10px;font-size:12px">追踪页 ↗</button>
    </div>
   </div>
   <div class="sb-els-grid">
    <div class="sb-els-stat"><span>发出评审邀请</span><b style="color:#2e66d4">${esc(rs.ReviewInvitationsSent??'—')}</b></div>
    <div class="sb-els-stat"><span>接受评审邀请</span><b style="color:#1b9e77">${esc(rs.ReviewInvitationsAccepted??'—')}</b></div>
    <div class="sb-els-stat"><span>评审完成</span><b style="color:#c45d10">${esc(rs.ReviewsCompleted??'—')}</b></div>
    <div class="sb-els-stat"><span>上次本地同步</span><b style="font-size:13px;line-height:22px;color:#4a6577">${it.elsevierSyncedAt?new Date(it.elsevierSyncedAt).toLocaleTimeString('zh-CN',{hour12:false}):'未同步'}</b></div>
   </div>
  </div>`;
 }

 let bodyHtml='';
 if(detailTab==='comments'){
  const shown=cs.filter(c=>{
   if(reviewerFilter!=='all'&&(c.reviewer||'Reviewer #1')!==reviewerFilter)return false;
   if(onlyUndone&&c.done)return false;
   return true;
  });
  const revBtns=['all',...reviewers].map(r=>`<button type="button" data-rf="${esc(r)}" class="${reviewerFilter===r?'active':''}">${r==='all'?'全部 ('+cs.length+')':esc(r)}</button>`).join('');
  bodyHtml=`
   <div class="sb-bar">
    <div class="sb-seg" id="sbRevSeg">${revBtns}</div>
    <label style="font-size:12.5px;color:#547081;display:inline-flex;align-items:center;gap:4px;cursor:pointer"><input type="checkbox" id="sbOnlyUndone" ${onlyUndone?'checked':''}> 仅看未完成</label>
    <div style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap">
     <button class="btn" type="button" id="sbAddOneC">＋ 单条意见</button>
     <button class="btn" type="button" id="sbBatchC">批量粘贴导入</button>
     <button class="btn" type="button" id="sbExportMd">导出 Rebuttal (.md)</button>
    </div>
   </div>
   <div id="sbQuickAdd" style="display:none;background:#f4f8fb;border:1px solid #d9e6ee;border-radius:10px;padding:11px;margin-bottom:10px">
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:7px">
     <input id="qcRev" value="${reviewerFilter!=='all'?esc(reviewerFilter):'Reviewer #1'}" placeholder="Reviewer #1 / Editor" style="width:140px;border:1px solid #cbd9df;border-radius:7px;padding:5px 8px;font:inherit;font-size:13px">
     <select id="qcSev" class="sb-select"><option value="major">Major</option><option value="minor">Minor</option><option value="editor">Editor</option></select>
     <input id="qcLoc" placeholder="涉及章节/图表（可选）" style="flex:1;min-width:140px;border:1px solid #cbd9df;border-radius:7px;padding:5px 8px;font:inherit;font-size:13px">
    </div>
    <textarea id="qcText" placeholder="输入审稿人意见原文…" style="width:100%;box-sizing:border-box;min-height:60px;border:1px solid #cbd9df;border-radius:7px;padding:7px 9px;font:inherit;font-size:13px"></textarea>
    <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:7px">
     <button class="btn" type="button" id="qcCancel">取消</button>
     <button class="btn btn-primary" type="button" id="qcSave">添加到 Checklist</button>
    </div>
   </div>
   <div class="sb-c-list" id="sbCList">
    ${shown.length?shown.map((c,i)=>{
     const sevColor=c.severity==='major'?'#fdeaea;color:#c23838':(c.severity==='editor'?'#eae8ff;color:#5243c2':'#e6f0ff;color:#2557c4');
     return `<div class="sb-c-card${c.done?' done':''}" data-cid="${esc(c.id)}" data-index="${cs.indexOf(c)}">
      <div class="sb-c-head">
       <input type="checkbox" class="sb-c-chk" ${c.done?'checked':''}>
       <b style="font-size:13px;color:#18374b">${esc(c.reviewer||'Reviewer #1')}</b>
       <span class="sb-badge" style="background:${sevColor}">${(c.severity||'major').toUpperCase()}</span>
       <span style="font-size:12px;color:#78909f">#${i+1}</span>
       <button type="button" class="sb-c-del" title="将这条审稿意见及回复移入回收站">删除</button>
      </div>
      <div class="sb-c-text">${esc(c.comment)}</div>
      <div class="sb-c-edit">
       <textarea class="sb-c-resp" placeholder="填写回复要点 / 补实验结论（失焦自动保存）…">${esc(c.response||'')}</textarea>
       <input class="sb-c-loc" value="${esc(c.location||'')}" placeholder="修改位置，如 Fig. 3 / Sec 2.1">
      </div>
     </div>`;
    }).join(''):'<div style="text-align:center;color:#78909f;padding:34px 10px;font-size:13px">暂无审稿意见，点击上方「＋ 单条意见」或「批量粘贴导入」即可建立逐条回复清单。</div>'}
   </div>`;
 }else if(detailTab==='timeline'){
  const hist=[...(it.history||[])].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
  bodyHtml=`
   <div class="sb-bar">
    <input type="date" id="tlDate" value="${todayStr()}" class="sb-select">
    <select id="tlStage" class="sb-select">${STAGES.map(s=>`<option value="${s.id}" ${s.id===it.stage?'selected':''}>${s.label}</option>`).join('')}</select>
    <input id="tlJournal" list="jNames" value="${esc(it.journal)}" placeholder="历史期刊名" style="width:180px;border:1px solid #cbd9df;border-radius:8px;padding:5px 8px;font:inherit;font-size:13px">
    <input id="tlNote" placeholder="事件备注，如：一审大修返回 / 转投新刊…" style="flex:1;min-width:160px;border:1px solid #cbd9df;border-radius:8px;padding:5px 8px;font:inherit;font-size:13px">
    <button class="btn btn-primary" type="button" id="tlAddBtn">补录历史（不改当前）</button>
   </div>
   <div class="sb-tl">
    ${hist.length?hist.map(h=>{
     const hs=STAGE_MAP[h.stage]||STAGES[0];
     return `<div class="sb-tl-item">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
       <b>${esc(h.date||'')}</b>
       <span class="sb-badge" style="background:${hs.bg};color:${hs.fg}">${hs.label}</span>
       ${h.journal?`<span style="font-size:13px;color:#274457">${esc(h.journal)}</span>`:''}
       <button type="button" class="sb-c-del sb-tl-del" title="将这条历史记录移入回收站" data-hid="${esc(h.id)}" data-index="${it.history.indexOf(h)}">删除</button>
      </div>
      ${h.note?`<div style="font-size:13px;color:#4a6577;margin-top:4px">${esc(h.note)}</div>`:''}
     </div>`;
    }).join(''):'<div style="color:#78909f;font-size:13px;padding:18px 0">暂无状态变更记录</div>'}
   </div>`;
 }else{
  bodyHtml=`
   <div style="display:flex;flex-direction:column;gap:12px;margin-top:10px">
    <div style="font-size:13px;color:#4a6577">
     <b>投稿系统链接：</b>${it.portalUrl?`<a href="javascript:void(0)" id="sbOpenUrl2" style="color:#2e66d4">${esc(it.portalUrl)}</a>`:'未填写'}
    </div>
    <div class="sb-field">
     <label>论文备注（失焦自动保存）</label>
     <textarea id="sbNotesLive" style="min-height:130px">${esc(it.notes||'')}</textarea>
    </div>
   </div>`;
 }

 box.innerHTML=`
  <div class="sb-detail-head">
   <div style="min-width:0;flex:1">
    <div class="sb-detail-title">${esc(it.title)}</div>
    <div class="sb-meta">
     <span class="sb-badge" style="background:${st.bg};color:${st.fg}">${st.label}</span>
     <span><b>${esc(it.journal)}</b></span>
     ${it.impactFactor?`<span>${esc(it.impactFactor)}</span>`:''}
     ${it.manuscriptId?`<span>稿号：<code>${esc(it.manuscriptId)}</code></span>`:''}
     ${it.submittedAt?`<span>投稿：${esc(it.submittedAt)}</span>`:''}
     ${it.deadline?`<span>截止：${esc(it.deadline)}</span>`:''}
     ${due?`<span class="sb-due ${due.cls}">${due.text}</span>`:''}
    </div>
   </div>
   <div class="sb-detail-actions">
    <select id="sbQuickStage" class="sb-select" title="快速变更当前状态">${STAGES.map(s=>`<option value="${s.id}" ${s.id===it.stage?'selected':''}>${s.label}</option>`).join('')}</select>
    ${it.portalUrl?`<button class="btn" type="button" id="sbOpenPortal">投稿系统 ↗</button>`:''}
    <button class="btn" type="button" id="sbEditBtn">编辑信息</button>
    ${earnedSubmissionIds.has(it.id)||it.stage==='accepted'?`<button type="button" class="btn" id="sbHonorBtn">${earnedSubmissionIds.has(it.id)?'查看成果':'记录成果'}</button>`:''}
    <button class="btn" type="button" id="sbDelBtn" style="color:#c23838">删除</button>
   </div>
  </div>
  <div class="sb-pipe">${pipeHtml}</div>
  ${folderLine(it)}
  ${planJ(it)}
  ${elsCardHtml}
  <div class="sb-seg" id="sbDetailTabs">
   <button type="button" data-dt="comments" class="${detailTab==='comments'?'active':''}">审稿意见 (${doneCnt}/${cs.length})</button>
   <button type="button" data-dt="timeline" class="${detailTab==='timeline'?'active':''}">投稿时间线 (${(it.history||[]).length})</button>
   <button type="button" data-dt="notes" class="${detailTab==='notes'?'active':''}">链接与备注</button>
  </div>
  ${bodyHtml}`;

 bindFolder(it);bindJ(it);bindDetailEvents(it);
 const honor=q('#sbHonorBtn');
 if(honor)honor.onclick=()=>HonorLinks.fromSubmission(it.id).catch(e=>App.toast(e.message,'error'));
}

// A click on Delete may first blur an edited reply or note. Let that write
// finish so the recycle bin receives the same content the user just saw.
const pendingWrites=new Map();
async function saveItem(it,patch){
 const pending=pendingWrites.get(it.id)||new Set();
 pendingWrites.set(it.id,pending);
 const write=window.api.store.update('submissions',it.id,patch);
 pending.add(write);
 try{
  const updated=await write;
  const idx=items.findIndex(x=>x.id===it.id);
  if(idx>=0&&updated)Object.assign(items[idx],updated);
  updateNavBadge();
  renderKpis();
  renderList();
 }finally{
  pending.delete(write);
  if(!pending.size)pendingWrites.delete(it.id);
 }
}

async function recycleSubmission(it,field,index){
 if(root.inert||it.id!==selectedId)return;
 const changed=id=>{
  const field=q(id);
  if(!field)return false;
  const original=field.tagName==='SELECT'?(field.querySelector('[selected]')||field.options[0])?.value:field.defaultValue;
  return original!==field.value;
 };
 const quick=q('#sbQuickAdd');
 const pending=(quick?.style.display==='block'&&['#qcText','#qcLoc','#qcRev','#qcSev'].some(changed))||
  ['#tlNote','#tlJournal','#tlStage','#tlDate','#jName'].some(changed);
 if(pending)return App.toast('还有未添加的内容。请先添加或清空，再执行删除。','error');
 const value=field?it[field]?.[index]:null;
 if(field&&value==null)return App.toast('找不到要删除的条目，请重新打开投稿。','error');
 const scope=field==='comments'?'审稿意见和回复（'+(value.reviewer||'审稿人')+'）\n'+String(value.comment||'').slice(0,100):
  field==='history'?'时间线记录 · '+[value.date,value.journal,STAGE_MAP[value.stage]?.label,value.note].filter(Boolean).join(' · ').slice(0,120):
  field==='targets'?'备选期刊「'+value+'」':'整篇投稿记录及其审稿意见、时间线和期刊计划';
 const message=field==='history'?'当前投稿状态保留。':field==='targets'?'当前投稿期刊保留。':
  field?'返修工作台中已导入的内容保留。':'关联返修保留，恢复投稿后可重新打开原投稿。';
 if(!confirm(`确认移入回收站？\n\n稿件：${it.title}\n删除范围：${scope}\n\n${message}可从投稿追踪的回收站恢复。`))return;
 root.inert=true;
 try{
  await Promise.all(pendingWrites.get(it.id)||[]);
  if(field){
   const latest=it[field]?.[index];
   if(field==='targets'?latest!==value:!latest||latest.id!==value.id)throw new Error('投稿内容已更新，请重新核对。');
   const result=await window.api.bin.move({domain:'submissions',kind:'item',record:it,field,index});
   if(!result?.ok||!result.record)throw new Error(result?.error||'未能移入回收站。');
   const pos=items.findIndex(x=>x.id===it.id);
   if(pos!==-1)items[pos]=result.record;
   if(field==='comments'&&reviewerFilter!=='all'&&!result.record.comments.some(c=>(c.reviewer||'Reviewer #1')===reviewerFilter))reviewerFilter='all';
  }else{
   const removed=await window.api.store.remove('submissions',it.id,{updatedAt:it.updatedAt});
   if(!removed)throw new Error('投稿已不存在，请刷新后查看。');
   items=items.filter(x=>x.id!==it.id);
   if(selectedId===it.id)selectedId=null;
   expandedPlans.delete(it.id);
  }
  updateNavBadge();renderKpis();renderList();renderDetail();
  App.toast('已移入回收站，可在投稿追踪中恢复。','ok');
 }catch(error){App.toast(error.message||'移入回收站失败，请稍后重试。','error');}
 finally{root.inert=false;}
}

function bindDetailEvents(it){
 const rev=q('#sbRevisionsBtn');
 if(rev)rev.onclick=async()=>{
   rev.disabled=true;
   try {
    await App.loadScript('js/revisions.js');
    const info=reviewBySubmission?.get(it.id);
    if(info&&window.Revisions.openRound)await window.Revisions.openRound(info.last.id,info.nextId);
    else await window.Revisions.open(it.id);
   }
   catch(error){App.toast(error.message,'error');}
   finally {rev.disabled=false;}
 };
 const qs=q('#sbQuickStage');
 if(qs)qs.onchange=async()=>{
  const nextStage=qs.value;if(!it.journal&&nextStage!=='drafting'){qs.value=it.stage;openEditDialog(it);q('#fStage').value=nextStage;q('#fJournal').focus();return}
  const hist=[...(it.history||[]),{id:uid(),date:todayStr(),stage:nextStage,journal:it.journal,note:`状态更新为「${STAGE_MAP[nextStage].label}」`}];
  await saveItem(it,{stage:nextStage,history:hist});
  renderDetail();
 };
 const openUrl=()=>{if(it.portalUrl)window.api.shell.openExternal(it.portalUrl);};
 const op=q('#sbOpenPortal');if(op)op.onclick=openUrl;
 const op2=q('#sbOpenUrl2');if(op2)op2.onclick=openUrl;

 const eb=q('#sbEditBtn');if(eb)eb.onclick=()=>openEditDialog(it);
 const s1=q('#sbSyncOneBtn');if(s1)s1.onclick=async()=>{
  s1.disabled=true;s1.textContent='同步中…';
  if(it.elsevierUuid)await syncElsevierOne(it,true);
  else if(it.elsevierWechatUrl)await syncWechatOne(it);
  renderDetail();
 };
 const oe=q('#sbOpenElsBtn');if(oe)oe.onclick=()=>{
  const u=it.elsevierUuid?`https://track.authorhub.elsevier.com/?uuid=${it.elsevierUuid}`:it.elsevierWechatUrl;
  if(u)window.api.shell.openExternal(u);
 };
 const db=q('#sbDelBtn');if(db)db.onclick=()=>recycleSubmission(it);
 q('#sbDetailTabs').onclick=e=>{
  const b=e.target.closest('button[data-dt]');
  if(!b)return;
  detailTab=b.dataset.dt;
  renderDetail();
 };

 if(detailTab==='comments'){
  const rseg=q('#sbRevSeg');
  if(rseg)rseg.onclick=e=>{
   const b=e.target.closest('button[data-rf]');
   if(!b)return;
   reviewerFilter=b.dataset.rf;
   renderDetail();
  };
  const ou=q('#sbOnlyUndone');
  if(ou)ou.onchange=()=>{onlyUndone=ou.checked;renderDetail();};

  const addBtn=q('#sbAddOneC'),qa=q('#sbQuickAdd');
  if(addBtn)addBtn.onclick=()=>{qa.style.display=qa.style.display==='none'?'block':'none';if(qa.style.display==='block')q('#qcText').focus();};
  const qcCancel=q('#qcCancel');if(qcCancel)qcCancel.onclick=()=>{qa.style.display='none';};
  const qcSave=q('#qcSave');if(qcSave)qcSave.onclick=async()=>{
   const text=q('#qcText').value.trim();
   if(!text)return;
   const next=[...(it.comments||[]),{
    id:uid(),
    reviewer:q('#qcRev').value.trim()||'Reviewer #1',
    severity:q('#qcSev').value,
    comment:text,
    response:'',
    location:q('#qcLoc').value.trim(),
    done:false
   }];
   await saveItem(it,{comments:next});
   renderDetail();
  };

  const batchBtn=q('#sbBatchC');
  if(batchBtn)batchBtn.onclick=()=>{
   q('#bText').value='';
   batchDlg.showModal();
  };

  const expBtn=q('#sbExportMd');
  if(expBtn)expBtn.onclick=()=>exportRebuttalMd(it);

  const clist=q('#sbCList');
  if(clist){
   clist.onchange=async e=>{
    const card=e.target.closest('.sb-c-card');
    if(!card)return;
    const index=Number(card.dataset.index);
    const next=(it.comments||[]).map((c,i)=>{
     if(i!==index)return c;
     if(e.target.classList.contains('sb-c-chk'))return {...c,done:e.target.checked};
     if(e.target.classList.contains('sb-c-resp'))return {...c,response:e.target.value};
     if(e.target.classList.contains('sb-c-loc'))return {...c,location:e.target.value};
     return c;
    });
    await saveItem(it,{comments:next});
    if(e.target.classList.contains('sb-c-chk'))renderDetail();
   };
   clist.onclick=async e=>{
    if(!e.target.classList.contains('sb-c-del'))return;
    const card=e.target.closest('.sb-c-card');
    if(!card)return;
    return recycleSubmission(it,'comments',Number(card.dataset.index));
   };
  }
 }else if(detailTab==='timeline'){
  const addTl=q('#tlAddBtn');
  if(addTl)addTl.onclick=async()=>{
   const stage=q('#tlStage').value;
   const journal=q('#tlJournal').value.trim()||it.journal;
   const note=q('#tlNote').value.trim();
   const date=q('#tlDate').value||todayStr();
   const hist=[...(it.history||[]),{id:uid(),date,stage,journal,note}];
   if(!journal&&stage!=="drafting")return alert("请填写期刊名");await saveItem(it,{history:hist});
   renderDetail();
  };
  root.querySelectorAll('.sb-tl-del').forEach(b=>{
   b.onclick=()=>recycleSubmission(it,'history',Number(b.dataset.index));
  });
 }else{
  const nl=q('#sbNotesLive');
  if(nl)nl.onchange=()=>saveItem(it,{notes:nl.value});
 }
}

function exportRebuttalMd(it){
 const cs=it.comments||[];
 const byRev=new Map();
 for(const c of cs){
  const r=c.reviewer||'Reviewer #1';
  if(!byRev.has(r))byRev.set(r,[]);
  byRev.get(r).push(c);
 }
 let md=`# Point-by-Point Response\n\n`;
 md+=`- **Manuscript**: ${it.title}\n`;
 md+=`- **Journal**: ${it.journal}${it.manuscriptId?` (${it.manuscriptId})`:''}\n`;
 md+=`- **Date**: ${todayStr()}\n\n---\n\n`;
 for(const [rev,list] of byRev.entries()){
  md+=`## ${rev}\n\n`;
  list.forEach((c,i)=>{
   md+=`### Comment ${i+1} (${(c.severity||'major').toUpperCase()})\n\n`;
   md+=`> ${c.comment.replace(/\n/g,'\n> ')}\n\n`;
   md+=`**Response:** ${c.response||'*(Pending)*'}\n\n`;
   if(c.location)md+=`**Revised location:** ${c.location}\n\n`;
   md+=`---\n\n`;
  });
 }
 const blob=new Blob(['\uFEFF'+md],{type:'text/markdown;charset=utf-8'});
 const a=document.createElement('a');
 a.href=URL.createObjectURL(blob);
 a.download=`Rebuttal-${(it.manuscriptId||it.journal||'manuscript').replace(/[^\w\u4e00-\u9fa5-]+/g,'_')}.md`;
 a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

let pendingElsData=null;
function openEditDialog(it,initialLink=''){
 pendingElsData=it?(it.elsevierData||null):null;
 const id=it?linkedId(it):initialLink;
 q('#fPmLink').innerHTML=entryOptions(id);
 q('#sbDlgTitle').textContent=it?'编辑投稿信息':'新增论文记录';
 q('#sbEditId').value=it?it.id:'';
 q('#fElsUuid').value=it?(it.elsevierUuid?`https://track.authorhub.elsevier.com/?uuid=${it.elsevierUuid}`:(it.elsevierWechatUrl||'')):'';
 q('#fElsHint').textContent='';
 q('#fTitle').value=it?it.title:'';
 q('#fJournal').value=it?.journal||'';
 q('#fStage').value=it?it.stage:'drafting';
 q('#fMsId').value=it?(it.manuscriptId||''):'';
 q('#fIf').value=it?(it.impactFactor||''):'';
 q('#fSubDate').value=it?(it.submittedAt||''):'';
 q('#fDeadline').value=it?(it.deadline||''):'';
 q('#fUrl').value=it?(it.portalUrl||''):'';
 q('#fPmLink').value=id;
 q('#fNotes').value=it?(it.notes||''):'';
 q('#fJournal').resetPicker();dlg.showModal();dlg.scrollTop=0;
}

q('#fElsFetchBtn').onclick=async()=>{
 const raw=q('#fElsUuid').value.trim();
 const hint=q('#fElsHint');
 if(!window.elsevierTracker){hint.textContent='请先重启工作台以启用 Elsevier 追踪接口';return;}
 if(!raw){hint.textContent='请先粘贴 Elsevier 微信追踪链接或国际版 UUID 链接';return;}
 const wxUrl=extractWechatUrl(raw);
 if(wxUrl){
  if(typeof window.elsevierTracker.openWechat!=='function'){hint.textContent='请重启工作台以启用微信追踪页同步';return;}
  hint.textContent='正在打开 Elsevier 微信追踪页，完成人机验证后将自动回填…';
  const res=await window.elsevierTracker.openWechat(wxUrl);
  if(!res||!res.ok){hint.textContent=(res&&res.error)||'未能读取页面';return;}
  const d=res.data;
  pendingElsData={
   StatusText:d.status,
   UpdatedText:d.updated,
   ReviewSummary:{
    ReviewsCompleted:d.completed||'—',
    ReviewInvitationsAccepted:d.accepted||'—',
    ReviewInvitationsSent:d.invited||'—'
   }
  };
  if(d.title&&!q('#fTitle').value.trim())q('#fTitle').value=d.title;
  if(d.journal&&!q('#fJournal').value.trim())q('#fJournal').value=d.journal;
  if(d.manuscriptId&&!q('#fMsId').value.trim())q('#fMsId').value=d.manuscriptId;
  const subDate=parseCnDate(d.submitted);
  if(subDate)q('#fSubDate').value=subDate;
  if(d.status)q('#fStage').value=mapWechatStatusToStage(d.status,q('#fStage').value);
  if(!q('#fUrl').value.trim())q('#fUrl').value=wxUrl;
  hint.textContent=`已读取：${d.status} · 邀请 ${d.invited||'—'} / 接受 ${d.accepted||'—'} / 完成 ${d.completed||'—'}`;
  return;
 }
 hint.textContent='正在向 Elsevier 查询最新状态…';
 const res=await window.elsevierTracker.fetch(raw);
 if(!res||!res.ok){hint.textContent=(res&&res.error)||'读取失败';return;}
 const d=res.data;
 pendingElsData=d;
 if(d.ManuscriptTitle&&!q('#fTitle').value.trim())q('#fTitle').value=d.ManuscriptTitle;
 if(d.JournalName&&!q('#fJournal').value.trim())q('#fJournal').value=d.JournalName;
 if(d.PubdNumber&&!q('#fMsId').value.trim())q('#fMsId').value=d.PubdNumber;
 if(d.SubmissionDate)q('#fSubDate').value=fmtTsDate(d.SubmissionDate);
 if(d.Status!==undefined)q('#fStage').value=mapElsevierToStage(d.Status,q('#fStage').value);
 if(!q('#fUrl').value.trim())q('#fUrl').value=`https://track.authorhub.elsevier.com/?uuid=${res.uuid}`;
 const rs=d.ReviewSummary||{};
 hint.textContent=`已读取：${elsevierStatusText(d.Status)} · 邀请 ${rs.ReviewInvitationsSent??'0'} / 接受 ${rs.ReviewInvitationsAccepted??'0'} / 完成 ${rs.ReviewsCompleted??'0'}`;
};

async function syncWechatOne(it){
 if(!it||!it.elsevierWechatUrl||!window.elsevierTracker?.openWechat)return false;
 const res=await window.elsevierTracker.openWechat(it.elsevierWechatUrl);
 if(!res||!res.ok){
  if(window.App?.toast)App.toast((res&&res.error)||'未能同步微信追踪页','error');
  return false;
 }
 const d=res.data;
 const oldD=it.elsevierData||{};
 const oldRs=oldD.ReviewSummary||{};
 const newData={
  StatusText:d.status,
  UpdatedText:d.updated,
  ReviewSummary:{
   ReviewsCompleted:d.completed||'—',
   ReviewInvitationsAccepted:d.accepted||'—',
   ReviewInvitationsSent:d.invited||'—'
  }
 };
 const changed=(oldD.StatusText!==d.status)
  ||(oldD.UpdatedText!==d.updated)
  ||(String(oldRs.ReviewsCompleted??'')!==String(d.completed||''))
  ||(String(oldRs.ReviewInvitationsAccepted??'')!==String(d.accepted||''))
  ||(String(oldRs.ReviewInvitationsSent??'')!==String(d.invited||''));
 const nextStage=mapWechatStatusToStage(d.status,it.stage);
 const patch={
  elsevierData:newData,
  elsevierSyncedAt:new Date().toISOString(),
  stage:nextStage
 };
 if(d.manuscriptId&&!it.manuscriptId)patch.manuscriptId=d.manuscriptId;
 if(changed){
  const summary=`Elsevier 微信追踪更新：${d.status}（${d.updated||todayStr()}）· 邀请 ${d.invited||'—'} / 接受 ${d.accepted||'—'} / 完成 ${d.completed||'—'}`;
  patch.history=[...(it.history||[]),{id:uid(),date:todayStr(),stage:nextStage,journal:it.journal,note:summary}];
  if(window.App?.toast)App.toast(`「${it.journal}」${summary}`,'ok',6000);
 }else if(window.App?.toast){
  App.toast(`「${it.journal}」已是最新：${d.status}（完成 ${d.completed||'—'} / 接受 ${d.accepted||'—'}）`,'ok');
 }
 await saveItem(it,patch);
 return changed;
}

async function syncElsevierOne(it,interactive){
 if(!it||!it.elsevierUuid||!window.elsevierTracker)return false;
 const res=await window.elsevierTracker.fetch(it.elsevierUuid);
 if(!res||!res.ok){
  if(interactive&&window.App?.toast)App.toast((res&&res.error)||'Elsevier 同步失败','error');
  return false;
 }
 const d=res.data;
 const oldD=it.elsevierData||{};
 const oldRs=oldD.ReviewSummary||{};
 const newRs=d.ReviewSummary||{};
 const changed=(oldD.Status!==d.Status)
  ||(oldD.LatestRevisionNumber!==d.LatestRevisionNumber)
  ||(String(oldRs.ReviewsCompleted??'')!==String(newRs.ReviewsCompleted??''))
  ||(String(oldRs.ReviewInvitationsAccepted??'')!==String(newRs.ReviewInvitationsAccepted??''))
  ||(String(oldRs.ReviewInvitationsSent??'')!==String(newRs.ReviewInvitationsSent??''));

 const nextStage=d.Status!==undefined?mapElsevierToStage(d.Status,it.stage):it.stage;
 const patch={
  elsevierData:d,
  elsevierSyncedAt:new Date().toISOString(),
  stage:nextStage
 };
 if(d.PubdNumber&&!it.manuscriptId)patch.manuscriptId=d.PubdNumber;
 if(changed){
  const summary=`Elsevier 自动更新：${elsevierStatusText(d.Status)}（R${d.LatestRevisionNumber??0}）· 邀请 ${newRs.ReviewInvitationsSent??'0'} / 接受 ${newRs.ReviewInvitationsAccepted??'0'} / 完成 ${newRs.ReviewsCompleted??'0'}`;
  patch.history=[...(it.history||[]),{id:uid(),date:todayStr(),stage:nextStage,journal:it.journal,note:summary}];
  if(window.App?.toast)App.toast(`「${it.journal}」${summary}`,'ok',6000);
 }else if(interactive&&window.App?.toast){
  App.toast(`「${it.journal}」已是最新：${elsevierStatusText(d.Status)}（完成 ${newRs.ReviewsCompleted??0} / 接受 ${newRs.ReviewInvitationsAccepted??0}）`,'ok');
 }
 await saveItem(it,patch);
 return changed;
}

async function syncElsevierAll(interactive){
 const tracked=items.filter(x=>x.elsevierUuid&&!['accepted','rejected'].includes(x.stage));
 if(!tracked.length){
  if(interactive&&window.App?.toast)App.toast('还没有绑定 Elsevier 追踪链接的论文，可在新建或编辑论文时填入','info');
  return;
 }
 let updated=0;
 for(const it of tracked){
  if(await syncElsevierOne(it,false))updated++;
 }
 if(interactive&&window.App?.toast){
  App.toast(`已同步 ${tracked.length} 篇 Elsevier 论文${updated?`，发现 ${updated} 篇状态更新`:'，暂无新变动'}`,'ok');
 }
 if(root.classList.contains('active')&&!root.querySelector('input:focus,textarea:focus,select:focus,[contenteditable=true]:focus,dialog[open]'))renderDetail();
}

q('#sbSyncAllBtn').onclick=async()=>{
 const b=q('#sbSyncAllBtn');
 b.disabled=true;b.textContent='同步中…';
 try{await syncElsevierAll(true);}finally{b.disabled=false;b.textContent='↻ 同步 Elsevier';}
};

q('#sbNewBtn').onclick=()=>openEditDialog(null);
q('#sbBinBtn').onclick=()=>window.RecycleBin.open('submissions');
q('#sbDlgCancel').onclick=()=>dlg.close();
q('#fJournal').onchange=()=>{const r=lookup(q('#fJournal').value);q('#fIf').value=r?'IF '+r[3]+' · '+r[2]:''};
q('#sbForm').onsubmit=async e=>{
 e.preventDefault();
 const editId=q('#sbEditId').value;
 const elsUuid=extractUuid(q('#fElsUuid').value);
 const elsWxUrl=extractWechatUrl(q('#fElsUuid').value);
 const payload={
  title:q('#fTitle').value.trim(),
  journal:q('#fJournal').value.trim(),
  stage:q('#fStage').value,
  manuscriptId:q('#fMsId').value.trim(),
  impactFactor:q('#fIf').value.trim(),
  submittedAt:q('#fSubDate').value,
  deadline:q('#fDeadline').value,
  portalUrl:q('#fUrl').value.trim()||(elsUuid?`https://track.authorhub.elsevier.com/?uuid=${elsUuid}`:(elsWxUrl||'')),
  ...linkPatch(items.find(x=>x.id===editId),q('#fPmLink').value),
  notes:q('#fNotes').value.trim(),
  elsevierUuid:elsUuid,
  elsevierWechatUrl:elsWxUrl,
  ...(pendingElsData?{elsevierData:pendingElsData,elsevierSyncedAt:new Date().toISOString()}:{})
 };
 if(!payload.title){q('#fTitle').focus();return alert('请填写论文标题')}
 if(!payload.journal&&payload.stage!=='drafting'){q('#fJournal').focus();return alert('请填写目标期刊')}
 const submit=q('#sbForm [type=submit]');
 if(submit.disabled)return;
 submit.disabled=true;
 try{
 if(editId){
  const cur=items.find(x=>x.id===editId);
  const patch={...payload};
  patch.targets=(cur.targets||[]).filter(n=>keyJ(n)!==keyJ(payload.journal));if(cur&&(cur.stage!==payload.stage||cur.journal!==payload.journal)){
   patch.history=[...(cur.history||[]),{id:uid(),date:todayStr(),stage:payload.stage,journal:payload.journal,note:`状态更新为「${STAGE_MAP[payload.stage].label}」`}];
  }
  await saveItem(cur,patch);
 }else{
  const created=await window.api.store.create('submissions',{
   ...payload,
   history:[{id:uid(),date:payload.submittedAt||todayStr(),stage:payload.stage,journal:payload.journal,note:'创建投稿记录'}],
   comments:[]
  });
  items.unshift(created);
  resetFilters();
  resetDetail();
  selectedId=created.id;
 }
 dlg.close();
 updateNavBadge();renderKpis();renderList();renderDetail();
 if(!editId)reveal();
 }catch(err){alert(err.message||'保存投稿记录失败，请重试')}finally{submit.disabled=false}
};

q('#sbBatchCancel').onclick=()=>batchDlg.close();
q('#sbBatchOk').onclick=async()=>{
 const it=items.find(x=>x.id===selectedId);
 if(!it){batchDlg.close();return;}
 const raw=q('#bText').value.trim();
 if(!raw){batchDlg.close();return;}
 const rev=q('#bReviewer').value.trim()||'Reviewer #1';
 const sev=q('#bSev').value;
 // Split by numbered items (e.g. "1.", "2)", "Comment 1:") or blank lines
 let parts=raw.split(/\n(?=\s*(?:\d+[\.\)）、]|Comment\s*\d+|Q\d+[\.\:：]|Major\s*\d+|Minor\s*\d+))/i).map(s=>s.trim()).filter(Boolean);
 if(parts.length<=1)parts=raw.split(/\n\s*\n+/).map(s=>s.trim()).filter(Boolean);
 const added=parts.map(text=>({
  id:uid(),reviewer:rev,severity:sev,comment:text,response:'',location:'',done:false
 }));
 await saveItem(it,{comments:[...(it.comments||[]),...added]});
 batchDlg.close();
 renderDetail();
};

function resetFilters(){
 filterMode='all';searchKey='';q('#sbSearch').value='';
}
function reveal(){
 const card=q('#sbList .active'),list=q('#sbList');
 if(!card)return;
 const item=card.getBoundingClientRect(),bounds=list.getBoundingClientRect();
 if(item.top<bounds.top)list.scrollTop+=item.top-bounds.top;
 else if(item.bottom>bounds.bottom)list.scrollTop+=item.bottom-bounds.bottom;
 const main=root.closest('main');
 if(main&&q('#sbDetail').getBoundingClientRect().top<main.getBoundingClientRect().top)main.scrollTop=0;
}
function currentContext(){
 const it=items.find(x=>x.id===selectedId);
 return it?{id:it.id,title:it.title,projectKey:projectKey(it)}:null;
}
function newForProject(key=''){
 if(!key){openEditDialog(null);return true}
 const p=projects.get(key);
 if(!p){App.toast('科研条目暂不可用，请重新打开条目。','error');return false}
 openEditDialog(null,entryId(p));
 return true;
}
function open(id){
 if(!items.some(it=>it.id===id)){App.toast('这篇投稿已不存在。','info');return false}
 resetFilters();resetDetail();selectedId=id;
 renderKpis();renderList();renderDetail();reveal();
 return true;
}
async function openRecord(id){
 if(!await App.navigate('submissions'))return false;
 return open(id);
}
q('#sbFilterSeg').onclick=e=>{
 const b=e.target.closest('button[data-f]');
 if(!b)return;
 filterMode=b.dataset.f;
 renderKpis();renderList();renderDetail();reveal();
};
q('#sbSearch').oninput=e=>{
 searchKey=e.target.value.trim().toLowerCase();
 renderList();renderDetail();reveal();
};
q('#sbList').onclick=e=>{
 if(e.target.closest('#sbReset')){
  resetFilters();renderKpis();renderList();renderDetail();q('#sbSearch').focus();return;
 }
 const card=e.target.closest('.sb-item[data-id]');
 if(!card||selectedId===card.dataset.id)return;
 selectedId=card.dataset.id;
 resetDetail();
 renderList();renderDetail();reveal();
 if(e.detail===0)q('#sbList .active')?.focus({preventScroll:true});
};
async function render(){
 await loadData();
 renderKpis();renderList();renderDetail();reveal();
}
window.Submissions={render,showPapers,openRecord,open,newForProject,currentContext,
 journalZone:name=>lookup(name)?.[2]||'',
 journalChoices:()=>library.map(row=>({name:row[1],zone:row[2],topics:row[7].topics.join(' · '),impact:row[3]}))
};
// Update sidebar badge on startup & auto-poll Elsevier every 30 min
loadData(false).then(()=>syncElsevierAll(false)).catch(error=>console.warn('投稿追踪暂不可用',error.message));
setInterval(()=>syncElsevierAll(false).catch(error=>console.warn('投稿同步稍后重试',error.message)),30*60*1000);
})();
