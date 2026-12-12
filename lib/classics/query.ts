// One-to-one variants used by this collection. Keep offsets aligned with the original text.
const VARIANTS: Record<string, string> = {
  鬥: '斗', 數: '数', 賦: '赋', 書: '书', 錄: '录', 論: '论', 綱: '纲', 彙: '汇',
  詮: '诠', 評: '评', 會: '会', 淵: '渊', 窮: '穷', 寶: '宝', 鑑: '鉴', 鑒: '鉴',
  紀: '纪', 虛: '虚', 機: '机', 陰: '阴', 陽: '阳', 貪: '贪', 軍: '军', 殺: '杀',
  門: '门', 貞: '贞', 祿: '禄', 權: '权', 遷: '迁', 宮: '宫', 財: '财', 齊: '齐',
  歲: '岁', 運: '运', 時: '时', 調: '调', 氣: '气', 盤: '盘', 職: '职', 業: '业',
  變: '变', 藥: '药', 險: '险', 為: '为', 與: '与', 專: '专', 從: '从', 觀: '观',
  風: '风', 應: '应', 順: '顺', 濁: '浊', 體: '体', 無: '无', 榮: '荣', 壽: '寿',
};

export function classicKey(text: string) {
  return text.replace(/[\u3400-\u9fff]/g, char => VARIANTS[char] ?? char);
}

export function classicQuery(query: string, titles: string[]) {
  const books = new Set<string>();
  const text = classicKey(query.trim()).replace(/（校录短摘）/g, '').replace(/《([^《》]+)》/g, (_, title: string) => {
    books.add(title.trim());
    return ' ';
  }).trim();
  const terms = new Set<string>();
  for (const token of text.split(/[，。！？、；：,;:!?“”\s/]+/)) {
    if (titles.includes(token)) books.add(token);
    else if (token) terms.add(token);
  }
  return { books, terms: [...terms], text };
}
