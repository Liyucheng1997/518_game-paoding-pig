// 结构图谱：名称、归类、说明。mesh 列表用模型部件 id
const T = (n, a = 1) => Array.from({ length: n }, (_, i) => i + a);
export const GROUPS = [
  { id: 'flesh', name: '肉', full: '分割肉' }, { id: 'organ', name: '脏', full: '脏腑' },
  { id: 'bone', name: '骨', full: '骨骼' }, { id: 'vessel', name: '脉', full: '脉络与膜' },
];
export const STRUCT = [
  // ---- 肉
  ['head', '猪头', 'flesh', ['head'], '自寰枕关节处卸下，连着耳、脸、拱嘴与槽头前缘。皮厚胶重，颊肉是咀嚼肌，久炖而不柴。', '卤、扒、做头肉冻'],
  ['neck', '颈肉', 'flesh', ['neck'], '又称槽头、血脖，宰杀放血的刀口就在这里。肥瘦混杂，多淋巴与筋膜，须仔细修净。', '修净后剁馅'],
  ['mei', '梅花肉', 'flesh', ['mei'], '肩胛内上方的颈背肌群，肌束之间匀匀夹着脂肪，切面如梅花点点，因此得名。', '叉烧、煎排、涮片'],
  ['arm', '前腿肉', 'flesh', ['arm'], '连着肩胛与肱骨的夹心肉。前肢与躯干之间没有关节，只靠肌肉相连，找准肉缝一刀可揭。', '炒肉丝、灌肠、包子馅'],
  ['brisket', '前排', 'flesh', ['brisket'], '第一至第五肋一段，肋骨短粗，紧邻胸骨，肉嵌在骨间，软骨也多。', '炖汤、粉蒸、糖醋'],
  ['fshank', '前肘', 'flesh', ['fshank'], '肘关节到腕关节一段，多条伸屈肌腱穿行其中，皮厚筋多，瘦肉成束。', '酱肘子、水晶肘花'],
  ['ffoot', '前蹄', 'flesh', ['ffoot'], '俗称猪手。腕关节以下几乎没有肌肉，全是皮、腱与骨，胶原极丰。', '红焖、黄豆炖猪手'],
  ['loin', '通脊大排', 'flesh', ['loin'], '脊柱两侧的背最长肌连同椎骨与肋骨上段，横切面是一枚完整的“眼肉”，外裹一层脊膘。', '炸猪排、红烧大排'],
  ['ribs', '肋排', 'flesh', ['ribs'], '胸腔侧壁的肋骨片，第六肋以后肋骨修长平直。内面覆着一层光亮的胸膜。', '蒜香排骨、烤肋排'],
  ['belly', '五花肉', 'flesh', ['belly'], '腹壁肌肉层与脂肪层交替叠压，一皮、两肥、三瘦，层次由腹外斜肌、腹内斜肌与腹横肌构成。', '红烧肉、扣肉、回锅'],
  ['nai', '奶脯', 'flesh', ['nai'], '腹底沿乳腺一带的软膘，肌肉极薄，肉质松泡，俗称泡泡肉。', '炼油、灌肠添膘'],
  ['rump', '臀尖', 'flesh', ['rump'], '骨盆上方的臀中肌一带，位于猪臀最高处，纯瘦而嫩，几乎没有筋。', '代里脊滑炒、白切'],
  ['ham', '后腿肉', 'flesh', ['ham'], '包着股骨的大块腿肉，由股二头肌、半膜肌、半腱肌与股四头肌组成，火腿即取此处。', '制火腿、切肉丝、回锅肉'],
  ['hshank', '后肘', 'flesh', ['hshank'], '膝关节到跗关节一段，腓肠肌与跟腱在此汇合，瘦肉比前肘更紧实。', '东坡肘子、德式烤肘'],
  ['hfoot', '后蹄', 'flesh', ['hfoot'], '跗关节以下。比前蹄细长，跟骨突出，筋腱更粗，皮下只有薄薄一层脂。', '白云猪手、炖汤'],
  ['tail', '猪尾', 'flesh', ['tail'], '又称节节香。一节节尾椎外裹皮与少量环形肌，越往尖越细。', '卤制、红焖'],
  ['tenderloin', '里脊', 'flesh', ['tenderloin'], '腰大肌，藏在腰椎腹侧，终生几乎不负重，是全身最嫩的一条肉，两侧各一。', '糖醋里脊、滑溜里脊'],
  // ---- 脏
  ['heart', '心', 'organ', ['heart'], '四腔的厚壁肌囊，心尖偏左，冠状沟里嵌着黄白的脂肪与冠状动脉。', '爆炒心片'],
  ['lung', '肺', 'organ', ['lungL', 'lungR'], '左右两肺，叶间裂分明，右肺比左肺多一叶副叶。表面可见细小的多边形肺小叶。', '杏仁白肺汤'],
  ['trachea', '气管与喉', 'organ', ['trachea'], '三十多个 C 形软骨环撑开的气道，前接喉，后分左右主支气管入肺。', '软骨涮食'],
  ['diaphragm', '膈肌', 'organ', ['diaphragm'], '分隔胸腹的穹顶状肌膜，中央是银白的中心腱，四周肌纤维呈放射状。', '护心肉，宜爆炒'],
  ['liver', '肝', 'organ', ['liver'], '紧贴膈后，分左外、左内、右内、右外四叶。猪肝小叶间结缔组织发达，表面有清晰的网纹。', '熘肝尖、猪肝粥'],
  ['gall', '胆囊', 'organ', ['gall'], '嵌在肝右内叶的胆囊窝里。取肝时先提胆，破则满盘皆苦。', '弃去，不可弄破'],
  ['stomach', '胃', 'organ', ['stomach'], '即猪肚。单室混合型胃，贲门旁有一个盲囊状的胃憩室，为猪所特有。', '胡椒猪肚鸡、爆肚头'],
  ['spleen', '脾', 'organ', ['spleen'], '又称沙肝、连贴。长带状，暗紫红色，以胃脾韧带挂在胃大弯左侧。', '炖汤'],
  ['pancreas', '胰', 'organ', ['pancreas'], '分叶状的腺体，横卧在胃后，旧时用来制“猪胰子”皂。', '旧法制皂'],
  ['kidney', '肾', 'organ', ['kidneyL', 'kidneyR'], '即腰子，形扁而长，似蚕豆，位于腰椎下方两侧，内侧凹陷处为肾门，输尿管由此发出。', '爆炒腰花'],
  ['intestine', '小肠', 'organ', ['intestine'], '成年猪小肠长达十五至二十米，在右下腹盘成密密的肠圈，肠壁薄而有血管网。', '灌肠的肠衣'],
  ['colon', '大肠', 'organ', ['colon'], '猪的结肠盘成一座圆锥，向心旋入，再由内圈离心旋出，这种旋襻是猪的标志。末端为直肠。', '九转大肠'],
  ['bladder', '膀胱', 'organ', ['bladder'], '即小肚，薄壁的肌囊，位于骨盆入口前方，旧时孩童吹气当球踢。', '灌制小肚'],
  ['leaflard', '板油', 'organ', ['leaflard'], '腹腔内壁肾周一带成片的脂肪，质地洁白细密，是出油率最高的一块膘。', '炼猪油'],
  ['tongue', '舌', 'organ', ['tongue'], '商人讳“蚀”而称口条、猪利。肌纤维纵横交织，舌面布满乳头。', '卤口条'],
  ['brain', '脑', 'organ', ['brain'], '左右大脑半球与小脑，重约百余克，沟回弯曲，外裹软膜血管。', '烤脑花'],
  ['eyes', '眼', 'organ', ['eyes'], '眼球直径约两厘米半，由视神经连向脑，外有脂肪垫护。', '—'],
  // ---- 骨
  ['skull', '头骨', 'bone', ['skull'], '枕嵴高耸，面部狭长，颧弓外张。家猪比野猪吻短、额陡，是驯化留下的痕迹。', '熬汤'],
  ['mandible', '下颌骨', 'bone', ['mandible'], '左右下颌在前端愈合，犬齿终生生长。公猪獠牙尤长。', '牙叉骨，宜酱'],
  ['cerv', '颈椎', 'bone', T(7).map((i) => 'C' + i), '七枚。猪的颈椎短而扁，几乎不能大幅转头，寰椎与枕骨相接处正是卸头的刀口。', '脖骨煲汤'],
  ['thor', '胸椎', 'bone', T(14).map((i) => 'T' + i), '多为十四至十五枚，前段棘突高而后倾，撑起鬐甲。每节两侧承接一对肋骨。', '龙骨煲汤'],
  ['lumb', '腰椎', 'bone', T(6).map((i) => 'L' + i), '六至七枚，横突宽扁如翼，里脊正贴在它的腹侧。', '龙骨煲汤'],
  ['sacrum', '荐骨与尾椎', 'bone', ['sacrum', 'caudal'], '四枚荐椎愈合成荐骨，与髂骨相连，向后延续为二十余节尾椎。', '尾骨炖汤'],
  ['rib', '肋骨', 'bone', T(14).map((i) => 'rib' + i), '十四对上下，前七对为真肋，直接连到胸骨；其后为假肋，借肋弓相连。', '排骨'],
  ['cartilage', '肋软骨', 'bone', ['cartilage'], '肋骨下端的透明软骨，半透而脆，后几条连成肋弓。', '脆骨'],
  ['sternum', '胸骨', 'bone', ['sternum'], '六节胸骨片连成一条，末端是扁平的剑状软骨。', '胸口捞'],
  ['scapula', '肩胛骨', 'bone', ['scapula'], '三角形薄骨板，外侧立着一道肩胛冈。与躯干之间没有骨性连接。', '扇子骨'],
  ['humerus', '肱骨', 'bone', ['humerus'], '粗短有力，上接肩胛，下成肘关节，外侧有明显的螺旋沟。', '棒骨'],
  ['radius', '桡骨与尺骨', 'bone', ['radius'], '两骨并行，尺骨后上方的肘突就是“胳膊肘”。', '棒骨'],
  ['manus', '腕掌指骨', 'bone', ['carpus', 'manus'], '八枚腕骨排成两列；四趾，第三、四趾着地承重，第二、五趾为悬蹄。', '—'],
  ['pelvis', '髋骨', 'bone', ['pelvis'], '髂骨、坐骨、耻骨三骨在髋臼汇合，左右在骨盆底相接。', '叉骨'],
  ['femur', '股骨', 'bone', ['femur', 'patella'], '全身最粗的长骨，球形股骨头嵌在髋臼里。前下方浮着一枚髌骨。', '筒骨，取髓'],
  ['tibia', '胫骨与腓骨', 'bone', ['tibia'], '胫骨承重，腓骨细长在外侧。猪的腓骨完整，牛羊的已退化。', '筒骨'],
  ['pes', '跗跖趾骨', 'bone', ['tarsus', 'pes'], '七枚跗骨，跟骨向后上方突出，跟腱正附着于此；以下为跖骨与趾骨。', '—'],
  // ---- 脉
  ['artery', '动脉', 'vessel', ['artery'], '自心出为主动脉弓，沿脊柱腹侧直行，分支到头、四肢与脏腑，沿途发出肋间动脉。', ''],
  ['vein', '静脉', 'vessel', ['vein'], '前后腔静脉把全身血液收回右心房，门静脉则汇集胃肠之血入肝。', ''],
  ['cord', '脊髓', 'vessel', ['cord'], '藏在椎管之中，自延髓下行，至腰荐处变细成马尾。', '骨髓，宜涮'],
  ['esophagus', '食管', 'vessel', ['esophagus'], '气管背侧的肌性管道，穿过膈的食管裂孔入胃。', '黄喉旁支'],
  ['omentum', '网油', 'vessel', ['omentum'], '大网膜，罩在胃肠前面的一层花边状脂肪，薄如蝉翼。', '裹肉卷、网油蒸鱼'],
].map(([id, name, group, mesh, desc, use]) => ({ id, name, group, mesh, desc, use }));
export const structOf = (() => { const m = new Map(); for (const s of STRUCT) for (const k of s.mesh) m.set(k, s); return (id) => m.get(id.split('@')[0]); })();
export const FLESH = ['head', 'neck', 'mei', 'arm', 'brisket', 'fshank', 'ffoot', 'loin', 'ribs', 'belly', 'nai', 'rump', 'ham', 'hshank', 'hfoot', 'tail'];

