import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buildSidebarAuthorizationUrl,
  checkSidebarPermission,
  classifySidebarPermission,
  clearSidebarToken,
  pollSidebarToken,
  readSidebarAuthCallbackMessage,
  readSidebarToken,
  saveSidebarToken,
  sidebarTokenStorageKey,
  SIDEBAR_AUTH_CALLBACK_ORIGIN,
  SIDEBAR_AUTH_CALLBACK_TYPE,
  SidebarAuthorizationError,
} from "../src/host/sidebar-authorization.ts";

const uuid = "550e8400-e29b-41d4-a716-446655440000";
const response = (code: number, result: unknown = null) => ({
  ok: true,
  json: async () => ({ code, msg: "测试响应", result }),
}) as Response;

test("授权地址包含编码后的完整回调和本次 UUID", () => {
  const authorize = new URL(buildSidebarAuthorizationUrl(uuid));
  assert.equal(authorize.origin, "https://accounts.feishu.cn");
  assert.equal(authorize.searchParams.get("client_id"), "cli_9feb186350fe900e");
  assert.equal(authorize.searchParams.get("response_type"), "code");
  assert.equal(authorize.searchParams.get("redirect_uri"),
    "https://timeisv-web-test.lundong.com.cn/dayinbao.html?uuid=" + uuid);
});

test("只接收当前 iframe、可信来源和本次 UUID 的回跳消息", () => {
  const source = {} as Window;
  const data = { type: SIDEBAR_AUTH_CALLBACK_TYPE, phase: "status", outcome: "success", uuid };
  const event = { origin: SIDEBAR_AUTH_CALLBACK_ORIGIN, source, data } as MessageEvent;
  assert.deepEqual(readSidebarAuthCallbackMessage(event, source, uuid), data);
  assert.equal(readSidebarAuthCallbackMessage({ ...event, origin: "https://evil.example" }, source, uuid), null);
  assert.equal(readSidebarAuthCallbackMessage({ ...event, source: {} as Window }, source, uuid), null);
  assert.equal(readSidebarAuthCallbackMessage({ ...event, data: { ...data, uuid: "old-uuid" } }, source, uuid), null);
  assert.equal(readSidebarAuthCallbackMessage({ ...event, data: { ...data, outcome: "unknown" } }, source, uuid), null);
  assert.equal(readSidebarAuthCallbackMessage({ ...event, data: { ...data, uuid: "" } }, source, uuid), null);
});

test("拒绝授权后即使回跳页丢失 UUID，也能在当前可信 iframe 返回", () => {
  const source = {} as Window;
  const data = { type: SIDEBAR_AUTH_CALLBACK_TYPE, phase: "return", outcome: "failure", uuid: "" };
  assert.deepEqual(readSidebarAuthCallbackMessage({ origin: SIDEBAR_AUTH_CALLBACK_ORIGIN, source, data }, source, uuid), data);
});

test("JWT 按租户缓存，旧全局键不读取或迁移，清除不影响其他租户", () => {
  const map = new Map<string, string>();
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
  } as Storage;
  map.set("daoyinbao_user_info", "legacy.jwt.value");
  assert.equal(sidebarTokenStorageKey(" tenant-A "), "tenant-A_daoyinbao_user_info");
  assert.equal(readSidebarToken(storage, "tenant-A"), null);
  saveSidebarToken(storage, "tenant-A", "tenant-a.jwt.value");
  saveSidebarToken(storage, "tenant-B", "tenant-b.jwt.value");
  assert.equal(map.get("tenant-A_daoyinbao_user_info"), "tenant-a.jwt.value");
  assert.equal(readSidebarToken(storage, "tenant-A"), "tenant-a.jwt.value");
  assert.equal(readSidebarToken(storage, "tenant-B"), "tenant-b.jwt.value");
  clearSidebarToken(storage, "tenant-A");
  assert.equal(readSidebarToken(storage, "tenant-A"), null);
  assert.equal(readSidebarToken(storage, "tenant-B"), "tenant-b.jwt.value");
  assert.equal(map.get("daoyinbao_user_info"), "legacy.jwt.value");
  assert.throws(() => sidebarTokenStorageKey(" "), /无法获取租户信息/);
});

