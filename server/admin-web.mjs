import { readFile } from 'node:fs/promises';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  CUSTOM_GAME_SETTINGS_FIELDS,
  GAME_DIFFICULTIES,
  GAME_GENERATORS,
  createGameSetupSettings,
} from '../src/features/network/game-setup.js';

const messages = {
  BOSS_EXIT_ROOT_STALE: 'Boss 出口记录与当前楼层不一致。请保留服务器窗口及错误码，勿强制关闭。',
  BOSS_EXIT_LEASE_STALE: 'Boss 出口未能和当前楼层同步。请保留服务器窗口及错误码，勿强制关闭。',
  ENOSPC: '磁盘空间不足。请保留服务器窗口，腾出空间后重试保存。',
  EDQUOT: '磁盘剩余配额不足。请保留服务器窗口，腾出空间后重试保存。',
  SAVE_OPERATION_BUSY: '另一个存档操作正在进行，请稍候。',
  SAVE_ACTIVE_DELETE_REFUSED: '请先切换到其他存档，再删除当前存档。',
  SAVE_SEED_LOCKED: '已有进度的存档不能更换种子或每日挑战标记，请创建新存档。',
  SAVE_NOT_FOUND: '这个存档不存在。',
  SAVE_IN_TRASH: '请先从回收站恢复此存档。',
  SAVE_JSON_INVALID: '存档索引内容无效，未载入或重建。请恢复私有目录的备份。',
  SAVE_PROGRESS_MISSING: '此存档有保存记录，但进度索引缺失。未创建新游戏，请恢复私有目录的备份。',
  PLAYABLE_LATEST_INVALID: '存档索引无效，未载入或重建。请恢复私有目录的备份。',
  SAVE_NAME_INVALID: '存档名称须为 1–60 个字符。',
  INVALID_GAME_SETUP: '配置无效，请检查输入范围。',
  SAVE_TICK_INTERVAL_INVALID: '自动回合间隔须为 1 到 60000 毫秒。',
  SAVE_LIMIT: '存档数量已达到上限。',
  CHECKPOINT_BUSY: '游戏正在处理交互，暂时无法保存。请完成当前交互后重试。',
  CHECKPOINT_RULES_STATE:
    '游戏规则状态未通过完整性检查，原存档未改动。请保留服务器窗口并报告错误码，不要重建或覆盖存档。',
  CHECKPOINT_RULES_STATE_LIQUID_BUSY: '正在处理液体交互，原存档未改动。请等待本回合结束再保存。',
  CHECKPOINT_RULES_STATE_LIQUID_TIMER: '液体计时器未通过校验，原存档未改动。请保留服务器窗口并报告错误码。',
  CHECKPOINT_RULES_STATE_LIQUID_SOURCE: '液体来源与楼层记录不一致，原存档未改动。请保留服务器窗口并报告错误码。',
  CHECKPOINT_ACTOR_ACTION_BUSY:
    '角色还有未完成的交互、传送或移动。请重新上线完成或关闭当前交互后再保存，原存档未改动。',
  CHECKPOINT_OWNED_WORLD_EFFECT_STATE:
    '场上有尚不支持完整保存的玩家效果，原存档未改动。请保留服务器并报告此错误码。',
  CHECKPOINT_WORLD_ENTITY_STATE:
    '楼层实体未能完整序列化，已拒绝不完整存档。原存档未改动，请保留服务器并报告此错误码。',
  CHECKPOINT_SCROLL_STATE: '激活卷轴状态不完整，未更改原存档。请让角色重新上线并关闭/完成卷轴交互后重试。',
  CHECKPOINT_WATER_TIMER_STATE:
    '背包物品的浸湿计时状态不完整，未更改原存档。请保留服务器窗口并报告此错误码。',
  CHECKPOINT_DATA_INVALID_PRIVATE_WATER_TIMER_LIST:
    '背包物品的浸湿计时记录无效，未更改原存档。请保留服务器窗口并报告此错误码。',
  CHECKPOINT_DATA_PRIVATE_WATER_TIMER_ITEM_IS_NOT_IN_INVEN:
    '浸湿计时物品与玩家背包记录不一致，未更改原存档。请保留服务器窗口并报告此错误码。',
  CHECKPOINT_DATA_PRIVATE_WATER_TIMER_HAS_INVALID_MUTE_MET:
    '浸湿回合数记录无效，未更改原存档。请保留服务器窗口并报告此错误码。',
  CHECKPOINT_DATA_INVALID_PRIVATE_WATER_TIMER_POSITIONS:
    '浸湿计时物品的楼层位置记录无效，未更改原存档。请保留服务器窗口并报告此错误码。',
  CHARACTER_CREATION_PENDING: '有新玩家正在选择职业，请等待其选择或取消后再保存。',
};
export async function createAdminWebHandler(manager) {
  const token = randomBytes(32).toString('hex');
  const files = new Map(
    await Promise.all(
      [
        ['/', 'index.html', 'text/html; charset=utf-8'],
        ['/app.js', 'app.js', 'text/javascript; charset=utf-8'],
        ['/style.css', 'style.css', 'text/css; charset=utf-8'],
      ].map(async ([path, file, type]) => [
        path,
        { type, bytes: await readFile(new URL('./webui/' + file, import.meta.url)) },
      ]),
    ),
  );
  const send = (response, status, value, type = 'application/json; charset=utf-8') => {
    if (response.destroyed || response.writableEnded) return;
    const bytes = Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value));
    response.writeHead(status, {
      'Content-Type': type,
      'Content-Length': bytes.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    });
    response.end(bytes);
  };
  const readBody = async (request) => {
    const chunks = [];
    let bytes = 0;
    for await (const chunk of request) {
      bytes += chunk.length;
      if (bytes > 64 * 1024) throw Object.assign(new Error(), { code: 'REQUEST_TOO_LARGE' });
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  };
  return (request, response) => {
    if (request.url !== '/server' && !request.url?.startsWith('/server/')) return false;
    void (async () => {
      const authority = request.headers.host,
        port = request.socket.localPort;
      if (
        !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress) ||
        ![`127.0.0.1:${port}`, `localhost:${port}`].includes(authority) ||
        (request.headers.origin && request.headers.origin !== `http://${authority}`) ||
        !['same-origin', 'none', undefined].includes(request.headers['sec-fetch-site'])
      )
        return send(response, 403, { error: '只能从本机管理页面访问。' });
      const path = new URL(request.url, 'http://localhost').pathname.replace(/^\/server/, '') || '/';
      if (request.method === 'GET' && files.has(path)) {
        const file = files.get(path);
        return send(response, 200, file.bytes, file.type);
      }
      if (request.method === 'GET' && path === '/api/state')
        return send(response, 200, {
          ...(await manager.state()),
          csrf: token,
          schema: {
            fields: CUSTOM_GAME_SETTINGS_FIELDS,
            difficulties: GAME_DIFFICULTIES,
            generators: GAME_GENERATORS,
            presets: Object.fromEntries(
              GAME_DIFFICULTIES.map((name) => [name, createGameSetupSettings(name)]),
            ),
          },
        });
      if (request.method !== 'POST') return send(response, 404, { error: '页面不存在。' });
      const provided = request.headers['x-dungeon-admin'];
      if (
        typeof provided !== 'string' ||
        provided.length !== token.length ||
        !timingSafeEqual(Buffer.from(provided), Buffer.from(token)) ||
        !request.headers['content-type']?.startsWith('application/json')
      )
        return send(response, 403, { error: '请刷新管理页后重试。' });
      const input = await readBody(request);
      if (!input || typeof input !== 'object' || Array.isArray(input))
        return send(response, 400, { error: '请求格式无效。' });
      let result;
      if (path === '/api/save') result = await manager.save();
      else if (path === '/api/create') result = await manager.create(input);
      else if (path === '/api/switch') result = await manager.switch(input.id);
      else if (path === '/api/update') result = await manager.update(input.id, input);
      else if (path === '/api/delete') result = await manager.trash(input.id);
      else if (path === '/api/restore') result = await manager.restore(input.id);
      else return send(response, 404, { error: '操作不存在。' });
      send(response, 200, { ok: true, result: result ?? null });
    })().catch((error) => {
      const code = error.code ?? 'ADMIN_OPERATION_FAILED',
        line = /^CHECKPOINT_RULES_STATE_L(\d{1,6})$/.exec(code)?.[1],
        errorMessage =
          messages[code] ??
          (line
            ? `游戏规则校验未通过，原存档未更改（host-checkpoint.js:${line}）。请保留服务器窗口并报告此错误码。`
            : `操作未完成（${code}），已保留原存档，请查看服务器窗口。`);
      send(response, 400, { code, error: errorMessage });
    });
    return true;
  };
}
