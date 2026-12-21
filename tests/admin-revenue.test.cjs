const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function harness() {
    const context = vm.createContext({});
    for (const file of ['js/helpers.js', 'js/data.js', 'js/pages/admin.js']) {
        vm.runInContext(fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8'), context);
    }
    return context;
}

function render(total, roll, label = 'ยอดขายม้วน (บาท)') {
    const app = harness();
    const rows = [];
    rows[146] = ['', '', 'ยอดขายรวม รายสัปดาห์', '', total];
    rows[155] = ['', '', label, '', roll];
    const split = app.readAdminSalesSplit(rows, 4);
    return app.renderAdminRevenueCard(app.cleanNumber(total), split);
}

test('admin sales divide the weekly total without counting roll sales twice', () => {
    const html = render('100,000.00', '24,800');
    assert.match(html, /100,000 <span>บาท/);
    assert.match(html, /ขายพร้อมติดตั้ง[\s\S]*75\.2%[\s\S]*75,200 <small>บาท/);
    assert.match(html, /ขายม้วน[\s\S]*24\.8%[\s\S]*24,800 <small>บาท/);
    assert.match(render('1,000.01', '500.25'), /499\.76 <small>บาท/);
});

test('missing cells and old sheets never imply that all sales included installation', () => {
    for (const html of [render(200, ''), render(200, 'กรอกตัวเลข'), render(200, '-'), render(200, 50, 'ยอดขายอื่น')]) {
        assert.match(html, /ยังไม่ได้ระบุยอดขายม้วน/);
        assert.equal(html.match(/<b>—<\/b>/g).length, 2);
        assert.doesNotMatch(html, /admin-revenue-bar|<em>/);
    }
});

test('zero roll sales, all roll sales and zero revenue are distinct', () => {
    assert.match(render(200, 0), /100\.0%[\s\S]*200 <small>บาท[\s\S]*0\.0%[\s\S]*0 <small>บาท/);
    assert.match(render(200, 200), /0\.0%[\s\S]*0 <small>บาท[\s\S]*100\.0%[\s\S]*200 <small>บาท/);
    assert.doesNotMatch(render(0, 0), /admin-revenue-bar|<em>|NaN|Infinity|ยังไม่ได้/);
});

test('invalid inputs do not produce a negative or misleading breakdown', () => {
    for (const html of [render(200, 201), render(200, '-20'), render(200, '#DIV/0!'), render(200, '1,2'), render('-', 0)]) {
        assert.match(html, /is-invalid/);
        assert.doesNotMatch(html, /admin-revenue-bar|<em>|NaN|Infinity/);
    }
});
