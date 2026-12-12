import { Solar } from 'lunar-javascript';
import { getShanghaiDateParts } from './shanghai-date';

// The workspace calendar is a civil date, not a user's 23:00 Bazi day boundary.
export function todayAlmanac(now = new Date()) {
  const { year, month, day } = getShanghaiDateParts(now);
  const solar = Solar.fromYmd(year, month, day);
  const lunar = solar.getLunar();
  const next = lunar.getNextJieQi(true);
  const [, nextMonth, nextDay] = next.getSolar().toYmd().split('-').map(Number);
  return {
    date: solar.toYmd(), dateLabel: year + ' 年 ' + month + ' 月 ' + day + ' 日',
    lunarDate: lunar.getYearInGanZhi() + '年 ' + lunar.getMonthInChinese() + '月' + lunar.getDayInChinese(),
    dayPillar: lunar.getDayInGanZhi(), term: lunar.getJieQi(),
    nextTerm: next.getName(), nextDate: nextMonth + ' 月 ' + nextDay + ' 日',
  };
}
