// 用法：先启动后端，再执行 node backend/scripts/api-smoke.mjs（可用 API_BASE 覆盖地址）
const BASE = process.env.API_BASE || 'http://127.0.0.1:8080';
let pass = 0, fail = 0;
const ok = (name, cond, extra='') => { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } };
async function api(method, path, body, token) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch (e) {}
  return { status: res.status, json };
}
const uname = 'demo_' + Date.now().toString(36).slice(-6);
let r = await api('POST', '/api/auth/register', { username: uname, password: 'secret123', nickname: '测试游客' });
ok('register', r.status === 200 && r.json?.code === 0 && r.json.data.token, uname);
const token = r.json?.data?.token;
const uid = r.json?.data?.user?.id;
r = await api('POST', '/api/auth/login', { username: uname, password: 'secret123' });
ok('login', r.status === 200 && r.json?.data?.token);
r = await api('POST', '/api/auth/login', { username: uname, password: 'wrongpass' });
ok('login wrong password -> 401', r.status === 401 && r.json?.code === 401, JSON.stringify(r.json));
r = await api('GET', '/api/auth/me', null, token);
ok('me', r.status === 200 && r.json?.data?.username === uname);
r = await api('GET', '/api/auth/me', null, 'bad.token.here');
ok('bad token -> 401', r.status === 401);
r = await api('GET', '/api/trips');
ok('trips without token -> 401', r.status === 401);

r = await api('POST', '/api/trips', { spotId: 'huanghelou', title: '周末黄鹤楼半日游', persona: '情侣', planDate: '2026-12-20', summary: '手动保存的测试行程', items: [
  { seq: 1, arriveTime: '09:00', title: '主楼登顶揽胜', stayMin: 50, queueMin: 10, tip: '先登顶' },
  { seq: 2, arriveTime: '10:20', title: '白云阁看江景', stayMin: 30, queueMin: 5, tip: '顺路' }
] }, token);
ok('create trip', r.status === 200 && r.json?.data?.id && r.json.data.items.length === 2, 'id=' + r.json?.data?.id);
const tripId = r.json?.data?.id;
r = await api('GET', '/api/trips', null, token);
ok('list trips', r.status === 200 && r.json?.data?.length === 1 && r.json.data[0].spotName === '黄鹤楼');

r = await api('POST', '/api/trips', { spotId: 'nope', title: 'x', items: [{ seq: 1, arriveTime: '09:00', title: 'a' }] }, token);
ok('create trip bad spot -> 404', r.status === 404);
r = await api('POST', '/api/trips', { spotId: 'huanghelou', title: '', items: [] }, token);
ok('create trip validation -> 400', r.status === 400 && /点位|标题/.test(r.json?.message || ''), r.json?.message);

r = await api('POST', '/api/footprints', { spotId: 'huanghelou', note: '第一次登黄鹤楼' }, token);
ok('footprint checkin', r.status === 200 && r.json?.data?.existed === false && r.json.data.visited === 1, r.json?.data?.stamp?.stampCode);
r = await api('POST', '/api/footprints', { spotId: 'huanghelou', note: '重复' }, token);
ok('footprint repeat idempotent', r.status === 200 && r.json?.data?.existed === true && r.json.data.visited === 1);
r = await api('GET', '/api/footprints', null, token);
ok('footprint summary', r.status === 200 && r.json?.data?.visited === 1 && r.json.data.total === 6 && r.json.data.stamps.length === 6);

r = await api('POST', '/api/subscriptions', { spotId: 'donghu', crowdThreshold: 75 }, token);
ok('subscribe', r.status === 200 && r.json?.data?.crowdThreshold === 75, 'id=' + r.json?.data?.id);
const subId = r.json?.data?.id;
r = await api('POST', '/api/subscriptions', { spotId: 'donghu', crowdThreshold: 90 }, token);
ok('subscribe upsert', r.status === 200 && r.json?.data?.id === subId && r.json.data.crowdThreshold === 90);
r = await api('GET', '/api/subscriptions', null, token);
ok('list subscriptions', r.status === 200 && r.json?.data?.length === 1);
r = await api('DELETE', '/api/subscriptions/' + subId, null, token);
ok('unsubscribe', r.status === 200);
r = await api('GET', '/api/subscriptions', null, token);
ok('list subscriptions empty', r.status === 200 && r.json?.data?.length === 0);

