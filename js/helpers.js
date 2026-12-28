// Utility helpers shared across all dashboard pages.
function parseCSV(text) {
    let p = '', row = [''], ret = [row], i = 0, r = 0, s = !0, l;
    for (l of text) {
        if ('"' === l) { if (s && l === p) row[i] += l; s = !s; }
        else if (',' === l && s) l = row[++i] = '';
        else if ('\n' === l && s) { if ('\r' === p) row[i] = row[i].slice(0, -1); row = ret[++r] = [l = '']; i = 0; }
        else row[i] += l; p = l;
    }
    return ret;
}

function formatCurrency(value) { return new Intl.NumberFormat('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value); }
function formatBaht(value) { return formatCurrency(value); }
function formatPercent(value) { const num = parseFloat(value); if (isNaN(num) || !isFinite(num)) return '0.0%'; return num.toFixed(1) + '%'; }
function formatNumber(value) { return new Intl.NumberFormat('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(Math.round(value)); }
function cleanNumber(str) {
    if (!str) return 0;
    const cleaned = String(str).replace(/[^\d.-]/g, '');
    return parseFloat(cleaned) || 0;
}

function hasFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
}

function getTotalSalesTarget(data) {
    const companyTarget = (data?.gfs?.target || 0) + (data?.mhl?.target || 0) + (data?.car?.target || 0);
    if (hasFiniteNumber(data?.salesTargetTotal) && (data.salesTargetTotal > 0 || companyTarget === 0)) {
        return data.salesTargetTotal;
    }
    return companyTarget;
}

function getTotalSalesActual(data) {
    const companyActual = (data?.gfs?.actual || 0) + (data?.mhl?.actual || 0) + (data?.car?.actual || 0);
    if (hasFiniteNumber(data?.salesActualTotal) && (data.salesActualTotal > 0 || companyActual === 0)) {
        return data.salesActualTotal;
    }
    return companyActual;
}

function normalizeSalesRepData(rep) {
    const derivedMeets = (rep.newMeets || 0) + (rep.oldMeets || 0);
    const derivedInstalls = (rep.newInstalls || 0) + (rep.oldInstalls || 0);
    const derivedSales = (rep.newSales || 0) + (rep.oldSales || 0) + (rep.noInstallSales || 0);
    const meets = derivedMeets > 0 ? derivedMeets : rep.meets;
    const installsLooksLikeSales = rep.installs > 1000 && derivedInstalls > 0;
    const installs = installsLooksLikeSales ? derivedInstalls : rep.installs;
    const sales = rep.sales > 0 ? rep.sales : derivedSales;

    return {
        ...rep,
        meets,
        installs,
        sales,
        sr: meets > 0 ? (installs / meets) * 100 : 0
    };
}

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[char]));
}

const escapeAttr = escapeHTML;

function extractMonthGroup(dateRangeStr) {
    const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    let foundMonth = '';
    const tokens = dateRangeStr.split(/[\s\-–]+/);
    for (let i = tokens.length - 1; i >= 0; i--) {
        const month = tokens[i].endsWith('.') ? tokens[i] : tokens[i] + '.';
        if (months.includes(month)) { foundMonth = month; break; }
    }
    if (foundMonth) {
        const yearMatch = dateRangeStr.match(/(20\d{2}|25\d{2})/);
        return `${foundMonth} ${yearMatch ? yearMatch[0] : '2026'}`;
    }
    return dateRangeStr; 
}

function destroyAllCharts() {
    Object.values(charts).forEach(c => { if (c) c.destroy(); });
    charts = {};
}

function groupOverviewSales(weeks) {
    const months = new Map();
    const keys = ["total", "gfs", "mhl", "car"];
    for (const week of weeks) {
        const label = extractMonthGroup(week.dateRange);
        if (!months.has(label)) {
            months.set(label, { label, ...Object.fromEntries(keys.map(key => [key, { actual: 0, target: 0 }])) });
        }
        const month = months.get(label);
        month.total.actual += getTotalSalesActual(week);
        month.total.target += getTotalSalesTarget(week);
        for (const key of keys.slice(1)) {
            month[key].actual += week[key]?.actual || 0;
            month[key].target += week[key]?.target || 0;
        }
        if (week.overviewMonthlySales) month.source = week.overviewMonthlySales;
    }
    for (const month of months.values()) {
        for (const key of keys) {
            const source = month.source?.[key];
            if (Number.isFinite(source?.actual)) month[key].actual = source.actual;
            if (Number.isFinite(source?.target)) month[key].target = source.target;
        }
    }
    return months;
}

function calculateMetrics(current) {
    const YEARLY_TARGET = 100000000;
    const cIdx = dashboardData.findIndex(d => d.id === selectedId);
    // ยอดขายสะสมปีนี้ = ผลรวมยอดขายทุกเดือน ถึง Week ที่เลือก
    const ytdData = dashboardData.slice(0, cIdx + 1);
    let ytdActual = ytdData.reduce((s, d) => s + getTotalSalesActual(d), 0);
    const monthGroup = extractMonthGroup(current.dateRange);
    const monthly = groupOverviewSales(dashboardData).get(monthGroup)?.total;
    const mTarget = monthly?.target || 0;
    const mActual = monthly?.actual || 0;
    const prev = cIdx > 0 ? dashboardData[cIdx - 1] : null;
    const wT = getTotalSalesTarget(current);
    const wA = getTotalSalesActual(current);
    const pA = prev ? getTotalSalesActual(prev) : 0;
    const growth = pA > 0 ? ((wA - pA) / pA) * 100 : 0;
    const mkS = current.marketing.gfs.actual + current.marketing.mhl.actual + current.marketing.car.actual;
    
    return { ytd: { t: YEARLY_TARGET, a: ytdActual, p: (ytdActual/YEARLY_TARGET)*100 }, monthly: { t: mTarget, a: mActual, p: mTarget > 0 ? (mActual/mTarget)*100 : 0, label: monthGroup }, weekly: { t: wT, a: wA, p: (wA/(wT || 1))*100, g: growth, r: mkS > 0 ? (wA/mkS).toFixed(1) : 0 } };
}

function getStatusBadge(prog) {
    const color = prog >= 100 ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-amber-50 text-amber-600 border-amber-200';
    return `<span class="px-2 py-0.5 ${color} border rounded-lg text-sm font-black">${prog.toFixed(1)}%</span>`;
}

function checkSentiment(text) {
    if (!text) return 'neutral';
    const pos = text.match(/ดี|ประทับใจ|เยี่ยม|ok|ตรงเวลา|เรียบร้อย|สุภาพ|รวดเร็ว|ไว|แนะนำ|พอใจ/i);
    const neg = text.match(/แย่|คอมเพลน|ตำหนิ|ปัญหา|แก้ไข|ช้า|ปรับปรุง|ไม่ดี|รอนาน/i);
    if (neg) return 'negative';
    if (pos) return 'positive';
    return 'neutral';
}

function getSentimentIcon(type, size = 'w-5 h-5') {
    if (type === 'positive') return `<i data-lucide="smile" class="${size} text-emerald-500"></i>`;
    if (type === 'negative') return `<i data-lucide="frown" class="${size} text-red-500"></i>`;
    return `<i data-lucide="meh" class="${size} text-slate-400"></i>`;
}
