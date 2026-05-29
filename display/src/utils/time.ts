const LUNAR_MAP = ["正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月", "腊月"];
const LUNAR_DAY = ["初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十", "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十", "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十"];
const WEEKDAYS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

function getLunar(date: Date): string {
  const start = new Date(2026, 1, 17);
  const diff = Math.floor((+date - +start) / 864e5);
  if (diff < 0) return "甲辰年腊月";
  let days = diff;
  let m = 0;
  const ml = [30, 30, 29, 30, 29, 30, 29, 30, 30, 29, 30, 29];
  while (m < 12 && days >= ml[m]) { days -= ml[m]; m++; }
  if (m >= 12) return "丁未年正月";
  return `乙巳年${LUNAR_MAP[m]}${LUNAR_DAY[days]}`;
}

export function getDateInfo() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, "0");
  const m = String(now.getMinutes()).padStart(2, "0");
  const s = now.getSeconds();
  const ms = now.getMinutes() + s / 60;
  const hs = (now.getHours() % 12) + ms / 60;
  return {
    time: `${h}:${m}`,
    solar: `${now.getMonth() + 1}月${now.getDate()}日 ${WEEKDAYS[now.getDay()]}`,
    lunar: getLunar(now),
    hours: now.getHours(),
    minutes: now.getMinutes(),
    seconds: s,
    hourAngle: hs * 30,
    minAngle: ms * 6,
    secAngle: s * 6,
    hAngle: hs * 30,
  };
}

export function formatPomo(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}