test("页面先获取租户 key，授权成功和失效时只操作本租户缓存", () => {
  const source = readFileSync(new URL("../src/App.vue", import.meta.url), "utf8");
  assert.match(source, /await bitable\.bridge\.getTenantKey\(\)/);
  assert.match(source, /readSidebarToken\(window\.localStorage, tenantKey\)/);
  assert.match(source, /saveSidebarToken\(window\.localStorage, attempt\.tenantKey, token\)/);
  assert.match(source, /clearSidebarToken\(window\.localStorage, tenantKey\)/);
  assert.match(source, /clearSidebarToken\(window\.localStorage, attempt\.tenantKey\)/);
});

test("权限请求带 Bearer JWT，并返回经过校验的套餐字段", async () => {
  let requestedUrl = "";
  let requestedOptions: RequestInit | undefined;
  const fetchImpl = (async (url: string, options: RequestInit) => {
    requestedUrl = url;
    requestedOptions = options;
    return response(0, { printBaoInstalled: true, orderType: 0, status: 0, purchased: false });
  }) as typeof fetch;
  const permission = await checkSidebarPermission("signed.jwt.value", undefined, fetchImpl);
  assert.match(requestedUrl, /\/sidebar\/permissions$/);
  assert.deepEqual(requestedOptions?.headers, { Authorization: "Bearer signed.jwt.value" });
  assert.deepEqual(permission, { printBaoInstalled: true, orderType: 0, status: 0 });
});

test("未安装优先提示安装，正式及试用有效放行，无订单和过期提示续费", () => {
  const cases = [
    [{ printBaoInstalled: false, orderType: 1, status: 0 }, "install"],
    [{ printBaoInstalled: false, orderType: 0, status: 1 }, "install"],
    [{ printBaoInstalled: true, orderType: 1, status: 0 }, "allowed"],
    [{ printBaoInstalled: true, orderType: 0, status: 0 }, "allowed"],
    [{ printBaoInstalled: true, orderType: 1, status: 1 }, "renew"],
    [{ printBaoInstalled: true, orderType: 0, status: 1 }, "renew"],
  ] as const;
  for (const [permission, decision] of cases) {
    assert.equal(classifySidebarPermission(permission), decision);
  }
});

test("权限结果缺字段或枚举值异常时拒绝放行", async () => {
  for (const result of [null, {}, { printBaoInstalled: true, status: 0 },
    { printBaoInstalled: "false", orderType: 0, status: 0 },
    { printBaoInstalled: true, orderType: 2, status: 0 },
    { printBaoInstalled: true, orderType: 1, status: 2 }]) {
    await assert.rejects(checkSidebarPermission("signed.jwt.value", undefined,
      (async () => response(0, result)) as typeof fetch), /套餐权限信息异常/);
  }
});

test("权限失效码单独识别，其他服务错误不当作失效", async () => {
  await assert.rejects(checkSidebarPermission("expired", undefined,
    (async () => response(99991663)) as typeof fetch),
  (error: unknown) => error instanceof SidebarAuthorizationError && error.code === 99991663);
  await assert.rejects(checkSidebarPermission("still-stored", undefined,
    (async () => { throw new Error("offline"); }) as typeof fetch), /offline/);
  await assert.rejects(checkSidebarPermission("still-stored", undefined,
    (async () => response(500)) as typeof fetch), /测试响应/);
});

