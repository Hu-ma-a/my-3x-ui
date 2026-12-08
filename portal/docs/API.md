# 用户门户 API 文档

本文档根据当前代码中的路由（`src/api/routes.js`）、请求参数校验和服务层实现整理，覆盖用户门户、管理后台、支付回调与静态资源约定。

- 适用于门户版本：`v1.1.x`
- 文档中的金额字段统一为整数「分」（`amountCents`），前端按门户货币设置换算展示
- 时间字段统一为毫秒级 Unix 时间戳（`Date.now()`）

---

## 目录

1. [通用约定](#1-通用约定)
2. [错误码](#2-错误码)
3. [数据结构](#3-数据结构)
4. [公开接口](#4-公开接口)
5. [用户接口（需登录）](#5-用户接口需登录)
6. [管理员接口（role=admin）](#6-管理员接口roleadmin)
7. [支付回调接口](#7-支付回调接口)
8. [状态与枚举](#8-状态与枚举)
9. [调用示例](#9-调用示例)
10. [兼容性与变更](#10-兼容性与变更)

---

## 1. 通用约定

### 1.1 Base URL

- 本地：`http://127.0.0.1:8090`
- 生产：`https://portal.example.com`（nginx 反向代理到门户，不直接暴露 8090）

所有 API 均以 `/api` 开头。

### 1.2 响应信封

成功：

```json
{
  "ok": true,
  "data": {}
}
```

失败：

```json
{
  "ok": false,
  "error": {
    "code": "validation_error",
    "message": "用户名长度需为 3–32 个字符"
  }
}
```

- 除支付回调外，接口始终返回 JSON；
- 支付回调接口返回纯文本 `success` / `fail`（详见 §7）。

### 1.3 认证

- 登录/注册成功后服务端设置 Cookie：
  - 名称：`portal_session`
  - 属性：`HttpOnly; SameSite=Lax; Path=/`；HTTPS 下追加 `Secure`
  - 有效期：7 天
- 需要登录的接口带上该 Cookie；
- 前端 SPA 使用 hash 路由，所有请求同源。

### 1.4 CSRF

对**会修改状态**的请求（`POST` / `PUT` / `PATCH` / `DELETE`），除以下例外，都必须带请求头：

```http
X-CSRF-Token: <csrfToken>
```

`csrfToken` 来源：

- 登录/注册响应里的 `data.csrfToken`；
- 或 `GET /api/me` 返回的 `data.csrfToken`。

例外（无需 CSRF）：

- `POST /api/auth/login`
- `POST /api/auth/register`
- `POST /api/auth/logout`
- `POST /api/payment/notify/:provider`

同时服务端会校验 `Origin` / `Referer` 的 host 与当前请求 host 一致，防止跨站提交。

### 1.5 角色与权限

| 角色 | 说明 |
|---|---|
| `user` | 普通用户，可购买、充值、兑换、管理自己的账号 |
| `admin` | 管理员，可访问 `/api/admin/*` |
| 最高权限管理员 | 管理员中 **ID 最小（第一个创建）** 的账号；只有它可以管理其他管理员，并且只有它可以查看/修改「门户域名」配置 |

普通管理员不能新增/禁用/删除/重置其他管理员；这些接口会返回 `forbidden`。

### 1.6 分页

列表接口通用参数：

| 参数 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `page` | int | 1 | 页码，从 1 开始 |
| `pageSize` | int | 20 | 每页条数，最大 100 |

分页响应：

```json
{
  "items": [],
  "total": 0,
  "page": 1,
  "pageSize": 20
}
```

### 1.7 校验与限流

- 用户名：3–32 位，仅 `a-zA-Z0-9_.-`
- 密码：8–72 位
- 邮箱：可选，合法邮箱，唯一
- 登录失败限流：同一 `IP + 用户名` 在 15 分钟内最多失败 5 次，超出返回 `too_many_attempts`（429）
- 注册验证码：服务端生成算术题，5 分钟有效、最多尝试 5 次、一次性使用

---

## 2. 错误码

| HTTP | code | 说明 |
|---|---|---|
| 400 | `validation_error` | 参数校验失败 |
| 400 | `registration_closed` | 当前未开放注册 |
| 400 | `captcha_required` | 注册缺少验证码 |
| 400 | `captcha_invalid` | 验证码错误 / 过期 / 已使用 |
| 400 | `invalid_status` | 订单状态不允许当前操作 |
| 400 | `insufficient_balance` | 余额不足 |
| 400 | `provider_unavailable` | 支付方式不可用或未配置 |
| 400 | `plan_disabled` | 套餐已下架 |
| 400 | `no_inbound` | 面板没有可用入站 |
| 400 | `invalid_password` | 当前密码不正确 |
| 400 | `redeem_invalid` | 充值码无效 / 已使用 / 已撤销 |
| 400 | `redeem_expired` | 充值码已过期 |
| 400 | `redeem_not_revocable` | 充值码当前状态不可撤销 |
| 400 | `update_unavailable` / `update_not_configured` / `update_runner_unavailable` | 当前部署方式不支持 / 未配置更新源 / 更新服务未运行 |
| 401 | `unauthorized` | 未登录或会话失效 |
| 401 | `invalid_credentials` | 用户名或密码错误 |
| 403 | `forbidden` | 无权限（含跨站来源校验、普通管理员越权） |
| 403 | `csrf_invalid` | CSRF Token 缺失或错误 |
| 403 | `account_disabled` / `account_banned` | 账号被禁用 / 封禁 |
| 404 | `not_found` | 接口或资源不存在 |
| 404 | `user_not_found` / `admin_not_found` / `plan_not_found` / `redeem_not_found` | 具体资源不存在 |
| 409 | `username_taken` / `email_taken` | 用户名 / 邮箱已占用 |
| 409 | `update_busy` | 已有更新任务排队中 |
| 413 | `payload_too_large` | 请求体超过 1MB |
| 429 | `too_many_attempts` | 操作过于频繁（登录限流） |
| 500 | `internal_error` | 服务端内部错误 |

---

## 3. 数据结构

### 3.1 User

```json
{
  "id": 2,
  "uid": "U3F8K2M9Q",
  "inviteCode": "INV7K3M2Q",
  "invitedBy": null,
  "username": "alice",
  "email": "alice@example.com",
  "role": "user",
  "status": "active",
  "balanceCents": 3000,
  "clientEmail": "alice@example.com",
  "clientEnabled": true,
  "subId": "a1b2c3d4e5f6",
  "planId": 1,
  "planName": "标准套餐",
  "planStartedAt": 1700000000000,
  "planExpiresAt": 1702592000000,
  "totalBytes": 536870912000,
  "clientLimit": 3,
  "createdAt": 1700000000000,
  "lastLoginAt": 1700000000000
}
```

| 字段 | 说明 |
|---|---|
| `uid` | 用户唯一 UID，注册/创建时自动生成 |
| `inviteCode` | 本人邀请码 |
| `invitedBy` | 邀请人用户 ID（通过邀请码注册时记录） |
| `status` | `active` / `disabled` / `banned` |
| `clientEmail` | 在 3x-ui 面板中的客户端 email，未开通前为 `null` |
| `clientEnabled` | 面板客户端当前是否启用 |
| `plan*` / `totalBytes` / `clientLimit` | 最近一次购买套餐的快照 |

### 3.2 Plan

```json
{
  "id": 1,
  "name": "标准套餐",
  "description": "适合日常使用",
  "priceCents": 2990,
  "days": 30,
  "periodLabel": "期",
  "features": ["500 GB 流量额度", "30 天有效期", "支付成功后自动开通"],
  "trafficGb": 500,
  "trafficBytes": 536870912000,
  "deviceLimit": 3,
  "inboundIds": [1],
  "enabled": true,
  "featured": true,
  "sort": 0,
  "createdAt": 1700000000000,
  "updatedAt": 1700000000000
}
```

### 3.3 Order

```json
{
  "id": 12,
  "orderNo": "P20261126123045ABCDEF",
  "kind": "plan",
  "userId": 2,
  "username": "alice",
  "planId": 1,
  "planName": "标准套餐",
  "amountCents": 2990,
  "status": "provisioned",
  "provider": "balance",
  "payUrl": null,
  "providerTradeNo": "BALANCE",
  "paidAt": 1700000000000,
  "provisionedAt": 1700000000000,
  "provisionError": null,
  "createdAt": 1700000000000,
  "updatedAt": 1700000000000
}
```

### 3.4 RedeemKey（充值码）

```json
{
  "id": 1,
  "code": "P-A1B2-C3D4-E5F6",
  "maskedCode": "P-****-****-E5F6",
  "amountCents": 1000,
  "status": "unused",
  "note": "活动",
  "batch": "BABCDEF",
  "createdAt": 1700000000000,
  "expiresAt": null,
  "usedBy": null,
  "usedByName": "",
  "usedAt": null
}
```

`status`：`unused` / `used` / `revoked`。

### 3.5 LiveStatus（订阅实时状态）

```json
{
  "available": true,
  "enabled": true,
  "expiresAt": 1702592000000,
  "totalBytes": 536870912000,
  "usedBytes": 10737418240,
  "remainingBytes": 526133493760,
  "deviceLimit": 3,
  "subId": "a1b2c3d4e5f6",
  "subscriptionUrl": "https://sub.example.com/sub/a1b2c3d4e5f6",
  "links": ["vless://..."],
  "error": null
}
```

- 未购买时 `available: true, enabled: false`；
- 面板数据读取失败时 `available: false`，`error` 给出原因。

### 3.6 SettingsItem

```json
{
  "key": "portal.name",
  "group": "门户",
  "label": "门户名称",
  "type": "string",
  "value": "示例云用户中心"
}
```

密钥类型（`secret`）返回：

```json
{ "key": "xui.apiToken", "value": "", "hasValue": true, "type": "secret", "label": "API Token" }
```

### 3.7 AdminOverview

```json
{
  "users": { "total": 120, "active": 118 },
  "plans": { "total": 4, "enabled": 3 },
  "orders": { "total": 500, "pending": 3, "today": 12 },
  "revenue": { "totalCents": 1200000, "todayCents": 30000, "monthCents": 200000 },
  "recharges": { "totalCents": 500000, "todayCents": 10000 }
}
```

### 3.8 UpdateStatus

```json
{
  "currentVersion": "1.1.6",
  "latestVersion": "1.1.7",
  "upToDate": false,
  "releaseTag": "portal-v1.1.7",
  "releaseUrl": "https://github.com/OWNER/REPO/releases/tag/portal-v1.1.7",
  "checkedAt": 1700000000000,
  "deployMode": "systemd",
  "canApply": true,
  "repo": "OWNER/REPO",
  "mirrorConfigured": false,
  "installScriptPath": "/opt/portal/scripts/install.sh",
  "pending": false,
  "requestStale": false,
  "request": null,
  "runner": { "lastHeartbeatAt": 1700000000000, "healthy": true, "lastAction": "check" },
  "result": { "status": "checked", "message": "", "at": 1700000000000, "latestTag": "portal-v1.1.7" }
}
```

---

## 4. 公开接口

### 4.1 健康检查

```http
GET /api/health
```

返回：

```json
{ "status": "ok", "version": "1.0.0", "time": 1700000000000 }
```

### 4.2 公共配置

```http
GET /api/config
```

返回：

```json
{
  "portalName": "示例云用户中心",
  "registrationEnabled": true,
  "currency": "CNY",
  "providers": [
    { "id": "balance", "label": "余额支付", "kind": "balance" },
    { "id": "mock", "label": "模拟支付（测试）", "kind": "mock" },
    { "id": "epay", "label": "支付宝 / 微信（易支付）", "kind": "redirect" }
  ],
  "manualInstructions": "请完成转账后联系管理员确认订单。",
  "minRechargeCents": 100,
  "maxRechargeCents": 1000000
}
```

### 4.3 套餐列表

```http
GET /api/plans
```

仅返回 `enabled=true` 的套餐：

```json
{ "plans": [ { "id": 1, "name": "标准套餐", "priceCents": 2990, "...": "..." } ] }
```

### 4.4 获取注册验证码

```http
GET /api/auth/captcha
```

返回：

```json
{
  "captchaId": "a1b2c3d4e5f6",
  "question": "3 + 5 = ?",
  "expiresIn": 300
}
```

- 5 分钟有效；
- 一次性使用；
- 注册时必须回传 `captchaId` 与 `captchaAnswer`。

### 4.5 注册

```http
POST /api/auth/register
Content-Type: application/json
```

请求：

```json
{
  "username": "alice",
  "email": "alice@example.com",
  "password": "password123",
  "captchaId": "a1b2c3d4e5f6",
  "captchaAnswer": "8",
  "inviteCode": "INV7K3M2Q"
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `username` | 是 | 3–32 位，仅 `a-zA-Z0-9_.-` |
| `email` | 否 | 合法邮箱，唯一 |
| `password` | 是 | 8–72 位 |
| `captchaId` | 是 | 验证码 ID |
| `captchaAnswer` | 是 | 验证码计算结果 |
| `inviteCode` | 否 | 他人邀请码，不区分大小写；无效会拒绝注册 |

成功：设置 `portal_session` Cookie，返回：

```json
{
  "user": { "...": "User" },
  "csrfToken": "csrf-token-value"
}
```

失败码：`registration_closed`、`captcha_required`、`captcha_invalid`、`username_taken`、`email_taken`、`validation_error`。

### 4.6 登录

```http
POST /api/auth/login
Content-Type: application/json
```

请求：

```json
{ "username": "alice", "password": "password123" }
```

成功：设置 `portal_session` Cookie，返回：

```json
{
  "user": { "...": "User" },
  "csrfToken": "csrf-token-value"
}
```

失败：`invalid_credentials`（401）、`account_disabled` / `account_banned`（403）、`too_many_attempts`（429）。

### 4.7 退出登录

```http
POST /api/auth/logout
```

成功：`{ "ok": true }`，并清除会话 Cookie。

---

## 5. 用户接口（需登录）

> 以下接口需要 `portal_session` Cookie；修改类请求需要 `X-CSRF-Token`。

### 5.1 当前用户信息

```http
GET /api/me
```

返回：

```json
{
  "user": { "...": "User" },
  "csrfToken": "csrf-token-value",
  "live": { "...": "LiveStatus" },
  "recentOrders": [ { "...": "Order" } ]
}
```

### 5.2 订阅实时状态

```http
GET /api/me/subscription
```

返回 `LiveStatus` 相关字段（`subId`、`subscriptionUrl`、`links`、`expiresAt`、`remainingBytes`、`available`、`enabled`、`error`）。

### 5.3 我的订单

```http
GET /api/me/orders?page=1&pageSize=20&kind=plan|recharge
```

返回分页 `Order`。

### 5.4 订单详情

```http
GET /api/me/orders/:orderNo
```

返回 `Order`；不存在或不属于当前用户返回 `not_found`。

### 5.5 购买套餐

```http
POST /api/me/purchase
```

请求：

```json
{
  "planId": 1,
  "method": "balance",
  "provider": ""
}
```

| 字段 | 说明 |
|---|---|
| `planId` | 套餐 ID |
| `method` | `balance`（余额支付）或 `online`（在线支付） |
| `provider` | 在线支付时必填：`mock` / `manual` / `epay` |

余额支付成功返回：

```json
{
  "order": { "...": "Order" },
  "payment": { "type": "balance", "payUrl": null, "instructions": null }
}
```

在线支付返回 `payment`：

```json
{ "type": "redirect", "payUrl": "https://pay.example.com/submit.php?..." }
```

或：

```json
{ "type": "manual", "instructions": "请完成转账后联系管理员确认订单。" }
```

失败码：`plan_not_found`、`plan_disabled`、`insufficient_balance`、`provider_unavailable`、`xui_unavailable`。

### 5.6 在线充值

```http
POST /api/me/recharge
```

请求：

```json
{ "amountCents": 10000, "provider": "epay" }
```

成功结构同购买（`order.kind = "recharge"`），失败码含 `validation_error`、`provider_unavailable`。

### 5.7 充值码兑换

```http
POST /api/me/redeem
```

请求：

```json
{ "code": "P-A1B2-C3D4-E5F6" }
```

- 不区分大小写，横杠可省略；
- 每个充值码只能使用一次。

成功：

```json
{
  "ok": true,
  "amountCents": 1000,
  "balanceCents": 5000,
  "orderNo": "R20261126123045ABCDEF"
}
```

失败码：`redeem_invalid`、`redeem_expired`、`validation_error`。

### 5.8 模拟支付完成

```http
POST /api/me/payments/:orderNo/mock-complete
```

仅 `provider=mock` 且订单 `pending` 时可用；返回最终 `Order`。

失败码：`not_found`、`invalid_provider`、`invalid_status`。

### 5.9 修改密码

```http
POST /api/me/password
```

请求：

```json
{ "currentPassword": "old-password", "newPassword": "new-password-123" }
```

成功：`{ "ok": true }`。

- 修改成功后**所有会话（包括当前设备）立即失效**，需要用新密码重新登录；
- 失败码：`invalid_password`、`validation_error`。

---

## 6. 管理员接口（role=admin）

> 需要管理员登录；写入接口需要 `X-CSRF-Token`。
> 标注「最高权限」的接口只有第一个管理员账号（ID 最小的 admin）可以调用。

### 6.1 概览

```http
GET /api/admin/overview
```

返回 `AdminOverview`。

### 6.2 用户管理

#### 用户列表

```http
GET /api/admin/users?query=&status=&page=1&pageSize=20
```

| 参数 | 说明 |
|---|---|
| `query` | 匹配用户名 / 邮箱等 |
| `status` | `active` / `disabled` / `banned` |

返回分页 `User`。

#### 新增用户

```http
POST /api/admin/users
```

请求：

```json
{ "username": "bob", "password": "password123", "email": "bob@example.com" }
```

成功：`User`（自动分配 `uid` 与 `inviteCode`）。

失败码：`username_taken`、`email_taken`、`validation_error`。

#### 用户详情

```http
GET /api/admin/users/:id
```

返回：

```json
{ "user": { "...": "User" }, "orders": [ { "...": "Order" } ], "live": { "...": "LiveStatus" } }
```

#### 调整状态（封禁 / 禁用 / 恢复）

```http
POST /api/admin/users/:id/status
```

请求：

```json
{ "status": "active" }
```

`status` 可选：`active`、`disabled`、`banned`。

- 非 `active` 会立即踢下线；
- 同步禁用 3x-ui 面板客户端；恢复时仅在套餐有效时重新启用；
- 管理员账号不能通过这个接口操作。

#### 调整余额

```http
POST /api/admin/users/:id/balance
```

请求：

```json
{ "deltaCents": 1000, "note": "活动补偿" }
```

正数增加、负数扣减，金额不能为 0。返回更新后的 `User`。

#### 重置用户密码

```http
POST /api/admin/users/:id/reset-password
```

请求：

```json
{ "newPassword": "new-password-123" }
```

返回 `{ "ok": true }`；该用户其它会话失效。

#### 删除用户

```http
DELETE /api/admin/users/:id
```

- 永久删除用户及其订单、会话；
- 不能删除管理员账号；
- 不会自动删除面板里已开通的客户端。

返回 `{ "ok": true }`。

### 6.3 管理员管理

#### 管理员列表

```http
GET /api/admin/admins
```

返回：

```json
{
  "items": [ { "...": "User", "isSelf": true, "isSuper": true } ],
  "primaryAdminId": 1,
  "isSuperAdmin": true,
  "canManageAdmins": true
}
```

#### 新增管理员（最高权限）

```http
POST /api/admin/admins
```

请求：

```json
{ "username": "admin2", "password": "password123", "email": "admin2@example.com" }
```

仅最高权限管理员可调用。

#### 启用 / 禁用管理员（最高权限）

```http
POST /api/admin/admins/:id/status
```

请求：`{ "status": "active" | "disabled" }`

- 第一个管理员（最高权限）不可被禁用；
- 不能禁用当前登录账号；
- 至少保留一个可用管理员。

#### 重置管理员密码（最高权限）

```http
POST /api/admin/admins/:id/password
```

请求：`{ "newPassword": "new-password-123" }`

#### 删除管理员（最高权限）

```http
DELETE /api/admin/admins/:id
```

- 不能删除自己；
- 最高权限账号不可删除。

### 6.4 套餐管理

#### 列表

```http
GET /api/admin/plans
```

返回全部套餐（含 disabled）：

```json
{ "items": [ { "...": "Plan" } ] }
```

#### 新建套餐

```http
POST /api/admin/plans
```

请求：

```json
{
  "name": "标准套餐",
  "description": "适合日常使用",
  "features": ["500 GB 流量额度", "30 天有效期", "支付成功后自动开通"],
  "priceCents": 2990,
  "days": 30,
  "periodLabel": "期",
  "trafficGb": 500,
  "deviceLimit": 3,
  "inboundIds": [1, 2],
  "enabled": true,
  "featured": false,
  "sort": 0
}
```

| 字段 | 说明 |
|---|---|
| `features` | 价格卡片下方的特性文案，最多 12 条，每条最多 80 字；留空自动生成 |
| `periodLabel` | 价格单位，默认「期」 |
| `inboundIds` | 绑定入站；为空则用系统默认入站，再为空则关联全部入站 |

#### 更新套餐

```http
PUT /api/admin/plans/:id
```

字段同新建，未出现的字段保持不变。

#### 删除套餐

```http
DELETE /api/admin/plans/:id
```

- 有订单引用时只下架（返回 `{ "ok": true, "disabled": true }`）；
- 无引用时物理删除。

### 6.5 订单管理

```http
GET /api/admin/orders?kind=plan|recharge&status=&query=&page=1&pageSize=20
GET /api/admin/orders/:id
POST /api/admin/orders/:id/mark-paid
POST /api/admin/orders/:id/retry-provision
POST /api/admin/orders/:id/cancel
GET /api/admin/recharges
```

- `mark-paid`：未支付订单视为已收款，完成入账/开通；
- `retry-provision`：仅 `sync_pending` / `paid` 可用，重跑 3x-ui 开通；
- `cancel`：仅 `pending` 可用；
- `recharges`：等价 `kind=recharge`。

### 6.6 充值码

#### 列表

```http
GET /api/admin/redeem-keys?status=unused|used|revoked&batch=&query=&page=1&pageSize=20
```

返回分页 `RedeemKey`。

#### 生成充值码

```http
POST /api/admin/redeem-keys
```

请求：

```json
{ "amountCents": 1000, "count": 10, "days": 0, "note": "活动" }
```

| 字段 | 说明 |
|---|---|
| `amountCents` | 单个金额（分），必填 |
| `count` | 生成数量，1–100 |
| `days` | 有效期天数，0 表示永久，最大 3650 |
| `note` | 备注，可选，最多 120 字 |

返回：

```json
{
  "batch": "BABCDEF",
  "expiresAt": null,
  "items": [ { "id": 1, "code": "P-A1B2-C3D4-E5F6", "amountCents": 1000 } ]
}
```

> 完整 `code` 只在生成时返回，请及时保存。

#### 撤销充值码

```http
POST /api/admin/redeem-keys/:id/revoke
```

仅未使用的充值码可撤销，返回 `{ "ok": true }`。

### 6.7 系统设置

#### 读取设置

```http
GET /api/admin/settings
```

返回 `{ "items": [ SettingsItem... ] }`。

- 密钥字段不回传明文；
- 普通管理员**看不到** `portal.publicUrl`。

#### 更新设置

```http
PUT /api/admin/settings
```

请求示例：

```json
{
  "portal.name": "我的云用户中心",
  "portal.publicUrl": "https://portal.example.com",
  "portal.registrationEnabled": "true",
  "portal.currency": "CNY",
  "xui.url": "http://127.0.0.1:2053",
  "xui.apiToken": "new-token"
}
```

- 只允许已知键；空字符串表示清除密钥；未出现的键不变；
- `portal.publicUrl` 仅最高权限管理员可改，普通管理员调用返回 `forbidden`。

可用设置键：

| key | 类型 | 说明 |
|---|---|---|
| `portal.name` | string | 门户名称 |
| `portal.publicUrl` | url | 门户对外域名，仅最高权限管理员可见/可改 |
| `portal.registrationEnabled` | bool | 是否开放注册 |
| `portal.currency` | string | `CNY` / `USD` |
| `portal.manualPayInstructions` | text | 人工转账说明 |
| `portal.defaultInboundIds` | csv | 默认入站 ID，逗号分隔 |
| `portal.subscriptionBaseUrl` | string | 订阅基地址 |
| `portal.minRechargeCents` | int | 最低充值（分） |
| `portal.maxRechargeCents` | int | 最高充值（分） |
| `xui.url` | string | 面板地址 |
| `xui.basePath` | string | 面板 basePath |
| `xui.apiToken` | secret | 面板 API Token |
| `xui.username` | string | 面板用户名（无 Token 时回退） |
| `xui.password` | secret | 面板密码 |
| `xui.timeoutMs` | int | 面板请求超时（毫秒） |
| `pay.providersEnabled` | providerCsv | 启用的支付方式：`mock,manual,epay` |
| `pay.epay.url` | string | 易支付网关地址 |
| `pay.epay.pid` | string | 易支付商户 PID |
| `pay.epay.key` | secret | 易支付密钥 |
| `pay.epay.type` | string | `alipay` / `wxpay` |
| `pay.epay.notifyUrl` | string | 异步通知地址，留空自动推断 |
| `pay.epay.returnUrl` | string | 同步跳回地址，留空自动推断 |
| `pay.mockAutoComplete` | bool | 模拟支付自动完成（仅测试） |

#### 测试面板连接

```http
POST /api/admin/settings/test-xui
```

成功返回：

```json
{
  "ok": true,
  "apiLatencyMs": 35,
  "inboundCount": 2,
  "inbounds": [
    {
      "id": 1,
      "remark": "US_V",
      "protocol": "vless",
      "enable": true,
      "endpoint": "us.example.com:443",
      "latencyMs": 42,
      "latencyNote": "tcp"
    }
  ],
  "subscription": {
    "subEnable": true,
    "subPath": "/sub/",
    "subURI": "https://sub.example.com/sub/"
  }
}
```

失败返回 `xui_connection_failed`（502），`message` 中带具体原因（网络、认证、HTTP 状态码等）。

### 6.8 版本更新

```http
GET  /api/admin/update
POST /api/admin/update/check
POST /api/admin/update/apply
```

- `GET` 返回 `UpdateStatus`；
- `check` / `apply` 写入后台更新任务，由 root 的 `portal-update.timer` 执行；
- 仅 systemd 部署支持网页一键更新；
- 升级失败或新版本健康检查不通过时会自动回滚。

失败码：`update_unavailable`、`update_not_configured`、`update_runner_unavailable`、`update_busy`。

---

## 7. 支付回调接口

### 7.1 异步通知（易支付）

```http
POST /api/payment/notify/epay
Content-Type: application/x-www-form-urlencoded
```

- 无需登录、无需 CSRF；
- 服务端校验签名、金额、订单状态，幂等入账；
- 响应必须为纯文本：成功 `success`，失败 `fail`（HTTP 200）。

### 7.2 同步跳回

```http
GET /api/payment/return/:provider?orderNo=...
```

当前 `:provider` 仅支持 `epay`。

- 302 跳转到前端订单页：
  `https://<门户域名>/#/orders?orderNo=...`

支付回调地址基于「系统设置 → 门户域名」或 `PORTAL_PUBLIC_URL` 生成。

---

## 8. 状态与枚举

### 8.1 用户状态

| 值 | 说明 |
|---|---|
| `active` | 正常 |
| `disabled` | 已禁用 |
| `banned` | 已封禁 |

### 8.2 订单状态

| 值 | 说明 |
|---|---|
| `pending` | 待支付 |
| `paid` | 已支付，待开通 |
| `provisioning` | 正在开通 |
| `provisioned` | 套餐订单：已开通 |
| `credited` | 充值订单：已到账 |
| `sync_pending` | 已支付但开通结果待确认，后台会自动重试 |
| `failed` | 支付或开通失败 |
| `cancelled` | 已取消 |

### 8.3 支付方式

| 值 | 说明 |
|---|---|
| `balance` | 余额支付（仅购买套餐） |
| `mock` | 模拟支付（测试） |
| `manual` | 人工转账，管理员确认 |
| `epay` | 易支付跳转 |
| `redeem` | 充值码入账（充值订单） |

### 8.4 充值码状态

| 值 | 说明 |
|---|---|
| `unused` | 未使用 |
| `used` | 已使用 |
| `revoked` | 已撤销 |

---

## 9. 调用示例

### 9.1 注册并登录（curl）

```bash
# 1) 获取验证码
curl -s http://127.0.0.1:8090/api/auth/captcha

# 2) 注册（自行计算 question 的答案）
curl -s -c cookies.txt -H 'Content-Type: application/json' \
  -d '{"username":"alice","email":"alice@example.com","password":"password123","captchaId":"<id>","captchaAnswer":"8"}' \
  http://127.0.0.1:8090/api/auth/register
```

响应中的 `data.csrfToken` 后续写入 `X-CSRF-Token`。

### 9.2 查看当前用户

```bash
curl -s -b cookies.txt http://127.0.0.1:8090/api/me
```

### 9.3 充值码兑换

```bash
curl -s -b cookies.txt -X POST \
  -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: <csrfToken>" \
  -d '{"code":"P-A1B2-C3D4-E5F6"}' \
  http://127.0.0.1:8090/api/me/redeem
```

### 9.4 管理员新增用户

```bash
curl -s -b admin-cookies.txt -X POST \
  -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: <adminCsrfToken>" \
  -d '{"username":"bob","password":"password123","email":"bob@example.com"}' \
  http://127.0.0.1:8090/api/admin/users
```

---

## 10. 兼容性与变更

- 金额字段始终为整数「分」，展示层按 `portal.currency` 换算；
- 时间字段始终为毫秒时间戳；
- 新增字段向后兼容；客户端应忽略未知字段；
- 密钥字段不会回传明文；
- 普通管理员与最高权限管理员的权限差异已在 §1.5、§6.3、§6.7 标注。

> 如需 OpenAPI / Postman 集合版本，可在后续版本从路由表自动生成。
