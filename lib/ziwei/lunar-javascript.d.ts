declare module 'lunar-javascript' {
  class Lunar {
    getYear(): number;
    getMonth(): number;  // negative = leap month
    getDay(): number;
    getYearGan(): string;
    getYearZhi(): string;
    getMonthGan(): string;
    getMonthZhi(): string;
    getDayGan(): string;
    getDayZhi(): string;
    getMonthInChinese(): string;
    getDayInChinese(): string;
    getYearInGanZhi(): string;
    getDayInGanZhi(): string;
    getJieQi(): string;
    getNextJieQi(wholeDay?: boolean): { getName(): string; getSolar(): Solar };
  }

  class Solar {
    static fromYmd(year: number, month: number, day: number): Solar;
    getLunar(): Lunar;
    toYmd(): string;
  }

  const LunarUtil: {
    ZHI_HIDE_GAN: Record<string, string[]>;
    NAYIN: Record<string, string>;
    getXun(ganZhi: string): string;
    getXunKong(ganZhi: string): string;
  };

  export { LunarUtil, Solar };
}
