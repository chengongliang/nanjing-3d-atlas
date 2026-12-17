import type { LandmarkDef } from './types';
import { buildZifeng, buildXinjiekou, buildPresidentialPalace, buildNanjingMuseum, buildNanjingSouthStation, buildNanjingStation } from './models/urban';
import { buildZhongshanling, buildMingXiaoling, buildLinggusi, buildMeilinggong } from './models/purple';
import { buildYangtzeBridge, buildNanjingEye, buildQingaoCenter, buildJiangsuGrandTheatre, buildOlympicCenter, buildYuejiangLou } from './models/modern';
import { buildXuanwuLake, buildJimingTemple, buildConfuciusTemple, buildZhonghuaGate, buildDabaoenTower } from './models/historic';
import {
  buildZijinMountain, buildChaotianGong, buildLaomendong, buildYuhuatai, buildMemorialHall, buildFodingPalace, buildQixiaTemple,
} from './models/extra';

export const LANDMARKS: LandmarkDef[] = [
  {
    id: 'xuanwu-lake', name: '玄武湖', en: 'Xuanwu Lake', category: '山水', era: '六朝皇家园林 · 当代城市公园',
    tags: ['五洲', '湖泊', '明城墙', '樱花', '游船'],
    summary: '“金陵明珠”玄武湖，东枕紫金山、南倚明城墙，湖中五洲如莲，是南京城最舒展的一片山水。',
    description: [
      '玄武湖古称桑泊、后湖，六朝时期即为皇家园林湖泊。湖面约3.78平方公里，环洲、樱洲、菱洲、梁洲、翠洲五洲以堤桥相连，湖光与紫金山色、明城墙相互映衬。',
      '春日樱洲花海如云，夏日梁洲绿荫如盖；登台城远眺，鸡鸣寺塔影、九华山与紫峰大厦同框，是南京“山水城林”气质的缩影。',
    ],
    facts: [
      { label: '湖面', value: '约 3.78 km²' }, { label: '湖中五洲', value: '环洲 · 樱洲 · 菱洲 · 梁洲 · 翠洲' },
      { label: '历史', value: '六朝皇家园林' }, { label: '看点', value: '台城 · 樱洲花海 · 湖上画舫' },
    ],
    lon: 118.7915, lat: 32.0745, labelHeight: 70, pickRadius: 300,
    view: { dist: 960, az: 315, el: 28, targetLonLat: [118.7915, 32.0745], targetY: 10 },
    build: buildXuanwuLake, tour: true, tourHour: 8.2, tourCaption: '晨光里的玄武湖，五洲如莲，紫金山与明城墙环抱一湖碧水。',
  },
  {
    id: 'jiming-temple', name: '鸡鸣寺', en: 'Jiming Temple', category: '古迹', era: '南朝梁 · 明洪武重建',
    tags: ['南朝四百八十寺', '药师佛塔', '台城', '樱花大道'],
    summary: '依鸡笼山而立的“南朝第一寺”，药师佛塔金顶与明城墙、玄武湖构成南京城北的经典天际线。',
    description: [
      '鸡鸣寺的历史可追溯至东吴栖玄寺，梁武帝普通八年（527年）在同泰寺旧址兴建寺院，为“南朝四百八十寺”之首。明洪武二十年（1387年）重建，赐名鸡鸣寺。',
      '寺内药师佛塔七层八面，黄色寺墙与深色塔檐层层叠起。寺前的鸡鸣寺路春日樱花如雪，登台城可俯瞰玄武湖与紫峰大厦同框。',
    ],
    facts: [
      { label: '渊源', value: '南朝梁同泰寺' }, { label: '重建', value: '明洪武二十年（1387）' },
      { label: '药师佛塔', value: '七层八面' }, { label: '位置', value: '鸡笼山 · 明城墙南侧' },
    ],
    lon: 118.7899275, lat: 32.0629615, labelHeight: 64, pickRadius: 130,
    view: { dist: 220, az: 325, el: 20, targetLonLat: [118.7899275, 32.0629615], targetY: 20 },
    build: buildJimingTemple, tour: true, tourHour: 8.7, tourCaption: '南朝古寺的晨钟与塔影，鸡鸣寺依山而建，黄墙金瓦掩映在绿荫之中。',
  },
  {
    id: 'linggusi', name: '灵谷寺 · 灵谷塔', en: 'Linggu Temple', category: '古迹', era: '南朝梁 · 明洪武迁建',
    tags: ['灵谷深松', '无梁殿', '九层塔', '钟山'],
    summary: '紫金山南麓的“灵谷深松”胜境，寺后九层灵谷塔俯瞰钟山苍翠，是南京最幽静的古刹之一。',
    description: [
      '灵谷寺初名开善寺，始建于梁天监十四年（515年），明洪武十四年（1381年）迁至今址，赐名“灵谷禅寺”，为明代南京三大寺院之一。',
      '灵谷塔建于1933年，九层八面，高约66米，是民国时期建筑；登上塔顶可望紫金山林海。寺内无梁殿为明代砖拱建筑，历经数百年仍巍然屹立。',
    ],
    facts: [
      { label: '始建', value: '梁天监十四年（515）' }, { label: '迁建', value: '明洪武十四年（1381）' },
      { label: '灵谷塔', value: '1933年 · 九层八面' }, { label: '看点', value: '灵谷深松 · 无梁殿' },
    ],
    lon: 118.86291, lat: 32.05768, labelHeight: 96, pickRadius: 120,
    view: { dist: 210, az: 40, el: 18, targetLonLat: [118.86291, 32.05768], targetY: 26 },
    build: buildLinggusi, tour: true, tourHour: 9.5, tourCaption: '“灵谷深松”林海幽深，九层灵谷塔掩映在紫金山南麓的晨雾里。',
  },
  {
    id: 'zhongshanling', name: '中山陵', en: 'Sun Yat-sen Mausoleum', category: '古迹', era: '民国 · 1926—1929',
    tags: ['博爱坊', '392级台阶', '警钟形', '吕彦直'],
    summary: '依紫金山南麓而建的中山陵，以警钟形平面与392级台阶把纪念性建筑融入山势，是中国近代建筑史的不朽之作。',
    description: [
      '中山陵由建筑师吕彦直设计，1926年动工，1929年6月1日举行奉安大典。陵区沿南北中轴线依山而升，从博爱坊、墓道、陵门、碑亭、392级台阶，直至蓝瓦白墙的祭堂与墓室。',
      '整座陵墓平面呈警钟形，寓意“唤起民众”。苍松翠柏与白色花岗岩、蓝色琉璃瓦相映，庄严肃穆，是全国重点文物保护单位和南京最具代表性的城市纪念空间。',
    ],
    facts: [
      { label: '建成', value: '1929年奉安' }, { label: '设计', value: '吕彦直' },
      { label: '台阶', value: '392级' }, { label: '平面', value: '警钟形' },
    ],
    lon: 118.8482884, lat: 32.0643828, labelHeight: 84, pickRadius: 240,
    view: { dist: 700, az: 8, el: 20, targetLonLat: [118.84848, 32.0623], targetY: 42 },
    build: buildZhongshanling, tour: true, tourHour: 10.2, tourCaption: '沿392级台阶拾级而上，蓝瓦白墙的祭堂在紫金山苍翠中肃然矗立。',
  },
  {
    id: 'mingxiaoling', name: '明孝陵', en: 'Ming Xiaoling Mausoleum', category: '古迹', era: '明洪武十四年（1381）',
    tags: ['朱元璋', '石象路', '方城明楼', '世界遗产'],
    summary: '明太祖朱元璋与马皇后的合葬陵寝，石象路的神道秋色、方城明楼与宝顶构成明初皇家陵寝的典范。',
    description: [
      '明孝陵始建于洪武十四年（1381年），是明代开国皇帝朱元璋与马皇后的合葬陵墓。陵区依钟山南麓而建，从下马坊、大金门、神道、石象路，到文武方门、享殿、方城明楼与宝顶，层层递进。',
      '石象路长约615米，六种石兽相对而立，两侧银杏、枫香、乌桕在深秋织成斑斓的金红色长廊。2003年，明孝陵作为“明清皇家陵寝”扩展项目列入世界文化遗产。',
    ],
    facts: [
      { label: '始建', value: '明洪武十四年（1381）' }, { label: '墓主', value: '朱元璋 · 马皇后' },
      { label: '石象路', value: '约 615 米' }, { label: '世界遗产', value: '2003年列入' },
    ],
    lon: 118.8347, lat: 32.0608, labelHeight: 64, pickRadius: 190,
    view: { dist: 400, az: 22, el: 22, targetLonLat: [118.8348, 32.0598], targetY: 26 },
    build: buildMingXiaoling, tour: true, tourHour: 11.0, tourCaption: '石象路的神道在秋色里蜿蜒，方城明楼与宝顶静卧钟山南麓。',
  },
  {
    id: 'meilinggong', name: '美龄宫', en: 'Meiling Palace', category: '古迹', era: '民国 · 1934年建成',
    tags: ['国民政府主席官邸', '绿琉璃瓦', '项链传说', '钟山'],
    summary: '钟山脚下绿色琉璃瓦的民国官邸，环山梧桐如项链垂落，被称为“紫金山之心”。',
    description: [
      '美龄宫原为国民政府主席官邸，1931年动工、1934年竣工，因宋美龄常在此居住而得名。建筑为中西合璧式，主体黄墙、白色立柱，覆绿色琉璃瓦大屋顶。',
      '从空中俯瞰，环形车道与两侧的法国梧桐形成项链般的轮廓，美龄宫恰如坠饰，是钟山风景区中最富浪漫色彩的民国建筑。',
    ],
    facts: [
      { label: '建成', value: '1934年' }, { label: '原用途', value: '国民政府主席官邸' },
      { label: '屋顶', value: '绿色琉璃瓦' }, { label: '位置', value: '紫金山南麓' },
    ],
    lon: 118.84075, lat: 32.04915, labelHeight: 40, pickRadius: 100,
    view: { dist: 165, az: 25, el: 18, targetLonLat: [118.84075, 32.04915], targetY: 12 },
    build: buildMeilinggong, tour: true, tourHour: 11.8, tourCaption: '绿色琉璃瓦的民国官邸，被环形梧桐道拥在钟山脚下。',
  },
  {
    id: 'nanjing-museum', name: '南京博物院', en: 'Nanjing Museum', category: '文博', era: '1933年筹建 · 国家一级博物馆',
    tags: ['一院六馆', '仿辽大殿', '镇馆之宝', '文博'],
    summary: '中国三大博物馆之一的南京博物院，以仿辽代宫殿式大殿为中轴，43万余件藏品纵览江苏文脉。',
    description: [
      '南京博物院前身为1933年蔡元培等人倡议设立的国立中央博物院筹备处，是中国最早创建的大型综合性博物馆之一。故居大殿仿辽代宫殿形制，绿色琉璃瓦屋面与红色立柱气势恢宏。',
      '如今南博形成“一院六馆”格局：历史馆、特展馆、数字馆、艺术馆、非遗馆、民国馆。馆藏文物43万余件，从史前玉器到明清书画，是了解江苏地域文明的首选之地。',
    ],
    facts: [
      { label: '筹建', value: '1933年' }, { label: '馆藏', value: '43万余件' },
      { label: '格局', value: '一院六馆' }, { label: '建筑', value: '仿辽代宫殿式大殿' },
    ],
    lon: 118.8199, lat: 32.0423, labelHeight: 44, pickRadius: 130,
    view: { dist: 235, az: 10, el: 18, targetLonLat: [118.8199, 32.0423], targetY: 12 },
    build: buildNanjingMuseum, tour: true, tourHour: 13.0, tourCaption: '仿辽大殿的绿瓦红柱之下，43万件文物讲述江苏的万年文脉。',
  },
  {
    id: 'presidential-palace', name: '总统府', en: 'Presidential Palace', category: '古迹', era: '明初至民国 · 600余年',
    tags: ['两江总督署', '太平天国天王府', '临时大总统', '子超楼'],
    summary: '从明初汉王府、清代两江总督署到太平天国天王府、中华民国总统府，一座院落写尽中国近代史。',
    description: [
      '总统府的历史可追溯至明初汉王府，清代为两江总督署，太平天国时期为天王府，1912年孙中山在此就任中华民国临时大总统。1929年建成的西式门楼与中式大堂、子超楼同处一院。',
      '如今这里是中国近代史遗址博物馆，红柱灰瓦的大堂、西花园煦园、子超楼与门楼共同构成南京最具历史纵深的建筑群。',
    ],
    facts: [
      { label: '历史', value: '600余年' }, { label: '1912', value: '孙中山就任临时大总统' },
      { label: '门楼', value: '1929年建成' }, { label: '前身', value: '两江总督署 · 天王府' },
    ],
    lon: 118.7922, lat: 32.0461, labelHeight: 40, pickRadius: 115,
    view: { dist: 245, az: 10, el: 24, targetLonLat: [118.7922, 32.0460], targetY: 8 },
    build: buildPresidentialPalace, tour: true, tourHour: 14.2, tourCaption: '西式门楼后藏着中式大堂与煦园，六百年风云凝于一院。',
  },
  {
    id: 'confucius-temple', name: '夫子庙 · 秦淮河', en: 'Confucius Temple & Qinhuai River', category: '古迹', era: '宋景祐元年（1034）始建',
    tags: ['大成殿', '天下文枢坊', '文德桥', '江南贡院', '画舫'],
    summary: '秦淮河畔的夫子庙，以大成殿、天下文枢坊、大照壁与文德桥串起十里秦淮的繁华与文脉。',
    description: [
      '南京夫子庙始建于宋景祐元年（1034年），是祭祀孔子的庙宇，也是古代江南文化教育的中心。沿中轴依次为棂星门、大成殿，庙前秦淮河上横跨文德桥，南岸矗立大照壁。',
      '庙东的江南贡院是中国古代规模最大的科举考场，明远楼俯瞰号舍如鳞。入夜后画舫凌波、灯影摇曳，“桨声灯影里的秦淮河”在这里重现。',
    ],
    facts: [
      { label: '始建', value: '宋景祐元年（1034）' }, { label: '大照壁', value: '长约110米' },
      { label: '文德桥', value: '秦淮河上古桥' }, { label: '江南贡院', value: '古代最大科举考场' },
    ],
    lon: 118.7839704, lat: 32.0223854, labelHeight: 40, pickRadius: 155,
    view: { dist: 270, az: 15, el: 24, targetLonLat: [118.7837, 32.0219], targetY: 6 },
    build: buildConfuciusTemple, tour: true, tourHour: 15.5, tourCaption: '大成殿的黄色重檐与天下文枢坊倒映秦淮，画舫从文德桥下缓缓穿过。',
  },
  {
    id: 'zhonghua-gate', name: '中华门瓮城', en: 'Zhonghua Gate', category: '古迹', era: '明洪武年间 · 原名聚宝门',
    tags: ['瓮城', '三道四券', '藏兵洞', '明城墙'],
    summary: '中国现存规模最大的城门，三道瓮城、四道券门与27个藏兵洞，是南京明城墙最雄浑的篇章。',
    description: [
      '中华门原名聚宝门，是南京明城墙十三座内城门中规模最大的一座。城门设三道瓮城、四道券门，瓮城之间以城墙相隔，形成“瓮中捉鳖”的防御格局。',
      '城门内外藏有27个藏兵洞，可藏兵三千。巨大条石与城砖层层垒砌，城门上的重檐城楼与南侧瓮城构成南京城南最具分量的历史地标。',
    ],
    facts: [
      { label: '原名', value: '聚宝门' }, { label: '形制', value: '三道瓮城 · 四道券门' },
      { label: '藏兵洞', value: '27个' }, { label: '地位', value: '现存规模最大城门' },
    ],
    lon: 118.77635, lat: 32.01398, labelHeight: 58, pickRadius: 140,
    view: { dist: 235, az: 15, el: 25, targetOffset: [0, 40], targetY: 14 },
    build: buildZhonghuaGate, tour: true, tourHour: 16.5, tourCaption: '三道瓮城层层设防，重檐城楼俯瞰秦淮，中华门是南京明城墙最雄浑的城门。',
  },
  {
    id: 'dabaoen-tower', name: '大报恩寺琉璃塔', en: 'Great Bao\'en Temple', category: '文博', era: '明永乐十年（1412）重建 · 2015年新塔开放',
    tags: ['琉璃塔', '天下第一塔', '遗址公园', '老城南'],
    summary: '曾被誉为“天下第一塔”的明代琉璃塔在历史中消逝，如今以轻盈的玻璃新塔在遗址公园中重现光华。',
    description: [
      '大报恩寺前身为东吴建初寺。明永乐十年（1412年），朱棣下令重建，历时十九年，寺内琉璃塔高78.2米，通体琉璃、金轮相轮，被称为“天下第一塔”。1856年毁于太平天国战火。',
      '2015年，大报恩寺遗址公园与新塔建成开放。新塔以轻质玻璃与钢结构重建九层意象，夜间灯光流转，与中华门、老门东共同构成南京老城南的文化地标。',
    ],
    facts: [
      { label: '重建', value: '明永乐十年（1412）' }, { label: '古塔高度', value: '78.2 米' },
      { label: '新塔', value: '2015年开放' }, { label: '称号', value: '“天下第一塔”' },
    ],
    lon: 118.7786158, lat: 32.0109786, labelHeight: 128, pickRadius: 150,
    view: { dist: 250, az: 20, el: 18, targetLonLat: [118.7786158, 32.0109786], targetY: 52 },
    build: buildDabaoenTower, tour: true, tourHour: 17.2, tourCaption: '玻璃新塔以九层光影重现“天下第一塔”的轮廓，暮色里如琉璃生辉。',
  },
  {
    id: 'xinjiekou', name: '新街口 · 孙中山铜像', en: 'Xinjiekou', category: '现代', era: '民国“中国第一商圈” · 当代中央商务区',
    tags: ['孙中山铜像', '商圈', '德基广场', '环岛'],
    summary: '南京的城市原点与“中华第一商圈”，环岛中央的孙中山铜像注视着往来人流与四周的摩天楼群。',
    description: [
      '新街口位于南京市中心，民国时期因规划整齐、商贾云集而被称为“中国第一商圈”。1942年孙中山先生铜像落成于此，成为城市的精神坐标。',
      '如今新街口汇聚德基广场、金陵饭店、中央商场等商业综合体，高楼环伺，地面与地下四通八达，是南京最繁华的城市客厅。',
    ],
    facts: [
      { label: '铜像', value: '1942年落成' }, { label: '地位', value: '南京城市原点' },
      { label: '商圈', value: '“中华第一商圈”' }, { label: '地标', value: '德基广场 · 金陵饭店' },
    ],
    lon: 118.778858, lat: 32.043828, labelHeight: 26, pickRadius: 80,
    view: { dist: 190, az: 90, el: 22, targetLonLat: [118.778858, 32.043828], targetY: 6 },
    build: buildXinjiekou, tour: true, tourHour: 18.0, tourCaption: '新街口环岛中央的孙中山铜像，四周是南京最密集的商业楼群。',
  },
  {
    id: 'zifeng-tower', name: '紫峰大厦', en: 'Zifeng Tower', category: '现代', era: '2010年落成 · 450米',
    tags: ['450米', 'SOM', '鼓楼', '超高层'],
    summary: '高450米的紫峰大厦以三叶弧形玻璃幕墙与竖向灯带，成为南京天际线最鲜明的坐标。',
    description: [
      '紫峰大厦位于鼓楼广场，由美国SOM事务所设计，2010年落成，总高450米，曾长期位居江苏第一高楼。塔身平面呈三叶草形，玻璃幕墙与金属腰带层层向上收分。',
      '塔楼底部的商业裙房与鼓楼历史街区相邻，夜间三道竖向蓝色灯带和塔冠灯光点亮，与远处的紫金山、玄武湖共同构成南京“山水城林”的现代剪影。',
    ],
    facts: [
      { label: '高度', value: '450 米' }, { label: '落成', value: '2010年' },
      { label: '设计', value: '美国 SOM 事务所' }, { label: '楼层', value: '地上89层' },
    ],
    lon: 118.77806, lat: 32.06247, labelHeight: 472, pickRadius: 240,
    view: { dist: 720, az: 30, el: 10, targetLonLat: [118.77806, 32.06247], targetY: 190 },
    build: buildZifeng, tour: true, tourHour: 18.6, tourCaption: '450米的紫峰大厦以三叶玻璃幕墙刺破暮色，灯带渐次亮起。',
  },
  {
    id: 'yuejiang-lou', name: '阅江楼', en: 'Yuejiang Tower', category: '古迹', era: '洪武七年拟建 · 2001年落成',
    tags: ['狮子山', '江南名楼', '长江', '明城墙'],
    summary: '狮子山巅的阅江楼，黄瓦朱柱、重檐层叠，是江南四大名楼中唯一矗立长江之滨的楼阁。',
    description: [
      '明洪武七年（1374年），朱元璋下诏在狮子山建楼并亲撰《阅江楼记》，却因故未能建成。2001年，阅江楼在狮子山巅建成，圆了六百余年的夙愿。',
      '楼高约52米，明四暗三共七层，采用歇山式重檐屋顶，黄瓦朱柱。登楼远眺，长江浩荡、南京长江大桥横卧江上，南京城的山水格局尽收眼底。',
    ],
    facts: [
      { label: '缘起', value: '明洪武七年（1374）拟建' }, { label: '落成', value: '2001年' },
      { label: '高度', value: '约 52 米' }, { label: '位置', value: '狮子山巅' },
    ],
    lon: 118.741324, lat: 32.096168, labelHeight: 84, pickRadius: 125,
    view: { dist: 270, az: 12, el: 18, targetLonLat: [118.741324, 32.096168], targetY: 36 },
    build: buildYuejiangLou, tour: true, tourHour: 19.2, tourCaption: '狮子山巅阅江楼重檐层叠，长江大桥与落日余晖尽收眼底。',
  },
  {
    id: 'yangtze-bridge', name: '南京长江大桥', en: 'Nanjing Yangtze River Bridge', category: '现代', era: '1968年通车',
    tags: ['公铁两用', '三面红旗', '玉兰灯', '长江'],
    summary: '中国自行设计建造的第一座双层式公铁两用长江大桥，桥头堡三面红旗与玉兰灯是一代人的集体记忆。',
    description: [
      '南京长江大桥于1968年建成通车，是中国自行设计、自行施工建造的双层式铁路、公路两用桥梁。上层为公路桥，车行道宽，两侧人行道；下层为双线铁路桥。',
      '正桥跨越长江，9个桥墩、10孔钢桁梁；南北桥头堡上三面红旗雕塑与桥面成排的玉兰灯极具时代特色。大桥不仅是交通动脉，更是南京的城市精神图腾。',
    ],
    facts: [
      { label: '通车', value: '1968年' }, { label: '类型', value: '双层公铁两用桥' },
      { label: '公路桥', value: '约 4589 米' }, { label: '正桥', value: '1577 米' },
    ],
    lon: 118.72982, lat: 32.12023, labelHeight: 82, pickRadius: 700,
    view: { dist: 800, az: 75, el: 15, targetLonLat: [118.734058, 32.117969], targetY: 25 },
    build: buildYangtzeBridge, tour: true, tourHour: 19.8, tourCaption: '双层钢桁梁横卧长江，四座桥头堡的三面红旗在夜色中格外醒目。',
  },
  {
    id: 'nanjing-eye', name: '南京眼步行桥', en: 'Nanjing Eye Pedestrian Bridge', category: '现代', era: '2014年建成',
    tags: ['青奥会', '双环', '夹江', '夜景'],
    summary: '夹江之上的南京眼，以两枚倾斜的白色巨环与拉索勾勒出“眼睛”的意象，是青奥轴线最具未来感的地标。',
    description: [
      '南京眼步行桥位于河西新城与江心洲之间的夹江上，为2014年南京青奥会而建。两座巨大的白色钢环倾斜立于桥面，拉索从环上散开，在全国桥梁中独树一帜。',
      '桥面曲线轻盈，行人可步行或骑行跨江。入夜后双环灯光变换色彩，倒映在夹江水面，与青奥双塔、保利大剧院共同构成河西滨江的摩登夜景。',
    ],
    facts: [
      { label: '建成', value: '2014年' }, { label: '造型', value: '双环拉索' },
      { label: '位置', value: '河西 — 江心洲夹江' }, { label: '功能', value: '步行 · 骑行' },
    ],
    lon: 118.6978, lat: 31.9972, labelHeight: 84, pickRadius: 220,
    view: { dist: 380, az: 30, el: 17, targetLonLat: [118.6978, 31.9972], targetY: 30 },
    build: buildNanjingEye, tour: true, tourHour: 20.4, tourCaption: '南京眼的双环亮起冷色灯光，拉索如琴弦般在夹江上张开。',
  },
  {
    id: 'qingao-center', name: '青奥中心 · 国际青年文化中心', en: 'Nanjing International Youth Cultural Centre', category: '现代', era: '2014年建成 · 扎哈·哈迪德设计',
    tags: ['扎哈', '双塔', '青奥会', '河西 CBD'],
    summary: '扎哈·哈迪德设计的青奥双塔，以流动的玻璃曲面与白色飘带扭转上升，是河西天际线最具动感的组合。',
    description: [
      '南京国际青年文化中心由扎哈·哈迪德事务所设计，2014年青奥会前建成，是青奥轴线上的核心建筑群。两座塔楼一高一低，流线型玻璃幕墙与白色水平飘带层层扭转。',
      '裙房如云般铺展，与大剧院、南京眼共同围合出青奥文化体育公园。夜间白色灯带勾勒出建筑的流动曲线，现代感十足。',
    ],
    facts: [
      { label: '建成', value: '2014年' }, { label: '设计', value: '扎哈·哈迪德' },
      { label: '塔楼', value: '约 314 米 / 250 米' }, { label: '位置', value: '河西青奥轴线' },
    ],
    lon: 118.7026288, lat: 31.9937305, labelHeight: 350, pickRadius: 260,
    view: { dist: 680, az: 25, el: 18, targetLonLat: [118.7026288, 31.9937305], targetY: 120 },
    build: buildQingaoCenter, tour: true, tourHour: 20.8, tourCaption: '扎哈设计的双塔在夜色中流动，宽大的裙房如云朵舒展。',
  },
  {
    id: 'jiangsu-grand-theatre', name: '江苏大剧院', en: 'Jiangsu Grand Theatre', category: '现代', era: '2017年启用',
    tags: ['四颗水滴', '歌剧厅', '音乐厅', '河西'],
    summary: '四颗“水滴”般的玻璃壳体从滨江湿地上升起，江苏大剧院以流动的曲线回应“水韵江苏”。',
    description: [
      '江苏大剧院位于河西新城滨江，2017年启用，是江苏省重要的文化设施。建筑群由四座独立的“水滴”形厅馆组成，分别承载歌剧、音乐、戏剧与综艺演出。',
      '白色壳体与通透的玻璃幕墙在夜色中亮起，中央水池倒映四瓣轮廓；建筑群与奥体中心、青奥公园共同构成河西的文化体育带。',
    ],
    facts: [
      { label: '启用', value: '2017年' }, { label: '造型', value: '四颗水滴' },
      { label: '规模', value: '四座厅馆' }, { label: '位置', value: '河西滨江' },
    ],
    lon: 118.7080, lat: 32.0142, labelHeight: 62, pickRadius: 190,
    view: { dist: 360, az: 25, el: 22, targetLonLat: [118.7080, 32.0142], targetY: 20 },
    build: buildJiangsuGrandTheatre, tour: true, tourHour: 21.1, tourCaption: '四颗“水滴”在夜色中透出暖光，中央水池倒映着流动的曲线。',
  },
  {
    id: 'olympic-center', name: '南京奥体中心', en: 'Nanjing Olympic Sports Centre', category: '现代', era: '2005年启用',
    tags: ['十运会', '双红拱', '主体育场', '河西'],
    summary: '主体育场两道巨大的红色斜拱横跨白色环状屋面，是南京河西最早的城市名片之一。',
    description: [
      '南京奥体中心为2005年第十届全国运动会而建，由主体育场、体育馆、游泳馆、网球中心等组成。主体育场两侧的红色斜拱跨度巨大，如彩虹般跃起，极具识别度。',
      '白色环形屋面、椭圆形看台与两道红色拱肋形成强烈对比。奥体中心是南京大型赛事与演唱会的主要场地，也是河西新城开发的起点之一。',
    ],
    facts: [
      { label: '启用', value: '2005年' }, { label: '契机', value: '第十届全国运动会' },
      { label: '主体育场', value: '约 6.2 万座' }, { label: '标志', value: '双红色斜拱' },
    ],
    lon: 118.7197, lat: 32.01064, labelHeight: 96, pickRadius: 260,
    view: { dist: 500, az: 22, el: 20, targetLonLat: [118.7197, 32.01064], targetY: 26 },
    build: buildOlympicCenter, tour: true, tourHour: 21.4, tourCaption: '两道红色巨拱跃过奥体主体育场，白色屋面在灯光下如翼展开。',
  },
  {
    id: 'nanjing-south-station', name: '南京南站', en: 'Nanjing South Railway Station', category: '现代', era: '2011年启用',
    tags: ['高铁枢纽', '15台28线', '重檐屋顶', '亚洲最大'],
    summary: '以现代钢结构重新诠释传统宫殿重檐屋顶的南京南站，是京沪高铁上的特大枢纽。',
    description: [
      '南京南站于2011年启用，是京沪高速铁路、沪宁城际等线路的重要枢纽，站场规模15台28线，站房总建筑面积约45.8万平方米。',
      '站房以三组重檐式金属屋面回应中国传统宫殿建筑，通长玻璃幕墙与白色立柱展现当代交通建筑的尺度。北广场面向雨花台，南广场连接秦淮新河与江宁。',
    ],
    facts: [
      { label: '启用', value: '2011年' }, { label: '规模', value: '15台28线' },
      { label: '站房', value: '约 45.8 万 m²' }, { label: '屋面', value: '三重飞檐意象' },
    ],
    lon: 118.7928, lat: 31.9712, labelHeight: 102, pickRadius: 360,
    view: { dist: 780, az: 15, el: 18, targetLonLat: [118.7928, 31.9712], targetY: 28 },
    build: buildNanjingSouthStation, tour: true, tourHour: 21.8, tourCaption: '三组飞檐式金属屋面下，高铁列车沿站台缓缓进出。',
  },
  {
    id: 'nanjing-station', name: '南京站', en: 'Nanjing Railway Station', category: '现代', era: '1968年启用 · 2005年改扩建',
    tags: ['玄武湖', '波浪屋面', '特等站', '城北'],
    summary: '面朝玄武湖的南京站，以白色弧形屋面与玻璃幕墙成为湖畔最醒目的现代建筑。',
    description: [
      '南京站始建于1968年，与南京长江大桥同期启用，是中国铁路上海局集团的特等站之一。2005年改扩建后的站房面向玄武湖，白色弧形大屋面和通透的玻璃幕墙形似湖上波浪。',
      '出站即见湖光山色，是南京站最独特的城市体验。车站北靠小红山，南临玄武湖，与紫金山、明城墙共同构成城北门户意象。',
    ],
    facts: [
      { label: '启用', value: '1968年' }, { label: '改扩建', value: '2005年' },
      { label: '面向', value: '玄武湖' }, { label: '等级', value: '特等站' },
    ],
    lon: 118.7914, lat: 32.0891, labelHeight: 62, pickRadius: 180,
    view: { dist: 390, az: 5, el: 17, targetLonLat: [118.7914, 32.0891], targetY: 18 },
    build: buildNanjingStation, tour: true, tourHour: 22.0, tourCaption: '弧形白色屋面如湖上波浪，南京站面朝玄武湖，灯火通明。',
  },
  {
    id: 'zijin-mountain', name: '紫金山', en: 'Purple Mountain (Zijin Shan)', category: '山水', era: '钟山主峰 · 海拔448.9米',
    tags: ['头陀岭', '钟山', '林海', '城市山林'],
    summary: '南京的“城市之肺”与地理脊梁，钟山主峰紫金山海拔448.9米，是俯瞰金陵城与长江的最佳制高点。',
    description: [
      '紫金山古称金陵山、钟山，因山体在阳光下隐约呈紫金色而得名。主峰北高峰海拔448.9米，头陀岭一带山脊横亘城东，森林茂密，是南京最重要的生态屏障与“城市山林”。',
      '从山脊南望，明孝陵、中山陵、灵谷寺掩映在苍翠林海之间；北望长江如带，南京城的天际线在脚下铺展。登临头陀岭，是南京人最喜爱的城市登山线路之一。',
    ],
    facts: [
      { label: '主峰', value: '北高峰 · 448.9米' }, { label: '山脊', value: '头陀岭 · 425米' },
      { label: '位置', value: '南京城东 · 钟山风景区' }, { label: '看点', value: '林海 · 城景 · 大江' },
    ],
    lon: 118.8372, lat: 32.0726, labelHeight: 34, pickRadius: 160,
    view: { dist: 520, az: 28, el: 16, targetOffset: [0, 0], targetY: 10 },
    build: buildZijinMountain, tour: true, tourHour: 8.95, tourCaption: '登上头陀岭，紫金山的林海在脚下铺展，金陵城与长江尽收眼底。',
  },
  {
    id: 'yuhuatai', name: '雨花台', en: 'Yuhuatai Martyrs Memorial Park', category: '古迹', era: '六朝名胜 · 近代烈士陵园',
    tags: ['烈士纪念碑', '雨花石', '松柏', '纪念馆'],
    summary: '城南雨花台，六朝以来即为登高胜地；近代成为缅怀革命先烈的纪念陵园，松柏与纪念碑构成庄严肃穆的城市记忆。',
    description: [
      '雨花台位于南京城南，古称玛瑙岗、聚宝山。相传南朝高僧云光法师在此讲经，天雨落花，因而得名。六朝以来，这里便是金陵城南的登高胜地，雨花石也因产于此地而闻名。',
      '近代雨花台成为革命烈士的殉难地。雨花台烈士陵园沿南北中轴线展开，南大门、纪念广场、烈士纪念碑、烈士纪念馆与漫山松柏，构成庄重肃穆的纪念空间，是全国爱国主义教育示范基地。',
    ],
    facts: [
      { label: '纪念碑', value: '高约 42.3 米' }, { label: '位置', value: '南京城南 · 雨花台' },
      { label: '纪念馆', value: '雨花台烈士纪念馆' }, { label: '名物', value: '雨花石 · 松柏' },
    ],
    lon: 118.77496, lat: 31.99933, labelHeight: 76, pickRadius: 220,
    view: { dist: 380, az: 10, el: 16, targetOffset: [0, 15], targetY: 26 },
    build: buildYuhuatai, tour: true, tourHour: 12.3, tourCaption: '松柏环抱的雨花台，烈士纪念碑直指苍穹，静默地守护着这座城市。',
  },
  {
    id: 'chaotian-gong', name: '朝天宫', en: 'Chaotian Palace', category: '古迹', era: '东吴冶城 · 明洪武重建',
    tags: ['冶城', '棂星门', '大成殿', '南京市博物馆'],
    summary: '“金陵第一胜迹”朝天宫，自东吴冶城、明代朝天宫一脉相承，是江南现存规模最大的官式古建筑群之一。',
    description: [
      '朝天宫位于南京城西水西门内，所在冶山为东吴冶铸之地，六朝时是皇家园林。明洪武年间在此兴建朝天宫，作为朝廷举行大典及官员子弟习仪之所，是明代南京重要的礼制建筑群。',
      '现存建筑群坐北朝南，红墙黄瓦、重檐歇山，棂星门、大成门、大成殿、崇圣殿沿中轴层层展开。今天这里也是南京市博物馆所在地，馆藏文物记录着南京两千余年的城市文脉。',
    ],
    facts: [
      { label: '前身', value: '东吴冶城' }, { label: '重建', value: '明洪武年间' },
      { label: '格局', value: '红墙黄瓦 · 中轴对称' }, { label: '今用', value: '南京市博物馆' },
    ],
    lon: 118.77033, lat: 32.03658, labelHeight: 34, pickRadius: 170,
    view: { dist: 280, az: 8, el: 18, targetOffset: [0, 10], targetY: 12 },
    build: buildChaotianGong, tour: true, tourHour: 13.5, tourCaption: '棂星门后的红墙黄瓦层层递进，朝天宫收藏着南京两千多年的城市记忆。',
  },
  {
    id: 'nanjing-memorial', name: '侵华日军南京大屠杀遇难同胞纪念馆', en: 'The Memorial Hall of the Victims in Nanjing Massacre by Japanese Invaders', category: '文博', era: '1985年建成开放 · 国家一级博物馆',
    tags: ['铭记历史', '珍爱和平', '国家公祭日', '30万'],
    summary: '为铭记1937年南京大屠杀遇难同胞而建的纪念馆，以“生与死”的纪念空间提醒世人：铭记历史，珍爱和平。',
    description: [
      '侵华日军南京大屠杀遇难同胞纪念馆位于南京水西门大街，1985年建成开放。纪念馆以史料陈列、遗址展示与纪念广场，铭记1937年12月13日起遇难的30万中国同胞。',
      '馆区由雕塑广场、史料陈列厅、遇难同胞名单墙、冥思厅、和平公园等组成。每年12月13日南京大屠杀死难者国家公祭日，这里都会举行庄重的公祭仪式。',
    ],
    facts: [
      { label: '建成开放', value: '1985年' }, { label: '遇难同胞', value: '30万' },
      { label: '国家公祭日', value: '每年12月13日' }, { label: '主题', value: '铭记历史 · 珍爱和平' },
    ],
    lon: 118.7385, lat: 32.0375, labelHeight: 34, pickRadius: 190,
    view: { dist: 250, az: 8, el: 19, targetOffset: [0, 8], targetY: 10 },
    build: buildMemorialHall, tour: true, tourHour: 14.7, tourCaption: '灰色的墙、沉默的水与苍松翠柏之间，铭记历史，珍爱和平。',
  },
  {
    id: 'laomendong', name: '老门东', en: 'Laomendong Historic District', category: '古迹', era: '明城墙下 · 传统民居街区',
    tags: ['马头墙', '牌坊', '青石板', '老字号'],
    summary: '明城墙下的老门东，青砖黛瓦、马头墙与青石板街再现老南京街巷肌理，是秦淮畔最鲜活的传统民居街区。',
    description: [
      '老门东位于中华门以东，因地处南京城南门（中华门）以东而得名。街区保留并修复了大批明清及民国风格的传统民居，青砖小瓦马头墙、回廊挂落花格窗，是南京老城南风貌的代表。',
      '从牌坊步入箍桶巷、剪子巷，茶馆、书坊、小吃店与手作铺子沿街展开。往南不远便是明城墙与中华门瓮城，街巷尽头仍能仰望城墙的巍然轮廓。',
    ],
    facts: [
      { label: '位置', value: '中华门以东 · 明城墙下' }, { label: '建筑', value: '青砖小瓦 · 马头墙' },
      { label: '街巷', value: '箍桶巷 · 剪子巷' }, { label: '风物', value: '老字号 · 手作 · 传统小吃' },
    ],
    lon: 118.78226, lat: 32.01347, labelHeight: 30, pickRadius: 160,
    view: { dist: 230, az: 176, el: 20, targetOffset: [0, 10], targetY: 8 },
    build: buildLaomendong, tour: true, tourHour: 15.9, tourCaption: '马头墙下灯影初上，青石板街的尽头是巍巍明城墙。',
  },
  {
    id: 'foding-palace', name: '牛首山 · 佛顶宫', en: 'Niushoushan Foding Palace', category: '文博', era: '2015年落成 · 牛首山',
    tags: ['佛顶骨舍利', '大穹顶', '佛顶塔', '牛首山'],
    summary: '牛首山佛顶宫以巨大的穹顶与莲花造型安放佛顶骨舍利，是南京南部最具震撼力的当代佛教文化建筑。',
    description: [
      '佛顶宫位于南京江宁区牛首山，2015年建成开放，是牛首山文化旅游区的核心建筑。建筑依山而建，以“补天阙、藏地宫”为理念，将废弃矿坑转化为庄严的佛国殿堂。',
      '大穹顶、小穹顶与佛顶塔构成完整天际线；小穹顶形若莲花，佛顶塔九层八面。宫内供奉佛顶骨舍利，是南京南部重要的佛教文化地标。',
    ],
    facts: [
      { label: '落成', value: '2015年' }, { label: '位置', value: '南京江宁 · 牛首山' },
      { label: '佛顶塔', value: '九层八面' }, { label: '供奉', value: '佛顶骨舍利' },
    ],
    lon: 118.7364, lat: 31.9152, labelHeight: 100, pickRadius: 280,
    view: { dist: 360, az: 18, el: 17, targetOffset: [0, 10], targetY: 32 },
    build: buildFodingPalace, tour: true, tourHour: 16.1, tourCaption: '牛首山巅，莲花穹顶与九层佛顶塔沐浴在午后的天光里。',
  },
  {
    id: 'qixia-temple', name: '栖霞寺', en: 'Qixia Temple', category: '古迹', era: '南朝齐永明七年（489）',
    tags: ['千佛岩', '舍利塔', '栖霞丹枫', '三论宗'],
    summary: '栖霞山麓的千年古刹，南朝三论宗祖庭，千佛岩与舍利塔并立，深秋丹枫如火，是南京最负盛名的赏枫胜地。',
    description: [
      '栖霞寺始建于南朝齐永明七年（489年），高僧僧朗在此弘传三论，为三论宗祖庭之一，与山东灵岩寺、湖北玉泉寺、浙江国清寺并称“天下四大丛林”。',
      '寺后的千佛岩开凿于南朝，现存二百余龛佛像；寺前舍利塔始建于隋，南唐时重建，为江南石塔精品。深秋的栖霞山枫叶似火，“栖霞丹枫”位列金陵四十八景。',
    ],
    facts: [
      { label: '始建', value: '南朝齐永明七年（489）' }, { label: '祖庭', value: '三论宗' },
      { label: '古迹', value: '千佛岩 · 舍利塔' }, { label: '胜景', value: '栖霞丹枫' },
    ],
    lon: 118.953, lat: 32.1535, labelHeight: 58, pickRadius: 190,
    view: { dist: 300, az: 12, el: 18, targetOffset: [0, 15], targetY: 18 },
    build: buildQixiaTemple, tour: true, tourHour: 17.5, tourCaption: '栖霞丹枫如火，千佛岩与舍利塔在暮色中静立。',
  },
];

export const LANDMARK_BY_ID: Record<string, LandmarkDef> = Object.fromEntries(LANDMARKS.map((l) => [l.id, l]));
export const TOUR_LANDMARKS = LANDMARKS.filter((l) => l.tour).sort((a, b) => (a.tourHour ?? 12) - (b.tourHour ?? 12));