test("安装与续费弹窗使用指定文案、复用客服地址并在新标签页打开", () => {
  const source = readFileSync(new URL("../src/App.vue", import.meta.url), "utf8");
  assert.match(source, /请先安装打印宝应用并购买套餐，才能正常使用功能/);
  assert.match(source, /您当前使用的套餐已过期/);
  assert.match(source, /authEntitlement === 'install' \? '安装应用' : '立即续费'/);
  assert.match(source, /https:\/\/ldkj\.feishu\.cn\/admin\/appCenter\/manage\/cli_9feb186350fe900e/);
  assert.match(source, /https:\/\/applink\.feishu\.cn\/client\/helpdesk\/open\?id=6872956746953736193&extra=/);
  assert.match(source, /ref="authEntitlementContactRef"[^>]*:href="customerServiceUrl"\s+target="_blank" rel="noopener noreferrer">联系客服<\/a>/);
  assert.match(source, /ref="authEntitlementActionRef"[^>]*:href="appManageUrl"\s+target="_blank" rel="noopener noreferrer">/);
});

test("登录提示保留登录按钮并提供新标签页安装应用入口", () => {
  const source = readFileSync(new URL("../src/App.vue", import.meta.url), "utf8");
  assert.match(source, /<a v-if="authState === 'login'" ref="authInstallLinkRef" class="button button-outline" :href="appManageUrl"\s+target="_blank" rel="noopener noreferrer">安装应用<\/a>/);
  assert.match(source, /<button v-else ref="authLoginButtonRef"[^>]*@click="feishuLogin">登录<\/button>/);
  assert.match(source, /authState\.value === "login"[\s\S]*active === authInstallLinkRef\.value[\s\S]*active === authLoginButtonRef\.value/);
});

test("所有提示弹窗底部按钮和套餐提示关闭按钮不显示蓝色焦点轮廓", () => {
  const source = readFileSync(new URL("../src/App.vue", import.meta.url), "utf8");
  assert.match(source, /\.authorization-overlay \.decision-actions \.button:focus-visible,\s*\.trial-renewal-close:focus-visible\s*\{ outline: none; \}/);
  assert.match(source, /ref="trialRenewalContactRef" class="button button-outline"/);
  assert.doesNotMatch(source, /trial-renewal-contact/);
});

test("权限接口失败显示固定提示、客服和重新加载入口", () => {
  const source = readFileSync(new URL("../src/App.vue", import.meta.url), "utf8");
  assert.match(source, /authErrorKind\.value = "permissions";[\s\S]*authState\.value = "error";/);
  assert.match(source, /authErrorKind === 'permissions' \? '权限校验失败，请稍后重试'/);
  assert.match(source, /authState === 'error' && authErrorKind === 'permissions'[\s\S]*:href="customerServiceUrl" target="_blank" rel="noopener noreferrer">联系客服<\/a>/);
  assert.match(source, /authState === 'error' && authErrorKind === 'permissions'" ref="authRetryButtonRef"[^>]*@click="reloadCurrentPage">重新加载<\/button>/);
  assert.match(source, /function reloadCurrentPage\(\)\s*\{\s*window\.location\.reload\(\);\s*\}/);
  assert.match(source, /authErrorKind\.value === "permissions"[\s\S]*active === first[\s\S]*active === last/);
  assert.match(source, /cause\.code === 99991663[\s\S]*authReason\.value = "expired"[\s\S]*authState\.value = "login"/);
});

test("缓存未命中后继续轮询，命中时返回 JWT", async () => {
  const calls: string[] = [];
  const fetchImpl = (async (url: string) => {
    calls.push(url);
    return calls.length === 1 ? response(404) : response(0, "signed.jwt.value");
  }) as typeof fetch;
  const token = await pollSidebarToken(uuid, new AbortController().signal, {
    fetchImpl, wait: async () => {},
  });
  assert.equal(token, "signed.jwt.value");
  assert.equal(calls.length, 2);
  assert.equal(new URL(calls[0]).searchParams.get("uuid"), uuid);
});

test("轮询超时与取消均不返回旧登录结果", async () => {
  let now = 0;
  await assert.rejects(pollSidebarToken(uuid, new AbortController().signal, {
    now: () => now,
    timeoutMs: 2000,
    wait: async (milliseconds) => { now += milliseconds; },
  }), /超时/);
  const controller = new AbortController();
  controller.abort(new Error("closed"));
  await assert.rejects(pollSidebarToken(uuid, controller.signal), /closed/);
});
