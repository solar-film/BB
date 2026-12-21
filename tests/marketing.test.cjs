const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function renderCards(marketing) {
    const current = { marketing, admin: { contacts: { total: 0 }, leads: { actual: 0 } } };
    const context = vm.createContext({
        dashboardData: [current], marketingTrendFilter: 'total', isDesktopSidebarCollapsed: false,
        renderFullscreenButton: () => '', setTimeout() {}
    });
    for (const file of ['js/helpers.js', 'js/pages/marketing.js']) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
    }
    const container = {};
    context.renderMarketingDeepDiveHTML(current, null, '', container);
    const cards = container.innerHTML.matchAll(/<article class="marketing-company-card is-(\w+)">([\s\S]*?)<\/article>/g);
    return Object.fromEntries(Array.from(cards, ([, key, html]) => [key, html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ')]));
}

test('only the company over budget shows the excess even when total spend is in budget', () => {
    const cards = renderCards({
        gfs: { actual: 20000, target: 40000 },
        mhl: { actual: 30000, target: 30000 },
        car: { actual: 24000, target: 16000 }
    });
    assert.match(cards.car, /ใช้ไป 150\.0% 24,000 \/ 16,000 เกินงบ 8,000 บาท/);
    for (const key of ['gfs', 'mhl']) {
        assert.match(cards[key], /ในงบ/);
        assert.doesNotMatch(cards[key], /เกินงบ/);
    }
});

test('all three companies can display different excess amounts without duplicate warnings', () => {
    const cards = renderCards({
        gfs: { actual: 21234, target: 20000 },
        mhl: { actual: 10000.25, target: 10000 },
        car: { actual: 5111, target: 5000 }
    });
    for (const [key, amount] of Object.entries({ gfs: '1,234', mhl: '0.25', car: '111' })) {
        assert.equal(cards[key].match(/เกินงบ/g)?.length, 1);
        assert.ok(cards[key].includes('เกินงบ ' + amount + ' บาท'));
        assert.doesNotMatch(cards[key], /ในงบ/);
    }
});

test('fractional budgets use the same whole-baht display as the spend and target', () => {
    const cards = renderCards({
        gfs: { actual: 12000, target: 10000.18 },
        mhl: { actual: 12000, target: 10000.82 },
        car: { actual: 0, target: 0 }
    });
    assert.match(cards.gfs, /เกินงบ 2,000 บาท/);
    assert.match(cards.mhl, /เกินงบ 1,999 บาท/);
});

test('no amount is flagged for an unset budget or a floating-point rounding remainder', () => {
    const cards = renderCards({
        gfs: { actual: 100, target: 0 },
        mhl: { actual: 0 },
        car: { actual: 0.1 + 0.2, target: 0.3 }
    });
    assert.doesNotMatch(Object.values(cards).join(' '), /เกินงบ/);
});