const K = { lungL: 'lung', lungR: 'lung', kidneyL: 'kidney', kidneyR: 'kidney', diaphragm: 'dia', tenderloin: 'tender', leaflard: 'lard', intestine: 'gut', eyes: 'eye', esophagus: 'eso', cartilage: 'cart' };
const SELF = new Set(['heart', 'liver', 'gall', 'stomach', 'spleen', 'pancreas', 'bladder', 'colon', 'tongue', 'brain', 'artery', 'vein', 'cord', 'trachea', 'omentum']);
export const matKind = (id) => { const b = id.split('@')[0]; return K[b] || (SELF.has(b) ? b : 'bone'); };
/** 部件层次：肉=0 脏=1 骨=2 脉=3 */
export const layerOf = (id) => ({ flesh: 0, organ: 1, bone: 2, vessel: 3 }[structOf(id).group]);
/** 骨归属于哪块肉（分解时随肉走） */
export function boneOwner(id) {
  const [b, at] = id.split('@'); if (at) return at;
  if (/^C\d/.test(b)) return +b.slice(1) >= 4 ? 'mei' : (+b.slice(1) === 1 ? 'head' : 'neck');
  if (/^T\d/.test(b)) return +b.slice(1) <= 5 ? 'mei' : 'loin';
  if (/^L\d/.test(b)) return 'loin';
  return { skull: 'head', mandible: 'head', tongue: 'head', brain: 'head', eyes: 'head', sacrum: 'rump', pelvis: 'rump', caudal: 'tail', sternum: 'brisket', scapula: 'arm', humerus: 'arm', radius: 'fshank', carpus: 'ffoot', manus: 'ffoot', femur: 'ham', patella: 'ham', tibia: 'hshank', tarsus: 'hfoot', pes: 'hfoot' }[b];
}