// Advisor
r = await api('POST', '/api/advisor/chat', { message: '今天天气怎么样，需要带伞吗？', spotId: 'huanghelou' }, token);
ok('advisor weather', r.status === 200 && r.json?.data?.intent === 'WEATHER' && /快照/.test(r.json.data.reply), r.json?.data?.reply?.slice(0, 40));
const convId = r.json?.data?.conversationId;
r = await api('POST', '/api/advisor/chat', { message: '现在人多吗？风险怎么样？', spotId: 'donghu', conversationId: convId }, token);
ok('advisor crowd', r.status === 200 && r.json?.data?.intent === 'CROWD' && /7800/.test(r.json.data.reply), r.json?.data?.intent);
r = await api('POST', '/api/advisor/chat', { message: '黄鹤楼介绍一下，有什么好玩的？', spotId: 'huanghelou', conversationId: convId }, token);
ok('advisor intro', r.status === 200 && r.json?.data?.intent === 'SPOT_INTRO' && /开放/.test(r.json.data.reply));
r = await api('POST', '/api/advisor/chat', { message: '帮我安排黄鹤楼半日游', spotId: 'huanghelou', conversationId: convId }, token);
ok('advisor trip draft', r.status === 200 && r.json?.data?.intent === 'TRIP_PLAN' && r.json.data.draft?.status === 'PENDING', 'draft=' + r.json?.data?.draft?.id);
const draftId = r.json?.data?.draft?.id;
ok('draft not yet in trips', (await api('GET', '/api/trips', null, token)).json.data.length === 1);

// another user cannot steal
const uname2 = 'other_' + Date.now().toString(36).slice(-5);
let r2 = await api('POST', '/api/auth/register', { username: uname2, password: 'secret123' });
const token2 = r2.json?.data?.token;
r = await api('GET', '/api/trips/' + tripId, null, token2);
ok('cross-user trip access -> 404', r.status === 404);
r = await api('POST', '/api/advisor/drafts/' + draftId + '/confirm', null, token2);
ok('cross-user draft confirm -> 404', r.status === 404);

r = await api('POST', '/api/advisor/drafts/' + draftId + '/confirm', null, token);
ok('confirm draft creates AI_DRAFT trip', r.status === 200 && r.json?.data?.trip?.source === 'AI_DRAFT' && r.json.data.trip.items.length === 3, 'trip=' + r.json?.data?.trip?.id);
const aiTripId = r.json?.data?.trip?.id;
r = await api('POST', '/api/advisor/drafts/' + draftId + '/confirm', null, token);
ok('confirm draft idempotent', r.status === 200 && r.json?.data?.trip?.id === aiTripId && r.json.data.draft?.status === 'CONFIRMED');
r = await api('GET', '/api/trips', null, token);
ok('trips now 2', r.status === 200 && r.json?.data?.length === 2 && r.json.data[0].spotName === '黄鹤楼');

r = await api('POST', '/api/advisor/chat', { message: '再帮我安排一下东湖一日游', spotId: 'donghu' }, token);
const draft2 = r.json?.data?.draft?.id;
r = await api('POST', '/api/advisor/drafts/' + draft2 + '/cancel', null, token);
ok('cancel draft', r.status === 200 && r.json?.data?.status === 'CANCELLED');
r = await api('POST', '/api/advisor/drafts/' + draft2 + '/confirm', null, token);
ok('confirm cancelled -> 409', r.status === 409);

r = await api('POST', '/api/advisor/chat', { message: '我的足迹里有哪些印章？', spotId: 'huanghelou' }, token);
ok('advisor footprint', r.status === 200 && r.json?.data?.intent === 'MY_FOOTPRINT' && /黄鹤楼/.test(r.json.data.reply));
r = await api('POST', '/api/advisor/chat', { message: '我的行程有哪些？', spotId: 'huanghelou' }, token);
ok('advisor my trips', r.status === 200 && r.json?.data?.intent === 'MY_TRIPS' && /2 条/.test(r.json.data.reply), r.json?.data?.reply);
r = await api('POST', '/api/advisor/chat', { message: '哪里吃饭不用排队？', spotId: 'huanghelou' }, token);
ok('advisor dining honest', r.status === 200 && r.json?.data?.intent === 'DINING' && /尚未接入/.test(r.json.data.reply));

// delete manual trip
r = await api('DELETE', '/api/trips/' + tripId, null, token);
ok('delete trip', r.status === 200);
r = await api('GET', '/api/trips/' + tripId, null, token);
ok('deleted trip -> 404', r.status === 404);
r = await api('GET', '/api/trips', null, token);
ok('trips now 1', r.status === 200 && r.json.data.length === 1);

// CORS preflight（前端 localhost / GitHub Pages 白名单）
const pre = await fetch(BASE + '/api/auth/login', { method: 'OPTIONS', headers: { Origin: 'http://127.0.0.1:8899', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,authorization' } });
ok('CORS preflight localhost', pre.status === 200 && (pre.headers.get('access-control-allow-origin') === 'http://127.0.0.1:8899'), 'status=' + pre.status + ' acao=' + pre.headers.get('access-control-allow-origin'));
const pre2 = await fetch(BASE + '/api/auth/login', { method: 'OPTIONS', headers: { Origin: 'https://fkzfz.github.io', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,authorization' } });
ok('CORS preflight pages', pre2.status === 200 && (pre2.headers.get('access-control-allow-origin') === 'https://fkzfz.github.io'), 'status=' + pre2.status);
const pre3 = await fetch(BASE + '/api/auth/login', { method: 'OPTIONS', headers: { Origin: 'https://evil.example.com', 'Access-Control-Request-Method': 'POST' } });
ok('CORS rejects unknown origin', pre3.status === 403, 'status=' + pre3.status);

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
